"""2-Layer Server-Side Anti-Scam & Community Safety Gate (Phase 4).

Layer 1 — Regex & Plain-Text Shield (fast, zero-latency):
  Automatically rejects external URLs (http/https/bit.ly/t.me/wa.me/etc.),
  phone numbers, Malaysian NRIC / bank account patterns, crypto wallet
  addresses, email leaks, and OTP / money-transfer scam keywords.

Layer 2 — Gemini AI Safety Classifier (`gemini-3.5-flash-lite`):
  Runs plain text through Gemini as a fast JSON classifier returning
  `{"safe": true/false, "reason": "..."}` blocking phishing, investment scams,
  MLM / get-rich-quick schemes, illegal job offers, harassment, or personal
  data leaks before inserting into Supabase.

Strict `gemini-3.5-flash-lite` API compliance:
  - Never sends `frequencyPenalty` or `presencePenalty`.
  - Never relies on custom `temperature`, `topK`, or `topP`.
  - Last entry in `contents[]` is always role `"user"`.
  - Automatic 1 retry after 1.0s on transient HTTP 503.
"""

from __future__ import annotations

import json
import logging
import re
import time
from typing import Any

from backend.auth import UpstreamHTTPError, http_json
from backend.config import GEMINI_API_KEY, GEMINI_MODEL, is_gemini_configured

logger = logging.getLogger(__name__)

GEMINI_ENDPOINT_TEMPLATE = (
    "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
)

DAILY_BOARD_POST_LIMIT: int = 3
AUTO_HIDE_REPORT_THRESHOLD: int = 3

# -----------------------------------------------------------------------------
# Layer 1: Compiled Regex Shield Rules (Plain Text Only — Zero Links/PII/Money)
# -----------------------------------------------------------------------------
_URL_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = (
    (
        re.compile(r"(?:https?://|ftp://|www\.)", re.IGNORECASE),
        "External website links (http/https/www) are not allowed. Please post plain text only.",
    ),
    (
        re.compile(
            r"\b(?:bit\.ly|tinyurl\.com|t\.co|goo\.gl|rb\.gy|cutt\.ly|shorturl\.at|"
            r"t\.me|telegram\.me|wa\.me|chat\.whatsapp\.com|whatsapp\.com|"
            r"discord\.gg|linktr\.ee|forms\.gle)\b",
            re.IGNORECASE,
        ),
        "Shortened links and external chat invite links (bit.ly, t.me, wa.me, etc.) are blocked for community safety.",
    ),
    (
        re.compile(
            r"\b[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\."
            r"(?:com|net|org|io|co|my|sg|id|ph|vn|th|jp|kr|tw|hk|cn|xyz|top|vip|cc|me|ly|app|dev|site|online)"
            r"(?:/[^\s]*)?\b",
            re.IGNORECASE,
        ),
        "External domain links are not permitted on Sanctuary boards. Keep posts plain text only.",
    ),
)

_PII_AND_FINANCIAL_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = (
    (
        re.compile(r"\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b", re.IGNORECASE),
        "Personal email addresses are blocked to protect your privacy under Malaysian PDPA rules.",
    ),
    # Malaysian NRIC (YYMMDD-PB-####)
    (
        re.compile(r"\b\d{6}[-\s]?\d{2}[-\s]?\d{4}\b"),
        "Personal ID / NRIC number patterns are strictly blocked for your safety.",
    ),
    # International or Malaysian/SEA phone numbers (+60..., 01x-xxxx xxxx, 8-15 digits)
    (
        re.compile(r"(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?){2,4}\d{3,4}\b"),
        "Phone numbers and long digit sequences are blocked. Never share personal contact numbers publicly.",
    ),
    # Crypto wallet addresses (EVM 0x..., BTC bc1/1/3..., Tron T...)
    (
        re.compile(r"\b0x[a-fA-F0-9]{20,64}\b"),
        "Crypto wallet addresses are not allowed in Lucky Tails Sanctuary.",
    ),
    (
        re.compile(r"\b(?:bc1[a-z0-9]{25,62}|[13][a-km-zA-HJ-NP-Z1-9]{25,34}|T[A-Za-z0-9]{33})\b"),
        "Crypto wallet addresses are not allowed in Lucky Tails Sanctuary.",
    ),
    # Bank / e-wallet / money-transfer / OTP keywords
    (
        re.compile(
            r"\b(?:otp|tac\s*code|pin\s*number|bank\s*account|account\s*no\.?|acc\s*no\.?|"
            r"iban|swift\s*code|wire\s*transfer|transfer\s*money|send\s*money|bank\s*in|"
            r"duitnow|maybank|cimb|public\s*bank|rhb\s*bank|hong\s*leong|tng\s*ewallet|"
            r"seed\s*phrase|private\s*key|usdt|deposit\s*fee|registration\s*fee|"
            r"upfront\s*payment|upfront\s*fee|pay\s*to\s*join|guaranteed\s*return|"
            r"double\s*your\s*money|quick\s*loan|pinjaman\s*wang|ah\s*long)\b",
            re.IGNORECASE,
        ),
        "OTP, banking, crypto, and money-transfer terms are blocked by our Anti-Scam Shield.",
    ),
)

