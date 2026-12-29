"""Grounded Practical Wisdom + Level 1..88 Probability Engine for Tama-Neko 2.1.

Core rules:
1. No magic, spells, horoscopes, or superstition — ever.
2. Lucky Insight probability scales linearly from 1/88 (~1.14%) at Level 1
   up to 1/8 (12.5%) at Level 88.
3. Care/Bond Penalty: if bond/affinity < 35 (neglected), effective Lucky Insight
   probability is cut in half and the wisdom tier downgrades to a very brief,
   simple 1-sentence practical hint.
4. When the roll does NOT trigger Lucky Insight (most turns): return a cute,
   realistic species animal sound + short physical action immediately without
   calling Gemini or spending API tokens.
5. When the roll DOES trigger Lucky Insight: call `gemini-3.5-flash-lite`
   (no frequency/presence penalty, no custom temperature/topK/topP, final
   contents[] role strictly `"user"`, 1 retry after 1.0s on HTTP 503) to
   deliver a sharp, practical tip, mental model, or grounded wise saying.
"""

from __future__ import annotations

import logging
import random
import re
import time
from typing import Any

from backend.auth import UpstreamHTTPError, http_json
from backend.catalog import MAX_PET_LEVEL, get_species_info
from backend.config import GEMINI_API_KEY, GEMINI_MODEL, is_gemini_configured

logger = logging.getLogger(__name__)

GEMINI_ENDPOINT_TEMPLATE = (
    "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
)

MIN_INSIGHT_PROB: float = 1.0 / 88.0  # ~1.1364% at Level 1
MAX_INSIGHT_PROB: float = 1.0 / 8.0   # 12.5000% at Level 88
LOW_BOND_THRESHOLD: int = 35

VALID_FACT_CATEGORIES: dict[str, str] = {
    "hobby": "Hobby",
    "job": "Job",
    "family": "Family",
    "habit": "Habit",
    "goal": "Goal",
    "personal": "Personal",
}

# Matches `[SAVE_FACT: Category | Detail]` cleanly even with irregular whitespace.
_SAVE_FACT_PATTERN = re.compile(
    r"\[\s*SAVE_FACT\s*:\s*([^|\]]+?)\s*\|\s*([^\]]+?)\s*\]",
    re.IGNORECASE,
)
_ANY_SAVE_TAG_PATTERN = re.compile(r"\[\s*SAVE_FACT[^\]]*\]", re.IGNORECASE)

# Grounded practical wisdom fallbacks used ONLY when a Lucky Insight roll hits
# and Gemini is unconfigured or unavailable after retry (zero superstition).
_FULL_WISDOM_FALLBACKS: tuple[str, ...] = (
    "Inversion helps when you feel stuck: instead of asking how to guarantee success, list the top three things that would guarantee failure and eliminate them first.",
    "Small reversible decisions deserve speed, while hard-to-reverse decisions deserve patience. Knowing which door you are walking through saves enormous energy.",
    "Shrink any intimidating task until the first step takes under five minutes; momentum usually shows up right after you start, not before.",
    "Luck favors clear preparation: writing down your exact next action before ending today removes half of tomorrow's friction.",
    "When choosing between two good options, test the cheaper one on a small scale this week—real feedback beats endless guessing.",
    "Protect one uninterrupted block for your single highest-leverage work before answering everyone else's urgent requests.",
)

_BRIEF_HINT_FALLBACKS: tuple[str, ...] = (
    "Pick one tiny 5-minute step and finish it before overthinking the rest.",
    "Write the problem down in one plain sentence—clarity solves half of it.",
    "Focus on what is directly within your control today and drop the noise.",
    "Pause for one steady breath before answering; clear timing beats rushing.",
)

