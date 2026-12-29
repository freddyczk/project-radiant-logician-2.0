"""FastAPI application entrypoint for Tama-Neko 2.1 — Realistic Lucky Pet Sanctuary.

Wires together:
- Supabase Auth (signup, login, Bearer JWT verification)
- Supabase PostgreSQL (`public.v2_*` tables via `backend/db.py`)
- Deterministic 3,600-combination realistic pet catalog (`backend/catalog.py`)
- Level 1..88 Grounded Practical Wisdom & Probability Engine (`backend/ai.py`)
"""

from __future__ import annotations

from datetime import datetime, timezone
import json
import logging
from typing import Any, Literal, Optional
from uuid import UUID

from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import psycopg

from backend.ai import (
    LOW_BOND_THRESHOLD,
    build_welcome_message,
    compute_insight_probability,
    generate_pet_reply,
)
from backend.auth import get_current_user_id, login_user, signup_user
from backend.catalog import (
    DEFAULT_COLLAR_COLOR,
    MAX_PET_LEVEL,
    TOTAL_COMBINATIONS,
    get_catalog_summary,
    list_all_combinations,
    resolve_by_combo_id,
    validate_and_resolve_appearance,
)
from backend.config import CORS_ORIGINS, is_gemini_configured, missing_env_vars
from backend.db import (
    check_v2_1_schema,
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
    PetCreateRequest,
    PetUpdateRequest,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("tama_neko_v2")

app = FastAPI(
    title="Tama-Neko 2.0 — Project Radiant Logician API",
    version="2.1.0",
    description=(
        "Realistic 8-species lucky pet sanctuary & grounded practical wisdom companion "
        "backed by Supabase PostgreSQL (v2_ tables), Supabase Auth JWT, a 3,600-combo "
        "catalog, Level 1–88 progression, and Gemini 3.5 Flash Lite."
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

# Whitelisted care actions: (affinity_boost, level_boost, grounded_note).
CARE_ACTION_CONFIG: dict[str, tuple[int, int, str]] = {
    "feed": (10, 1, "Shared a fresh, healthy treat"),
    "pet": (5, 1, "Enjoyed gentle pats and quiet rest"),
    "play": (8, 1, "Played together in the sunlit yard"),
    "bless": (6, 1, "Practiced calm daily focus together"),
}

# Whitelisted ORDER BY clauses for GET /pets (prevents SQL injection).
PET_SORT_CLAUSES: dict[str, str] = {
    "newest": "created_at DESC, id DESC",
    "affinity": "affinity DESC, id DESC",
    "level": "fortune_level DESC, affinity DESC, id DESC",
    "combo_id": "combo_id ASC, id ASC",
}


# -----------------------------------------------------------------------------
# Global database error handlers (log clearly, never swallow errors silently)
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
                "A database error occurred while processing your request. "
                "Ensure backend/schema.sql or backend/migration_v2_1.sql has been applied."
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
# Small reusable domain helpers
# -----------------------------------------------------------------------------
def clamp_level(value: int) -> int:
    """Keep pet level cleanly within 1..88."""
    return max(1, min(MAX_PET_LEVEL, int(value)))


def enrich_pet_row(pet: dict[str, Any]) -> dict[str, Any]:
    """Attach catalog labels/colors/story, `level` alias, and Lucky Insight odds."""
    enriched = dict(pet)
    collar = str(enriched.get("collar_color") or DEFAULT_COLLAR_COLOR)
    enriched["collar_color"] = collar

    level = clamp_level(int(enriched.get("fortune_level", 1)))
    affinity = max(0, min(100, int(enriched.get("affinity", 50))))
    enriched["fortune_level"] = level
    enriched["level"] = level
    enriched["affinity"] = affinity

    # Prefer resolving from actual trait columns so migrated rows always match.
    appearance: dict[str, Any] | None = None
    try:
        appearance = validate_and_resolve_appearance(
            species=str(enriched.get("species", "")),
            trait_primary=str(enriched.get("trait_primary", "")),
            trait_secondary=str(enriched.get("trait_secondary", "")),
            trait_tertiary=str(enriched.get("trait_tertiary", "")),
            collar_color=collar,
        )
    except ValueError:
        combo_id = enriched.get("combo_id")
        if isinstance(combo_id, int) and 1 <= combo_id <= TOTAL_COMBINATIONS:
            appearance = resolve_by_combo_id(combo_id)

    if appearance is not None:
        enriched["labels"] = appearance["labels"]
        enriched["colors"] = appearance["colors"]
        enriched["species_info"] = appearance["species_info"]

    odds = compute_insight_probability(level=level, affinity=affinity)
    enriched["insight_chance_label"] = odds["insight_chance_label"]
    enriched["insight_chance_percent"] = odds["insight_chance_percent"]
    enriched["care_penalty_active"] = odds["care_penalty_active"]
    enriched["wisdom_tier"] = odds["wisdom_tier"]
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


def _json_default(value: Any) -> str:
    """Serialize datetime and UUID objects cleanly for JSON downloads."""
    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, UUID):
        return str(value)
    return str(value)


# -----------------------------------------------------------------------------
# 1. Health & Catalog (Public)
# -----------------------------------------------------------------------------
@app.get("/health", tags=["System"])
def health_check() -> dict[str, Any]:
    """Report API status, DB connectivity, v2.1 migration status, Gemini readiness, and catalog size."""
    missing = missing_env_vars()
    db_ok = ping_db()
    return {
        "status": "ok",
        "db_connected": db_ok,
        "schema_v2_1_ready": check_v2_1_schema() if db_ok else False,
        "gemini_configured": is_gemini_configured(),
        "missing_env_count": len(missing),
        "missing_env_vars": missing,
        "catalog_total": TOTAL_COMBINATIONS,
        "max_level": MAX_PET_LEVEL,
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
    """Return the full 3,600-combo realistic pet catalog, stories, swatches, and suggested names."""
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
# 2. Authentication (Supabase Auth)
# -----------------------------------------------------------------------------
@app.post("/auth/signup", tags=["Auth"])
def auth_signup(payload: AuthRequest) -> dict[str, Any]:
    """Create a new user account via Supabase Auth."""
    return signup_user(payload.email, payload.password)


@app.post("/auth/login", tags=["Auth"])
def auth_login(payload: AuthRequest) -> dict[str, Any]:
    """Log in with email + password and receive a Bearer JWT access token."""
    return login_user(payload.email, payload.password)


# -----------------------------------------------------------------------------
# 3. Pets CRUD & Care Actions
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
    }


@app.post("/pets", status_code=status.HTTP_201_CREATED, tags=["Pets"])
def create_pet(
    payload: PetCreateRequest,
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Adopt a new realistic lucky pet from the 3,600-combination catalog (starts at Level 1)."""
    try:
        appearance = validate_and_resolve_appearance(
            species=payload.species,
            trait_primary=payload.trait_primary,
            trait_secondary=payload.trait_secondary,
            trait_tertiary=payload.trait_tertiary,
            collar_color=payload.collar_color,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    initial_affinity = 50
    initial_level = 1  # Starts at Level 1 (1/88 Lucky Insight odds) and grows to Level 88.

    with get_db() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id, name FROM public.v2_pets WHERE owner_id = %s AND combo_id = %s",
                (owner_id, appearance["combo_id"]),
            )
            existing = fetch_one_dict(cur)
            if existing is not None:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        f"You already adopted combo #{appearance['combo_id']} "
                        f"({appearance['appearance_code']}) as '{existing['name']}'. "
                        f"Choose another look from the {TOTAL_COMBINATIONS:,} combinations."
                    ),
                )

            if payload.set_active:
                cur.execute(
                    "UPDATE public.v2_pets SET is_active = FALSE "
                    "WHERE owner_id = %s AND is_active = TRUE",
                    (owner_id,),
                )

            try:
                cur.execute(
                    """
                    INSERT INTO public.v2_pets (
                        owner_id, name, species, tier,
                        trait_primary, trait_secondary, trait_tertiary, collar_color,
                        combo_id, appearance_code,
                        affinity, fortune_level, is_active, is_favorite
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, FALSE)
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
                        payload.set_active,
                    ),
                )
            except psycopg.errors.UniqueViolation as exc:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        f"Duplicate appearance combo #{appearance['combo_id']} "
                        f"({appearance['appearance_code']}) for your account."
                    ),
                ) from exc

            pet_row = fetch_one_dict(cur)
            assert pet_row is not None
            pet_id = pet_row["id"]

            adopt_note = (
                f"Adopted {pet_row['name']} ({appearance['labels']['summary']}, "
                f"#{appearance['combo_id']}/{TOTAL_COMBINATIONS})"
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

    return {
        "pet": enrich_pet_row(pet_row),
        "welcome_message": welcome_msg,
    }


@app.get("/pets/{pet_id}", tags=["Pets"])
def get_pet_detail(
    pet_id: int,
    owner_id: str = Depends(get_current_user_id),
) -> dict[str, Any]:
    """Return a single owned pet enriched with catalog metadata, odds, fact_count, and message_count."""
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
    """Rename, re-customize appearance (including collar_color), toggle flags, update stats, or perform care."""
    provided_fields = payload.model_dump(exclude_none=True)
    if not provided_fields:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide at least one field or care action to update.",
        )

    with get_db() as conn:
        with conn.cursor() as cur:
            current = get_owned_pet_or_404(cur, pet_id, owner_id)

            set_clauses: list[str] = []
            params: list[Any] = []
            care_log_row: dict[str, Any] | None = None

            if payload.name is not None:
                set_clauses.append("name = %s")
                params.append(payload.name)

            # Re-validate appearance if any species/coat/pattern/accessory/collar field was sent.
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

                if resolved_appearance["combo_id"] != current["combo_id"]:
                    cur.execute(
                        "SELECT id, name FROM public.v2_pets "
                        "WHERE owner_id = %s AND combo_id = %s AND id <> %s",
                        (owner_id, resolved_appearance["combo_id"], pet_id),
                    )
                    conflict = fetch_one_dict(cur)
                    if conflict is not None:
                        raise HTTPException(
                            status_code=status.HTTP_409_CONFLICT,
                            detail=(
                                f"You already own combo #{resolved_appearance['combo_id']} "
                                f"({resolved_appearance['appearance_code']}) as '{conflict['name']}'. "
                                f"Choose a different appearance."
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

            # Track affinity & level changes cleanly (care action and/or explicit values).
            new_affinity = int(current["affinity"])
            new_level = clamp_level(int(current["fortune_level"]))
            stats_updated = False

            if payload.affinity is not None:
                new_affinity = max(0, min(100, int(payload.affinity)))
                stats_updated = True

            explicit_level = payload.level if payload.level is not None else payload.fortune_level
            if explicit_level is not None:
                new_level = clamp_level(explicit_level)
                stats_updated = True

            if payload.action is not None:
                aff_boost, lvl_boost, action_desc = CARE_ACTION_CONFIG[payload.action]
                old_affinity = new_affinity
                old_level = new_level
                new_affinity = min(100, old_affinity + aff_boost)
                actual_delta = new_affinity - old_affinity
                new_level = clamp_level(old_level + lvl_boost)
                level_delta = new_level - old_level
                stats_updated = True

                parts: list[str] = []
                if actual_delta > 0:
                    parts.append(f"+{actual_delta} bond")
                else:
                    parts.append("max 100 bond")
                if level_delta > 0:
                    parts.append(f"Lv.{new_level}")
                note = f"{action_desc} ({', '.join(parts)})"

                cur.execute(
                    """
                    INSERT INTO public.v2_care_logs (pet_id, owner_id, action, delta_affinity, note)
                    VALUES (%s, %s, %s, %s, %s)
                    RETURNING *
                    """,
                    (pet_id, owner_id, payload.action, actual_delta, note),
                )
                care_log_row = fetch_one_dict(cur)

            if stats_updated:
                set_clauses.extend(["affinity = %s", "fortune_level = %s"])
                params.extend([new_affinity, new_level])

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
            assert updated_row is not None

    return {
        "pet": enrich_pet_row(updated_row),
        "care_log": care_log_row,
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
# 4. Owner Facts (Pet Memories) CRUD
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
# 5. Chat Messages & Grounded Wisdom Companion Chat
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
    """Chat with a pet: animal sound + action normally, or rare Gemini Lucky Insight (1/88..1/8)."""
    # Phase A: Short DB read so no Postgres connection stays open during Gemini latency.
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

    # Phase B: Run probability roll and (only on Lucky Insight hits) call Gemini.
    enriched_pet_for_ai = enrich_pet_row(pet_row)
    ai_result = generate_pet_reply(
        pet=enriched_pet_for_ai,
        facts=facts,
        recent_messages=recent_messages,
        user_message=payload.message,
    )

    # Phase C: Persist messages, optional extracted fact, affinity/level progress, and care log.
    with get_db() as conn:
        with conn.cursor() as cur:
            current_pet = get_owned_pet_or_404(cur, pet_id, owner_id)

            # 1. Save user message.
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

            # 2. Auto-save extracted fact if new (skip exact case-insensitive duplicate).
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

            # 3. Bump affinity by +2 (capped at 100); well-bonded pets also grow +1 Level (up to 88).
            old_affinity = int(current_pet["affinity"])
            old_level = clamp_level(int(current_pet["fortune_level"]))
            new_affinity = min(100, old_affinity + 2)
            actual_delta = new_affinity - old_affinity
            new_level = (
                clamp_level(old_level + 1)
                if new_affinity >= LOW_BOND_THRESHOLD
                else old_level
            )

            cur.execute(
                """
                UPDATE public.v2_pets
                SET affinity = %s, fortune_level = %s
                WHERE id = %s AND owner_id = %s
                RETURNING *
                """,
                (new_affinity, new_level, pet_id, owner_id),
            )
            updated_pet = fetch_one_dict(cur)
            assert updated_pet is not None

            # 4. Log 'chat' care event.
            chat_note = (
                f"Chatted with {updated_pet['name']} (+{actual_delta} bond)"
                if actual_delta > 0
                else f"Chatted with {updated_pet['name']} (max bond)"
            )
            if ai_result["is_lucky_insight"]:
                chat_note += f" • Lucky Insight ({ai_result['insight_chance_label']})"
            if saved_fact is not None:
                chat_note += f" • Remembered [{saved_fact['category']}]"

            cur.execute(
                """
                INSERT INTO public.v2_care_logs (pet_id, owner_id, action, delta_affinity, note)
                VALUES (%s, %s, 'chat', %s, %s)
                """,
                (pet_id, owner_id, actual_delta, chat_note),
            )

            # 5. Save pet reply linking saved_fact_id if one was stored.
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

    return {
        "reply": ai_result["reply"],
        "pet": enrich_pet_row(updated_pet),
        "saved_fact": saved_fact,
        "used_fallback": bool(ai_result["used_fallback"]),
        "is_lucky_insight": bool(ai_result["is_lucky_insight"]),
        "insight_chance_label": ai_result["insight_chance_label"],
        "insight_chance_percent": ai_result["insight_chance_percent"],
        "care_penalty_active": bool(ai_result["care_penalty_active"]),
        "wisdom_tier": ai_result["wisdom_tier"],
        "user_message_id": user_message_id,
        "pet_message_id": pet_message_id,
    }


# -----------------------------------------------------------------------------
# 6. Care Logs & Sanctuary Export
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
    """Return a downloadable JSON snapshot of all owner pets, facts, and counts."""
    with get_db() as conn:
        with conn.cursor() as cur:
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
        "app": "Tama-Neko 2.1 — Realistic Lucky Pet Sanctuary",
        "owner_id": owner_id,
        "summary": {
            "pet_count": len(exported_pets),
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
            "Content-Disposition": 'attachment; filename="tama-neko-2-sanctuary-export.json"'
        },
    )