# Conservative fallback heuristic patterns if Gemini classifier is temporarily unreachable
_FALLBACK_SCAM_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = (
    (
        re.compile(
            r"\b(?:guaranteed\s+profit|100%\s+profit|passive\s+income\s+daily|"
            r"earn\s+rm\s*\d+\s*daily|earn\s+\$?\d+\s*per\s*hour\s+from\s+phone|"
            r"forex\s+signal|binary\s+option|mlm|downline|recruit\s+\d+\s+members|"
            r"crypto\s+airdrop|free\s+usdt|click\s+task\s+job|like\s+and\s+subscribe\s+job|"
            r"dm\s+for\s+password|share\s+your\s+password|send\s+your\s+ic)\b",
            re.IGNORECASE,
        ),
        "Blocked suspicious investment, MLM, or get-rich-quick scheme language.",
    ),
)


def _contains_long_digit_run(text: str) -> bool:
    """Detect obfuscated phone/account numbers (8+ digits ignoring spaces/hyphens)."""
    for match in re.finditer(r"[\d\s().-]{8,}", text):
        digits_only = re.sub(r"\D", "", match.group(0))
        if len(digits_only) >= 8:
            return True
    return False


def check_regex_shield(text: str) -> dict[str, Any]:
    """Run Layer 1 plain-text & anti-scam regex shield."""
    cleaned = (text or "").strip()
    if not cleaned:
        return {"safe": False, "layer": "regex", "reason": "Message cannot be empty."}

    for pattern, reason in _URL_PATTERNS:
        if pattern.search(cleaned):
            return {"safe": False, "layer": "regex", "reason": reason}

    for pattern, reason in _PII_AND_FINANCIAL_PATTERNS:
        if pattern.search(cleaned):
            return {"safe": False, "layer": "regex", "reason": reason}

    if _contains_long_digit_run(cleaned):
        return {
            "safe": False,
            "layer": "regex",
            "reason": "Long numeric strings (phone/bank/ID numbers) are blocked for community safety.",
        }

    return {"safe": True, "layer": "regex", "reason": "Passed Layer 1 Regex Shield."}


# -----------------------------------------------------------------------------
# Layer 2: Gemini AI Safety Classifier (Strict JSON {"safe": bool, "reason": str})
# -----------------------------------------------------------------------------
def _extract_gemini_text(response_data: dict[str, Any]) -> str:
    candidates = response_data.get("candidates")
    if not isinstance(candidates, list) or not candidates:
        return ""
    first = candidates[0]
    if not isinstance(first, dict):
        return ""
    content = first.get("content")
    if not isinstance(content, dict):
        return ""
    parts = content.get("parts")
    if not isinstance(parts, list):
        return ""
    chunks = [
        part["text"]
        for part in parts
        if isinstance(part, dict) and isinstance(part.get("text"), str)
    ]
    return "".join(chunks).strip()