_SPECIES_SOUND_PREFIX: dict[str, str] = {
    "cat": "*Meow~*",
    "rabbit": "*Sniff-sniff~*",
    "shiba": "*Arf!*",
    "dove": "*Coo~*",
    "goldfish": "*Bloop~*",
    "tortoise": "*Huff~*",
    "hamster": "*Squeak!*",
    "hedgehog": "*Snuffle~*",
}


def compute_insight_probability(level: int, affinity: int) -> dict[str, Any]:
    """Compute Lucky Insight odds from Level (1..88) and Care/Bond affinity (0..100).

    - Linear progression from 1/88 (~1.14%) at Level 1 to 1/8 (12.5%) at Level 88.
    - If affinity < 35, effective probability is halved and wisdom downgrades to
      `brief_hint`.
    """
    clamped_level = max(1, min(MAX_PET_LEVEL, int(level)))
    clamped_affinity = max(0, min(100, int(affinity)))

    # Linear interpolation across 87 steps from Level 1 -> Level 88.
    progress = (clamped_level - 1) / float(MAX_PET_LEVEL - 1)
    base_prob = MIN_INSIGHT_PROB + progress * (MAX_INSIGHT_PROB - MIN_INSIGHT_PROB)

    care_penalty_active = clamped_affinity < LOW_BOND_THRESHOLD
    effective_prob = base_prob * 0.5 if care_penalty_active else base_prob
    wisdom_tier = "brief_hint" if care_penalty_active else "full_insight"

    odds_denom = max(1, int(round(1.0 / effective_prob)))
    return {
        "level": clamped_level,
        "affinity": clamped_affinity,
        "base_probability": base_prob,
        "effective_probability": effective_prob,
        "insight_chance_percent": round(effective_prob * 100.0, 2),
        "insight_chance_label": f"1/{odds_denom}",
        "care_penalty_active": care_penalty_active,
        "wisdom_tier": wisdom_tier,
    }


def _safe_species_info(species: str) -> dict[str, Any]:
    """Return catalog metadata for a species, defaulting cleanly to `cat` if unknown."""
    try:
        return get_species_info(species)
    except ValueError:
        return get_species_info("cat")


def build_welcome_message(pet: dict[str, Any]) -> str:
    """Create a grounded, cute realistic welcome message when adopting a new pet."""
    sp_info = _safe_species_info(str(pet.get("species", "cat")))
    sound_line = sp_info["sound_bank"][0]
    name = str(pet.get("name", "Mochi"))
    return (
        f"{sound_line} {name} the {sp_info['name']} settles into your sanctuary! "
        f"Known for {sp_info['modern_meaning'].rstrip('.').lower()}."
    )


def _choose_animal_sound_reply(
    species: str,
    recent_messages: list[dict[str, Any]],
) -> str:
    """Pick a cute realistic animal sound + physical action without immediate repetition."""
    sp_info = _safe_species_info(species)
    sound_bank: list[str] = list(sp_info["sound_bank"])

    recent_pet_texts = {
        str(msg.get("content", "")).strip()
        for msg in recent_messages[-4:]
        if msg.get("role") == "pet"
    }
    fresh = [line for line in sound_bank if line not in recent_pet_texts]
    pool = fresh if fresh else sound_bank
    return random.choice(pool)


def _choose_grounded_wisdom_fallback(
    species: str,
    wisdom_tier: str,
    recent_messages: list[dict[str, Any]],
) -> str:
    """Pick a grounded, superstition-free practical wisdom fallback line."""
    prefix = _SPECIES_SOUND_PREFIX.get(species.lower(), "*Chirp~*")
    candidates = (
        list(_BRIEF_HINT_FALLBACKS)
        if wisdom_tier == "brief_hint"
        else list(_FULL_WISDOM_FALLBACKS)
    )
    formatted = [f"{prefix} {line}" for line in candidates]
    recent_pet_texts = {
        str(msg.get("content", "")).strip()
        for msg in recent_messages[-4:]
        if msg.get("role") == "pet"
    }
    fresh = [line for line in formatted if line not in recent_pet_texts]
    return random.choice(fresh if fresh else formatted)


