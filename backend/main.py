"""FastAPI application entrypoint for Tama-Neko v2.2 — Lucky Tails Sanctuary.

Wires together:
- Supabase Auth (signup with PDPA consent, login, forgot/update password, JWT verification)
- Economy & PDPA compliance (`GET /profile`, `POST /profile/checkin`, `DELETE /profile/account`)
- Realistic 3,600-combination lucky pet catalog (`backend/catalog.py`)
- Server-validated care cooldowns, 80-bond leveling + Golden Fortune Insights
- Real-time GMT+8 Day/Night (+25% species affinity) & Grounded Wisdom engine (`backend/ai.py`)
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
import json
import logging
import math
from typing import Any, Literal, Optional
from uuid import UUID

from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials
import psycopg

from backend.ai import (
    GMT_PLUS_8,
    build_welcome_message,
    compute_insight_probability,
    generate_golden_fortune_insight,
    generate_pet_reply,
    get_gmt8_day_night_period,
    now_gmt8,
    today_gmt8,
)
from backend.auth import (
    get_current_user_id,
    login_user,
    request_password_reset,
    security,
    signup_user,
    update_user_password,
)
from backend.catalog import (
    DEFAULT_COLLAR_COLOR,
    MAX_PET_LEVEL,
    MIN_WISHING_BOWL_COINS,
    TOTAL_COMBINATIONS,
    apply_trait_xp,
    build_trait_progress,
    compute_pet_age_info,
    get_catalog_summary,
    get_species_info,
    list_all_combinations,
    normalize_trait_name,
    normalize_traits_levels,
    normalize_traits_xp,
    resolve_by_combo_id,
    roll_wishing_bowl_adoption,
    sanitize_avatar_config,
    sanitize_networking_profile,
    validate_and_resolve_appearance,
)
from backend.config import (
    CORS_ORIGINS,
    SUPABASE_PUBLISHABLE_KEY,
    SUPABASE_URL,
    is_gemini_configured,
    missing_env_vars,
)
from backend.db import (
    check_v2_1_schema,
    check_v2_2_phase2_schema,
    check_v2_2_schema,
    fetch_all_dicts,
    fetch_one_dict,
    get_db,
    ping_db,
)
from backend.schemas import (
    AuthRequest,
    ChatRequest,
    FactCreateRequest,
    FactUpdateRequest,
    ForgotPasswordRequest,
    PetCreateRequest,
    PetUpdateRequest,
    ProfileUpdateRequest,
    SignupRequest,
    UpdatePasswordRequest,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("tama_neko_v2")

app = FastAPI(
    title="Tama-Neko: Lucky Tails Sanctuary API",
    version="2.2.0",
    description=(
        "Tama-Neko v2.2 (Lucky Tails Sanctuary) — Realistic 8-species lucky pet sanctuary, "
        "Lucky Coins economy, server-validated care cooldowns, Level 1–88 Golden Fortune "
        "Insights, real-time GMT+8 Day/Night affinity, and Malaysian PDPA compliance."
    ),
)

# Explicit CORS allow-list from CORS_ORIGINS (never '*' with credentials=True).
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# v2.2 Economy & Progression constants
STARTER_LUCKY_COINS: int = 88
DAILY_CHECKIN_COINS: int = 8
STREAK_7_BONUS_COINS: int = 18
BOND_POINTS_PER_LEVEL: int = 80
FEED_DAILY_MAX: int = 8
PLAY_BURST_LIMIT: int = 3
PLAY_REST_MINUTES: int = 30
FOCUS_COOLDOWN_SECONDS: int = 60
PET_BOND_COOLDOWN_SECONDS: int = 5

# Server-validated care actions: (bond_gain, grounded_note).
CARE_ACTION_BOND: dict[str, tuple[int, str]] = {
    "feed": (13, "Shared a fresh, healthy meal"),
    "play": (8, "Played happily in the sanctuary"),
    "bless": (6, "Practiced calm focus together"),
    "pet": (3, "Enjoyed gentle head pats"),
}

# Whitelisted ORDER BY clauses for GET /pets (prevents SQL injection).
PET_SORT_CLAUSES: dict[str, str] = {
    "newest": "created_at DESC, id DESC",
    "affinity": "affinity DESC, id DESC",
    "level": "fortune_level DESC, affinity DESC, id DESC",
    "combo_id": "combo_id ASC, id ASC",
}


# -----------------------------------------------------------------------------
# Global database error handlers
# -----------------------------------------------------------------------------
@app.exception_handler(psycopg.OperationalError)
async def handle_db_operational_error(
    request: Request,
    exc: psycopg.OperationalError,
) -> JSONResponse:
    logger.exception("Database connection error on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={
            "detail": (
                "Database temporarily unavailable. Check SUPABASE_DB_URL in "
                "backend/.env and verify your Supabase project is online."
            )
        },
    )


@app.exception_handler(psycopg.Error)
async def handle_db_error(
    request: Request,
    exc: psycopg.Error,
) -> JSONResponse:
    logger.exception("PostgreSQL error on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "detail": (
                "A database error occurred. Ensure backend/migrations/v2_2_phase1.sql "
                "has been applied in your Supabase SQL Editor."
            )
        },
    )


@app.exception_handler(RuntimeError)
async def handle_runtime_config_error(
    request: Request,
    exc: RuntimeError,
) -> JSONResponse:
    logger.exception("Runtime configuration error on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={"detail": str(exc)},
    )


# -----------------------------------------------------------------------------
# Reusable domain helpers
# -----------------------------------------------------------------------------
def clamp_level(value: int) -> int:
    """Keep pet level cleanly within 1..88."""
    return max(1, min(MAX_PET_LEVEL, int(value)))


def _as_utc(dt: datetime | None) -> datetime | None:
    """Normalize a datetime from Postgres to timezone-aware UTC."""
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def compute_level_progression(
    old_level: int,
    old_bond_xp: int,
    gained_bond: int,
) -> tuple[int, int, bool]:
    """Advance bond_xp and increase level by 1 for every 80 bond points earned."""
    safe_old_level = clamp_level(old_level)
    safe_old_xp = max(0, int(old_bond_xp))
    safe_gain = max(0, int(gained_bond))

    new_xp = safe_old_xp + safe_gain
    level_ups = (new_xp // BOND_POINTS_PER_LEVEL) - (safe_old_xp // BOND_POINTS_PER_LEVEL)
    new_level = clamp_level(safe_old_level + level_ups)
    leveled_up = new_level > safe_old_level
    return new_level, new_xp, leveled_up


def build_care_status(pet: dict[str, Any], now_utc: datetime | None = None) -> dict[str, Any]:
    """Compute live GMT+8 feed counts and cooldown countdowns for a companion."""
    utc_now = now_utc or datetime.now(timezone.utc)
    today = utc_now.astimezone(GMT_PLUS_8).date()

    last_feed_date = pet.get("last_feed_date")
    if isinstance(last_feed_date, datetime):
        last_feed_date = last_feed_date.date()
    daily_feed_count = int(pet.get("daily_feed_count") or 0) if last_feed_date == today else 0

    play_rest_until = _as_utc(pet.get("play_rest_until"))
    play_rest_remaining = 0
    play_burst_count = int(pet.get("play_burst_count") or 0)
    if play_rest_until is not None and play_rest_until > utc_now:
        play_rest_remaining = max(1, int(math.ceil((play_rest_until - utc_now).total_seconds())))
    elif play_rest_until is not None and play_rest_until <= utc_now:
        play_burst_count = 0

    last_focus_at = _as_utc(pet.get("last_focus_at"))
    focus_remaining = 0
    if last_focus_at is not None:
        elapsed = (utc_now - last_focus_at).total_seconds()
        if elapsed < FOCUS_COOLDOWN_SECONDS:
            focus_remaining = max(1, int(math.ceil(FOCUS_COOLDOWN_SECONDS - elapsed)))

    last_pet_at = _as_utc(pet.get("last_pet_at"))
    pet_remaining = 0
    if last_pet_at is not None:
        elapsed = (utc_now - last_pet_at).total_seconds()
        if elapsed < PET_BOND_COOLDOWN_SECONDS:
            pet_remaining = max(1, int(math.ceil(PET_BOND_COOLDOWN_SECONDS - elapsed)))

    bond_xp = max(0, int(pet.get("bond_xp") or 0))
    return {
        "daily_feed_count": daily_feed_count,
        "daily_feed_max": FEED_DAILY_MAX,
        "feeds_remaining": max(0, FEED_DAILY_MAX - daily_feed_count),
        "play_burst_count": play_burst_count,
        "play_burst_limit": PLAY_BURST_LIMIT,
        "play_rest_remaining_seconds": play_rest_remaining,
        "focus_cooldown_remaining_seconds": focus_remaining,
        "pet_cooldown_remaining_seconds": pet_remaining,
        "bond_xp": bond_xp,
        "bond_progress": bond_xp % BOND_POINTS_PER_LEVEL,
        "bond_per_level": BOND_POINTS_PER_LEVEL,
    }


def enrich_pet_row(pet: dict[str, Any]) -> dict[str, Any]:
    """Attach catalog labels/colors/lore, 5-stage aging, 8 traits, GMT+8 odds, and cooldowns."""
    enriched = dict(pet)
    collar = str(enriched.get("collar_color") or DEFAULT_COLLAR_COLOR)
    enriched["collar_color"] = collar

    level = clamp_level(int(enriched.get("fortune_level", 1)))
    affinity = max(0, min(100, int(enriched.get("affinity", 50))))
    enriched["fortune_level"] = level
    enriched["level"] = level
    enriched["affinity"] = affinity
    raw_gender = str(enriched.get("gender") or "female").strip().lower()
    enriched["gender"] = "male" if raw_gender == "male" else "female"
    primary_trait = normalize_trait_name(enriched.get("primary_trait"))
    enriched["primary_trait"] = primary_trait

    traits_levels = normalize_traits_levels(enriched.get("traits_json"))
    traits_xp = normalize_traits_xp(enriched.get("trait_xp_json"))
    enriched["traits_json"] = traits_levels
    enriched["trait_xp_json"] = traits_xp
    enriched["trait_progress"] = build_trait_progress(traits_levels, traits_xp, primary_trait)

    age_info = compute_pet_age_info(enriched.get("adopted_at") or enriched.get("created_at"))
    enriched["age_info"] = age_info
    enriched["age_days"] = age_info["age_days"]
    enriched["age_stage"] = age_info["stage_key"]
    enriched["age_stage_label"] = age_info["stage_label"]
    enriched["age_display"] = age_info["display_label"]

    species_key = str(enriched.get("species", "cat")).strip().lower()
    appearance: dict[str, Any] | None = None
    try:
        appearance = validate_and_resolve_appearance(
            species=species_key,
            trait_primary=str(enriched.get("trait_primary", "")),
            trait_secondary=str(enriched.get("trait_secondary", "")),
            trait_tertiary=str(enriched.get("trait_tertiary", "")),
            collar_color=collar,
        )
    except ValueError:
        appearance = None

    if appearance is not None:
        enriched["labels"] = appearance["labels"]
        enriched["colors"] = appearance["colors"]
        enriched["species_info"] = appearance["species_info"]
    else:
        # Preserve legacy v2.1 pets (e.g. dove / hamster) cleanly without remapping species
        try:
            sp_meta = get_species_info(species_key)
        except ValueError:
            sp_meta = get_species_info("cat")
        enriched["species_info"] = {
            "id": sp_meta["id"],
            "name": sp_meta["name"],
            "active_period": sp_meta.get("active_period", "day"),
            "region": sp_meta.get("region", "Legacy Sanctuary Companion"),
            "origin": sp_meta.get("origin", ""),
            "lucky_story": sp_meta.get("lucky_story", ""),
            "modern_meaning": sp_meta.get("modern_meaning", ""),
        }
        enriched["labels"] = {
            "species": sp_meta["name"],
            "tier": "Legacy",
            "trait_primary": str(enriched.get("trait_primary", "ivory_cream")),
            "trait_secondary": str(enriched.get("trait_secondary", "solid")),
            "trait_tertiary": str(enriched.get("trait_tertiary", "gold_bell")),
            "collar_color": collar,
            "summary": f"{sp_meta['name']} (Legacy Sanctuary Companion)",
        }

    odds = compute_insight_probability(
        level=level,
        affinity=affinity,
        species=species_key,
    )
    enriched["insight_chance_label"] = odds["insight_chance_label"]
    enriched["insight_chance_percent"] = odds["insight_chance_percent"]
    enriched["care_penalty_active"] = odds["care_penalty_active"]
    enriched["wisdom_tier"] = odds["wisdom_tier"]
    enriched["current_period"] = odds["current_period"]
    enriched["species_active_period"] = odds["species_active_period"]
    enriched["day_night_bonus_active"] = odds["day_night_bonus_active"]
    enriched["care_status"] = build_care_status(enriched)
    return enriched


def get_owned_pet_or_404(
    cur: psycopg.Cursor[Any],
    pet_id: int,
    owner_id: str,
) -> dict[str, Any]:
    """Fetch a pet owned by `owner_id` or raise HTTP 404."""
    cur.execute(
        "SELECT * FROM public.v2_pets WHERE id = %s AND owner_id = %s",
        (pet_id, owner_id),
    )
    pet = fetch_one_dict(cur)
    if pet is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Pet #{pet_id} was not found in your sanctuary.",
        )
    return pet


def ensure_profile(
    cur: psycopg.Cursor[Any],
    user_id: str,
    *,
    display_name: str = "",
    consent_accepted_at: datetime | None = None,
    consent_version: str = "v2.2-my-beta",
) -> dict[str, Any]:
    """Fetch or auto-provision a `v2_profiles` row with 88 starter Lucky Coins."""
    cur.execute(
        "SELECT * FROM public.v2_profiles WHERE user_id = %s",
        (user_id,),
    )
    profile = fetch_one_dict(cur)
    if profile is not None:
        return profile

    cur.execute(
        """
        INSERT INTO public.v2_profiles (
            user_id, display_name, lucky_coins, consent_accepted_at, consent_version
        )
        VALUES (%s, %s, %s, %s, %s)
        ON CONFLICT (user_id) DO NOTHING
        RETURNING *
        """,
        (user_id, display_name.strip()[:40], STARTER_LUCKY_COINS, consent_accepted_at, consent_version),
    )
    inserted = fetch_one_dict(cur)
    if inserted is not None:
        return inserted

    cur.execute("SELECT * FROM public.v2_profiles WHERE user_id = %s", (user_id,))
    existing = fetch_one_dict(cur)
    assert existing is not None
    return existing


def _json_default(value: Any) -> str:
    """Serialize datetime and UUID objects cleanly for JSON downloads."""
    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, UUID):
        return str(value)
    return str(value)


def _format_profile_response(profile: dict[str, Any]) -> dict[str, Any]:
    """Build consistent `/profile` response with GMT+8 check-in status & streak preview."""
    gmt8_now = now_gmt8()
    today = gmt8_now.date()
    last_date = profile.get("last_checkin_date")
    if isinstance(last_date, datetime):
        last_date = last_date.date()

    checked_in_today = last_date == today
    current_streak = int(profile.get("checkin_streak") or 0)
    if checked_in_today:
        next_streak = current_streak + 1
    elif last_date == (today - timedelta(days=1)):
        next_streak = current_streak + 1
    else:
        next_streak = 1

    next_reward = (
        DAILY_CHECKIN_COINS + STREAK_7_BONUS_COINS
        if (next_streak % 7 == 0)
        else DAILY_CHECKIN_COINS
    )

    sanitized_profile = dict(profile)
    sanitized_profile["avatar_config"] = sanitize_avatar_config(profile.get("avatar_config"))
    sanitized_profile["networking_profile"] = sanitize_networking_profile(
        profile.get("networking_profile")
    )

    return {
        "profile": sanitized_profile,
        "checked_in_today": checked_in_today,
        "next_checkin_reward": next_reward,
        "gmt8_date": today.isoformat(),
        "gmt8_time": gmt8_now.isoformat(),
        "gmt8_period": get_gmt8_day_night_period(gmt8_now),
    }


# -----------------------------------------------------------------------------
# 1. Health & Catalog (Public)
# -----------------------------------------------------------------------------
@app.get("/health", tags=["System"])
def health_check() -> dict[str, Any]:
    """Report API status, DB connectivity, migration readiness, GMT+8 period, and catalog size."""
    missing = missing_env_vars()
    db_ok = ping_db()
    gmt8_now = now_gmt8()
    return {
        "status": "ok",
        "app": "Tama-Neko: Lucky Tails Sanctuary",
        "version": "2.2.0",
        "db_connected": db_ok,
        "schema_v2_1_ready": check_v2_1_schema() if db_ok else False,
        "schema_v2_2_ready": check_v2_2_schema() if db_ok else False,
        "schema_v2_2_phase2_ready": check_v2_2_phase2_schema() if db_ok else False,
        "gemini_configured": is_gemini_configured(),
        "missing_env_count": len(missing),
        "missing_env_vars": missing,
        "catalog_total": TOTAL_COMBINATIONS,
        "max_level": MAX_PET_LEVEL,
        "gmt8_period": get_gmt8_day_night_period(gmt8_now),
        "gmt8_time": gmt8_now.isoformat(),
    }


@app.get("/catalog/appearances", tags=["Catalog"])
def get_catalog_appearances(
    species: Optional[str] = Query(default=None, description="Filter by species ID"),
    combo_id: Optional[int] = Query(
        default=None,
        ge=1,
        le=TOTAL_COMBINATIONS,
        description="Look up a single combo_id (1..3600)",
    ),
) -> dict[str, Any]:
    """Return the full 3,600-combo realistic pet catalog, stories, Day/Night affinities, and names."""
    if combo_id is not None:
        try:
            appearance = resolve_by_combo_id(combo_id)
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

        if species is not None and appearance["species"] != species.strip().lower():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"combo_id {combo_id} belongs to species '{appearance['species']}', "
                    f"not '{species.strip().lower()}'."
                ),
            )
        return {
            "total_combinations": TOTAL_COMBINATIONS,
            "max_level": MAX_PET_LEVEL,
            "appearance": appearance,
        }

    summary = get_catalog_summary()

    if species is not None:
        sp_key = species.strip().lower()
        breakdown = summary["breakdown_by_species"]
        if sp_key not in breakdown:
            valid_list = ", ".join(breakdown.keys())
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unknown species '{species}'. Valid options: {valid_list}.",
            )
        species_info = next(item for item in summary["species"] if item["id"] == sp_key)
        combos = [item for item in list_all_combinations() if item["species"] == sp_key]
        return {
            "total_combinations": TOTAL_COMBINATIONS,
            "max_level": MAX_PET_LEVEL,
            "species": species_info,
            "traits": summary["traits"],
            "suggested_names": summary["suggested_names"],
            "count": len(combos),
            "combinations": combos,
        }

    return summary


# -----------------------------------------------------------------------------
# 2. Authentication & Password Recovery (Supabase Auth + PDPA Consent)
# -----------------------------------------------------------------------------
@app.get("/auth/public-config", tags=["Auth"])
def get_public_auth_config() -> dict[str, str]:
    """Expose public Supabase URL & publishable key for browser password recovery flows."""
    return {
        "supabase_url": SUPABASE_URL,
        "supabase_publishable_key": SUPABASE_PUBLISHABLE_KEY,
    }


@app.post("/auth/signup", tags=["Auth"])
def auth_signup(payload: SignupRequest) -> dict[str, Any]:
    """Register a user after verifying mandatory 18+ & Malaysian PDPA consent."""
    if not payload.consent_accepted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "You must confirm you are 18+ and accept the Terms of Use, Community "
                "Anti-Scam Rules, and Malaysian PDPA Privacy Notice to create an account."
            ),
        )

    result = signup_user(payload.email, payload.password)
    user_id = result.get("user_id")
    if user_id:
        default_name = (payload.display_name or payload.email.split("@")[0]).strip()[:40]
        try:
            with get_db() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO public.v2_profiles (
                            user_id, display_name, lucky_coins, consent_accepted_at, consent_version
                        )
                        VALUES (%s, %s, %s, now(), %s)
                        ON CONFLICT (user_id) DO UPDATE
                        SET consent_accepted_at = COALESCE(public.v2_profiles.consent_accepted_at, now()),
                            consent_version = EXCLUDED.consent_version
                        """,
                        (user_id, default_name, STARTER_LUCKY_COINS, payload.consent_version),
                    )
        except Exception as exc:
            logger.warning("Could not record v2_profiles consent on signup for %s: %s", user_id, exc)

    return result


