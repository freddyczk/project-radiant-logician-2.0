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
    ADOPTION_COOLDOWN_DAYS,
    BONUS_DROP_BATCH_SIZE,
    DEFAULT_COLLAR_COLOR,
    DEFAULT_LOVE_SCORE,
    DEFAULT_REGION_ID,
    FORTUNE_WORLD_COUNTRIES,
    GIFT_EXPIRY_HOURS,
    MAX_LOVE_SCORE,
    MAX_OWNED_PETS,
    MAX_PET_LEVEL,
    MAX_TRAIT_LEVEL,
    MIN_WISHING_BOWL_COINS,
    SPECIES_CATALOG,
    STOCK_ALERT_RATIO,
    TOTAL_COMBINATIONS,
    TRAIT_XP_PER_LEVEL,
    VALID_PLAZA_IDS,
    apply_trait_xp,
    build_trait_progress,
    compute_care_love_gain,
    compute_checkin_love_gain,
    compute_effective_love_score,
    compute_love_xp_multiplier,
    compute_pet_age_info,
    compute_pet_friend_match,
    compute_release_gratis_coins,
    compute_travel_quote,
    get_catalog_summary,
    get_native_region_for_serial,
    get_plaza_info,
    get_region_quota,
    get_region_serials,
    get_species_info,
    list_all_combinations,
    normalize_trait_name,
    normalize_traits_levels,
    normalize_traits_xp,
    resolve_by_combo_id,
    resolve_by_serial,
    roll_wishing_bowl_adoption,
    roll_wishing_bowl_adoption_in_region,
    sanitize_avatar_config,
    sanitize_networking_profile,
    sanitize_region_id,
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
    check_v2_2_phase4_schema,
    check_v2_2_schema,
    check_v2_3_schema,
    fetch_all_dicts,
    fetch_one_dict,
    get_db,
    ping_db,
)
from backend.safety import (
    AUTO_HIDE_REPORT_THRESHOLD,
    DAILY_BOARD_POST_LIMIT,
    check_regex_shield,
    run_two_layer_safety_gate,
)
from backend.schemas import (
    AuthRequest,
    BoardBlessingCreateRequest,
    BoardPostCreateRequest,
    BoardReportCreateRequest,
    ChatRequest,
    CompanionGiftCreateRequest,
    FactCreateRequest,
    FactUpdateRequest,
    ForgotPasswordRequest,
    PetCreateRequest,
    PetFriendMatchRequest,
    PetUpdateRequest,
    PlazaMessageCreateRequest,
    ProfileUpdateRequest,
    SetHomeRegionRequest,
    SignupRequest,
    UpdatePasswordRequest,
    WorldTravelRequest,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("tama_neko_v2")

app = FastAPI(
    title="Tama-Neko 2: Kounkaie API",
    version="2.3.1",
    description=(
        "Tama-Neko 2: Kounkaie — 8,888 unique 1-of-1 companions across 13 Landmark Sanctuaries, "
        "Love Meter (0-8 hearts), 24-hour rolling travel economy, companion gifting, and Fortune World."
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
            "detail": "Kounkaie is taking a quick breather. Try again in a moment."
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
            "detail": "Something went sideways for a moment. Please try again shortly."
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
        content={"detail": "Service is briefly unavailable. Please try again in a moment."},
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


def _resolve_gifts_table(cur: psycopg.Cursor[Any]) -> str | None:
    """Return 'public.companion_gifts' (v2.3.1) or legacy 'public.v2_companion_gifts' if present."""
    cur.execute(
        """
        SELECT
            to_regclass('public.companion_gifts') IS NOT NULL AS has_new,
            to_regclass('public.v2_companion_gifts') IS NOT NULL AS has_old
        """
    )
    row = fetch_one_dict(cur) or {}
    if row.get("has_new"):
        return "public.companion_gifts"
    if row.get("has_old"):
        return "public.v2_companion_gifts"
    return None


def _expire_stale_gifts(cur: psycopg.Cursor[Any]) -> int:
    """Auto-expire any pending gifts past their 48-hour expiry window so companions return to sender."""
    table = _resolve_gifts_table(cur)
    if table != "public.companion_gifts":
        return 0
    cur.execute(
        """
        UPDATE public.companion_gifts
        SET status = 'expired', resolved_at = now()
        WHERE status = 'pending' AND expires_at <= now()
        """
    )
    return cur.rowcount


def _get_pending_gift_pet_ids(cur: psycopg.Cursor[Any], owner_id: str) -> set[int]:
    """Return the set of pet IDs owned by `owner_id` currently locked in an active pending gift."""
    table = _resolve_gifts_table(cur)
    if not table:
        return set()
    _expire_stale_gifts(cur)
    cur.execute(
        f"""
        SELECT pet_id
        FROM {table}
        WHERE sender_id = %s AND status = 'pending'
        """,
        (owner_id,),
    )
    return {int(row["pet_id"]) for row in fetch_all_dicts(cur)}


def _has_v2_3_pet_columns(cur: psycopg.Cursor[Any]) -> bool:
    """Check whether `v2_pets` has the `catalog_serial` and `native_region` columns."""
    cur.execute(
        """
        SELECT COUNT(*) AS cnt
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'v2_pets'
          AND column_name IN ('catalog_serial', 'native_region')
        """
    )
    row = fetch_one_dict(cur)
    return bool(row and int(row.get("cnt") or 0) == 2)


def _has_v2_3_1_love_columns(cur: psycopg.Cursor[Any]) -> bool:
    """Check whether `v2_pets` has `is_main_pet`, `love_score`, and `last_interaction_at`."""
    cur.execute(
        """
        SELECT COUNT(*) AS cnt
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'v2_pets'
          AND column_name IN ('is_main_pet', 'love_score', 'last_interaction_at')
        """
    )
    row = fetch_one_dict(cur)
    return bool(row and int(row.get("cnt") or 0) == 3)


def _has_v2_3_profile_columns(cur: psycopg.Cursor[Any]) -> bool:
    """Check whether `v2_profiles` has home_region/current_region columns."""
    cur.execute(
        """
        SELECT COUNT(*) AS cnt
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'v2_profiles'
          AND column_name IN ('home_region', 'current_region', 'home_region_locked')
        """
    )
    row = fetch_one_dict(cur)
    return bool(row and int(row.get("cnt") or 0) == 3)


def _has_v2_3_1_profile_columns(cur: psycopg.Cursor[Any]) -> bool:
    """Check whether `v2_profiles` has `last_adoption_at`, `home_return_count`, `home_return_window_start`."""
    cur.execute(
        """
        SELECT COUNT(*) AS cnt
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'v2_profiles'
          AND column_name IN ('last_adoption_at', 'home_return_count', 'home_return_window_start')
        """
    )
    row = fetch_one_dict(cur)
    return bool(row and int(row.get("cnt") or 0) == 3)


def _format_cooldown_duration(seconds: int) -> str:
    """Format remaining seconds cleanly into days/hours/minutes (e.g., '5d 12h')."""
    secs = max(0, int(seconds))
    days, rem = divmod(secs, 86400)
    hours, rem = divmod(rem, 3600)
    mins = max(1, int(math.ceil(rem / 60.0))) if days == 0 and hours == 0 else rem // 60
    if days > 0:
        return f"{days}d {hours}h"
    if hours > 0:
        return f"{hours}h {mins}m"
    return f"{mins}m"


def _ensure_owner_has_main_pet(cur: psycopg.Cursor[Any], owner_id: str) -> int | None:
    """Ensure `owner_id` has a Main Pet; auto-promotes highest-Love companion if missing."""
    if not _has_v2_3_1_love_columns(cur):
        return None
    cur.execute(
        "SELECT id FROM public.v2_pets WHERE owner_id = %s AND is_main_pet = TRUE LIMIT 1",
        (owner_id,),
    )
    existing = fetch_one_dict(cur)
    if existing is not None:
        return int(existing["id"])

    cur.execute(
        """
        SELECT id, love_score, last_interaction_at, adopted_at, created_at
        FROM public.v2_pets
        WHERE owner_id = %s
        """,
        (owner_id,),
    )
    candidates = fetch_all_dicts(cur)
    if not candidates:
        return None

    utc_now = datetime.now(timezone.utc)
    best = max(
        candidates,
        key=lambda r: (
            compute_effective_love_score(r.get("love_score"), r.get("last_interaction_at"), utc_now),
            -int(r["id"]),
        ),
    )
    best_id = int(best["id"])
    cur.execute(
        "UPDATE public.v2_pets SET is_main_pet = TRUE WHERE id = %s AND owner_id = %s",
        (best_id, owner_id),
    )
    return best_id


def _check_and_log_region_stock_alert(
    cur: psycopg.Cursor[Any],
    region_id: str,
    remaining_count: int,
    total_pool: int,
) -> None:
    """Log an open developer alert in `public.region_stock_alerts` when a landmark drops below 10% or hits 0."""
    cur.execute("SELECT to_regclass('public.region_stock_alerts') IS NOT NULL AS exists")
    if not bool((fetch_one_dict(cur) or {}).get("exists")):
        return

    threshold_type: str | None = None
    if remaining_count <= 0:
        threshold_type = "sold_out"
    elif remaining_count < math.ceil(total_pool * STOCK_ALERT_RATIO):
        threshold_type = "low_10pct"

    if threshold_type is None:
        return

    plaza = get_plaza_info(region_id)
    cur.execute(
        """
        SELECT id FROM public.region_stock_alerts
        WHERE region_id = %s AND threshold_type = %s AND status = 'open'
        LIMIT 1
        """,
        (plaza["id"], threshold_type),
    )
    if cur.fetchone() is not None:
        cur.execute(
            """
            UPDATE public.region_stock_alerts
            SET remaining_count = %s
            WHERE region_id = %s AND threshold_type = %s AND status = 'open'
            """,
            (max(0, int(remaining_count)), plaza["id"], threshold_type),
        )
        return

    cur.execute(
        """
        INSERT INTO public.region_stock_alerts (
            region_id, sanctuary_name, remaining_count, threshold_type, status
        )
        VALUES (%s, %s, %s, %s, 'open')
        """,
        (plaza["id"], plaza["sanctuary_name"], max(0, int(remaining_count)), threshold_type),
    )


def evaluate_adoption_eligibility(
    cur: psycopg.Cursor[Any],
    owner_id: str,
    profile_row: dict[str, Any] | None = None,
    now_utc: datetime | None = None,
) -> dict[str, Any]:
    """Check 8-pet cap, 8-day cooldown & Main Pet Love Gate (>= N hearts for 2nd..8th pet).

    Note: 1st companion has NO cooldown and NO Love gate. Never revokes existing pets if Love drops later.
    """
    utc_now = now_utc or datetime.now(timezone.utc)
    cur.execute(
        "SELECT * FROM public.v2_pets WHERE owner_id = %s ORDER BY created_at ASC, id ASC",
        (owner_id,),
    )
    owned_pets = fetch_all_dicts(cur)
    owned_count = len(owned_pets)
    next_slot = owned_count + 1

    # Locate Main Pet (prefer is_main_pet=True, else oldest owned pet)
    main_pet = next((p for p in owned_pets if bool(p.get("is_main_pet"))), None)
    if main_pet is None and owned_pets:
        main_pet = owned_pets[0]

    main_pet_love = (
        compute_effective_love_score(
            main_pet.get("love_score"),
            main_pet.get("last_interaction_at") or main_pet.get("updated_at"),
            utc_now,
        )
        if main_pet is not None
        else 0.0
    )

    result: dict[str, Any] = {
        "owned_count": owned_count,
        "max_pets": MAX_OWNED_PETS,
        "next_slot": min(MAX_OWNED_PETS, next_slot),
        "at_cap": owned_count >= MAX_OWNED_PETS,
        "cooldown_days": ADOPTION_COOLDOWN_DAYS,
        "cooldown_remaining_seconds": 0,
        "cooldown_remaining_label": "",
        "cooldown_ready": True,
        "required_love_hearts": 0 if owned_count == 0 else min(MAX_OWNED_PETS, next_slot),
        "main_pet_id": int(main_pet["id"]) if main_pet else None,
        "main_pet_name": str(main_pet["name"]) if main_pet else None,
        "main_pet_love": main_pet_love,
        "love_ready": True,
        "can_adopt": True,
        "blocking_reasons": [],
    }

    if owned_count >= MAX_OWNED_PETS:
        result["can_adopt"] = False
        result["blocking_reasons"].append(
            f"Your sanctuary is full ({owned_count}/{MAX_OWNED_PETS} companions). "
            f"Entrust a companion to their local Sanctuary before welcoming a new friend."
        )
        return result

    # First companion: open immediately with zero cooldown or Love gate!
    if owned_count == 0:
        return result

    # 2nd through 8th companion: check BOTH 8-day cooldown AND Main Pet Love >= N
    last_adopt_raw = (profile_row or {}).get("last_adoption_at")
    if last_adopt_raw is None and owned_pets:
        dated = [
            _as_utc(p.get("adopted_at") or p.get("created_at"))
            for p in owned_pets
            if (p.get("adopted_at") or p.get("created_at")) is not None
        ]
        dated_clean = [d for d in dated if d is not None]
        if dated_clean:
            last_adopt_raw = max(dated_clean)

    last_adopt_dt = _as_utc(last_adopt_raw) if isinstance(last_adopt_raw, datetime) else None
    if last_adopt_dt is not None:
        unlock_at = last_adopt_dt + timedelta(days=ADOPTION_COOLDOWN_DAYS)
        if unlock_at > utc_now:
            rem_sec = max(1, int(math.ceil((unlock_at - utc_now).total_seconds())))
            rem_label = _format_cooldown_duration(rem_sec)
            result["cooldown_ready"] = False
            result["cooldown_remaining_seconds"] = rem_sec
            result["cooldown_remaining_label"] = rem_label
            result["blocking_reasons"].append(
                f"8-day adoption cooldown active ({rem_label} remaining before welcoming companion #{next_slot})."
            )

    required_hearts = next_slot
    if main_pet_love < float(required_hearts):
        result["love_ready"] = False
        mp_name = result["main_pet_name"] or "your Main Pet"
        result["blocking_reasons"].append(
            f"Main Pet ({mp_name}) needs at least {required_hearts} ❤️ Love Hearts to welcome companion #{next_slot} "
            f"(currently {main_pet_love:.1f} / 8.0 ❤️)."
        )

    result["can_adopt"] = result["cooldown_ready"] and result["love_ready"]
    return result


def _compute_region_pool_stats(
    cur: psycopg.Cursor[Any],
    current_region: str,
    home_region: Optional[str] = None,
    *,
    home_return_count: int = 0,
    home_return_window_start: datetime | str | None = None,
) -> list[dict[str, Any]]:
    """Return live 8,888 pool counts, per-species availability & 24h rolling travel fares for all 13 landmarks."""
    owned_by_region: dict[str, int] = {rid: 0 for rid in VALID_PLAZA_IDS}
    owned_by_region_species: dict[tuple[str, str], int] = {}

    if _has_v2_3_pet_columns(cur):
        cur.execute(
            """
            SELECT native_region, species, COUNT(*) AS cnt
            FROM public.v2_pets
            GROUP BY native_region, species
            """
        )
        for row in fetch_all_dicts(cur):
            reg = sanitize_region_id(row.get("native_region"), default="")
            sp = str(row.get("species") or "").strip().lower()
            cnt = int(row.get("cnt") or 0)
            if reg in owned_by_region:
                owned_by_region[reg] += cnt
                owned_by_region_species[(reg, sp)] = owned_by_region_species.get((reg, sp), 0) + cnt
    else:
        cur.execute("SELECT combo_id, species FROM public.v2_pets")
        for row in fetch_all_dicts(cur):
            cid = max(1, int(row.get("combo_id") or 1))
            reg = get_native_region_for_serial(cid)
            sp = str(row.get("species") or "").strip().lower()
            owned_by_region[reg] = owned_by_region.get(reg, 0) + 1
            owned_by_region_species[(reg, sp)] = owned_by_region_species.get((reg, sp), 0) + 1

    # Add any future +88 Bonus Drops registered per landmark
    bonus_by_region: dict[str, int] = {}
    cur.execute("SELECT to_regclass('public.v2_region_bonus_drops') IS NOT NULL AS exists")
    if bool((fetch_one_dict(cur) or {}).get("exists")):
        cur.execute(
            "SELECT region_id, COALESCE(SUM(bonus_count), 0) AS total_bonus "
            "FROM public.v2_region_bonus_drops GROUP BY region_id"
        )
        for row in fetch_all_dicts(cur):
            bonus_by_region[str(row["region_id"])] = int(row["total_bonus"] or 0)

    regions_out: list[dict[str, Any]] = []
    for entry in FORTUNE_WORLD_COUNTRIES:
        rid = entry["id"]
        total_pool = get_region_quota(rid) + bonus_by_region.get(rid, 0)
        owned_cnt = min(total_pool, owned_by_region.get(rid, 0))
        available_cnt = max(0, total_pool - owned_cnt)

        species_avail: dict[str, dict[str, int]] = {}
        for sp in SPECIES_CATALOG:
            sp_id = sp["id"]
            sp_total = len(get_region_serials(rid, sp_id))
            sp_owned = min(sp_total, owned_by_region_species.get((rid, sp_id), 0))
            species_avail[sp_id] = {
                "total": sp_total,
                "owned": sp_owned,
                "available": max(0, sp_total - sp_owned),
            }

        quote = compute_travel_quote(
            current_region,
            rid,
            home_region,
            home_return_count=home_return_count,
            home_return_window_start=home_return_window_start,
        )
        regions_out.append(
            {
                **entry,
                "total_companions": total_pool,
                "owned_count": owned_cnt,
                "available_count": available_cnt,
                "sold_out": available_cnt == 0,
                "low_stock": available_cnt < math.ceil(total_pool * STOCK_ALERT_RATIO),
                "available_by_species": species_avail,
                "travel_quote": quote,
                "is_current_region": rid == current_region,
                "is_home_region": bool(home_region and rid == home_region),
            }
        )
    return regions_out


def enrich_pet_row(
    pet: dict[str, Any],
    *,
    pending_gift_pet_ids: set[int] | None = None,
) -> dict[str, Any]:
    """Attach 1-of-1 serial/landmark Sanctuary metadata, Love Meter, natural aging, 8 traits, and odds."""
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

    # Love Meter (0.0..8.0 hearts) + XP multiplier (+5% per whole heart) + Main Pet flag
    effective_love = compute_effective_love_score(
        enriched.get("love_score"),
        enriched.get("last_interaction_at") or enriched.get("updated_at"),
    )
    whole_hearts = max(0, min(int(MAX_LOVE_SCORE), int(math.floor(effective_love))))
    love_mult = compute_love_xp_multiplier(effective_love)
    enriched["love_score"] = effective_love
    enriched["love_hearts"] = whole_hearts
    enriched["max_love_score"] = MAX_LOVE_SCORE
    enriched["love_xp_multiplier"] = love_mult
    enriched["love_xp_bonus_pct"] = int(round((love_mult - 1.0) * 100))
    enriched["is_main_pet"] = bool(enriched.get("is_main_pet", False))

    raw_serial = int(enriched.get("catalog_serial") or enriched.get("combo_id") or 1)
    catalog_serial = max(1, raw_serial)
    native_region = get_native_region_for_serial(catalog_serial)
    native_region_info = get_plaza_info(native_region)
    enriched["catalog_serial"] = catalog_serial
    enriched["combo_id"] = catalog_serial
    enriched["native_region"] = native_region
    enriched["native_region_info"] = {
        "id": native_region_info["id"],
        "name": native_region_info["name"],
        "landmark": native_region_info["landmark"],
        "sanctuary_name": native_region_info["sanctuary_name"],
        "icon": native_region_info["icon"],
        "flag": native_region_info["icon"],
    }
    enriched["release_gratis_coins"] = compute_release_gratis_coins(level, affinity)
    pet_id_val = enriched.get("id")
    enriched["has_pending_gift"] = bool(
        pending_gift_pet_ids is not None and pet_id_val is not None and int(pet_id_val) in pending_gift_pet_ids
    )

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
        try:
            sp_meta = get_species_info(species_key)
        except ValueError:
            sp_meta = get_species_info("cat")
        enriched["species_info"] = {
            "id": sp_meta["id"],
            "name": sp_meta["name"],
            "active_period": sp_meta.get("active_period", "day"),
            "region": sp_meta.get("region", "Marina Bay"),
            "origin": sp_meta.get("origin", ""),
            "lucky_story": sp_meta.get("lucky_story", ""),
            "modern_meaning": sp_meta.get("modern_meaning", ""),
        }
        enriched["labels"] = {
            "species": sp_meta["name"],
            "tier": "1-of-1",
            "trait_primary": str(enriched.get("trait_primary", "ivory_cream")),
            "trait_secondary": str(enriched.get("trait_secondary", "solid")),
            "trait_tertiary": str(enriched.get("trait_tertiary", "gold_bell")),
            "collar_color": collar,
            "native_region": f"{native_region_info['icon']} {native_region_info['name']} ({native_region_info['sanctuary_name']})",
            "summary": f"{sp_meta['name']} (Classic Companion)",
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
    consent_version: str = "v2.2-global",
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
    raw_home = profile.get("home_region")
    home_region = sanitize_region_id(raw_home, default="") if raw_home else None
    current_region = sanitize_region_id(
        profile.get("current_region"),
        default=(home_region or DEFAULT_REGION_ID),
    )
    home_locked = bool(profile.get("home_region_locked")) if "home_region_locked" in profile else bool(home_region)
    sanitized_profile["home_region"] = home_region
    sanitized_profile["current_region"] = current_region
    sanitized_profile["home_region_locked"] = home_locked
    sanitized_profile["current_region_info"] = get_plaza_info(current_region)
    sanitized_profile["home_region_info"] = get_plaza_info(home_region) if home_region else None
    sanitized_profile["home_return_count"] = int(profile.get("home_return_count") or 0)
    sanitized_profile["home_return_window_start"] = profile.get("home_return_window_start")
    sanitized_profile["last_adoption_at"] = profile.get("last_adoption_at")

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
        "app": "Tama-Neko 2: Kounkaie",
        "version": "2.3.1",
        "db_connected": db_ok,
        "schema_v2_1_ready": check_v2_1_schema() if db_ok else False,
        "schema_v2_2_ready": check_v2_2_schema() if db_ok else False,
        "schema_v2_2_phase2_ready": check_v2_2_phase2_schema() if db_ok else False,
        "schema_v2_2_phase4_ready": check_v2_2_phase4_schema() if db_ok else False,
        "schema_v2_3_ready": check_v2_3_schema() if db_ok else False,
        "schema_v2_3_1_ready": check_v2_3_schema() if db_ok else False,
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
        description="Look up a single 1-of-1 catalog_serial (1..8888)",
    ),
) -> dict[str, Any]:
    """Return the full 8,888 unique 1-of-1 companion catalog, 13 regions, stories, and names."""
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
    """Register a user after verifying Terms & Privacy acceptance and storing permanent Home Origin."""
    if not payload.consent_accepted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please accept our Terms of Service & Privacy Policy to create an account.",
        )

    chosen_home: Optional[str] = None
    if payload.home_region:
        try:
            chosen_home = get_plaza_info(payload.home_region)["id"]
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    result = signup_user(payload.email, payload.password)
    user_id = result.get("user_id")
    if user_id:
        default_name = (payload.display_name or payload.email.split("@")[0]).strip()[:40]
        try:
            with get_db() as conn:
                with conn.cursor() as cur:
                    if _has_v2_3_profile_columns(cur):
                        start_region = chosen_home or DEFAULT_REGION_ID
                        is_locked = chosen_home is not None
                        cur.execute(
                            """
                            INSERT INTO public.v2_profiles (
                                user_id, display_name, lucky_coins,
                                home_region, current_region, home_region_locked,
                                consent_accepted_at, consent_version
                            )
                            VALUES (%s, %s, %s, %s, %s, %s, now(), %s)
                            ON CONFLICT (user_id) DO UPDATE
                            SET home_region = COALESCE(public.v2_profiles.home_region, EXCLUDED.home_region),
                                current_region = COALESCE(public.v2_profiles.current_region, EXCLUDED.current_region),
                                home_region_locked = (public.v2_profiles.home_region_locked OR EXCLUDED.home_region_locked),
                                consent_accepted_at = COALESCE(public.v2_profiles.consent_accepted_at, now()),
                                consent_version = EXCLUDED.consent_version
                            """,
                            (
                                user_id,
                                default_name,
                                STARTER_LUCKY_COINS,
                                chosen_home,
                                start_region,
                                is_locked,
                                payload.consent_version,
                            ),
                        )
                    else:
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
            logger.warning("Could not record v2_profiles consent/origin on signup for %s: %s", user_id, exc)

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
    """Fetch player profile with Golden Coins, Landmark Origin, and live adoption eligibility."""
    with get_db() as conn:
        with conn.cursor() as cur:
            profile = ensure_profile(cur, owner_id)
            eligibility = evaluate_adoption_eligibility(cur, owner_id, profile)
    return {
        **_format_profile_response(profile),
        "adoption_eligibility": eligibility,
    }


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


@app.post("/profile/home-region", tags=["Profile"])
def set_profile_home_region(
    payload: SetHomeRegionRequest,
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Allow existing players without a locked Home Origin to choose their permanent home once."""
    try:
        chosen = get_plaza_info(payload.home_region)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    with get_db() as conn:
        with conn.cursor() as cur:
            if not _has_v2_3_profile_columns(cur):
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail="Home origin settings will be ready once the latest world update is applied.",
                )
            ensure_profile(cur, owner_id)
            cur.execute(
                "SELECT * FROM public.v2_profiles WHERE user_id = %s FOR UPDATE",
                (owner_id,),
            )
            current = fetch_one_dict(cur)
            assert current is not None

            if bool(current.get("home_region_locked")) and current.get("home_region"):
                existing_info = get_plaza_info(str(current["home_region"]))
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        f"Your Home Origin is already set to {existing_info['icon']} "
                        f"{existing_info['name']} ({existing_info['sanctuary_name']})."
                    ),
                )

            cur.execute(
                """
                UPDATE public.v2_profiles
                SET home_region = %s,
                    current_region = %s,
                    home_region_locked = TRUE
                WHERE user_id = %s
                RETURNING *
                """,
                (chosen["id"], chosen["id"], owner_id),
            )
            updated_profile = fetch_one_dict(cur)
            assert updated_profile is not None

    return {
        **_format_profile_response(updated_profile),
        "message": f"Home Origin set to {chosen['icon']} {chosen['name']} ({chosen['sanctuary_name']})!",
    }


@app.post("/profile/checkin", tags=["Profile"])
def daily_checkin(
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Claim +8 Golden Coins once per GMT+8 day (+18 on 7-day streak) & give owned pets a daily Love boost."""
    today = today_gmt8()
    yesterday = today - timedelta(days=1)
    utc_now = datetime.now(timezone.utc)
    love_boosted_count = 0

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

            # Weighted daily-login Love Heart spark for all owned companions
            if _has_v2_3_1_love_columns(cur):
                cur.execute(
                    "SELECT id, is_main_pet, love_score, last_interaction_at FROM public.v2_pets WHERE owner_id = %s",
                    (owner_id,),
                )
                for p_row in fetch_all_dicts(cur):
                    eff_love = compute_effective_love_score(
                        p_row.get("love_score"),
                        p_row.get("last_interaction_at"),
                        utc_now,
                    )
                    gain = compute_checkin_love_gain(is_main_pet=bool(p_row.get("is_main_pet")))
                    next_love = round(min(MAX_LOVE_SCORE, eff_love + gain), 2)
                    cur.execute(
                        """
                        UPDATE public.v2_pets
                        SET love_score = %s, last_interaction_at = %s
                        WHERE id = %s AND owner_id = %s
                        """,
                        (next_love, utc_now, int(p_row["id"]), owner_id),
                    )
                    love_boosted_count += 1

    love_note = " Your companions felt the daily love ❤️!" if love_boosted_count > 0 else ""
    msg = (
        f"7-Day Streak Bonus! Claimed +{total_reward} Golden Coins (+{DAILY_CHECKIN_COINS} daily + {streak_bonus} bonus)!{love_note}"
        if streak_bonus > 0
        else f"Daily Check-In complete! Claimed +{total_reward} Golden Coins (Day {new_streak} streak).{love_note}"
    )
    return {
        **_format_profile_response(updated_profile),
        "coins_earned": total_reward,
        "base_coins": DAILY_CHECKIN_COINS,
        "streak_bonus": streak_bonus,
        "checkin_streak": new_streak,
        "love_boosted_count": love_boosted_count,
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
                deleted_posts += cur.rowcount

            # 1b. Delete Phase 4 Fortune World & v2.3.1 Gifting social data if tables exist
            for table_name, where_expr, param_count in (
                ("companion_gifts", "sender_id = %s OR recipient_id = %s", 2),
                ("v2_companion_gifts", "sender_id = %s OR recipient_id = %s", 2),
                ("v2_board_blessings", "sender_id = %s", 1),
                ("v2_board_reports", "reporter_id = %s", 1),
                ("v2_board_posts", "user_id = %s", 1),
                ("v2_plaza_messages", "user_id = %s", 1),
                ("v2_pet_friendships", "user_a = %s OR user_b = %s", 2),
            ):
                cur.execute(
                    "SELECT to_regclass(%s) IS NOT NULL AS exists",
                    (f"public.{table_name}",),
                )
                if bool((fetch_one_dict(cur) or {}).get("exists")):
                    cur.execute(
                        f"DELETE FROM public.{table_name} WHERE {where_expr}",
                        tuple(owner_id for _ in range(param_count)),
                    )
                    if table_name == "v2_board_posts":
                        deleted_posts += cur.rowcount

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
        "message": "Your account and save data have been permanently deleted.",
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

            profile_row = ensure_profile(cur, owner_id)
            eligibility = evaluate_adoption_eligibility(cur, owner_id, profile_row)
            pending_gift_ids = _get_pending_gift_pet_ids(cur, owner_id)

    pets = [enrich_pet_row(row, pending_gift_pet_ids=pending_gift_ids) for row in rows]
    return {
        "pets": pets,
        "count": len(pets),
        "max_pets": MAX_OWNED_PETS,
        "collected_unique_combos": total_owned,
        "catalog_total": TOTAL_COMBINATIONS,
        "max_level": MAX_PET_LEVEL,
        "adoption_eligibility": eligibility,
        "gmt8_period": get_gmt8_day_night_period(),
    }


@app.post("/pets", status_code=status.HTTP_201_CREATED, tags=["Pets"])
def create_pet(
    payload: PetCreateRequest,
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Adopt a 1-of-1 companion from your current Landmark's Adoption Sanctuary via the Wishing Bowl.

    Enforces strictly on the server:
    - 8-pet maximum sanctuary cap (pending outgoing gifts still occupy a slot).
    - 8-day adoption cooldown & Main Pet Love Meter >= N hearts for 2nd..8th companion.
    - Location-locked adoption strictly from unowned serials at your current Landmark Sanctuary.
    - Global PostgreSQL UNIQUE ownership on `catalog_serial` + developer stock alerts (<10% / 0).
    """
    offering = int(payload.coin_offering)
    if offering < MIN_WISHING_BOWL_COINS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Wishing Bowl requires a minimum offering of {MIN_WISHING_BOWL_COINS} Golden Coins.",
        )

    try:
        validate_and_resolve_appearance(
            species=payload.species,
            trait_primary=payload.trait_primary,
            trait_secondary=payload.trait_secondary,
            trait_tertiary=payload.trait_tertiary,
            collar_color=payload.collar_color,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    initial_affinity = 50
    initial_level = 1

    with get_db() as conn:
        with conn.cursor() as cur:
            ensure_profile(cur, owner_id)
            cur.execute(
                "SELECT * FROM public.v2_profiles WHERE user_id = %s FOR UPDATE",
                (owner_id,),
            )
            profile_row = fetch_one_dict(cur)
            assert profile_row is not None

            # Enforce 8-pet cap, 8-day cooldown & Main Pet Love Gate
            eligibility = evaluate_adoption_eligibility(cur, owner_id, profile_row)
            if not eligibility["can_adopt"]:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail=" ".join(eligibility["blocking_reasons"]),
                )
            is_first_companion = eligibility["owned_count"] == 0

            current_region = sanitize_region_id(
                profile_row.get("current_region") or profile_row.get("home_region"),
                default=DEFAULT_REGION_ID,
            )
            current_region_info = get_plaza_info(current_region)

            if payload.target_region:
                try:
                    target_info = get_plaza_info(payload.target_region)
                except ValueError as exc:
                    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
                if target_info["id"] != current_region:
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail=(
                            f"Travel to {target_info['name']} ({target_info['sanctuary_name']}) "
                            f"to meet this companion!"
                        ),
                    )

            if payload.desired_serial is not None:
                native_for_serial = get_native_region_for_serial(payload.desired_serial)
                if native_for_serial != current_region:
                    native_info = get_plaza_info(native_for_serial)
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail=(
                            f"Companion #{payload.desired_serial:04d} waits at {native_info['sanctuary_name']} "
                            f"({native_info['name']}). Travel to {native_info['name']} to meet this companion!"
                        ),
                    )

            current_coins = int(profile_row.get("lucky_coins") or 0)
            if current_coins < offering:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        f"Not enough Golden Coins! You offered {offering} coins, "
                        f"and your pouch has {current_coins}. "
                        f"Claim your daily check-in or lower your offering (min {MIN_WISHING_BOWL_COINS})."
                    ),
                )

            has_v2_3_cols = _has_v2_3_pet_columns(cur)
            has_love_cols = _has_v2_3_1_love_columns(cur)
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

            if payload.set_active:
                cur.execute(
                    "UPDATE public.v2_pets SET is_active = FALSE "
                    "WHERE owner_id = %s AND is_active = TRUE",
                    (owner_id,),
                )

            pet_row: dict[str, Any] | None = None
            wish_roll: dict[str, Any] | None = None

            for attempt in range(3):
                if has_v2_3_cols:
                    cur.execute(
                        "SELECT catalog_serial FROM public.v2_pets WHERE native_region = %s",
                        (current_region,),
                    )
                    owned_serials = {int(r["catalog_serial"]) for r in fetch_all_dicts(cur)}
                else:
                    cur.execute("SELECT combo_id FROM public.v2_pets")
                    owned_serials = {int(r["combo_id"]) for r in fetch_all_dicts(cur)}

                try:
                    wish_roll = roll_wishing_bowl_adoption_in_region(
                        region_id=current_region,
                        owned_serials=owned_serials,
                        species=payload.species,
                        wished_primary=payload.trait_primary,
                        wished_secondary=payload.trait_secondary,
                        wished_tertiary=payload.trait_tertiary,
                        wished_collar=payload.collar_color,
                        wished_gender=payload.gender,
                        wished_primary_trait=payload.primary_trait,
                        coin_offering=offering,
                    )
                except LookupError as exc:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail=str(exc),
                    ) from exc
                except ValueError as exc:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=str(exc),
                    ) from exc

                appearance = wish_roll["appearance"]
                serial_num = int(wish_roll["catalog_serial"])
                rolled_gender = wish_roll["gender"]
                rolled_primary_trait = wish_roll["primary_trait"]
                initial_traits = normalize_traits_levels({rolled_primary_trait: 2})
                initial_trait_xp = normalize_traits_xp({})

                cols = [
                    "owner_id", "name", "species", "tier",
                    "trait_primary", "trait_secondary", "trait_tertiary", "collar_color",
                    "combo_id", "appearance_code",
                    "affinity", "fortune_level", "bond_xp",
                    "adopted_at", "gender", "primary_trait", "traits_json",
                    "is_active", "is_favorite",
                ]
                vals_sql = [
                    "%s", "%s", "%s", "%s",
                    "%s", "%s", "%s", "%s",
                    "%s", "%s",
                    "%s", "%s", "0",
                    "now()", "%s", "%s", "%s::jsonb",
                    "%s", "FALSE",
                ]
                ins_params: list[Any] = [
                    owner_id,
                    payload.name,
                    appearance["species"],
                    appearance["tier"],
                    appearance["trait_primary"],
                    appearance["trait_secondary"],
                    appearance["trait_tertiary"],
                    appearance["collar_color"],
                    serial_num,
                    appearance["appearance_code"],
                    initial_affinity,
                    initial_level,
                    rolled_gender,
                    rolled_primary_trait,
                    json.dumps(initial_traits),
                    payload.set_active,
                ]
                if has_trait_xp_col:
                    cols.append("trait_xp_json")
                    vals_sql.append("%s::jsonb")
                    ins_params.append(json.dumps(initial_trait_xp))
                if has_v2_3_cols:
                    cols.extend(["catalog_serial", "native_region"])
                    vals_sql.extend(["%s", "%s"])
                    ins_params.extend([serial_num, current_region])
                if has_love_cols:
                    cols.extend(["is_main_pet", "love_score", "last_interaction_at"])
                    vals_sql.extend(["%s", "%s", "now()"])
                    ins_params.extend([is_first_companion, DEFAULT_LOVE_SCORE])

                sp_name = f"adopt_serial_try_{attempt}"
                cur.execute(f"SAVEPOINT {sp_name}")
                try:
                    cur.execute(
                        f"INSERT INTO public.v2_pets ({', '.join(cols)}) "
                        f"VALUES ({', '.join(vals_sql)}) RETURNING *",
                        tuple(ins_params),
                    )
                    pet_row = fetch_one_dict(cur)
                    cur.execute(f"RELEASE SAVEPOINT {sp_name}")
                    break
                except psycopg.errors.UniqueViolation:
                    cur.execute(f"ROLLBACK TO SAVEPOINT {sp_name}")
                    pet_row = None

            if pet_row is None or wish_roll is None:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Another player just welcomed that companion! Please wish again.",
                )

            # Deduct Golden Coins & record last_adoption_at atomically
            if _has_v2_3_1_profile_columns(cur):
                cur.execute(
                    """
                    UPDATE public.v2_profiles
                    SET lucky_coins = lucky_coins - %s,
                        last_adoption_at = now()
                    WHERE user_id = %s
                    RETURNING *
                    """,
                    (offering, owner_id),
                )
            else:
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

            appearance = wish_roll["appearance"]
            rolled_gender = wish_roll["gender"]
            rolled_primary_trait = wish_roll["primary_trait"]
            pet_id = pet_row["id"]
            serial_num = int(wish_roll["catalog_serial"])

            gender_sym = "♂" if rolled_gender == "male" else "♀"
            adopt_note = (
                f"Adopted from {current_region_info['sanctuary_name']} ({current_region_info['name']}) "
                f"({offering} coins · #{serial_num:04d} / {TOTAL_COMBINATIONS:,} · "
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

            # Live remaining pool + automatic developer stock alert (<10% or 0)
            region_total = get_region_quota(current_region)
            if has_v2_3_cols:
                cur.execute(
                    "SELECT COUNT(*) AS cnt FROM public.v2_pets WHERE native_region = %s",
                    (current_region,),
                )
                region_owned = int((fetch_one_dict(cur) or {}).get("cnt", 0))
            else:
                region_owned = len(owned_serials) + 1
            region_available = max(0, region_total - region_owned)
            _check_and_log_region_stock_alert(cur, current_region, region_available, region_total)
            updated_eligibility = evaluate_adoption_eligibility(cur, owner_id, updated_profile)

    formatted_profile = _format_profile_response(updated_profile)
    return {
        "pet": enrich_pet_row(pet_row),
        "profile": formatted_profile["profile"],
        "adoption_eligibility": updated_eligibility,
        "welcome_message": welcome_msg,
        "wishing_result": {
            "coin_offering": offering,
            "remaining_coins": int(updated_profile.get("lucky_coins") or 0),
            "catalog_serial": serial_num,
            "native_region": current_region,
            "sanctuary_name": current_region_info["sanctuary_name"],
            "wishes_granted_count": wish_roll["wishes_granted_count"],
            "total_wishes": wish_roll["total_wishes"],
            "outcomes": wish_roll["outcomes"],
        },
        "region_availability": {
            "region_id": current_region,
            "sanctuary_name": current_region_info["sanctuary_name"],
            "total_companions": region_total,
            "owned_count": region_owned,
            "available_count": region_available,
        },
    }


@app.post("/pets/{pet_id}/set-main", tags=["Pets"])
def set_main_pet(
    pet_id: int,
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Switch your Main Pet anytime in the Sanctuary."""
    with get_db() as conn:
        with conn.cursor() as cur:
            if not _has_v2_3_1_love_columns(cur):
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail="Main Pet switching will be ready once the latest world update is applied.",
                )
            pet_row = get_owned_pet_or_404(cur, pet_id, owner_id)
            cur.execute(
                "UPDATE public.v2_pets SET is_main_pet = FALSE WHERE owner_id = %s AND is_main_pet = TRUE",
                (owner_id,),
            )
            cur.execute(
                "UPDATE public.v2_pets SET is_main_pet = TRUE WHERE id = %s AND owner_id = %s RETURNING *",
                (pet_id, owner_id),
            )
            updated = fetch_one_dict(cur)
            assert updated is not None
            profile_row = ensure_profile(cur, owner_id)
            eligibility = evaluate_adoption_eligibility(cur, owner_id, profile_row)
            pending_gift_ids = _get_pending_gift_pet_ids(cur, owner_id)

    enriched = enrich_pet_row(updated, pending_gift_pet_ids=pending_gift_ids)
    return {
        "pet": enriched,
        "adoption_eligibility": eligibility,
        "message": f"★ {pet_row['name']} is now your Main Pet!",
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
            pending_gift_ids = _get_pending_gift_pet_ids(cur, owner_id)

    enriched = enrich_pet_row(pet_row, pending_gift_pet_ids=pending_gift_ids)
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
                pending_ids = _get_pending_gift_pet_ids(cur, owner_id)
                if pet_id in pending_ids:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="Cancel the pending gift offer before customizing this companion.",
                    )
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

                # Enforce location-locked native region if changing to a different 1-of-1 serial
                if resolved_appearance["catalog_serial"] != int(
                    current.get("catalog_serial") or current.get("combo_id") or 1
                ):
                    prof_row = ensure_profile(cur, owner_id)
                    cur_reg = sanitize_region_id(
                        prof_row.get("current_region") or prof_row.get("home_region"),
                        default=DEFAULT_REGION_ID,
                    )
                    if resolved_appearance["native_region"] != cur_reg:
                        native_meta = get_plaza_info(resolved_appearance["native_region"])
                        raise HTTPException(
                            status_code=status.HTTP_403_FORBIDDEN,
                            detail=(
                                f"Companion #{resolved_appearance['catalog_serial']:04d} is native to "
                                f"{native_meta['name']}. Travel to {native_meta['name']} to meet this companion!"
                            ),
                        )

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
                if _has_v2_3_pet_columns(cur):
                    set_clauses.extend(["catalog_serial = %s", "native_region = %s"])
                    params.extend(
                        [
                            resolved_appearance["catalog_serial"],
                            resolved_appearance["native_region"],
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

            if payload.is_main_pet and _has_v2_3_1_love_columns(cur):
                cur.execute(
                    "UPDATE public.v2_pets SET is_main_pet = FALSE "
                    "WHERE owner_id = %s AND id <> %s AND is_main_pet = TRUE",
                    (owner_id, pet_id),
                )
                set_clauses.append("is_main_pet = TRUE")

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

                # Apply bond gain, Love XP synergy (+5%/heart), Love Heart growth & 8-trait XP
                if not bond_on_cooldown:
                    has_love_cols = _has_v2_3_1_love_columns(cur)
                    eff_love = compute_effective_love_score(
                        current.get("love_score"),
                        current.get("last_interaction_at") or current.get("updated_at"),
                        utc_now,
                    )
                    love_mult = compute_love_xp_multiplier(eff_love)
                    boosted_xp_gain = max(bond_gain, int(round(bond_gain * love_mult)))

                    delta_bond_earned = boosted_xp_gain
                    new_affinity = min(100, new_affinity + bond_gain)
                    new_level, new_bond_xp, leveled_up = compute_level_progression(
                        new_level, new_bond_xp, boosted_xp_gain
                    )
                    stats_updated = True

                    love_gain_val = 0.0
                    if has_love_cols:
                        prof_for_love = ensure_profile(cur, owner_id)
                        last_ci = prof_for_love.get("last_checkin_date")
                        if isinstance(last_ci, datetime):
                            last_ci = last_ci.date()
                        checked_today = last_ci == today
                        love_gain_val = compute_care_love_gain(action, checked_in_today=checked_today)
                        next_love = round(min(MAX_LOVE_SCORE, eff_love + love_gain_val), 2)
                        set_clauses.extend(["love_score = %s", "last_interaction_at = %s"])
                        params.extend([next_love, utc_now])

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
                    love_note_part = f" • +{love_gain_val:.2f} ❤️" if love_gain_val > 0 else ""
                    xp_note_part = (
                        f"+{bond_gain} bond (+{boosted_xp_gain} XP)"
                        if boosted_xp_gain > bond_gain
                        else f"+{bond_gain} bond"
                    )
                    note = f"{action_desc} ({xp_note_part}{love_note_part} • {gains_summary} • {extra_note})"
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
                        detail="That unique 1-of-1 companion already belongs to another player.",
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
    """Entrust a companion to its native Landmark Sanctuary, freeing its 1-of-1 serial & awarding Gratis Golden Coins."""
    with get_db() as conn:
        with conn.cursor() as cur:
            pet_row = get_owned_pet_or_404(cur, pet_id, owner_id)

            pending_ids = _get_pending_gift_pet_ids(cur, owner_id)
            if pet_id in pending_ids:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="This companion has a pending gift offer. Cancel the gift first before entrusting them to the Sanctuary.",
                )

            was_active = bool(pet_row["is_active"])
            was_main = bool(pet_row.get("is_main_pet", False))
            pet_name = str(pet_row["name"])
            pet_level = clamp_level(int(pet_row.get("fortune_level") or 1))
            pet_affinity = max(0, min(100, int(pet_row.get("affinity") or 50)))
            freed_serial = max(1, int(pet_row.get("catalog_serial") or pet_row.get("combo_id") or 1))
            native_region = get_native_region_for_serial(freed_serial)
            native_info = get_plaza_info(native_region)
            gratis_coins = compute_release_gratis_coins(pet_level, pet_affinity)

            cur.execute(
                "DELETE FROM public.v2_pets WHERE id = %s AND owner_id = %s",
                (pet_id, owner_id),
            )

            ensure_profile(cur, owner_id)
            cur.execute(
                """
                UPDATE public.v2_profiles
                SET lucky_coins = lucky_coins + %s
                WHERE user_id = %s
                RETURNING *
                """,
                (gratis_coins, owner_id),
            )
            updated_profile = fetch_one_dict(cur)
            assert updated_profile is not None

            promoted_main_pet_id: int | None = None
            if was_main:
                promoted_main_pet_id = _ensure_owner_has_main_pet(cur, owner_id)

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
            eligibility = evaluate_adoption_eligibility(cur, owner_id, updated_profile)

    formatted_profile = _format_profile_response(updated_profile)
    return {
        "deleted": True,
        "deleted_pet_id": pet_id,
        "deleted_pet_name": pet_name,
        "freed_catalog_serial": freed_serial,
        "native_region": native_region,
        "native_region_info": {
            "id": native_info["id"],
            "name": native_info["name"],
            "landmark": native_info["landmark"],
            "sanctuary_name": native_info["sanctuary_name"],
            "icon": native_info["icon"],
            "flag": native_info["icon"],
        },
        "gratis_coins_earned": gratis_coins,
        "profile": formatted_profile["profile"],
        "adoption_eligibility": eligibility,
        "promoted_active_pet_id": promoted_pet_id,
        "promoted_main_pet_id": promoted_main_pet_id,
        "message": (
            f"Entrusted {pet_name} (#{freed_serial:04d}) to {native_info['icon']} "
            f"{native_info['sanctuary_name']} ({native_info['name']}). "
            f"You received +{gratis_coins} Gratis Golden Coins!"
        ),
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

            # Chat earns +2 bond points (+ Love XP speed boost) + gentle Love & Curious/Charming XP.
            utc_now = datetime.now(timezone.utc)
            eff_love = compute_effective_love_score(
                current_pet.get("love_score"),
                current_pet.get("last_interaction_at") or current_pet.get("updated_at"),
                utc_now,
            )
            love_mult = compute_love_xp_multiplier(eff_love)
            chat_bond_gain = 2
            boosted_chat_xp = max(chat_bond_gain, int(round(chat_bond_gain * love_mult)))
            new_affinity = min(100, int(current_pet["affinity"]) + chat_bond_gain)
            new_level, new_bond_xp, leveled_up = compute_level_progression(
                int(current_pet["fortune_level"]),
                int(current_pet.get("bond_xp") or 0),
                boosted_chat_xp,
            )
            upd_chat_traits, upd_chat_xp, chat_trait_gains, chat_trait_ups = apply_trait_xp(
                current_pet.get("traits_json"),
                current_pet.get("trait_xp_json"),
                "chat",
                normalize_trait_name(current_pet.get("primary_trait")),
            )

            chat_set = [
                "affinity = %s",
                "fortune_level = %s",
                "bond_xp = %s",
                "traits_json = %s::jsonb",
            ]
            chat_params: list[Any] = [
                new_affinity,
                new_level,
                new_bond_xp,
                json.dumps(upd_chat_traits),
            ]
            if "trait_xp_json" in current_pet:
                chat_set.append("trait_xp_json = %s::jsonb")
                chat_params.append(json.dumps(upd_chat_xp))
            if _has_v2_3_1_love_columns(cur):
                next_love = round(min(MAX_LOVE_SCORE, eff_love + compute_care_love_gain("chat")), 2)
                chat_set.extend(["love_score = %s", "last_interaction_at = %s"])
                chat_params.extend([next_love, utc_now])
            chat_params.extend([pet_id, owner_id])

            cur.execute(
                f"UPDATE public.v2_pets SET {', '.join(chat_set)} "
                f"WHERE id = %s AND owner_id = %s RETURNING *",
                tuple(chat_params),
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


# -----------------------------------------------------------------------------
# 8. Phase 4 — Fortune World Plazas, Pet-Friend Match & 2-Layer Moderated Boards
# -----------------------------------------------------------------------------
def _build_pet_snapshot(pet_row: dict[str, Any] | None) -> dict[str, Any]:
    """Create a compact JSON snapshot of a keeper's active companion for plaza display."""
    if not pet_row:
        return {}
    enriched = enrich_pet_row(pet_row)
    return {
        "id": enriched["id"],
        "name": enriched["name"],
        "species": enriched["species"],
        "species_label": (enriched.get("labels") or {}).get("species", enriched["species"]),
        "trait_primary": enriched["trait_primary"],
        "trait_secondary": enriched["trait_secondary"],
        "trait_tertiary": enriched["trait_tertiary"],
        "collar_color": enriched["collar_color"],
        "gender": enriched["gender"],
        "primary_trait": enriched["primary_trait"],
        "level": enriched["level"],
        "age_stage": enriched["age_stage"],
        "age_display": enriched["age_display"],
    }


def _apply_custom_trait_xp(
    traits_levels: Any,
    traits_xp: Any,
    gains_by_trait: dict[str, int],
) -> tuple[dict[str, int], dict[str, int], list[dict[str, Any]]]:
    """Award custom trait XP map (e.g. Curious/Charming/Bold from Pet-Friend Match)."""
    levels = normalize_traits_levels(traits_levels)
    xp_map = normalize_traits_xp(traits_xp)
    level_ups: list[dict[str, Any]] = []

    for trait_name, gain in gains_by_trait.items():
        if gain <= 0 or trait_name not in levels:
            continue
        cur_lvl = levels[trait_name]
        if cur_lvl >= MAX_TRAIT_LEVEL:
            xp_map[trait_name] = 0
            continue
        total_xp = xp_map[trait_name] + int(gain)
        new_lvl = cur_lvl
        while total_xp >= TRAIT_XP_PER_LEVEL and new_lvl < MAX_TRAIT_LEVEL:
            total_xp -= TRAIT_XP_PER_LEVEL
            new_lvl += 1
        if new_lvl >= MAX_TRAIT_LEVEL:
            total_xp = 0
        levels[trait_name] = new_lvl
        xp_map[trait_name] = total_xp
        if new_lvl > cur_lvl:
            level_ups.append({"trait": trait_name, "old_level": cur_lvl, "new_level": new_lvl})

    return levels, xp_map, level_ups


def _count_user_board_posts_today_gmt8(cur: psycopg.Cursor[Any], owner_id: str) -> int:
    """Count how many board posts a user has created on the current GMT+8 date."""
    today = today_gmt8()
    cur.execute(
        """
        SELECT COUNT(*) AS cnt
        FROM public.v2_board_posts
        WHERE user_id = %s
          AND ((created_at AT TIME ZONE 'UTC') + interval '8 hours')::date = %s
        """,
        (owner_id, today),
    )
    row = fetch_one_dict(cur)
    return int(row["cnt"]) if row else 0


@app.get("/plazas", tags=["Fortune World"])
def list_fortune_plazas(
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """List all 13 Landmark Fortune Places with Sanctuary stock, plaza counts, and 24h rolling travel fares."""
    msg_counts: dict[str, int] = {}
    wish_counts: dict[str, int] = {}
    fortune_counts: dict[str, int] = {}
    current_region = DEFAULT_REGION_ID
    home_region: Optional[str] = None
    lucky_coins = 0
    region_stats_by_id: dict[str, dict[str, Any]] = {}

    with get_db() as conn:
        with conn.cursor() as cur:
            profile = ensure_profile(cur, owner_id)
            raw_home = profile.get("home_region")
            home_region = sanitize_region_id(raw_home, default="") if raw_home else None
            current_region = sanitize_region_id(
                profile.get("current_region"),
                default=(home_region or DEFAULT_REGION_ID),
            )
            lucky_coins = int(profile.get("lucky_coins") or 0)
            home_ret_cnt = int(profile.get("home_return_count") or 0)
            home_ret_start = profile.get("home_return_window_start")

            for rstat in _compute_region_pool_stats(
                cur,
                current_region,
                home_region,
                home_return_count=home_ret_cnt,
                home_return_window_start=home_ret_start,
            ):
                region_stats_by_id[rstat["id"]] = rstat

            try:
                cur.execute(
                    "SELECT plaza_id, COUNT(*) AS cnt FROM public.v2_plaza_messages GROUP BY plaza_id"
                )
                for row in fetch_all_dicts(cur):
                    msg_counts[str(row["plaza_id"])] = int(row["cnt"])

                cur.execute(
                    """
                    SELECT plaza_id, board_type, COUNT(*) AS cnt
                    FROM public.v2_board_posts
                    WHERE is_hidden = FALSE
                    GROUP BY plaza_id, board_type
                    """
                )
                for row in fetch_all_dicts(cur):
                    pid = str(row["plaza_id"])
                    if row["board_type"] == "wishing":
                        wish_counts[pid] = int(row["cnt"])
                    else:
                        fortune_counts[pid] = int(row["cnt"])
            except psycopg.Error:
                pass

    plazas = []
    for entry in FORTUNE_WORLD_COUNTRIES:
        pid = entry["id"]
        stat = region_stats_by_id.get(pid, {})
        plazas.append(
            {
                **entry,
                **stat,
                "message_count": msg_counts.get(pid, 0),
                "wishing_count": wish_counts.get(pid, 0),
                "fortune_count": fortune_counts.get(pid, 0),
            }
        )

    return {
        "plazas": plazas,
        "count": len(plazas),
        "current_region": current_region,
        "home_region": home_region,
        "lucky_coins": lucky_coins,
        "gmt8_period": get_gmt8_day_night_period(),
    }


@app.get("/world/regions", tags=["Fortune World"])
def get_world_regions(
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Return live 8,888 Sanctuary availability across all 13 landmarks + 24h rolling travel fares."""
    with get_db() as conn:
        with conn.cursor() as cur:
            profile = ensure_profile(cur, owner_id)
            raw_home = profile.get("home_region")
            home_region = sanitize_region_id(raw_home, default="") if raw_home else None
            current_region = sanitize_region_id(
                profile.get("current_region"),
                default=(home_region or DEFAULT_REGION_ID),
            )
            regions = _compute_region_pool_stats(
                cur,
                current_region,
                home_region,
                home_return_count=int(profile.get("home_return_count") or 0),
                home_return_window_start=profile.get("home_return_window_start"),
            )
            eligibility = evaluate_adoption_eligibility(cur, owner_id, profile)

    formatted = _format_profile_response(profile)
    return {
        "regions": regions,
        "count": len(regions),
        "total_catalog": TOTAL_COMBINATIONS,
        "current_region": current_region,
        "home_region": home_region,
        "profile": formatted["profile"],
        "adoption_eligibility": eligibility,
    }


@app.post("/world/travel", tags=["Fortune World"])
def travel_to_region(
    payload: WorldTravelRequest,
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Travel to another Landmark, applying Haversine fare + 24-hour rolling Return-Home tiers."""
    try:
        dest = get_plaza_info(payload.destination_region)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc

    utc_now = datetime.now(timezone.utc)

    with get_db() as conn:
        with conn.cursor() as cur:
            if not _has_v2_3_profile_columns(cur):
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail="Regional travel will be ready once the latest world update is applied.",
                )
            ensure_profile(cur, owner_id)
            cur.execute(
                "SELECT * FROM public.v2_profiles WHERE user_id = %s FOR UPDATE",
                (owner_id,),
            )
            profile_row = fetch_one_dict(cur)
            assert profile_row is not None

            raw_home = profile_row.get("home_region")
            home_region = sanitize_region_id(raw_home, default="") if raw_home else None
            current_region = sanitize_region_id(
                profile_row.get("current_region"),
                default=(home_region or DEFAULT_REGION_ID),
            )
            home_ret_count = int(profile_row.get("home_return_count") or 0)
            home_ret_start = _as_utc(profile_row.get("home_return_window_start"))

            quote = compute_travel_quote(
                current_region,
                dest["id"],
                home_region,
                home_return_count=home_ret_count,
                home_return_window_start=home_ret_start,
                now_utc=utc_now,
            )
            if quote["already_here"]:
                return {
                    "traveled": False,
                    "travel": quote,
                    "destination": dest,
                    "message": f"You're already at {dest['icon']} {dest['name']} ({dest['sanctuary_name']})!",
                    **_format_profile_response(profile_row),
                }

            fare = int(quote["fare"])
            current_coins = int(profile_row.get("lucky_coins") or 0)
            if current_coins < fare:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        f"Not enough Golden Coins! Traveling to {dest['name']} "
                        f"({quote['distance_km']:,} km) costs {fare} Coins, "
                        f"and you have {current_coins}."
                    ),
                )

            has_v2_3_1_prof = _has_v2_3_1_profile_columns(cur)
            if has_v2_3_1_prof and quote["is_homecoming"]:
                window_expired = (
                    home_ret_start is None
                    or (utc_now - home_ret_start) >= timedelta(hours=24)
                )
                next_count = 1 if window_expired else (home_ret_count + 1)
                next_start = utc_now if window_expired else home_ret_start
                cur.execute(
                    """
                    UPDATE public.v2_profiles
                    SET lucky_coins = lucky_coins - %s,
                        current_region = %s,
                        home_return_count = %s,
                        home_return_window_start = %s
                    WHERE user_id = %s
                    RETURNING *
                    """,
                    (fare, dest["id"], next_count, next_start, owner_id),
                )
            elif has_v2_3_1_prof and home_ret_start is not None and (utc_now - home_ret_start) >= timedelta(hours=24):
                # Cleanly reset expired 24h window when traveling elsewhere
                cur.execute(
                    """
                    UPDATE public.v2_profiles
                    SET lucky_coins = lucky_coins - %s,
                        current_region = %s,
                        home_return_count = 0,
                        home_return_window_start = NULL
                    WHERE user_id = %s
                    RETURNING *
                    """,
                    (fare, dest["id"], owner_id),
                )
            else:
                cur.execute(
                    """
                    UPDATE public.v2_profiles
                    SET lucky_coins = lucky_coins - %s,
                        current_region = %s
                    WHERE user_id = %s
                    RETURNING *
                    """,
                    (fare, dest["id"], owner_id),
                )

            updated_profile = fetch_one_dict(cur)
            assert updated_profile is not None
            regions = _compute_region_pool_stats(
                cur,
                dest["id"],
                home_region,
                home_return_count=int(updated_profile.get("home_return_count") or 0),
                home_return_window_start=updated_profile.get("home_return_window_start"),
            )

    fare_tag = (
        f"FREE — {quote['return_home_tier_label']}"
        if fare == 0 and quote["is_homecoming"]
        else (
            f"-{fare} Coins ({quote['return_home_tier_label']})"
            if quote["is_homecoming"] and quote.get("return_home_tier_label")
            else f"-{fare} Coins"
        )
    )
    return {
        "traveled": True,
        "travel": quote,
        "destination": dest,
        "regions": regions,
        "message": (
            f"Arrived at {dest['icon']} {dest['name']} · {dest['sanctuary_name']}! "
            f"({quote['distance_km']:,} km · {fare_tag})"
        ),
        **_format_profile_response(updated_profile),
    }


@app.get("/plazas/{plaza_id}/messages", tags=["Fortune World"])
def list_plaza_messages(
    plaza_id: str,
    limit: int = Query(default=50, ge=1, le=100),
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Return latest chronological public plaza chat messages for one of the 13 rooms."""
    try:
        plaza = get_plaza_info(plaza_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc

    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT * FROM (
                    SELECT *
                    FROM public.v2_plaza_messages
                    WHERE plaza_id = %s
                    ORDER BY created_at DESC, id DESC
                    LIMIT %s
                ) AS recent
                ORDER BY created_at ASC, id ASC
                """,
                (plaza["id"], limit),
            )
            rows = fetch_all_dicts(cur)

    messages = []
    for row in rows:
        item = dict(row)
        item["user_id"] = str(item["user_id"])
        item["avatar_config"] = sanitize_avatar_config(item.get("avatar_config"))
        item["pet_snapshot"] = item.get("pet_snapshot") if isinstance(item.get("pet_snapshot"), dict) else {}
        item["is_own_message"] = item["user_id"] == owner_id
        messages.append(item)

    return {
        "plaza": plaza,
        "messages": messages,
        "count": len(messages),
    }


@app.post("/plazas/{plaza_id}/messages", status_code=status.HTTP_201_CREATED, tags=["Fortune World"])
def create_plaza_message(
    plaza_id: str,
    payload: PlazaMessageCreateRequest,
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Post a safe plain-text public message inside a Fortune World plaza room."""
    try:
        plaza = get_plaza_info(plaza_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc

    # Apply Layer 1 Regex Anti-Scam Shield to public plaza chat as well
    shield = check_regex_shield(payload.content)
    if not shield["safe"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=shield["reason"],
        )

    with get_db() as conn:
        with conn.cursor() as cur:
            profile = ensure_profile(cur, owner_id)
            display_name = (str(profile.get("display_name") or "").strip() or "Sanctuary Keeper")[:40]
            avatar_cfg = sanitize_avatar_config(profile.get("avatar_config"))

            cur.execute(
                """
                SELECT * FROM public.v2_pets
                WHERE owner_id = %s
                ORDER BY is_active DESC, updated_at DESC, id DESC
                LIMIT 1
                """,
                (owner_id,),
            )
            active_pet = fetch_one_dict(cur)
            pet_snap = _build_pet_snapshot(active_pet)

            cur.execute(
                """
                INSERT INTO public.v2_plaza_messages (
                    plaza_id, user_id, display_name, avatar_config, pet_snapshot, content
                )
                VALUES (%s, %s, %s, %s::jsonb, %s::jsonb, %s)
                RETURNING *
                """,
                (
                    plaza["id"],
                    owner_id,
                    display_name,
                    json.dumps(avatar_cfg),
                    json.dumps(pet_snap),
                    payload.content,
                ),
            )
            created = fetch_one_dict(cur)
            assert created is not None

    created["user_id"] = str(created["user_id"])
    created["avatar_config"] = avatar_cfg
    created["pet_snapshot"] = pet_snap
    created["is_own_message"] = True
    return {"message": created}


@app.get("/social/visitor/{target_user_id}", tags=["Fortune World"])
def get_visitor_card(
    target_user_id: str,
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Inspect a plaza visitor's avatar, active pet, optional opt-in Networking Card & match status."""
    try:
        parsed_uuid = str(UUID(target_user_id.strip()))
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid visitor user ID.",
        ) from exc

    today = today_gmt8()
    user_a, user_b = sorted([owner_id, parsed_uuid])

    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM public.v2_profiles WHERE user_id = %s", (parsed_uuid,))
            target_profile = fetch_one_dict(cur)
            if target_profile is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="That keeper profile could not be found.",
                )

            cur.execute(
                """
                SELECT * FROM public.v2_pets
                WHERE owner_id = %s
                ORDER BY is_active DESC, updated_at DESC, id DESC
                LIMIT 1
                """,
                (parsed_uuid,),
            )
            target_pet = fetch_one_dict(cur)

            matched_today = False
            total_matches = 0
            if parsed_uuid != owner_id:
                cur.execute(
                    """
                    SELECT last_matched_date, total_matches
                    FROM public.v2_pet_friendships
                    WHERE user_a = %s AND user_b = %s
                    """,
                    (user_a, user_b),
                )
                fr = fetch_one_dict(cur)
                if fr is not None:
                    last_d = fr.get("last_matched_date")
                    if isinstance(last_d, datetime):
                        last_d = last_d.date()
                    matched_today = last_d == today
                    total_matches = int(fr.get("total_matches") or 0)

    net = sanitize_networking_profile(target_profile.get("networking_profile"))
    public_net = net if net["show_on_fortune_world"] else None

    return {
        "visitor": {
            "user_id": parsed_uuid,
            "display_name": str(target_profile.get("display_name") or "").strip() or "Sanctuary Keeper",
            "avatar_config": sanitize_avatar_config(target_profile.get("avatar_config")),
            "active_pet": _build_pet_snapshot(target_pet),
            "networking_profile": public_net,
            "is_self": parsed_uuid == owner_id,
            "matched_today": matched_today,
            "total_matches": total_matches,
        }
    }


@app.post("/social/pet-friend", tags=["Fortune World"])
def pet_friend_match(
    payload: PetFriendMatchRequest,
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Match active companions with another keeper (once/GMT+8 day per friend pair).

    Awards +13, +18, +26, or +33 bond points + Curious/Charming/Bold trait XP
    and triggers an 80-bond Golden Fortune Level-Up if crossed.
    """
    try:
        target_uid = str(UUID(payload.target_user_id))
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid target_user_id.",
        ) from exc

    if target_uid == owner_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot Pet-Friend Match with yourself — visit another keeper in the plaza!",
        )

    today = today_gmt8()
    user_a, user_b = sorted([owner_id, target_uid])
    leveled_up = False
    facts_for_milestone: list[dict[str, Any]] = []

    with get_db() as conn:
        with conn.cursor() as cur:
            # Verify caller has an active companion
            cur.execute(
                """
                SELECT * FROM public.v2_pets
                WHERE owner_id = %s
                ORDER BY is_active DESC, updated_at DESC, id DESC
                LIMIT 1
                """,
                (owner_id,),
            )
            my_pet = fetch_one_dict(cur)
            if my_pet is None:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Adopt a companion first before doing a Pet-Friend Match!",
                )

            # Load target keeper's companion
            if payload.target_pet_id is not None:
                cur.execute(
                    "SELECT * FROM public.v2_pets WHERE id = %s AND owner_id = %s",
                    (payload.target_pet_id, target_uid),
                )
                friend_pet = fetch_one_dict(cur)
            else:
                friend_pet = None
            if friend_pet is None:
                cur.execute(
                    """
                    SELECT * FROM public.v2_pets
                    WHERE owner_id = %s
                    ORDER BY is_active DESC, updated_at DESC, id DESC
                    LIMIT 1
                    """,
                    (target_uid,),
                )
                friend_pet = fetch_one_dict(cur)

            if friend_pet is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="That visitor does not have an active companion yet.",
                )

            # Enforce once per GMT+8 day per friend pair
            cur.execute(
                """
                SELECT * FROM public.v2_pet_friendships
                WHERE user_a = %s AND user_b = %s
                FOR UPDATE
                """,
                (user_a, user_b),
            )
            friendship = fetch_one_dict(cur)
            if friendship is not None:
                last_d = friendship.get("last_matched_date")
                if isinstance(last_d, datetime):
                    last_d = last_d.date()
                if last_d == today:
                    raise HTTPException(
                        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                        detail=(
                            "You already enjoyed a Pet-Friend Match with this keeper today (GMT+8)! "
                            "Say hello again tomorrow."
                        ),
                    )

            my_profile = ensure_profile(cur, owner_id)
            cur.execute("SELECT * FROM public.v2_profiles WHERE user_id = %s", (target_uid,))
            friend_profile = fetch_one_dict(cur) or {}

            match_result = compute_pet_friend_match(my_pet, friend_pet, my_profile, friend_profile)
            bond_gain = int(match_result["bond_awarded"])
            trait_xp_gains = dict(match_result["trait_xp_gains"])

            # Apply bond gain, 80-bond leveling & Curious/Charming/Bold trait XP to caller's pet
            new_affinity = min(100, int(my_pet["affinity"]) + bond_gain)
            new_level, new_bond_xp, leveled_up = compute_level_progression(
                int(my_pet["fortune_level"]),
                int(my_pet.get("bond_xp") or 0),
                bond_gain,
            )
            upd_traits, upd_trait_xp, trait_level_ups = _apply_custom_trait_xp(
                my_pet.get("traits_json"),
                my_pet.get("trait_xp_json"),
                trait_xp_gains,
            )

            if "trait_xp_json" in my_pet:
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
                        json.dumps(upd_traits),
                        json.dumps(upd_trait_xp),
                        my_pet["id"],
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
                        json.dumps(upd_traits),
                        my_pet["id"],
                        owner_id,
                    ),
                )
            updated_my_pet = fetch_one_dict(cur)
            assert updated_my_pet is not None

            pet_a_id = my_pet["id"] if user_a == owner_id else friend_pet["id"]
            pet_b_id = friend_pet["id"] if user_a == owner_id else my_pet["id"]

            if friendship is None:
                cur.execute(
                    """
                    INSERT INTO public.v2_pet_friendships (
                        user_a, user_b, pet_a_id, pet_b_id, last_matched_date, total_matches
                    )
                    VALUES (%s, %s, %s, %s, %s, 1)
                    RETURNING total_matches
                    """,
                    (user_a, user_b, pet_a_id, pet_b_id, today),
                )
            else:
                cur.execute(
                    """
                    UPDATE public.v2_pet_friendships
                    SET pet_a_id = %s, pet_b_id = %s,
                        last_matched_date = %s,
                        total_matches = total_matches + 1
                    WHERE id = %s
                    RETURNING total_matches
                    """,
                    (pet_a_id, pet_b_id, today, friendship["id"]),
                )
            total_matches = int((fetch_one_dict(cur) or {}).get("total_matches", 1))

            friend_name = str(friend_pet.get("name") or "a plaza companion")
            gains_str = ", ".join(f"+{v} {k}" for k, v in trait_xp_gains.items())
            log_note = (
                f"Pet-Friend Match with {friend_name}: {match_result['match_tier']} "
                f"(+{bond_gain} bond • {gains_str})"
            )
            cur.execute(
                """
                INSERT INTO public.v2_care_logs (pet_id, owner_id, action, delta_affinity, note)
                VALUES (%s, %s, 'pet_friend', %s, %s)
                """,
                (my_pet["id"], owner_id, bond_gain, log_note),
            )

            if leveled_up:
                cur.execute(
                    "SELECT * FROM public.v2_owner_facts WHERE pet_id = %s AND owner_id = %s "
                    "ORDER BY updated_at DESC LIMIT 8",
                    (my_pet["id"], owner_id),
                )
                facts_for_milestone = fetch_all_dicts(cur)

    enriched_pet = enrich_pet_row(updated_my_pet)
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
                            enriched_pet["id"],
                            owner_id,
                            golden_fortune_insight,
                            bool(milestone["used_fallback"]),
                        ),
                    )
        except Exception as exc:
            logger.warning("Could not save Pet-Friend level-up insight: %s", exc)

    return {
        "matched": True,
        "bond_awarded": bond_gain,
        "match_tier": match_result["match_tier"],
        "reasons": match_result["reasons"],
        "trait_gains": trait_xp_gains,
        "trait_level_ups": trait_level_ups,
        "total_matches": total_matches,
        "friend_pet": _build_pet_snapshot(friend_pet),
        "pet": enriched_pet,
        "leveled_up": leveled_up,
        "golden_fortune_insight": golden_fortune_insight,
    }


@app.get("/boards/posts", tags=["Fortune World"])
def list_board_posts(
    plaza_id: str = Query(..., min_length=2, max_length=32),
    board_type: Literal["wishing", "fortune"] = Query(...),
    limit: int = Query(default=40, ge=1, le=80),
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """List visible Wishing Board (strictly anonymous) or Fortune Opportunities Board posts."""
    try:
        plaza = get_plaza_info(plaza_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc

    with get_db() as conn:
        with conn.cursor() as cur:
            used_today = _count_user_board_posts_today_gmt8(cur, owner_id)

            cur.execute(
                """
                SELECT p.*, prof.avatar_config AS author_avatar_config
                FROM public.v2_board_posts p
                LEFT JOIN public.v2_profiles prof ON prof.user_id = p.user_id
                WHERE p.plaza_id = %s
                  AND p.board_type = %s
                  AND p.is_hidden = FALSE
                ORDER BY p.created_at DESC, p.id DESC
                LIMIT %s
                """,
                (plaza["id"], board_type, limit),
            )
            rows = fetch_all_dicts(cur)

            post_ids = [int(r["id"]) for r in rows]
            reported_ids: set[int] = set()
            blessed_ids: set[int] = set()
            blessings_by_post: dict[int, list[dict[str, Any]]] = {}

            if post_ids:
                cur.execute(
                    "SELECT post_id FROM public.v2_board_reports "
                    "WHERE reporter_id = %s AND post_id = ANY(%s)",
                    (owner_id, post_ids),
                )
                reported_ids = {int(r["post_id"]) for r in fetch_all_dicts(cur)}

                cur.execute(
                    """
                    SELECT post_id, sender_id, sender_display_name, message, created_at
                    FROM public.v2_board_blessings
                    WHERE post_id = ANY(%s)
                    ORDER BY created_at DESC, id DESC
                    """,
                    (post_ids,),
                )
                for b in fetch_all_dicts(cur):
                    pid = int(b["post_id"])
                    if str(b["sender_id"]) == owner_id:
                        blessed_ids.add(pid)
                    bucket = blessings_by_post.setdefault(pid, [])
                    if len(bucket) < 5:
                        bucket.append(
                            {
                                "sender_display_name": b["sender_display_name"],
                                "message": b["message"],
                                "created_at": b["created_at"],
                            }
                        )

    posts = []
    for row in rows:
        pid = int(row["id"])
        author_uid = str(row["user_id"])
        is_anon = board_type == "wishing" or bool(row.get("is_anonymous"))

        if is_anon:
            # Strictly scrub wisher identity on Anonymous Wishing Board
            posts.append(
                {
                    "id": pid,
                    "plaza_id": row["plaza_id"],
                    "board_type": row["board_type"],
                    "is_anonymous": True,
                    "user_id": None,
                    "display_name": "Anonymous Keeper",
                    "avatar_config": None,
                    "networking_snapshot": None,
                    "category": row["category"],
                    "content": row["content"],
                    "report_count": int(row.get("report_count") or 0),
                    "fulfilled_by_count": int(row.get("fulfilled_by_count") or 0),
                    "blessings": blessings_by_post.get(pid, []),
                    "has_blessed": pid in blessed_ids,
                    "has_reported": pid in reported_ids,
                    "is_own_post": author_uid == owner_id,
                    "created_at": row["created_at"],
                }
            )
        else:
            net_snap = row.get("networking_snapshot")
            clean_net = (
                sanitize_networking_profile(net_snap)
                if isinstance(net_snap, dict) and net_snap.get("show_on_fortune_world")
                else None
            )
            posts.append(
                {
                    "id": pid,
                    "plaza_id": row["plaza_id"],
                    "board_type": row["board_type"],
                    "is_anonymous": False,
                    "user_id": author_uid,
                    "display_name": str(row.get("display_name") or "").strip() or "Sanctuary Keeper",
                    "avatar_config": sanitize_avatar_config(row.get("author_avatar_config")),
                    "networking_snapshot": clean_net,
                    "category": row["category"],
                    "content": row["content"],
                    "report_count": int(row.get("report_count") or 0),
                    "fulfilled_by_count": int(row.get("fulfilled_by_count") or 0),
                    "blessings": [],
                    "has_blessed": False,
                    "has_reported": pid in reported_ids,
                    "is_own_post": author_uid == owner_id,
                    "created_at": row["created_at"],
                }
            )

    return {
        "plaza": plaza,
        "board_type": board_type,
        "posts": posts,
        "count": len(posts),
        "daily_posts_used": used_today,
        "daily_posts_limit": DAILY_BOARD_POST_LIMIT,
        "daily_posts_remaining": max(0, DAILY_BOARD_POST_LIMIT - used_today),
    }


@app.post("/boards/posts", status_code=status.HTTP_201_CREATED, tags=["Fortune World"])
def create_board_post(
    payload: BoardPostCreateRequest,
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Create a Wishing or Fortune Board post behind the strict 2-Layer Security Gate."""
    try:
        plaza = get_plaza_info(payload.plaza_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc

    # Layer 1a: GMT+8 Daily Rate Limit (max 3 posts per user per GMT+8 day)
    with get_db() as conn:
        with conn.cursor() as cur:
            used_today = _count_user_board_posts_today_gmt8(cur, owner_id)
            if used_today >= DAILY_BOARD_POST_LIMIT:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=(
                        f"Daily board post limit reached ({DAILY_BOARD_POST_LIMIT}/{DAILY_BOARD_POST_LIMIT} "
                        f"posts per GMT+8 day). Come back after midnight GMT+8!"
                    ),
                )

    # Layer 1b (Regex Shield) + Layer 2 (Gemini Safety Classifier) — run OUTSIDE DB lock
    safety = run_two_layer_safety_gate(payload.content, board_type=payload.board_type)
    if not safety["safe"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=safety["reason"],
        )

    is_anonymous = payload.board_type == "wishing" or bool(payload.is_anonymous)

    with get_db() as conn:
        with conn.cursor() as cur:
            # Re-verify daily limit inside insert transaction to prevent concurrent burst bypass
            used_now = _count_user_board_posts_today_gmt8(cur, owner_id)
            if used_now >= DAILY_BOARD_POST_LIMIT:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=(
                        f"Daily board post limit reached ({DAILY_BOARD_POST_LIMIT}/{DAILY_BOARD_POST_LIMIT} "
                        f"posts per GMT+8 day)."
                    ),
                )

            profile = ensure_profile(cur, owner_id)
            if is_anonymous:
                stored_display_name = "Anonymous Keeper"
                net_snapshot: dict[str, Any] = {}
            else:
                stored_display_name = (
                    str(profile.get("display_name") or "").strip() or "Sanctuary Keeper"
                )[:40]
                clean_net = sanitize_networking_profile(profile.get("networking_profile"))
                net_snapshot = clean_net if clean_net["show_on_fortune_world"] else {}

            cur.execute(
                """
                INSERT INTO public.v2_board_posts (
                    plaza_id, board_type, user_id, is_anonymous, display_name,
                    category, content, networking_snapshot
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s::jsonb)
                RETURNING *
                """,
                (
                    plaza["id"],
                    payload.board_type,
                    owner_id,
                    is_anonymous,
                    stored_display_name,
                    payload.category,
                    payload.content,
                    json.dumps(net_snapshot),
                ),
            )
            created = fetch_one_dict(cur)
            assert created is not None

    remaining = max(0, DAILY_BOARD_POST_LIMIT - (used_now + 1))
    public_post = {
        "id": int(created["id"]),
        "plaza_id": created["plaza_id"],
        "board_type": created["board_type"],
        "is_anonymous": is_anonymous,
        "user_id": None if is_anonymous else owner_id,
        "display_name": stored_display_name,
        "avatar_config": None if is_anonymous else sanitize_avatar_config(profile.get("avatar_config")),
        "networking_snapshot": None if (is_anonymous or not net_snapshot) else net_snapshot,
        "category": created["category"],
        "content": created["content"],
        "report_count": 0,
        "fulfilled_by_count": 0,
        "blessings": [],
        "has_blessed": False,
        "has_reported": False,
        "is_own_post": True,
        "created_at": created["created_at"],
    }

    return {
        "post": public_post,
        "safety_layer": safety["layer"],
        "daily_posts_used": used_now + 1,
        "daily_posts_limit": DAILY_BOARD_POST_LIMIT,
        "daily_posts_remaining": remaining,
    }


@app.post("/boards/posts/{post_id}/bless", tags=["Fortune World"])
def bless_wishing_post(
    post_id: int,
    payload: BoardBlessingCreateRequest,
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Send a safe moderated blessing / offer to fulfill an anonymous wish without exposing identity."""
    shield = check_regex_shield(payload.message)
    if not shield["safe"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=shield["reason"],
        )

    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id, board_type, is_hidden, user_id FROM public.v2_board_posts WHERE id = %s",
                (post_id,),
            )
            post_row = fetch_one_dict(cur)
            if post_row is None or bool(post_row.get("is_hidden")):
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="That wish post is no longer available.",
                )

            profile = ensure_profile(cur, owner_id)
            sender_name = (str(profile.get("display_name") or "").strip() or "Kind Keeper")[:40]

            try:
                cur.execute(
                    """
                    INSERT INTO public.v2_board_blessings (
                        post_id, sender_id, sender_display_name, message
                    )
                    VALUES (%s, %s, %s, %s)
                    RETURNING id, sender_display_name, message, created_at
                    """,
                    (post_id, owner_id, sender_name, payload.message),
                )
            except psycopg.errors.UniqueViolation as exc:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="You already sent a blessing to this wish!",
                ) from exc

            blessing_row = fetch_one_dict(cur)

            cur.execute(
                """
                UPDATE public.v2_board_posts
                SET fulfilled_by_count = fulfilled_by_count + 1
                WHERE id = %s
                RETURNING fulfilled_by_count
                """,
                (post_id,),
            )
            new_count = int((fetch_one_dict(cur) or {}).get("fulfilled_by_count", 1))

    return {
        "blessed": True,
        "post_id": post_id,
        "fulfilled_by_count": new_count,
        "blessing": blessing_row,
        "message": "Your blessing was shared safely while keeping the wisher anonymous!",
    }


@app.post("/boards/posts/{post_id}/report", tags=["Fortune World"])
def report_board_post(
    post_id: int,
    payload: BoardReportCreateRequest,
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Report a suspicious or unsafe board post. Reaching 3 unique reports auto-hides the post."""
    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id, is_hidden, report_count FROM public.v2_board_posts WHERE id = %s FOR UPDATE",
                (post_id,),
            )
            post_row = fetch_one_dict(cur)
            if post_row is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Board post not found.",
                )

            try:
                cur.execute(
                    """
                    INSERT INTO public.v2_board_reports (post_id, reporter_id, reason)
                    VALUES (%s, %s, %s)
                    """,
                    (post_id, owner_id, payload.reason),
                )
            except psycopg.errors.UniqueViolation as exc:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="You already reported this post. Thank you for helping keep the sanctuary safe!",
                ) from exc

            cur.execute(
                "SELECT COUNT(*) AS cnt FROM public.v2_board_reports WHERE post_id = %s",
                (post_id,),
            )
            total_reports = int((fetch_one_dict(cur) or {}).get("cnt", 1))
            should_hide = total_reports >= AUTO_HIDE_REPORT_THRESHOLD

            cur.execute(
                """
                UPDATE public.v2_board_posts
                SET report_count = %s,
                    is_hidden = CASE WHEN %s THEN TRUE ELSE is_hidden END
                WHERE id = %s
                RETURNING report_count, is_hidden
                """,
                (total_reports, should_hide, post_id),
            )
            updated = fetch_one_dict(cur)
            assert updated is not None

    return {
        "reported": True,
        "post_id": post_id,
        "report_count": int(updated["report_count"]),
        "is_hidden": bool(updated["is_hidden"]),
        "message": (
            "Post reached 3 unique reports and has been automatically hidden."
            if updated["is_hidden"]
            else "Report received. Thank you for helping keep Kounkaie welcoming!"
        ),
    }


# -----------------------------------------------------------------------------
# 9. Cozy Companion Gifting ("Pass On" / "Gift") — 48h Auto-Expiry & Strict Gates
# -----------------------------------------------------------------------------
def _format_gift_row(row: dict[str, Any]) -> dict[str, Any]:
    """Build a clean JSON gift record with companion preview, expiry countdown & Sanctuary info."""
    serial_num = max(1, int(row.get("catalog_serial") or 1))
    native_region = get_native_region_for_serial(serial_num)
    native_info = get_plaza_info(native_region)

    pet_snap: dict[str, Any] | None = None
    if row.get("pet_name") is not None:
        age_info = compute_pet_age_info(row.get("pet_adopted_at") or row.get("pet_created_at"))
        sp_key = str(row.get("pet_species") or "cat").strip().lower()
        try:
            sp_label = get_species_info(sp_key)["name"]
        except ValueError:
            sp_label = sp_key
        pet_snap = {
            "id": int(row["pet_id"]),
            "name": str(row["pet_name"]),
            "species": sp_key,
            "species_label": sp_label,
            "trait_primary": str(row.get("pet_trait_primary") or "ivory_cream"),
            "trait_secondary": str(row.get("pet_trait_secondary") or "solid"),
            "trait_tertiary": str(row.get("pet_trait_tertiary") or "gold_bell"),
            "collar_color": str(row.get("pet_collar_color") or DEFAULT_COLLAR_COLOR),
            "gender": "male" if str(row.get("pet_gender") or "").lower() == "male" else "female",
            "level": clamp_level(int(row.get("pet_level") or 1)),
            "catalog_serial": serial_num,
            "native_region": native_region,
            "sanctuary_name": native_info["sanctuary_name"],
            "age_stage": age_info["stage_key"],
            "age_display": age_info["display_label"],
        }

    expires_at = _as_utc(row.get("expires_at"))
    created_dt = _as_utc(row.get("created_at"))
    if expires_at is None and created_dt is not None:
        expires_at = created_dt + timedelta(hours=GIFT_EXPIRY_HOURS)

    remaining_sec = 0
    if row.get("status") == "pending" and expires_at is not None:
        remaining_sec = max(0, int((expires_at - datetime.now(timezone.utc)).total_seconds()))

    return {
        "id": int(row["id"]),
        "pet_id": int(row["pet_id"]),
        "catalog_serial": serial_num,
        "native_region": native_region,
        "native_region_info": {
            "id": native_info["id"],
            "name": native_info["name"],
            "landmark": native_info["landmark"],
            "sanctuary_name": native_info["sanctuary_name"],
            "icon": native_info["icon"],
            "flag": native_info["icon"],
        },
        "coin_thank_you": int(row.get("coin_thank_you") or 0),
        "note": str(row.get("note") or ""),
        "status": str(row.get("status") or "pending"),
        "created_at": row.get("created_at"),
        "expires_at": expires_at,
        "expires_in_seconds": remaining_sec,
        "expires_in_label": _format_cooldown_duration(remaining_sec) if remaining_sec > 0 else "",
        "resolved_at": row.get("resolved_at"),
        "sender": {
            "user_id": str(row["sender_id"]),
            "display_name": str(row.get("sender_name") or "").strip() or "Kounkaie Player",
            "avatar_config": sanitize_avatar_config(row.get("sender_avatar")),
        },
        "recipient": {
            "user_id": str(row["recipient_id"]),
            "display_name": str(row.get("recipient_name") or "").strip() or "Kounkaie Player",
            "avatar_config": sanitize_avatar_config(row.get("recipient_avatar")),
        },
        "pet": pet_snap,
    }


@app.get("/players/search", tags=["Gifts"])
def search_players_for_gift(
    q: str = Query(..., min_length=1, max_length=80),
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Find another player by display name or exact Player ID to send a companion gift."""
    cleaned = q.strip()
    if not cleaned:
        return {"players": [], "count": 0}

    parsed_uuid: Optional[str] = None
    try:
        parsed_uuid = str(UUID(cleaned))
    except ValueError:
        parsed_uuid = None

    with get_db() as conn:
        with conn.cursor() as cur:
            if parsed_uuid:
                cur.execute(
                    """
                    SELECT user_id, display_name, avatar_config, current_region
                    FROM public.v2_profiles
                    WHERE user_id = %s AND user_id <> %s
                    LIMIT 1
                    """,
                    (parsed_uuid, owner_id),
                )
            else:
                cur.execute(
                    """
                    SELECT user_id, display_name, avatar_config, current_region
                    FROM public.v2_profiles
                    WHERE user_id <> %s
                      AND display_name ILIKE %s
                    ORDER BY
                        CASE WHEN lower(trim(display_name)) = lower(trim(%s)) THEN 0 ELSE 1 END,
                        updated_at DESC
                    LIMIT 8
                    """,
                    (owner_id, f"%{cleaned}%", cleaned),
                )
            rows = fetch_all_dicts(cur)

    players = []
    for row in rows:
        reg = sanitize_region_id(row.get("current_region"), default=DEFAULT_REGION_ID)
        reg_info = get_plaza_info(reg)
        players.append(
            {
                "user_id": str(row["user_id"]),
                "display_name": str(row.get("display_name") or "").strip() or "Kounkaie Player",
                "avatar_config": sanitize_avatar_config(row.get("avatar_config")),
                "current_region": reg,
                "current_region_label": f"{reg_info['icon']} {reg_info['name']}",
            }
        )

    return {"players": players, "count": len(players)}


@app.get("/gifts", tags=["Gifts"])
def list_companion_gifts(
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """List incoming and outgoing Companion Gift / Pass On offers (auto-expiring 48h offers first)."""
    with get_db() as conn:
        with conn.cursor() as cur:
            gifts_table = _resolve_gifts_table(cur)
            if not gifts_table:
                return {
                    "incoming": [],
                    "outgoing": [],
                    "pending_incoming_count": 0,
                    "pending_outgoing_count": 0,
                }

            _expire_stale_gifts(cur)
            profile = ensure_profile(cur, owner_id)
            eligibility = evaluate_adoption_eligibility(cur, owner_id, profile)

            base_select = f"""
                SELECT
                    g.*,
                    sp.display_name AS sender_name,
                    sp.avatar_config AS sender_avatar,
                    rp.display_name AS recipient_name,
                    rp.avatar_config AS recipient_avatar,
                    p.name AS pet_name,
                    p.species AS pet_species,
                    p.trait_primary AS pet_trait_primary,
                    p.trait_secondary AS pet_trait_secondary,
                    p.trait_tertiary AS pet_trait_tertiary,
                    p.collar_color AS pet_collar_color,
                    p.gender AS pet_gender,
                    p.fortune_level AS pet_level,
                    p.adopted_at AS pet_adopted_at,
                    p.created_at AS pet_created_at
                FROM {gifts_table} g
                LEFT JOIN public.v2_profiles sp ON sp.user_id = g.sender_id
                LEFT JOIN public.v2_profiles rp ON rp.user_id = g.recipient_id
                LEFT JOIN public.v2_pets p ON p.id = g.pet_id
            """

            cur.execute(
                base_select
                + """
                WHERE g.recipient_id = %s
                ORDER BY
                    CASE WHEN g.status = 'pending' THEN 0 ELSE 1 END,
                    g.created_at DESC
                LIMIT 25
                """,
                (owner_id,),
            )
            incoming_rows = fetch_all_dicts(cur)

            cur.execute(
                base_select
                + """
                WHERE g.sender_id = %s
                ORDER BY
                    CASE WHEN g.status = 'pending' THEN 0 ELSE 1 END,
                    g.created_at DESC
                LIMIT 25
                """,
                (owner_id,),
            )
            outgoing_rows = fetch_all_dicts(cur)

    incoming = [_format_gift_row(r) for r in incoming_rows]
    outgoing = [_format_gift_row(r) for r in outgoing_rows]
    pending_in = sum(1 for item in incoming if item["status"] == "pending")
    pending_out = sum(1 for item in outgoing if item["status"] == "pending")

    return {
        "incoming": incoming,
        "outgoing": outgoing,
        "pending_incoming_count": pending_in,
        "pending_outgoing_count": pending_out,
        "adoption_eligibility": eligibility,
    }


@app.post("/gifts", status_code=status.HTTP_201_CREATED, tags=["Gifts"])
def create_companion_gift(
    payload: CompanionGiftCreateRequest,
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Send a Free Gift or Gift with Coin Thank-You (48h auto-expiry; cannot gift your only pet)."""
    if payload.note:
        shield = check_regex_shield(payload.note)
        if not shield["safe"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=shield["reason"],
            )

    with get_db() as conn:
        with conn.cursor() as cur:
            gifts_table = _resolve_gifts_table(cur)
            if not gifts_table:
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail="Companion gifting will be ready once the latest world update is applied.",
                )

            _expire_stale_gifts(cur)
            pet_row = get_owned_pet_or_404(cur, payload.pet_id, owner_id)

            # Never allow gifting your only remaining companion
            cur.execute(
                "SELECT COUNT(*) AS cnt FROM public.v2_pets WHERE owner_id = %s",
                (owner_id,),
            )
            owned_cnt = int((fetch_one_dict(cur) or {}).get("cnt", 0))
            if owned_cnt <= 1:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="You can't pass on your only companion! Welcome another friend first before gifting.",
                )

            serial_num = max(1, int(pet_row.get("catalog_serial") or pet_row.get("combo_id") or 1))

            recipient_row: dict[str, Any] | None = None
            raw_query = payload.recipient_query.strip()
            try:
                target_uuid = str(UUID(raw_query))
            except ValueError:
                target_uuid = None

            if target_uuid:
                cur.execute(
                    "SELECT user_id, display_name FROM public.v2_profiles WHERE user_id = %s",
                    (target_uuid,),
                )
                recipient_row = fetch_one_dict(cur)
            else:
                cur.execute(
                    """
                    SELECT user_id, display_name
                    FROM public.v2_profiles
                    WHERE user_id <> %s
                      AND lower(trim(display_name)) = lower(trim(%s))
                    LIMIT 2
                    """,
                    (owner_id, raw_query),
                )
                exact_matches = fetch_all_dicts(cur)
                if len(exact_matches) == 1:
                    recipient_row = exact_matches[0]
                elif len(exact_matches) > 1:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=(
                            f"Multiple players share the name '{raw_query}'. "
                            f"Pick the exact player from the search list or enter their Player ID."
                        ),
                    )

            if recipient_row is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=(
                        f"Could not find a player matching '{raw_query}'. "
                        f"Search by their display name or paste their Player ID."
                    ),
                )

            recipient_id = str(recipient_row["user_id"])
            if recipient_id == owner_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="You already care for this companion!",
                )

            try:
                if gifts_table == "public.companion_gifts":
                    cur.execute(
                        """
                        INSERT INTO public.companion_gifts (
                            pet_id, catalog_serial, sender_id, recipient_id,
                            coin_thank_you, note, status, expires_at
                        )
                        VALUES (%s, %s, %s, %s, %s, %s, 'pending', now() + interval '48 hours')
                        RETURNING id
                        """,
                        (
                            payload.pet_id,
                            serial_num,
                            owner_id,
                            recipient_id,
                            int(payload.coin_thank_you),
                            payload.note,
                        ),
                    )
                else:
                    cur.execute(
                        """
                        INSERT INTO public.v2_companion_gifts (
                            pet_id, catalog_serial, sender_id, recipient_id,
                            coin_thank_you, note, status
                        )
                        VALUES (%s, %s, %s, %s, %s, %s, 'pending')
                        RETURNING id
                        """,
                        (
                            payload.pet_id,
                            serial_num,
                            owner_id,
                            recipient_id,
                            int(payload.coin_thank_you),
                            payload.note,
                        ),
                    )
            except psycopg.errors.UniqueViolation as exc:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="This companion already has a pending gift offer.",
                ) from exc

            new_gift_id = int((fetch_one_dict(cur) or {})["id"])
            cur.execute(
                f"""
                SELECT
                    g.*,
                    sp.display_name AS sender_name,
                    sp.avatar_config AS sender_avatar,
                    rp.display_name AS recipient_name,
                    rp.avatar_config AS recipient_avatar,
                    p.name AS pet_name,
                    p.species AS pet_species,
                    p.trait_primary AS pet_trait_primary,
                    p.trait_secondary AS pet_trait_secondary,
                    p.trait_tertiary AS pet_trait_tertiary,
                    p.collar_color AS pet_collar_color,
                    p.gender AS pet_gender,
                    p.fortune_level AS pet_level,
                    p.adopted_at AS pet_adopted_at,
                    p.created_at AS pet_created_at
                FROM {gifts_table} g
                LEFT JOIN public.v2_profiles sp ON sp.user_id = g.sender_id
                LEFT JOIN public.v2_profiles rp ON rp.user_id = g.recipient_id
                LEFT JOIN public.v2_pets p ON p.id = g.pet_id
                WHERE g.id = %s
                """,
                (new_gift_id,),
            )
            gift_full = fetch_one_dict(cur)
            assert gift_full is not None

    recipient_name = str(recipient_row.get("display_name") or "").strip() or "that player"
    thank_you_str = (
        f" (with {payload.coin_thank_you} Coin thank-you)"
        if payload.coin_thank_you > 0
        else " (Free Gift)"
    )
    return {
        "gift": _format_gift_row(gift_full),
        "message": (
            f"Gift sent! {pet_row['name']} (#{serial_num:04d}) holds your slot for up to 48 hours "
            f"while waiting for {recipient_name} to accept{thank_you_str}."
        ),
    }