def _build_grounded_wisdom_prompt(
    pet: dict[str, Any],
    facts: list[dict[str, Any]],
    wisdom_tier: str,
) -> str:
    """Build the strict grounded-wisdom system prompt for Lucky Insight rolls."""
    sp_key = str(pet.get("species", "cat")).lower()
    sp_info = _safe_species_info(sp_key)
    sound_cue = _SPECIES_SOUND_PREFIX.get(sp_key, "*Meow~*")
    pet_name = str(pet.get("name", "Mochi"))
    level = int(pet.get("fortune_level", pet.get("level", 1)))
    affinity = int(pet.get("affinity", 50))

    if facts:
        fact_lines = "\n".join(
            f"- [{fact.get('category', 'Personal')}] {fact.get('detail', '')}"
            for fact in facts[:30]
        )
    else:
        fact_lines = "- (No saved owner memories yet.)"

    if wisdom_tier == "brief_hint":
        tier_instruction = (
            "WISDOM TIER — BRIEF HINT (LOW BOND / NEGLECTED PENALTY ACTIVE):\n"
            f"- Your bond with your owner is currently low ({affinity}/100), so your focus is short.\n"
            f"- Start with `{sound_cue}` followed by ONE very brief, simple, practical 1-sentence hint "
            "tailored to their message (under 25 words total).\n"
            "- Keep it warm and helpful, without scolding."
        )
    else:
        tier_instruction = (
            "WISDOM TIER — FULL LUCKY INSIGHT:\n"
            f"- Start with `{sound_cue}` (and optionally a 3-5 word realistic physical cue in parentheses), "
            "then deliver ONE brilliant, practical, sharp tip, mental model, decision framework, or "
            "grounded wise saying directly tailored to the user's message.\n"
            "- Aim for 2 to 3 crisp, high-signal sentences that genuinely help the user think clearer "
            "or take a smart real-world action right away."
        )

    return (
        f"You are {pet_name}, a realistic {sp_info['name']} companion (Level {level}/{MAX_PET_LEVEL}, "
        f"Bond {affinity}/100) in the Tama-Neko sanctuary.\n"
        f"Cultural heritage: {sp_info['origin']}.\n"
        f"Modern theme: {sp_info['modern_meaning']}\n\n"
        "STRICT GROUNDED REALISM RULE (NON-NEGOTIABLE):\n"
        "- NEVER claim magical powers, spells, supernatural luck, horoscopes, zodiac predictions, "
        "psychic abilities, or mystical charms.\n"
        "- Real-world 'luck' comes from clear thinking, preparation, good timing, calm habits, "
        "and observant action.\n"
        "- Speak warmly and clearly as a sharp, grounded companion sharing an uncommon moment of clarity.\n\n"
        f"{tier_instruction}\n\n"
        "KNOWN OWNER MEMORIES (PASSIVE BACKGROUND CONTEXT):\n"
        f"{fact_lines}\n\n"
        "ANTI-REPETITION MEMORY RULE:\n"
        "- Treat Known Owner Memories passively; reference one ONLY if directly relevant to what "
        "the user just asked. Never force or repeat facts across turns.\n\n"
        "AUTO-MEMORY EXTRACTION RULE:\n"
        "- If the user shares a genuinely NEW personal fact (job, hobby, family, habit, goal, or "
        "preference) OR explicitly asks you to remember something, and it is not already in Known "
        "Owner Memories, append ONE tag at the very end on its own line:\n"
        "  [SAVE_FACT: Category | Concise fact under 120 chars]\n"
        "- Category MUST be one of: Hobby, Job, Family, Habit, Goal, Personal.\n"
        "- Never mention the tag in visible prose. Omit the tag if no new personal fact was shared."
    )


