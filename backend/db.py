"""PostgreSQL database connection helpers for Supabase PgBouncer poolers.

All routes obtain database connections through `get_db()` so connections use
`prepare_threshold=None` (required for PgBouncer transaction mode on port 6543)
and clean commit/rollback/close semantics.
"""

from __future__ import annotations

from collections.abc import Generator
from contextlib import contextmanager
import logging
from typing import Any

import psycopg

from backend.config import SUPABASE_DB_URL

logger = logging.getLogger(__name__)


@contextmanager
def get_db() -> Generator[psycopg.Connection[Any], None, None]:
    """Yield a psycopg connection configured safely for Supabase PgBouncer.

    Commits automatically if the `with` block exits cleanly, rolls back on any
    exception, and always closes the connection in `finally`.
    """
    if not SUPABASE_DB_URL:
        raise RuntimeError(
            "SUPABASE_DB_URL is not configured. Check backend/.env before starting the API."
        )

    conn = psycopg.connect(
        SUPABASE_DB_URL,
        prepare_threshold=None,
        connect_timeout=10,
    )
    try:
        yield conn
        conn.commit()
    except Exception:
        try:
            conn.rollback()
        except Exception:
            logger.exception("Failed to roll back database transaction cleanly.")
        raise
    finally:
        conn.close()


def fetch_one_dict(cur: psycopg.Cursor[Any]) -> dict[str, Any] | None:
    """Fetch one row from a cursor and map column names to a plain Python dict."""
    row = cur.fetchone()
    if row is None or cur.description is None:
        return None
    columns = [col.name for col in cur.description]
    return dict(zip(columns, row))


def fetch_all_dicts(cur: psycopg.Cursor[Any]) -> list[dict[str, Any]]:
    """Fetch all remaining rows from a cursor as a list of plain Python dicts."""
    rows = cur.fetchall()
    if not rows or cur.description is None:
        return []
    columns = [col.name for col in cur.description]
    return [dict(zip(columns, row)) for row in rows]


def ping_db() -> bool:
    """Return True if a quick `SELECT 1` succeeds against Supabase Postgres."""
    if not SUPABASE_DB_URL:
        return False
    try:
        with get_db() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT 1")
                row = cur.fetchone()
                return bool(row and row[0] == 1)
    except Exception as exc:
        logger.warning("Database health ping failed: %s", exc)
        return False


def check_v2_1_schema() -> bool:
    """Return True if `public.v2_pets` already includes the v2.1 `collar_color` column."""
    if not SUPABASE_DB_URL:
        return False
    try:
        with get_db() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT 1
                    FROM information_schema.columns
                    WHERE table_schema = 'public'
                      AND table_name = 'v2_pets'
                      AND column_name = 'collar_color'
                    LIMIT 1
                    """
                )
                return cur.fetchone() is not None
    except Exception as exc:
        logger.warning("Schema v2.1 column check failed: %s", exc)
        return False


def check_v2_2_schema() -> bool:
    """Return True if v2.2 Phase 1 migration (`v2_profiles` + cooldown columns) is applied."""
    if not SUPABASE_DB_URL:
        return False
    try:
        with get_db() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT
                        to_regclass('public.v2_profiles') IS NOT NULL AS has_profiles,
                        EXISTS (
                            SELECT 1
                            FROM information_schema.columns
                            WHERE table_schema = 'public'
                              AND table_name = 'v2_pets'
                              AND column_name = 'daily_feed_count'
                        ) AS has_cooldowns,
                        EXISTS (
                            SELECT 1
                            FROM information_schema.columns
                            WHERE table_schema = 'public'
                              AND table_name = 'v2_pets'
                              AND column_name = 'bond_xp'
                        ) AS has_bond_xp
                    """
                )
                row = fetch_one_dict(cur)
                return bool(
                    row
                    and row.get("has_profiles")
                    and row.get("has_cooldowns")
                    and row.get("has_bond_xp")
                )
    except Exception as exc:
        logger.warning("Schema v2.2 check failed: %s", exc)
        return False


def check_v2_2_phase2_schema() -> bool:
    """Return True if v2.2 Phase 2 migration (`trait_xp_json` column) is applied."""
    if not SUPABASE_DB_URL:
        return False
    try:
        with get_db() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT 1
                    FROM information_schema.columns
                    WHERE table_schema = 'public'
                      AND table_name = 'v2_pets'
                      AND column_name = 'trait_xp_json'
                    LIMIT 1
                    """
                )
                return cur.fetchone() is not None
    except Exception as exc:
        logger.warning("Schema v2.2 Phase 2 check failed: %s", exc)
        return False


def check_v2_2_phase4_schema() -> bool:
    """Return True if Phase 4 social tables (`v2_plaza_messages`, `v2_board_posts`, etc.) exist."""
    if not SUPABASE_DB_URL:
        return False
    try:
        with get_db() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT
                        to_regclass('public.v2_plaza_messages') IS NOT NULL AS has_plaza,
                        to_regclass('public.v2_pet_friendships') IS NOT NULL AS has_friends,
                        to_regclass('public.v2_board_posts') IS NOT NULL AS has_posts,
                        to_regclass('public.v2_board_reports') IS NOT NULL AS has_reports
                    """
                )
                row = fetch_one_dict(cur)
                return bool(
                    row
                    and row.get("has_plaza")
                    and row.get("has_friends")
                    and row.get("has_posts")
                    and row.get("has_reports")
                )
    except Exception as exc:
        logger.warning("Schema v2.2 Phase 4 check failed: %s", exc)
        return False


def check_v2_3_schema() -> bool:
    """Return True if v2.3.1 Kounkaie World migration is applied."""
    if not SUPABASE_DB_URL:
        return False
    try:
        with get_db() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT
                        EXISTS (
                            SELECT 1
                            FROM information_schema.columns
                            WHERE table_schema = 'public'
                              AND table_name = 'v2_pets'
                              AND column_name = 'catalog_serial'
                        ) AS has_serial,
                        EXISTS (
                            SELECT 1
                            FROM information_schema.columns
                            WHERE table_schema = 'public'
                              AND table_name = 'v2_pets'
                              AND column_name = 'love_score'
                        ) AS has_love,
                        EXISTS (
                            SELECT 1
                            FROM information_schema.columns
                            WHERE table_schema = 'public'
                              AND table_name = 'v2_pets'
                              AND column_name = 'is_main_pet'
                        ) AS has_main_pet,
                        EXISTS (
                            SELECT 1
                            FROM information_schema.columns
                            WHERE table_schema = 'public'
                              AND table_name = 'v2_profiles'
                              AND column_name = 'home_return_count'
                        ) AS has_travel_economy,
                        to_regclass('public.companion_gifts') IS NOT NULL AS has_gifts,
                        to_regclass('public.region_stock_alerts') IS NOT NULL AS has_alerts
                    """
                )
                row = fetch_one_dict(cur)
                return bool(
                    row
                    and row.get("has_serial")
                    and row.get("has_love")
                    and row.get("has_main_pet")
                    and row.get("has_travel_economy")
                    and row.get("has_gifts")
                    and row.get("has_alerts")
                )
    except Exception as exc:
        logger.warning("Schema v2.3.1 check failed: %s", exc)
        return False