def _parse_safety_json(raw_text: str) -> dict[str, Any] | None:
    """Extract `{"safe": bool, "reason": str}` cleanly even if wrapped in code fences."""
    cleaned = (raw_text or "").strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s*```$", "", cleaned).strip()

    match = re.search(r"\{.*\}", cleaned, flags=re.DOTALL)
    if not match:
        return None
    try:
        parsed = json.loads(match.group(0))
    except json.JSONDecodeError:
        return None
    if not isinstance(parsed, dict) or not isinstance(parsed.get("safe"), bool):
        return None
    reason = str(parsed.get("reason") or "").strip()[:180]
    return {"safe": parsed["safe"], "reason": reason}


def check_gemini_safety(text: str, board_type: str = "fortune") -> dict[str, Any]:
    """Run Layer 2 Gemini JSON safety classifier with conservative fallback."""
    # Always run conservative scam heuristics first
    for pattern, reason in _FALLBACK_SCAM_PATTERNS:
        if pattern.search(text):
            return {"safe": False, "layer": "fallback", "reason": reason}

    if not is_gemini_configured():
        return {"safe": True, "layer": "fallback", "reason": "Passed baseline safety check."}

    system_prompt = (
        "You are a strict community safety classifier for Tama-Neko: Lucky Tails Sanctuary "
        "(a friendly Southeast & East Asian virtual pet community).\n"
        "Inspect the user's community board post and return ONLY valid JSON with exact keys:\n"
        '{"safe": true, "reason": "Short reason"}\n'
        "or\n"
        '{"safe": false, "reason": "Clear polite reason why it was blocked"}\n\n'
        "Set safe=false if the post contains ANY of:\n"
        "1. Phishing, investment/forex/crypto scams, or guaranteed financial returns.\n"
        "2. MLM, pyramid recruitment, get-rich-quick schemes, or suspicious pay-to-join/click-task jobs.\n"
        "3. Illegal job offers, unlicensed loans, gambling promotion, or fraud.\n"
        "4. Harassment, hate speech, threats, bullying, or explicit adult content.\n"
        "5. Personal data leaks (phone numbers, WhatsApp/Telegram handles, emails, IC numbers, home addresses, bank details).\n\n"
        "Normal wishes, encouragement, legitimate career/project collaboration ideas, mentorship offers, "
        "and everyday good news without links or PII are safe=true.\n"
        "Output ONLY the JSON object with no extra text."
    )

    # Strict gemini-3.5-flash-lite payload (no penalties, no temp/topK/topP, final role 'user')
    payload: dict[str, Any] = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": [
            {
                "role": "user",
                "parts": [
                    {
                        "text": f"Board Type: {board_type}\nPost Content:\n{text.strip()}"
                    }
                ],
            }
        ],
        "generationConfig": {"maxOutputTokens": 120},
    }

    url = GEMINI_ENDPOINT_TEMPLATE.format(model=GEMINI_MODEL)
    headers = {
        "x-goog-api-key": GEMINI_API_KEY,
        "Content-Type": "application/json",
    }

    for attempt in range(2):
        try:
            response_data = http_json(
                url=url,
                method="POST",
                headers=headers,
                payload=payload,
                timeout=18,
            )
            raw_text = _extract_gemini_text(response_data)
            parsed = _parse_safety_json(raw_text)
            if parsed is not None:
                return {
                    "safe": parsed["safe"],
                    "layer": "gemini",
                    "reason": parsed["reason"]
                    or ("Approved by safety shield." if parsed["safe"] else "Blocked by community safety policy."),
                }
            logger.warning("Gemini safety classifier returned non-JSON: %r", raw_text[:120])
            break
        except UpstreamHTTPError as exc:
            if exc.status_code == 503 and attempt == 0:
                logger.warning("Gemini safety classifier 503; retrying once after 1.0s...")
                time.sleep(1.0)
                continue
            logger.warning("Gemini safety classifier HTTP %s: %s", exc.status_code, exc.message)
            break
        except Exception as exc:
            logger.warning("Unexpected Gemini safety classifier error: %s", exc)
            break

    return {"safe": True, "layer": "fallback", "reason": "Passed baseline safety shield."}


def run_two_layer_safety_gate(text: str, board_type: str = "fortune") -> dict[str, Any]:
    """Run Layer 1 (Regex Shield) followed by Layer 2 (Gemini Safety Classifier)."""
    layer1 = check_regex_shield(text)
    if not layer1["safe"]:
        return layer1

    layer2 = check_gemini_safety(text, board_type=board_type)
    if not layer2["safe"]:
        return layer2

    return {
        "safe": True,
        "layer": layer2["layer"],
        "reason": "Passed 2-layer community safety shield.",
    }