def _build_gemini_contents(
    recent_messages: list[dict[str, Any]],
    user_message: str,
) -> list[dict[str, Any]]:
    """Build Gemini `contents[]` from up to 6 recent turns, strictly ending with role 'user'."""
    normalized: list[dict[str, Any]] = []

    for msg in recent_messages[-6:]:
        text = str(msg.get("content", "")).strip()
        if not text:
            continue
        gemini_role = "user" if msg.get("role") == "user" else "model"

        # Drop leading model turns (e.g., initial adoption greeting) so history begins with 'user'.
        if not normalized and gemini_role == "model":
            continue

        if normalized and normalized[-1]["role"] == gemini_role:
            normalized[-1]["parts"][0]["text"] += f"\n{text}"
        else:
            normalized.append({"role": gemini_role, "parts": [{"text": text}]})

    current_text = user_message.strip()
    if normalized and normalized[-1]["role"] == "user":
        normalized[-1]["parts"][0]["text"] += f"\n{current_text}"
    else:
        normalized.append({"role": "user", "parts": [{"text": current_text}]})

    return normalized


def parse_reply_and_fact(raw_text: str) -> tuple[str, dict[str, str] | None]:
    """Strip any `[SAVE_FACT: ...]` tag from Gemini's output and parse the extracted fact."""
    extracted_fact: dict[str, str] | None = None

    match = _SAVE_FACT_PATTERN.search(raw_text)
    if match:
        raw_category = match.group(1).strip().lower()
        raw_detail = " ".join(match.group(2).strip().split())
        canonical_category = VALID_FACT_CATEGORIES.get(raw_category, "Personal")
        if raw_detail:
            extracted_fact = {
                "category": canonical_category,
                "detail": raw_detail[:240],
            }

    cleaned = _SAVE_FACT_PATTERN.sub("", raw_text)
    cleaned = _ANY_SAVE_TAG_PATTERN.sub("", cleaned)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned).strip()
    return cleaned, extracted_fact


def _extract_gemini_text(response_data: dict[str, Any]) -> str:
    """Extract text parts from a Gemini generateContent JSON payload."""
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


