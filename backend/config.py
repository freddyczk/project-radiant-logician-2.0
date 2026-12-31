"""Centralized configuration loader for Tama-Neko 2.0 backend.

Always loads `backend/.env` relative to this file's directory so running uvicorn
from any working directory works reliably. Secret values are never printed.
"""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

# Resolve `backend/.env` relative to this module (not the shell's current folder).
ENV_PATH: Path = Path(__file__).resolve().parent / ".env"
load_dotenv(dotenv_path=ENV_PATH, override=False)

DEFAULT_GEMINI_MODEL: str = "gemini-3.5-flash-lite"
DEFAULT_CORS_ORIGINS: tuple[str, ...] = (
    "https://tama-neko-2.tama-neko.workers.dev",
    "http://127.0.0.1:5500",
    "http://localhost:5500",
    "http://127.0.0.1:8000",
    "http://127.0.0.1:8001",
    "null",
)

REQUIRED_CORS_ORIGINS: tuple[str, ...] = (
    "https://tama-neko-2.tama-neko.workers.dev",
    "http://127.0.0.1:5500",
    "http://localhost:5500",
)

# Exact placeholder fragments from `backend/.env.example` used to detect
# unconfigured values without ever exposing real secrets.
_PLACEHOLDER_MARKERS: tuple[str, ...] = (
    "YOUR_PROJECT",
    "YOUR_PUBLISHABLE_OR_ANON_KEY",
    "YOUR_PASSWORD",
    "YOUR_GEMINI_API_KEY",
)


def _read_env(name: str, default: str = "") -> str:
    """Read and trim an environment variable safely."""
    return os.getenv(name, default).strip()


def _parse_cors_origins(raw_value: str) -> list[str]:
    """Parse a comma-separated CORS_ORIGINS string into explicit origins.

    Always ensures the production Workers origin and local dev origins are present.
    Never returns wildcard '*' because CORS is configured with credentials.
    """
    parsed: list[str] = []
    source_items = raw_value.split(",") if raw_value else list(DEFAULT_CORS_ORIGINS)
    for item in source_items:
        origin = item.strip()
        if not origin or origin == "*":
            continue
        if origin not in parsed:
            parsed.append(origin)

    for required in REQUIRED_CORS_ORIGINS:
        if required not in parsed:
            parsed.append(required)

    return parsed if parsed else list(DEFAULT_CORS_ORIGINS)


def _is_unconfigured(value: str) -> bool:
    """Return True if an environment value is empty or still uses a template placeholder."""
    if not value:
        return True
    return any(marker in value for marker in _PLACEHOLDER_MARKERS)


SUPABASE_URL: str = _read_env("SUPABASE_URL").rstrip("/")
SUPABASE_PUBLISHABLE_KEY: str = _read_env("SUPABASE_PUBLISHABLE_KEY")
SUPABASE_DB_URL: str = _read_env("SUPABASE_DB_URL")
GEMINI_API_KEY: str = _read_env("GEMINI_API_KEY")
GEMINI_MODEL: str = _read_env("GEMINI_MODEL", DEFAULT_GEMINI_MODEL) or DEFAULT_GEMINI_MODEL
CORS_ORIGINS: list[str] = _parse_cors_origins(_read_env("CORS_ORIGINS"))


def is_gemini_configured() -> bool:
    """Return True when a non-placeholder Gemini API key is present."""
    return not _is_unconfigured(GEMINI_API_KEY)


def missing_env_vars() -> list[str]:
    """Return names of required environment variables that are missing or placeholders.

    Only variable names are returned — secret values are never logged or exposed.
    """
    required: dict[str, str] = {
        "SUPABASE_URL": SUPABASE_URL,
        "SUPABASE_PUBLISHABLE_KEY": SUPABASE_PUBLISHABLE_KEY,
        "SUPABASE_DB_URL": SUPABASE_DB_URL,
        "GEMINI_API_KEY": GEMINI_API_KEY,
    }
    return [name for name, val in required.items() if _is_unconfigured(val)]