@app.post("/gifts/{gift_id}/accept", tags=["Gifts"])
def accept_companion_gift(
    gift_id: int,
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Atomically accept a pending gift after enforcing 48h expiry, 8-pet cap, 8-day cooldown & Main Pet Love gate."""
    with get_db() as conn:
        with conn.cursor() as cur:
            gifts_table = _resolve_gifts_table(cur)
            if not gifts_table:
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail="Companion gifting is not ready yet.",
                )

            _expire_stale_gifts(cur)
            cur.execute(
                f"SELECT * FROM {gifts_table} WHERE id = %s FOR UPDATE",
                (gift_id,),
            )
            gift_row = fetch_one_dict(cur)
            if gift_row is None or str(gift_row["recipient_id"]) != owner_id:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="That gift offer was not found in your inbox.",
                )
            if gift_row["status"] == "expired":
                raise HTTPException(
                    status_code=status.HTTP_410_GONE,
                    detail="This gift offer expired after 48 hours and returned to the sender.",
                )
            if gift_row["status"] != "pending":
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"This gift offer has already been {gift_row['status']}.",
                )

            sender_id = str(gift_row["sender_id"])
            recipient_id = owner_id
            pet_id = int(gift_row["pet_id"])
            coin_thank_you = max(0, int(gift_row.get("coin_thank_you") or 0))

            ensure_profile(cur, sender_id)
            ensure_profile(cur, recipient_id)
            first_uid, second_uid = sorted([sender_id, recipient_id])
            cur.execute("SELECT * FROM public.v2_profiles WHERE user_id = %s FOR UPDATE", (first_uid,))
            p_first = fetch_one_dict(cur)
            cur.execute("SELECT * FROM public.v2_profiles WHERE user_id = %s FOR UPDATE", (second_uid,))
            p_second = fetch_one_dict(cur)
            assert p_first is not None and p_second is not None

            sender_profile = p_first if first_uid == sender_id else p_second
            recipient_profile = p_first if first_uid == recipient_id else p_second

            # Enforce recipient's strict adoption rules: 8-pet cap, 8-day cooldown & Main Pet Love >= N!
            recipient_elig = evaluate_adoption_eligibility(cur, recipient_id, recipient_profile)
            if not recipient_elig["can_adopt"]:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Cannot accept gift yet: " + " ".join(recipient_elig["blocking_reasons"]),
                )
            recipient_is_first_pet = recipient_elig["owned_count"] == 0

            cur.execute(
                "SELECT * FROM public.v2_pets WHERE id = %s AND owner_id = %s FOR UPDATE",
                (pet_id, sender_id),
            )
            pet_row = fetch_one_dict(cur)
            if pet_row is None:
                cur.execute(
                    f"UPDATE {gifts_table} SET status = 'cancelled', resolved_at = now() WHERE id = %s",
                    (gift_id,),
                )
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="This companion is no longer available from the sender.",
                )

            # Verify sender won't be left with 0 companions
            cur.execute(
                "SELECT COUNT(*) AS cnt FROM public.v2_pets WHERE owner_id = %s",
                (sender_id,),
            )
            if int((fetch_one_dict(cur) or {}).get("cnt", 0)) <= 1:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="This companion is currently the sender's only companion and cannot be transferred.",
                )

            updated_recipient_profile = recipient_profile
            if coin_thank_you > 0:
                recipient_coins = int(recipient_profile.get("lucky_coins") or 0)
                if recipient_coins < coin_thank_you:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=(
                            f"You need {coin_thank_you} Golden Coins for the thank-you offering, "
                            f"and you currently have {recipient_coins}."
                        ),
                    )
                if _has_v2_3_1_profile_columns(cur):
                    cur.execute(
                        """
                        UPDATE public.v2_profiles
                        SET lucky_coins = lucky_coins - %s,
                            last_adoption_at = now()
                        WHERE user_id = %s
                        RETURNING *
                        """,
                        (coin_thank_you, recipient_id),
                    )
                else:
                    cur.execute(
                        """
                        UPDATE public.v2_profiles
                        SET lucky_coins = lucky_coins - %s
                        WHERE user_id = %s
                        RETURNING *
                        """,
                        (coin_thank_you, recipient_id),
                    )
                updated_recipient_profile = fetch_one_dict(cur)
                assert updated_recipient_profile is not None

                cur.execute(
                    """
                    UPDATE public.v2_profiles
                    SET lucky_coins = lucky_coins + %s
                    WHERE user_id = %s
                    """,
                    (coin_thank_you, sender_id),
                )
            elif _has_v2_3_1_profile_columns(cur):
                cur.execute(
                    """
                    UPDATE public.v2_profiles
                    SET last_adoption_at = now()
                    WHERE user_id = %s
                    RETURNING *
                    """,
                    (recipient_id,),
                )
                updated_recipient_profile = fetch_one_dict(cur)
                assert updated_recipient_profile is not None

            # Clear previous owner's private memories, chats & care logs before ownership transfer
            cur.execute("DELETE FROM public.v2_owner_facts WHERE pet_id = %s", (pet_id,))
            cur.execute("DELETE FROM public.v2_pet_messages WHERE pet_id = %s", (pet_id,))
            cur.execute("DELETE FROM public.v2_care_logs WHERE pet_id = %s", (pet_id,))

            cur.execute(
                "SELECT COUNT(*) AS cnt FROM public.v2_pets WHERE owner_id = %s AND is_active = TRUE",
                (recipient_id,),
            )
            recipient_has_active = int((fetch_one_dict(cur) or {}).get("cnt", 0)) > 0
            was_sender_active = bool(pet_row["is_active"])
            was_sender_main = bool(pet_row.get("is_main_pet", False))

            if _has_v2_3_1_love_columns(cur):
                cur.execute(
                    """
                    UPDATE public.v2_pets
                    SET owner_id = %s,
                        is_active = %s,
                        is_main_pet = %s,
                        is_favorite = FALSE,
                        love_score = %s,
                        last_interaction_at = now(),
                        updated_at = now()
                    WHERE id = %s
                    RETURNING *
                    """,
                    (recipient_id, not recipient_has_active, recipient_is_first_pet, DEFAULT_LOVE_SCORE, pet_id),
                )
            else:
                cur.execute(
                    """
                    UPDATE public.v2_pets
                    SET owner_id = %s,
                        is_active = %s,
                        is_favorite = FALSE,
                        updated_at = now()
                    WHERE id = %s
                    RETURNING *
                    """,
                    (recipient_id, not recipient_has_active, pet_id),
                )
            transferred_pet = fetch_one_dict(cur)
            assert transferred_pet is not None

            # Auto-promote sender's highest-Love remaining pet as Main Pet if they gifted their Main Pet
            if was_sender_main:
                _ensure_owner_has_main_pet(cur, sender_id)

            if was_sender_active:
                cur.execute(
                    """
                    SELECT id FROM public.v2_pets
                    WHERE owner_id = %s
                    ORDER BY created_at DESC, id DESC
                    LIMIT 1
                    """,
                    (sender_id,),
                )
                sender_next = fetch_one_dict(cur)
                if sender_next is not None:
                    cur.execute(
                        "UPDATE public.v2_pets SET is_active = TRUE WHERE id = %s AND owner_id = %s",
                        (int(sender_next["id"]), sender_id),
                    )

            sender_name = str(sender_profile.get("display_name") or "").strip() or "a fellow player"
            serial_num = max(1, int(transferred_pet.get("catalog_serial") or transferred_pet.get("combo_id") or 1))
            cur.execute(
                """
                INSERT INTO public.v2_care_logs (pet_id, owner_id, action, delta_affinity, note)
                VALUES (%s, %s, 'gift_received', 0, %s)
                """,
                (
                    pet_id,
                    recipient_id,
                    f"Welcomed {transferred_pet['name']} (#{serial_num:04d}) passed on by {sender_name}!",
                ),
            )

            welcome_text = build_welcome_message(transferred_pet)
            cur.execute(
                """
                INSERT INTO public.v2_pet_messages (
                    pet_id, owner_id, role, content, used_fallback, saved_fact_id
                )
                VALUES (%s, %s, 'pet', %s, FALSE, NULL)
                """,
                (pet_id, recipient_id, welcome_text),
            )

            cur.execute(
                f"""
                UPDATE {gifts_table}
                SET status = 'accepted', resolved_at = now()
                WHERE id = %s
                """,
                (gift_id,),
            )
            new_elig = evaluate_adoption_eligibility(cur, recipient_id, updated_recipient_profile)

    formatted_profile = _format_profile_response(updated_recipient_profile)
    coin_msg = f" (sent {coin_thank_you} Coin thank-you)" if coin_thank_you > 0 else ""
    return {
        "accepted": True,
        "gift_id": gift_id,
        "pet": enrich_pet_row(transferred_pet),
        "profile": formatted_profile["profile"],
        "adoption_eligibility": new_elig,
        "message": (
            f"Welcome home, {transferred_pet['name']} (#{serial_num:04d})! "
            f"Gift from {sender_name} accepted{coin_msg}."
        ),
    }


@app.post("/gifts/{gift_id}/decline", tags=["Gifts"])
def decline_companion_gift(
    gift_id: int,
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Decline an incoming gift offer, returning the companion cleanly to the sender."""
    with get_db() as conn:
        with conn.cursor() as cur:
            gifts_table = _resolve_gifts_table(cur)
            if not gifts_table:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pending gift not found.")
            _expire_stale_gifts(cur)
            cur.execute(
                f"""
                UPDATE {gifts_table}
                SET status = 'declined', resolved_at = now()
                WHERE id = %s AND recipient_id = %s AND status = 'pending'
                RETURNING id, pet_id
                """,
                (gift_id, owner_id),
            )
            updated = fetch_one_dict(cur)
            if updated is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Pending gift offer not found.",
                )

    return {
        "declined": True,
        "gift_id": int(updated["id"]),
        "message": "Gift offer declined — the companion stays safe with their owner.",
    }


@app.post("/gifts/{gift_id}/cancel", tags=["Gifts"])
def cancel_companion_gift(
    gift_id: int,
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Cancel an outgoing pending gift offer so the companion is unlocked again."""
    with get_db() as conn:
        with conn.cursor() as cur:
            gifts_table = _resolve_gifts_table(cur)
            if not gifts_table:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pending outgoing gift not found.")
            _expire_stale_gifts(cur)
            cur.execute(
                f"""
                UPDATE {gifts_table}
                SET status = 'cancelled', resolved_at = now()
                WHERE id = %s AND sender_id = %s AND status = 'pending'
                RETURNING id, pet_id
                """,
                (gift_id, owner_id),
            )
            updated = fetch_one_dict(cur)
            if updated is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Pending outgoing gift not found.",
                )

    return {
        "cancelled": True,
        "gift_id": int(updated["id"]),
        "message": "Gift offer cancelled — your companion is unlocked again.",
    }