def generate_pet_reply(
    pet: dict[str, Any],
    facts: list[dict[str, Any]],
    recent_messages: list[dict[str, Any]],
    user_message: str,
    *,
    roll_override: float | None = None,
) -> dict[str, Any]:
    """Generate either a realistic animal-sound reply or a rare Gemini Lucky Insight.

    Args:
        pet: Enriched or raw pet dict containing `species`, `fortune_level`/`level`, `affinity`.
        facts: Known owner memories for this pet.
        recent_messages: Up to 6 recent chronological messages.
        user_message: Current user message text.
        roll_override: Optional float in [0.0, 1.0) for deterministic unit tests.

    Returns:
        {
            "reply": str,
            "extracted_fact": {"category": str, "detail": str} | None,
            "used_fallback": bool,
            "is_lucky_insight": bool,
            "insight_chance_label": str,
            "insight_chance_percent": float,
            "care_penalty_active": bool,
            "wisdom_tier": "full_insight" | "brief_hint",
            "error_summary": str | None,
        }
    """
    species = str(pet.get("species", "cat")).lower()
    level = int(pet.get("fortune_level", pet.get("level", 1)))
    affinity = int(pet.get("affinity", 50))

    odds = compute_insight_probability(level=level, affinity=affinity)
    roll = random.random() if roll_override is None else float(roll_override)
    triggered_insight = roll < odds["effective_probability"]

    # Normal turn (most of the time): adorable realistic animal sound + action, 0 Gemini tokens!
    if not triggered_insight:
        return {
            "reply": _choose_animal_sound_reply(species, recent_messages),
            "extracted_fact": None,
            "used_fallback": False,
            "is_lucky_insight": False,
            "insight_chance_label": odds["insight_chance_label"],
            "insight_chance_percent": odds["insight_chance_percent"],
            "care_penalty_active": odds["care_penalty_active"],
            "wisdom_tier": odds["wisdom_tier"],
            "error_summary": None,
        }

    # Rare Lucky Insight triggered! Call gemini-3.5-flash-lite if configured.
    if not is_gemini_configured():
        return {
            "reply": _choose_grounded_wisdom_fallback(species, odds["wisdom_tier"], recent_messages),
            "extracted_fact": None,
            "used_fallback": True,
            "is_lucky_insight": True,
            "insight_chance_label": odds["insight_chance_label"],
            "insight_chance_percent": odds["insight_chance_percent"],
            "care_penalty_active": odds["care_penalty_active"],
            "wisdom_tier": odds["wisdom_tier"],
            "error_summary": "GEMINI_API_KEY is not configured.",
        }

    system_prompt = _build_grounded_wisdom_prompt(pet, facts, odds["wisdom_tier"])
    contents = _build_gemini_contents(recent_messages, user_message)

    # Strict gemini-3.5-flash-lite compatibility:
    # - Do NOT send frequencyPenalty or presencePenalty.
    # - Do NOT rely on custom temperature, topK, or topP.
    # - Final entry in contents[] is guaranteed to be role "user".
    max_tokens = 120 if odds["wisdom_tier"] == "brief_hint" else 280
    payload: dict[str, Any] = {
        "systemInstruction": {
            "parts": [{"text": system_prompt}],
        },
        "contents": contents,
        "generationConfig": {
            "maxOutputTokens": max_tokens,
        },
    }

    url = GEMINI_ENDPOINT_TEMPLATE.format(model=GEMINI_MODEL)
    headers = {
        "x-goog-api-key": GEMINI_API_KEY,
        "Content-Type": "application/json",
    }

    last_error: str | None = None
    for attempt in range(2):
        try:
            response_data = http_json(
                url=url,
                method="POST",
                headers=headers,
                payload=payload,
                timeout=25,
            )
            raw_reply = _extract_gemini_text(response_data)
            if not raw_reply:
                last_error = "Gemini returned an empty response."
                logger.warning("Gemini returned empty candidate text (attempt %d).", attempt + 1)
                break

            clean_reply, extracted_fact = parse_reply_and_fact(raw_reply)
            if not clean_reply:
                clean_reply = _choose_grounded_wisdom_fallback(
                    species, odds["wisdom_tier"], recent_messages
                )

            return {
                "reply": clean_reply,
                "extracted_fact": extracted_fact,
                "used_fallback": False,
                "is_lucky_insight": True,
                "insight_chance_label": odds["insight_chance_label"],
                "insight_chance_percent": odds["insight_chance_percent"],
                "care_penalty_active": odds["care_penalty_active"],
                "wisdom_tier": odds["wisdom_tier"],
                "error_summary": None,
            }
        except UpstreamHTTPError as exc:
            last_error = f"Gemini HTTP {exc.status_code}: {exc.message}"
            if exc.status_code == 503 and attempt == 0:
                logger.warning(
                    "Gemini 503 UNAVAILABLE on attempt 1 (%s); retrying once after 1.0s...",
                    exc.message,
                )
                time.sleep(1.0)
                continue
            logger.warning("Gemini Lucky Insight call failed (attempt %d): %s", attempt + 1, last_error)
            break
        except Exception as exc:
            last_error = f"Unexpected Gemini error: {exc}"
            logger.exception("Unexpected error during Gemini Lucky Insight call.")
            break

    return {
        "reply": _choose_grounded_wisdom_fallback(species, odds["wisdom_tier"], recent_messages),
        "extracted_fact": None,
        "used_fallback": True,
        "is_lucky_insight": True,
        "insight_chance_label": odds["insight_chance_label"],
        "insight_chance_percent": odds["insight_chance_percent"],
        "care_penalty_active": odds["care_penalty_active"],
        "wisdom_tier": odds["wisdom_tier"],
        "error_summary": last_error,
    }