@app.post("/auth/login", tags=["Auth"])
def auth_login(payload: AuthRequest) -> dict[str, Any]:
    """Log in with email + password and receive a Bearer JWT access token."""
    return login_user(payload.email, payload.password)


@app.post("/auth/forgot-password", tags=["Auth"])
def auth_forgot_password(payload: ForgotPasswordRequest) -> dict[str, Any]:
    """Send a Supabase password recovery email (REST fallback for browser client)."""
    return request_password_reset(payload.email, payload.redirect_to)


@app.post("/auth/update-password", tags=["Auth"])
def auth_update_password(
    payload: UpdatePasswordRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> dict[str, Any]:
    """Update password using a Supabase recovery or active session Bearer token."""
    return update_user_password(credentials.credentials, payload.new_password)


# -----------------------------------------------------------------------------
# 3. Profile Economy, Daily Check-In (GMT+8) & PDPA Account Deletion
# -----------------------------------------------------------------------------
@app.get("/profile", tags=["Profile"])
def get_profile(
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Fetch user's Lucky Tails profile, auto-provisioning existing v2.1 users with 88 coins."""
    with get_db() as conn:
        with conn.cursor() as cur:
            profile = ensure_profile(cur, owner_id)
    return _format_profile_response(profile)


@app.patch("/profile", tags=["Profile"])
def update_profile(
    payload: ProfileUpdateRequest,
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Update display name, custom SVG avatar configuration, or optional Fortune Networking Card."""
    provided = payload.model_dump(exclude_none=True)
    if not provided:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide display_name, avatar_config, or networking_profile to update.",
        )

    with get_db() as conn:
        with conn.cursor() as cur:
            current = ensure_profile(cur, owner_id)

            set_clauses: list[str] = []
            params: list[Any] = []

            if payload.display_name is not None:
                set_clauses.append("display_name = %s")
                params.append(payload.display_name)

            if payload.avatar_config is not None:
                clean_avatar = sanitize_avatar_config(payload.avatar_config.model_dump())
                set_clauses.append("avatar_config = %s::jsonb")
                params.append(json.dumps(clean_avatar))

            if payload.networking_profile is not None:
                clean_net = sanitize_networking_profile(payload.networking_profile.model_dump())
                set_clauses.append("networking_profile = %s::jsonb")
                params.append(json.dumps(clean_net))

            if not set_clauses:
                updated_profile = current
            else:
                params.append(owner_id)
                cur.execute(
                    f"UPDATE public.v2_profiles SET {', '.join(set_clauses)} "
                    f"WHERE user_id = %s RETURNING *",
                    tuple(params),
                )
                updated_profile = fetch_one_dict(cur)
                assert updated_profile is not None

    return _format_profile_response(updated_profile)


@app.post("/profile/checkin", tags=["Profile"])
def daily_checkin(
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Claim +8 Lucky Coins once per GMT+8 day, plus +18 bonus on every 7-day streak."""
    today = today_gmt8()
    yesterday = today - timedelta(days=1)

    with get_db() as conn:
        with conn.cursor() as cur:
            profile = ensure_profile(cur, owner_id)
            last_date = profile.get("last_checkin_date")
            if isinstance(last_date, datetime):
                last_date = last_date.date()

            if last_date == today:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="You already claimed today's daily check-in (GMT+8). Come back tomorrow!",
                )

            current_streak = int(profile.get("checkin_streak") or 0)
            new_streak = current_streak + 1 if last_date == yesterday else 1
            streak_bonus = STREAK_7_BONUS_COINS if (new_streak % 7 == 0) else 0
            total_reward = DAILY_CHECKIN_COINS + streak_bonus

            cur.execute(
                """
                UPDATE public.v2_profiles
                SET lucky_coins = lucky_coins + %s,
                    last_checkin_date = %s,
                    checkin_streak = %s
                WHERE user_id = %s
                RETURNING *
                """,
                (total_reward, today, new_streak, owner_id),
            )
            updated_profile = fetch_one_dict(cur)
            assert updated_profile is not None

    msg = (
        f"7-Day Streak Bonus! Claimed +{total_reward} Lucky Coins (+{DAILY_CHECKIN_COINS} daily + {streak_bonus} bonus)!"
        if streak_bonus > 0
        else f"Daily Check-In complete! Claimed +{total_reward} Lucky Coins (Day {new_streak} streak)."
    )
    return {
        **_format_profile_response(updated_profile),
        "coins_earned": total_reward,
        "base_coins": DAILY_CHECKIN_COINS,
        "streak_bonus": streak_bonus,
        "checkin_streak": new_streak,
        "message": msg,
    }


@app.delete("/profile/account", tags=["Profile"])
def delete_account_data(
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Delete all user pets, facts, messages, logs, posts (if any), and profile for PDPA compliance."""
    deleted_pets = 0
    deleted_posts = 0
    deleted_profile = False

    with get_db() as conn:
        with conn.cursor() as cur:
            # 1. Delete social posts if v2_posts table exists (future-safe for Phase 2)
            cur.execute(
                """
                SELECT column_name
                FROM information_schema.columns
                WHERE table_schema = 'public'
                  AND table_name = 'v2_posts'
                  AND column_name IN ('user_id', 'owner_id', 'author_id')
                """
            )
            post_owner_cols = [row["column_name"] for row in fetch_all_dicts(cur)]
            if post_owner_cols:
                where_posts = " OR ".join(f"{col} = %s" for col in post_owner_cols)
                cur.execute(
                    f"DELETE FROM public.v2_posts WHERE {where_posts}",
                    tuple(owner_id for _ in post_owner_cols),
                )
                deleted_posts = cur.rowcount

            # 2. Delete all companion data explicitly and via cascade
            cur.execute("DELETE FROM public.v2_pet_messages WHERE owner_id = %s", (owner_id,))
            cur.execute("DELETE FROM public.v2_care_logs WHERE owner_id = %s", (owner_id,))
            cur.execute("DELETE FROM public.v2_owner_facts WHERE owner_id = %s", (owner_id,))
            cur.execute("DELETE FROM public.v2_pets WHERE owner_id = %s", (owner_id,))
            deleted_pets = cur.rowcount

            # 3. Delete profile row
            cur.execute("DELETE FROM public.v2_profiles WHERE user_id = %s", (owner_id,))
            deleted_profile = cur.rowcount > 0

    return {
        "deleted": True,
        "deleted_pets": deleted_pets,
        "deleted_posts": deleted_posts,
        "deleted_profile": deleted_profile,
        "message": (
            "Your Lucky Tails Sanctuary profile, companions, memories, chat history, "
            "and care logs have been permanently deleted under PDPA withdrawal compliance."
        ),
    }


# -----------------------------------------------------------------------------
# 4. Pets CRUD, Server-Validated Care Cooldowns & 80-Bond Level-Ups
# -----------------------------------------------------------------------------
@app.get("/pets", tags=["Pets"])
def list_pets(
    q: Optional[str] = Query(default=None, description="Search by pet name or appearance_code"),
    species: Optional[str] = Query(default=None, description="Filter by species"),
    tier: Optional[str] = Query(default=None, description="Optional tier filter"),
    sort: Literal["newest", "affinity", "level", "combo_id"] = Query(default="newest"),
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """List the signed-in owner's pets with search, filters, sorting, and collection count."""
    conditions = ["owner_id = %s"]
    params: list[Any] = [owner_id]

    if q and q.strip():
        pattern = f"%{q.strip()}%"
        conditions.append("(name ILIKE %s OR appearance_code ILIKE %s)")
        params.extend([pattern, pattern])

    if species and species.strip():
        conditions.append("species = %s")
        params.append(species.strip().lower())

    if tier and tier.strip():
        conditions.append("tier = %s")
        params.append(tier.strip().lower())

    order_clause = PET_SORT_CLAUSES[sort]
    where_sql = " AND ".join(conditions)

    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute(
                f"SELECT * FROM public.v2_pets WHERE {where_sql} ORDER BY {order_clause}",
                tuple(params),
            )
            rows = fetch_all_dicts(cur)

            cur.execute(
                "SELECT COUNT(*) AS total_owned FROM public.v2_pets WHERE owner_id = %s",
                (owner_id,),
            )
            count_row = fetch_one_dict(cur)
            total_owned = int(count_row["total_owned"]) if count_row else len(rows)

    pets = [enrich_pet_row(row) for row in rows]
    return {
        "pets": pets,
        "count": len(pets),
        "collected_unique_combos": total_owned,
        "catalog_total": TOTAL_COMBINATIONS,
        "max_level": MAX_PET_LEVEL,
        "gmt8_period": get_gmt8_day_night_period(),
    }


@app.post("/pets", status_code=status.HTTP_201_CREATED, tags=["Pets"])
def create_pet(
    payload: PetCreateRequest,
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Adopt a new companion via the Wishing Bowl ("Wish to Have") offering (>= 33 Lucky Coins).

    - Species is 100% guaranteed.
    - Coat, Pattern, Accessory, Collar, Gender, and Primary Trait are rolled against
      hidden internal weights (3/6/8) boosted smoothly by `coin_offering`.
    - Deducts `coin_offering` atomically inside the same DB transaction.
    """
    offering = int(payload.coin_offering)
    if offering < MIN_WISHING_BOWL_COINS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Wishing Bowl requires a minimum offering of {MIN_WISHING_BOWL_COINS} Lucky Coins.",
        )

    try:
        wish_roll = roll_wishing_bowl_adoption(
            species=payload.species,
            wished_primary=payload.trait_primary,
            wished_secondary=payload.trait_secondary,
            wished_tertiary=payload.trait_tertiary,
            wished_collar=payload.collar_color,
            wished_gender=payload.gender,
            wished_primary_trait=payload.primary_trait,
            coin_offering=offering,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    appearance = wish_roll["appearance"]
    rolled_gender = wish_roll["gender"]
    rolled_primary_trait = wish_roll["primary_trait"]

    # Give the companion's rolled Primary Trait a Lv. 2 starting spark
    initial_traits = normalize_traits_levels({rolled_primary_trait: 2})
    initial_trait_xp = normalize_traits_xp({})
    initial_affinity = 50
    initial_level = 1

    with get_db() as conn:
        with conn.cursor() as cur:
            # Ensure profile exists, then lock row to atomically verify & deduct Lucky Coins
            ensure_profile(cur, owner_id)
            cur.execute(
                "SELECT * FROM public.v2_profiles WHERE user_id = %s FOR UPDATE",
                (owner_id,),
            )
            profile_row = fetch_one_dict(cur)
            assert profile_row is not None
            current_coins = int(profile_row.get("lucky_coins") or 0)
            if current_coins < offering:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        f"Not enough Lucky Coins! You offered {offering} coins, "
                        f"but your sanctuary pouch has {current_coins}. "
                        f"Claim your Daily Check-In or lower your offering (min {MIN_WISHING_BOWL_COINS})."
                    ),
                )

            cur.execute(
                """
                UPDATE public.v2_profiles
                SET lucky_coins = lucky_coins - %s
                WHERE user_id = %s
                RETURNING *
                """,
                (offering, owner_id),
            )
            updated_profile = fetch_one_dict(cur)
            assert updated_profile is not None

            if payload.set_active:
                cur.execute(
                    "UPDATE public.v2_pets SET is_active = FALSE "
                    "WHERE owner_id = %s AND is_active = TRUE",
                    (owner_id,),
                )

            cur.execute(
                """
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = 'public'
                  AND table_name = 'v2_pets'
                  AND column_name = 'trait_xp_json'
                LIMIT 1
                """
            )
            has_trait_xp_col = cur.fetchone() is not None

            if has_trait_xp_col:
                cur.execute(
                    """
                    INSERT INTO public.v2_pets (
                        owner_id, name, species, tier,
                        trait_primary, trait_secondary, trait_tertiary, collar_color,
                        combo_id, appearance_code,
                        affinity, fortune_level, bond_xp,
                        adopted_at, gender, primary_trait, traits_json, trait_xp_json,
                        is_active, is_favorite
                    )
                    VALUES (
                        %s, %s, %s, %s, %s, %s, %s, %s, %s, %s,
                        %s, %s, 0, now(), %s, %s, %s::jsonb, %s::jsonb, %s, FALSE
                    )
                    RETURNING *
                    """,
                    (
                        owner_id,
                        payload.name,
                        appearance["species"],
                        appearance["tier"],
                        appearance["trait_primary"],
                        appearance["trait_secondary"],
                        appearance["trait_tertiary"],
                        appearance["collar_color"],
                        appearance["combo_id"],
                        appearance["appearance_code"],
                        initial_affinity,
                        initial_level,
                        rolled_gender,
                        rolled_primary_trait,
                        json.dumps(initial_traits),
                        json.dumps(initial_trait_xp),
                        payload.set_active,
                    ),
                )
            else:
                cur.execute(
                    """
                    INSERT INTO public.v2_pets (
                        owner_id, name, species, tier,
                        trait_primary, trait_secondary, trait_tertiary, collar_color,
                        combo_id, appearance_code,
                        affinity, fortune_level, bond_xp,
                        adopted_at, gender, primary_trait, traits_json,
                        is_active, is_favorite
                    )
                    VALUES (
                        %s, %s, %s, %s, %s, %s, %s, %s, %s, %s,
                        %s, %s, 0, now(), %s, %s, %s::jsonb, %s, FALSE
                    )
                    RETURNING *
                    """,
                    (
                        owner_id,
                        payload.name,
                        appearance["species"],
                        appearance["tier"],
                        appearance["trait_primary"],
                        appearance["trait_secondary"],
                        appearance["trait_tertiary"],
                        appearance["collar_color"],
                        appearance["combo_id"],
                        appearance["appearance_code"],
                        initial_affinity,
                        initial_level,
                        rolled_gender,
                        rolled_primary_trait,
                        json.dumps(initial_traits),
                        payload.set_active,
                    ),
                )

            pet_row = fetch_one_dict(cur)
            assert pet_row is not None
            pet_id = pet_row["id"]

            gender_sym = "♂" if rolled_gender == "male" else "♀"
            adopt_note = (
                f"Wishing Bowl adoption ({offering} coins · "
                f"{wish_roll['wishes_granted_count']}/{wish_roll['total_wishes']} wishes granted): "
                f"welcomed {pet_row['name']} {gender_sym} ({appearance['labels']['summary']}, "
                f"Primary: {rolled_primary_trait})"
            )
            cur.execute(
                """
                INSERT INTO public.v2_care_logs (pet_id, owner_id, action, delta_affinity, note)
                VALUES (%s, %s, 'adopt', 0, %s)
                """,
                (pet_id, owner_id, adopt_note),
            )

            welcome_text = build_welcome_message(pet_row)
            cur.execute(
                """
                INSERT INTO public.v2_pet_messages (
                    pet_id, owner_id, role, content, used_fallback, saved_fact_id
                )
                VALUES (%s, %s, 'pet', %s, FALSE, NULL)
                RETURNING *
                """,
                (pet_id, owner_id, welcome_text),
            )
            welcome_msg = fetch_one_dict(cur)

    formatted_profile = _format_profile_response(updated_profile)
    return {
        "pet": enrich_pet_row(pet_row),
        "profile": formatted_profile["profile"],
        "welcome_message": welcome_msg,
        "wishing_result": {
            "coin_offering": offering,
            "remaining_coins": int(updated_profile.get("lucky_coins") or 0),
            "wishes_granted_count": wish_roll["wishes_granted_count"],
            "total_wishes": wish_roll["total_wishes"],
            "outcomes": wish_roll["outcomes"],
        },
    }


@app.get("/pets/{pet_id}", tags=["Pets"])
def get_pet_detail(
    pet_id: int,
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Return a single owned pet enriched with catalog metadata, odds, cooldowns, and counts."""
    with get_db() as conn:
        with conn.cursor() as cur:
            pet_row = get_owned_pet_or_404(cur, pet_id, owner_id)

            cur.execute(
                "SELECT COUNT(*) AS cnt FROM public.v2_owner_facts "
                "WHERE pet_id = %s AND owner_id = %s",
                (pet_id, owner_id),
            )
            fact_count = int((fetch_one_dict(cur) or {}).get("cnt", 0))

            cur.execute(
                "SELECT COUNT(*) AS cnt FROM public.v2_pet_messages "
                "WHERE pet_id = %s AND owner_id = %s",
                (pet_id, owner_id),
            )
            message_count = int((fetch_one_dict(cur) or {}).get("cnt", 0))

    enriched = enrich_pet_row(pet_row)
    enriched["fact_count"] = fact_count
    enriched["message_count"] = message_count
    return enriched


@app.patch("/pets/{pet_id}", tags=["Pets"])
def update_pet(
    pet_id: int,
    payload: PetUpdateRequest,
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Rename, re-customize, toggle flags, or execute server-validated care actions with cooldowns."""
    provided_fields = payload.model_dump(exclude_none=True)
    if not provided_fields:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide at least one field or care action to update.",
        )

    utc_now = datetime.now(timezone.utc)
    today = today_gmt8()

    leveled_up = False
    bond_on_cooldown = False
    cooldown_remaining_seconds = 0
    delta_bond_earned = 0
    trait_gains: dict[str, int] = {}
    trait_level_ups: list[dict[str, Any]] = []
    care_log_row: dict[str, Any] | None = None
    facts_for_milestone: list[dict[str, Any]] = []
    updated_row: dict[str, Any] | None = None

    with get_db() as conn:
        with conn.cursor() as cur:
            current = get_owned_pet_or_404(cur, pet_id, owner_id)

            set_clauses: list[str] = []
            params: list[Any] = []

            if payload.name is not None:
                set_clauses.append("name = %s")
                params.append(payload.name)

            if payload.gender is not None:
                set_clauses.append("gender = %s")
                params.append(payload.gender)

            if payload.primary_trait is not None:
                set_clauses.append("primary_trait = %s")
                params.append(payload.primary_trait)

            appearance_fields = (
                "species",
                "trait_primary",
                "trait_secondary",
                "trait_tertiary",
                "collar_color",
            )
            appearance_changed = any(field in provided_fields for field in appearance_fields)
            resolved_appearance: dict[str, Any] | None = None
            if appearance_changed:
                target_species = payload.species or current["species"]
                target_primary = payload.trait_primary or current["trait_primary"]
                target_secondary = payload.trait_secondary or current["trait_secondary"]
                target_tertiary = payload.trait_tertiary or current["trait_tertiary"]
                target_collar = (
                    payload.collar_color
                    or current.get("collar_color")
                    or DEFAULT_COLLAR_COLOR
                )
                try:
                    resolved_appearance = validate_and_resolve_appearance(
                        species=target_species,
                        trait_primary=target_primary,
                        trait_secondary=target_secondary,
                        trait_tertiary=target_tertiary,
                        collar_color=target_collar,
                    )
                except ValueError as exc:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=str(exc),
                    ) from exc

                set_clauses.extend(
                    [
                        "species = %s",
                        "tier = %s",
                        "trait_primary = %s",
                        "trait_secondary = %s",
                        "trait_tertiary = %s",
                        "collar_color = %s",
                        "combo_id = %s",
                        "appearance_code = %s",
                    ]
                )
                params.extend(
                    [
                        resolved_appearance["species"],
                        resolved_appearance["tier"],
                        resolved_appearance["trait_primary"],
                        resolved_appearance["trait_secondary"],
                        resolved_appearance["trait_tertiary"],
                        resolved_appearance["collar_color"],
                        resolved_appearance["combo_id"],
                        resolved_appearance["appearance_code"],
                    ]
                )

            if payload.is_active is not None:
                if payload.is_active:
                    cur.execute(
                        "UPDATE public.v2_pets SET is_active = FALSE "
                        "WHERE owner_id = %s AND id <> %s AND is_active = TRUE",
                        (owner_id, pet_id),
                    )
                set_clauses.append("is_active = %s")
                params.append(payload.is_active)

            if payload.is_favorite is not None:
                set_clauses.append("is_favorite = %s")
                params.append(payload.is_favorite)

            new_affinity = int(current["affinity"])
            new_level = clamp_level(int(current["fortune_level"]))
            new_bond_xp = max(0, int(current.get("bond_xp") or 0))
            stats_updated = False

            if payload.affinity is not None:
                new_affinity = max(0, min(100, int(payload.affinity)))
                stats_updated = True

            explicit_level = payload.level if payload.level is not None else payload.fortune_level
            if explicit_level is not None:
                new_level = clamp_level(explicit_level)
                stats_updated = True

            # Server-validated v2.2 Care Rules & Cooldowns
            if payload.action is not None:
                action = payload.action
                bond_gain, action_desc = CARE_ACTION_BOND[action]

                if action == "feed":
                    last_feed_date = current.get("last_feed_date")
                    if isinstance(last_feed_date, datetime):
                        last_feed_date = last_feed_date.date()
                    feeds_today = int(current.get("daily_feed_count") or 0) if last_feed_date == today else 0
                    if feeds_today >= FEED_DAILY_MAX:
                        raise HTTPException(
                            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                            detail=(
                                f"{current['name']} is happily full! Daily feeding limit "
                                f"({FEED_DAILY_MAX}/{FEED_DAILY_MAX}) resets at midnight GMT+8."
                            ),
                        )
                    feeds_today += 1
                    set_clauses.extend(["daily_feed_count = %s", "last_feed_date = %s"])
                    params.extend([feeds_today, today])
                    extra_note = f"feed {feeds_today}/{FEED_DAILY_MAX} today"

                elif action == "play":
                    rest_until = _as_utc(current.get("play_rest_until"))
                    if rest_until is not None and rest_until > utc_now:
                        rem_sec = max(1, int(math.ceil((rest_until - utc_now).total_seconds())))
                        mins, secs = divmod(rem_sec, 60)
                        raise HTTPException(
                            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                            detail=(
                                f"{current['name']} is taking a cozy 30-min rest after 3 play sessions! "
                                f"Ready again in {mins}m {secs:02d}s."
                            ),
                        )
                    burst = 0 if (rest_until is not None and rest_until <= utc_now) else int(current.get("play_burst_count") or 0)
                    burst += 1
                    if burst >= PLAY_BURST_LIMIT:
                        next_rest_until = utc_now + timedelta(minutes=PLAY_REST_MINUTES)
                        set_clauses.extend(["play_burst_count = 0", "play_rest_until = %s"])
                        params.append(next_rest_until)
                        extra_note = f"3/3 burst complete — resting {PLAY_REST_MINUTES}m"
                    else:
                        set_clauses.extend(["play_burst_count = %s", "play_rest_until = NULL"])
                        params.append(burst)
                        extra_note = f"play {burst}/{PLAY_BURST_LIMIT} before rest"

                elif action == "bless":
                    last_focus_at = _as_utc(current.get("last_focus_at"))
                    if last_focus_at is not None:
                        elapsed = (utc_now - last_focus_at).total_seconds()
                        if elapsed < FOCUS_COOLDOWN_SECONDS:
                            rem = max(1, int(math.ceil(FOCUS_COOLDOWN_SECONDS - elapsed)))
                            raise HTTPException(
                                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                                detail=f"Focus is recharging for a calm breath. Ready again in {rem}s.",
                            )
                    set_clauses.append("last_focus_at = %s")
                    params.append(utc_now)
                    extra_note = "1m focus cooldown"

                elif action == "pet":
                    last_pet_at = _as_utc(current.get("last_pet_at"))
                    if last_pet_at is not None:
                        elapsed = (utc_now - last_pet_at).total_seconds()
                        if elapsed < PET_BOND_COOLDOWN_SECONDS:
                            bond_on_cooldown = True
                            cooldown_remaining_seconds = max(
                                1, int(math.ceil(PET_BOND_COOLDOWN_SECONDS - elapsed))
                            )
                    if not bond_on_cooldown:
                        set_clauses.append("last_pet_at = %s")
                        params.append(utc_now)
                    extra_note = "gentle pat"

                # Apply bond gain, 8-trait XP & 80-bond leveling if not on spam-friendly pet cooldown
                if not bond_on_cooldown:
                    delta_bond_earned = bond_gain
                    new_affinity = min(100, new_affinity + bond_gain)
                    new_level, new_bond_xp, leveled_up = compute_level_progression(
                        new_level, new_bond_xp, bond_gain
                    )
                    stats_updated = True

                    pet_primary_trait = normalize_trait_name(
                        payload.primary_trait or current.get("primary_trait")
                    )
                    upd_traits, upd_trait_xp, trait_gains, trait_level_ups = apply_trait_xp(
                        current.get("traits_json"),
                        current.get("trait_xp_json"),
                        action,
                        pet_primary_trait,
                    )
                    set_clauses.append("traits_json = %s::jsonb")
                    params.append(json.dumps(upd_traits))
                    if "trait_xp_json" in current:
                        set_clauses.append("trait_xp_json = %s::jsonb")
                        params.append(json.dumps(upd_trait_xp))

                    gains_summary = ", ".join(f"+{g} {t}" for t, g in trait_gains.items())
                    note = f"{action_desc} (+{bond_gain} bond • {gains_summary} • {extra_note})"
                    if trait_level_ups:
                        up_txt = ", ".join(
                            f"{item['trait']} Lv.{item['new_level']}" for item in trait_level_ups
                        )
                        note += f" • Trait Up: {up_txt}"
                    if leveled_up:
                        note += f" ★ Reached LV.{new_level}!"

                    cur.execute(
                        """
                        INSERT INTO public.v2_care_logs (pet_id, owner_id, action, delta_affinity, note)
                        VALUES (%s, %s, %s, %s, %s)
                        RETURNING *
                        """,
                        (pet_id, owner_id, action, bond_gain, note),
                    )
                    care_log_row = fetch_one_dict(cur)

            if stats_updated:
                set_clauses.extend(["affinity = %s", "fortune_level = %s", "bond_xp = %s"])
                params.extend([new_affinity, new_level, new_bond_xp])

            if resolved_appearance is not None and resolved_appearance["combo_id"] != current["combo_id"]:
                cur.execute(
                    """
                    INSERT INTO public.v2_care_logs (pet_id, owner_id, action, delta_affinity, note)
                    VALUES (%s, %s, 'customize', 0, %s)
                    RETURNING *
                    """,
                    (
                        pet_id,
                        owner_id,
                        f"Customized appearance to {resolved_appearance['appearance_code']} "
                        f"(#{resolved_appearance['combo_id']})",
                    ),
                )
                customize_log = fetch_one_dict(cur)
                if care_log_row is None:
                    care_log_row = customize_log

            if set_clauses:
                params.extend([pet_id, owner_id])
                try:
                    cur.execute(
                        f"UPDATE public.v2_pets SET {', '.join(set_clauses)} "
                        f"WHERE id = %s AND owner_id = %s RETURNING *",
                        tuple(params),
                    )
                except psycopg.errors.UniqueViolation as exc:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="That appearance combination is already owned by another pet in your sanctuary.",
                    ) from exc
                updated_row = fetch_one_dict(cur)
            else:
                # Spam-friendly pet cooldown with no other fields changed
                updated_row = current

            if leveled_up:
                cur.execute(
                    "SELECT * FROM public.v2_owner_facts WHERE pet_id = %s AND owner_id = %s "
                    "ORDER BY updated_at DESC LIMIT 8",
                    (pet_id, owner_id),
                )
                facts_for_milestone = fetch_all_dicts(cur)

    assert updated_row is not None
    enriched_pet = enrich_pet_row(updated_row)

    # Generate unique Gemini Golden Fortune Insight outside DB lock on level-up!
    golden_fortune_insight: str | None = None
    if leveled_up:
        milestone = generate_golden_fortune_insight(enriched_pet, facts_for_milestone)
        golden_fortune_insight = milestone["insight"]
        try:
            with get_db() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO public.v2_pet_messages (
                            pet_id, owner_id, role, content, used_fallback, saved_fact_id
                        )
                        VALUES (%s, %s, 'pet', %s, %s, NULL)
                        """,
                        (
                            pet_id,
                            owner_id,
                            golden_fortune_insight,
                            bool(milestone["used_fallback"]),
                        ),
                    )
                    cur.execute(
                        """
                        INSERT INTO public.v2_care_logs (pet_id, owner_id, action, delta_affinity, note)
                        VALUES (%s, %s, 'level_up', 0, %s)
                        """,
                        (
                            pet_id,
                            owner_id,
                            f"Reached LV.{enriched_pet['level']}! Unlocked a Golden Fortune Insight.",
                        ),
                    )
        except Exception as exc:
            logger.warning("Could not save level-up Golden Fortune Insight message: %s", exc)

    return {
        "pet": enriched_pet,
        "care_log": care_log_row,
        "delta_bond": delta_bond_earned,
        "bond_on_cooldown": bond_on_cooldown,
        "cooldown_remaining_seconds": cooldown_remaining_seconds,
        "leveled_up": leveled_up,
        "golden_fortune_insight": golden_fortune_insight,
        "trait_gains": trait_gains,
        "trait_level_ups": trait_level_ups,
    }


@app.delete("/pets/{pet_id}", tags=["Pets"])
def delete_pet(
    pet_id: int,
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Release a pet (cascading facts, messages, logs) and auto-promote an active pet if needed."""
    with get_db() as conn:
        with conn.cursor() as cur:
            pet_row = get_owned_pet_or_404(cur, pet_id, owner_id)
            was_active = bool(pet_row["is_active"])
            pet_name = str(pet_row["name"])

            cur.execute(
                "DELETE FROM public.v2_pets WHERE id = %s AND owner_id = %s",
                (pet_id, owner_id),
            )

            promoted_pet_id: int | None = None
            if was_active:
                cur.execute(
                    """
                    SELECT id FROM public.v2_pets
                    WHERE owner_id = %s
                    ORDER BY created_at DESC, id DESC
                    LIMIT 1
                    """,
                    (owner_id,),
                )
                newest = fetch_one_dict(cur)
                if newest is not None:
                    promoted_pet_id = int(newest["id"])
                    cur.execute(
                        "UPDATE public.v2_pets SET is_active = TRUE "
                        "WHERE id = %s AND owner_id = %s",
                        (promoted_pet_id, owner_id),
                    )

    return {
        "deleted": True,
        "deleted_pet_id": pet_id,
        "deleted_pet_name": pet_name,
        "promoted_active_pet_id": promoted_pet_id,
    }


# -----------------------------------------------------------------------------
# 5. Owner Facts (Memory Vault) CRUD
# -----------------------------------------------------------------------------
@app.get("/pets/{pet_id}/facts", tags=["Facts"])
def list_pet_facts(
    pet_id: int,
    category: Optional[Literal["Hobby", "Job", "Family", "Habit", "Goal", "Personal"]] = Query(default=None),
    q: Optional[str] = Query(default=None, description="Search fact detail text"),
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """List saved owner memory facts for a specific pet, with optional category and search filters."""
    with get_db() as conn:
        with conn.cursor() as cur:
            get_owned_pet_or_404(cur, pet_id, owner_id)

            conditions = ["pet_id = %s", "owner_id = %s"]
            params: list[Any] = [pet_id, owner_id]

            if category is not None:
                conditions.append("category = %s")
                params.append(category)

            if q and q.strip():
                conditions.append("detail ILIKE %s")
                params.append(f"%{q.strip()}%")

            cur.execute(
                f"SELECT * FROM public.v2_owner_facts "
                f"WHERE {' AND '.join(conditions)} "
                f"ORDER BY updated_at DESC, id DESC",
                tuple(params),
            )
            facts = fetch_all_dicts(cur)

    return {
        "pet_id": pet_id,
        "facts": facts,
        "count": len(facts),
    }


@app.post("/pets/{pet_id}/facts", status_code=status.HTTP_201_CREATED, tags=["Facts"])
def create_pet_fact(
    pet_id: int,
    payload: FactCreateRequest,
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Manually insert a memory fact linked to a verified owned pet."""
    with get_db() as conn:
        with conn.cursor() as cur:
            get_owned_pet_or_404(cur, pet_id, owner_id)

            cur.execute(
                """
                INSERT INTO public.v2_owner_facts (pet_id, owner_id, category, detail, source)
                VALUES (%s, %s, %s, %s, 'manual')
                RETURNING *
                """,
                (pet_id, owner_id, payload.category, payload.detail),
            )
            fact_row = fetch_one_dict(cur)

    return {"fact": fact_row}


@app.patch("/facts/{fact_id}", tags=["Facts"])
def update_fact(
    fact_id: int,
    payload: FactUpdateRequest,
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Update an existing owner memory fact after verifying ownership."""
    if payload.category is None and payload.detail is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide at least one of 'category' or 'detail' to update.",
        )

    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT * FROM public.v2_owner_facts WHERE id = %s AND owner_id = %s",
                (fact_id, owner_id),
            )
            existing = fetch_one_dict(cur)
            if existing is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Memory fact #{fact_id} was not found.",
                )

            new_category = payload.category if payload.category is not None else existing["category"]
            new_detail = payload.detail if payload.detail is not None else existing["detail"]

            cur.execute(
                """
                UPDATE public.v2_owner_facts
                SET category = %s, detail = %s, updated_at = now()
                WHERE id = %s AND owner_id = %s
                RETURNING *
                """,
                (new_category, new_detail, fact_id, owner_id),
            )
            updated = fetch_one_dict(cur)

    return {"fact": updated}


@app.delete("/facts/{fact_id}", tags=["Facts"])
def delete_fact(
    fact_id: int,
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Delete an owned memory fact."""
    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "DELETE FROM public.v2_owner_facts "
                "WHERE id = %s AND owner_id = %s "
                "RETURNING id, pet_id",
                (fact_id, owner_id),
            )
            deleted = fetch_one_dict(cur)
            if deleted is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Memory fact #{fact_id} was not found.",
                )

    return {
        "deleted": True,
        "deleted_fact_id": deleted["id"],
        "pet_id": deleted["pet_id"],
    }


# -----------------------------------------------------------------------------
# 6. Chat Messages & Grounded Wisdom Companion Chat (GMT+8 +25% Day/Night)
# -----------------------------------------------------------------------------
@app.get("/pets/{pet_id}/messages", tags=["Chat"])
def list_pet_messages(
    pet_id: int,
    limit: int = Query(default=50, ge=1, le=200),
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Return chronological chat history for a pet (latest `limit` messages)."""
    with get_db() as conn:
        with conn.cursor() as cur:
            get_owned_pet_or_404(cur, pet_id, owner_id)

            cur.execute(
                """
                SELECT * FROM (
                    SELECT * FROM public.v2_pet_messages
                    WHERE pet_id = %s AND owner_id = %s
                    ORDER BY created_at DESC, id DESC
                    LIMIT %s
                ) AS recent_msgs
                ORDER BY created_at ASC, id ASC
                """,
                (pet_id, owner_id, limit),
            )
            messages = fetch_all_dicts(cur)

    return {
        "pet_id": pet_id,
        "messages": messages,
        "count": len(messages),
    }


@app.delete("/pets/{pet_id}/messages", tags=["Chat"])
def clear_pet_messages(
    pet_id: int,
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Clear stored chat history for an owned pet."""
    with get_db() as conn:
        with conn.cursor() as cur:
            get_owned_pet_or_404(cur, pet_id, owner_id)

            cur.execute(
                "DELETE FROM public.v2_pet_messages WHERE pet_id = %s AND owner_id = %s",
                (pet_id, owner_id),
            )
            deleted_count = cur.rowcount

    return {
        "deleted": True,
        "pet_id": pet_id,
        "deleted_count": deleted_count,
    }


@app.post("/pets/{pet_id}/chat", tags=["Chat"])
def chat_with_pet(
    pet_id: int,
    payload: ChatRequest,
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Chat with a pet: animal sound normally, or rare Gemini Lucky Insight (+25% Day/Night affinity)."""
    with get_db() as conn:
        with conn.cursor() as cur:
            pet_row = get_owned_pet_or_404(cur, pet_id, owner_id)

            cur.execute(
                "SELECT * FROM public.v2_owner_facts "
                "WHERE pet_id = %s AND owner_id = %s "
                "ORDER BY updated_at DESC, id DESC",
                (pet_id, owner_id),
            )
            facts = fetch_all_dicts(cur)

            cur.execute(
                """
                SELECT * FROM (
                    SELECT * FROM public.v2_pet_messages
                    WHERE pet_id = %s AND owner_id = %s
                    ORDER BY created_at DESC, id DESC
                    LIMIT 6
                ) AS last_six
                ORDER BY created_at ASC, id ASC
                """,
                (pet_id, owner_id),
            )
            recent_messages = fetch_all_dicts(cur)

    enriched_pet_for_ai = enrich_pet_row(pet_row)
    ai_result = generate_pet_reply(
        pet=enriched_pet_for_ai,
        facts=facts,
        recent_messages=recent_messages,
        user_message=payload.message,
    )

    leveled_up = False
    with get_db() as conn:
        with conn.cursor() as cur:
            current_pet = get_owned_pet_or_404(cur, pet_id, owner_id)

            cur.execute(
                """
                INSERT INTO public.v2_pet_messages (
                    pet_id, owner_id, role, content, used_fallback, saved_fact_id
                )
                VALUES (%s, %s, 'user', %s, FALSE, NULL)
                RETURNING id
                """,
                (pet_id, owner_id, payload.message),
            )
            user_msg_row = fetch_one_dict(cur)
            assert user_msg_row is not None
            user_message_id = int(user_msg_row["id"])

            saved_fact: dict[str, Any] | None = None
            saved_fact_id: int | None = None
            extracted = ai_result.get("extracted_fact")
            if isinstance(extracted, dict) and extracted.get("detail"):
                fact_category = str(extracted["category"])
                fact_detail = str(extracted["detail"]).strip()[:240]
                if fact_detail:
                    cur.execute(
                        """
                        SELECT id FROM public.v2_owner_facts
                        WHERE pet_id = %s AND owner_id = %s
                          AND lower(trim(detail)) = lower(trim(%s))
                        LIMIT 1
                        """,
                        (pet_id, owner_id, fact_detail),
                    )
                    dup = fetch_one_dict(cur)
                    if dup is None:
                        cur.execute(
                            """
                            INSERT INTO public.v2_owner_facts (
                                pet_id, owner_id, category, detail, source
                            )
                            VALUES (%s, %s, %s, %s, 'chat_ai')
                            RETURNING *
                            """,
                            (pet_id, owner_id, fact_category, fact_detail),
                        )
                        saved_fact = fetch_one_dict(cur)
                        if saved_fact is not None:
                            saved_fact_id = int(saved_fact["id"])

            # Chat earns +2 bond points + light Curious/Charming trait XP.
            chat_bond_gain = 2
            new_affinity = min(100, int(current_pet["affinity"]) + chat_bond_gain)
            new_level, new_bond_xp, leveled_up = compute_level_progression(
                int(current_pet["fortune_level"]),
                int(current_pet.get("bond_xp") or 0),
                chat_bond_gain,
            )
            upd_chat_traits, upd_chat_xp, chat_trait_gains, chat_trait_ups = apply_trait_xp(
                current_pet.get("traits_json"),
                current_pet.get("trait_xp_json"),
                "chat",
                normalize_trait_name(current_pet.get("primary_trait")),
            )

            if "trait_xp_json" in current_pet:
                cur.execute(
                    """
                    UPDATE public.v2_pets
                    SET affinity = %s, fortune_level = %s, bond_xp = %s,
                        traits_json = %s::jsonb, trait_xp_json = %s::jsonb
                    WHERE id = %s AND owner_id = %s
                    RETURNING *
                    """,
                    (
                        new_affinity,
                        new_level,
                        new_bond_xp,
                        json.dumps(upd_chat_traits),
                        json.dumps(upd_chat_xp),
                        pet_id,
                        owner_id,
                    ),
                )
            else:
                cur.execute(
                    """
                    UPDATE public.v2_pets
                    SET affinity = %s, fortune_level = %s, bond_xp = %s,
                        traits_json = %s::jsonb
                    WHERE id = %s AND owner_id = %s
                    RETURNING *
                    """,
                    (
                        new_affinity,
                        new_level,
                        new_bond_xp,
                        json.dumps(upd_chat_traits),
                        pet_id,
                        owner_id,
                    ),
                )
            updated_pet = fetch_one_dict(cur)
            assert updated_pet is not None

            chat_note = f"Chatted with {updated_pet['name']} (+{chat_bond_gain} bond)"
            if ai_result["is_lucky_insight"]:
                chat_note += f" • Lucky Insight ({ai_result['insight_chance_label']})"
            if leveled_up:
                chat_note += f" ★ Reached LV.{new_level}!"
            if saved_fact is not None:
                chat_note += f" • Remembered [{saved_fact['category']}]"

            cur.execute(
                """
                INSERT INTO public.v2_care_logs (pet_id, owner_id, action, delta_affinity, note)
                VALUES (%s, %s, 'chat', %s, %s)
                """,
                (pet_id, owner_id, chat_bond_gain, chat_note),
            )

            cur.execute(
                """
                INSERT INTO public.v2_pet_messages (
                    pet_id, owner_id, role, content, used_fallback, saved_fact_id
                )
                VALUES (%s, %s, 'pet', %s, %s, %s)
                RETURNING id
                """,
                (
                    pet_id,
                    owner_id,
                    ai_result["reply"],
                    bool(ai_result["used_fallback"]),
                    saved_fact_id,
                ),
            )
            pet_msg_row = fetch_one_dict(cur)
            assert pet_msg_row is not None
            pet_message_id = int(pet_msg_row["id"])

    enriched_updated = enrich_pet_row(updated_pet)

    golden_fortune_insight: str | None = None
    if leveled_up:
        milestone = generate_golden_fortune_insight(enriched_updated, facts)
        golden_fortune_insight = milestone["insight"]
        try:
            with get_db() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO public.v2_pet_messages (
                            pet_id, owner_id, role, content, used_fallback, saved_fact_id
                        )
                        VALUES (%s, %s, 'pet', %s, %s, NULL)
                        """,
                        (
                            pet_id,
                            owner_id,
                            golden_fortune_insight,
                            bool(milestone["used_fallback"]),
                        ),
                    )
        except Exception as exc:
            logger.warning("Could not persist chat level-up Golden Fortune Insight: %s", exc)

    return {
        "reply": ai_result["reply"],
        "pet": enriched_updated,
        "saved_fact": saved_fact,
        "used_fallback": bool(ai_result["used_fallback"]),
        "is_lucky_insight": bool(ai_result["is_lucky_insight"]),
        "insight_chance_label": ai_result["insight_chance_label"],
        "insight_chance_percent": ai_result["insight_chance_percent"],
        "care_penalty_active": bool(ai_result["care_penalty_active"]),
        "wisdom_tier": ai_result["wisdom_tier"],
        "current_period": ai_result["current_period"],
        "day_night_bonus_active": bool(ai_result["day_night_bonus_active"]),
        "leveled_up": leveled_up,
        "golden_fortune_insight": golden_fortune_insight,
        "trait_gains": chat_trait_gains,
        "trait_level_ups": chat_trait_ups,
        "user_message_id": user_message_id,
        "pet_message_id": pet_message_id,
    }


# -----------------------------------------------------------------------------
# 7. Care Logs & Sanctuary Export
# -----------------------------------------------------------------------------
@app.get("/pets/{pet_id}/logs", tags=["Logs"])
def list_pet_logs(
    pet_id: int,
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Return the latest 30 care/activity log entries for an owned pet."""
    with get_db() as conn:
        with conn.cursor() as cur:
            get_owned_pet_or_404(cur, pet_id, owner_id)

            cur.execute(
                """
                SELECT * FROM public.v2_care_logs
                WHERE pet_id = %s AND owner_id = %s
                ORDER BY created_at DESC, id DESC
                LIMIT 30
                """,
                (pet_id, owner_id),
            )
            logs = fetch_all_dicts(cur)

    return {
        "pet_id": pet_id,
        "logs": logs,
        "count": len(logs),
    }


@app.get("/export/sanctuary", tags=["Export"])
def export_sanctuary(
    owner_id: str = Depends(get_current_user_id),
) -> Response:
    """Return a downloadable JSON snapshot of all owner profile, pets, facts, and counts."""
    with get_db() as conn:
        with conn.cursor() as cur:
            profile = ensure_profile(cur, owner_id)

            cur.execute(
                "SELECT * FROM public.v2_pets WHERE owner_id = %s ORDER BY combo_id ASC",
                (owner_id,),
            )
            pet_rows = fetch_all_dicts(cur)

            cur.execute(
                """
                SELECT * FROM public.v2_owner_facts
                WHERE owner_id = %s
                ORDER BY pet_id ASC, created_at ASC, id ASC
                """,
                (owner_id,),
            )
            fact_rows = fetch_all_dicts(cur)

            cur.execute(
                """
                SELECT pet_id, COUNT(*) AS cnt
                FROM public.v2_pet_messages
                WHERE owner_id = %s
                GROUP BY pet_id
                """,
                (owner_id,),
            )
            msg_counts = {int(r["pet_id"]): int(r["cnt"]) for r in fetch_all_dicts(cur)}

            cur.execute(
                """
                SELECT pet_id, COUNT(*) AS cnt
                FROM public.v2_care_logs
                WHERE owner_id = %s
                GROUP BY pet_id
                """,
                (owner_id,),
            )
            log_counts = {int(r["pet_id"]): int(r["cnt"]) for r in fetch_all_dicts(cur)}

    facts_by_pet: dict[int, list[dict[str, Any]]] = {}
    for fact in fact_rows:
        pid = int(fact["pet_id"])
        facts_by_pet.setdefault(pid, []).append(fact)

    species_counts: dict[str, int] = {}
    exported_pets: list[dict[str, Any]] = []
    for row in pet_rows:
        pid = int(row["id"])
        enriched = enrich_pet_row(row)
        pet_facts = facts_by_pet.get(pid, [])
        enriched["fact_count"] = len(pet_facts)
        enriched["message_count"] = msg_counts.get(pid, 0)
        enriched["care_log_count"] = log_counts.get(pid, 0)
        enriched["facts"] = pet_facts
        exported_pets.append(enriched)

        sp = str(row["species"])
        species_counts[sp] = species_counts.get(sp, 0) + 1

    snapshot = {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "app": "Tama-Neko: Lucky Tails Sanctuary (v2.2)",
        "owner_id": owner_id,
        "profile": profile,
        "summary": {
            "pet_count": len(exported_pets),
            "lucky_coins": int(profile.get("lucky_coins") or 0),
            "checkin_streak": int(profile.get("checkin_streak") or 0),
            "catalog_total": TOTAL_COMBINATIONS,
            "max_level": MAX_PET_LEVEL,
            "collection_percent": round((len(exported_pets) / TOTAL_COMBINATIONS) * 100, 2),
            "total_facts": len(fact_rows),
            "total_messages": sum(msg_counts.values()),
            "total_care_logs": sum(log_counts.values()),
            "breakdown_by_species": species_counts,
        },
        "pets": exported_pets,
        "facts": fact_rows,
    }

    body = json.dumps(snapshot, indent=2, default=_json_default)
    return Response(
        content=body,
        media_type="application/json",
        headers={
            "Content-Disposition": 'attachment; filename="lucky-tails-sanctuary-export.json"'
        },
    )
