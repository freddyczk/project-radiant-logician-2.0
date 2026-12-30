-- =============================================================================
-- Tama-Neko v2.2 (Lucky Tails Sanctuary) — Supabase PostgreSQL Schema
-- =============================================================================
-- Safe to re-run (idempotent) and isolated from v1 tables via the `v2_` prefix.
-- All objects live in the `public` schema and reference `auth.users(id)`.
-- If upgrading an existing v2.1 / v2.2 database, run:
--   1) `backend/migrations/v2_2_phase1.sql`
--   2) `backend/migrations/v2_2_phase2.sql`
--
-- Security / RLS Note:
--   Row Level Security (RLS) is intentionally left disabled by default because
--   the FastAPI backend connects via the server-side Supabase Postgres pooler
--   role and enforces `owner_id = authenticated_user_id` on every SQL query.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Trigger helper to automatically update `updated_at` on row updates
-- -----------------------------------------------------------------------------
create or replace function public.v2_set_updated_at()
returns trigger
language plpgsql
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. public.v2_profiles — User economy, daily check-in streak, and PDPA consent
-- -----------------------------------------------------------------------------
create table if not exists public.v2_profiles (
    user_id uuid primary key references auth.users(id) on delete cascade,
    display_name text not null default '',
    lucky_coins integer not null default 88 check (lucky_coins >= 0),
    last_checkin_date date,
    checkin_streak integer not null default 0 check (checkin_streak >= 0),
    avatar_config jsonb not null default '{}'::jsonb,
    networking_profile jsonb not null default '{}'::jsonb,
    consent_accepted_at timestamptz,
    consent_version text not null default 'v2.2-my-beta',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 3. public.v2_pets — 12 SEA/East Asia lucky pets (5,400 combos, Lv 1..88, 8 traits)
-- -----------------------------------------------------------------------------
create table if not exists public.v2_pets (
    id bigint generated always as identity primary key,
    owner_id uuid not null references auth.users(id) on delete cascade,
    name text not null check (char_length(trim(name)) between 1 and 40),
    species text not null check (
        species in (
            'cat', 'oyen', 'scottish_fold', 'shiba', 'corgi', 'pomeranian',
            'arowana', 'goldfish', 'sugar_glider', 'hedgehog', 'rabbit', 'tortoise',
            'dove', 'hamster'
        )
    ),
    tier text not null default 'standard' check (tier in ('standard')),
    trait_primary text not null,
    trait_secondary text not null,
    trait_tertiary text not null,
    collar_color text not null default 'crimson_red' check (
        collar_color in ('crimson_red', 'imperial_gold', 'jade_green', 'royal_navy', 'blossom_pink')
    ),
    combo_id integer not null check (combo_id between 1 and 5400),
    appearance_code text not null,
    affinity integer not null default 50 check (affinity between 0 and 100),
    fortune_level integer not null default 1 check (fortune_level between 1 and 88),
    bond_xp integer not null default 0 check (bond_xp >= 0),
    adopted_at timestamptz not null default now(),
    gender text not null default 'female',
    primary_trait text not null default 'Prosperous',
    traits_json jsonb not null default '{"Prosperous":1,"Playful":1,"Loyal":1,"Gentle":1,"Curious":1,"Bold":1,"Wise":1,"Charming":1}'::jsonb,
    trait_xp_json jsonb not null default '{"Prosperous":0,"Playful":0,"Loyal":0,"Gentle":0,"Curious":0,"Bold":0,"Wise":0,"Charming":0}'::jsonb,
    daily_feed_count integer not null default 0,
    last_feed_date date,
    play_burst_count integer not null default 0,
    play_rest_until timestamptz,
    last_focus_at timestamptz,
    last_pet_at timestamptz,
    is_active boolean not null default false,
    is_favorite boolean not null default false,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 4. public.v2_owner_facts — Owner memories known by a specific pet
-- -----------------------------------------------------------------------------
create table if not exists public.v2_owner_facts (
    id bigint generated always as identity primary key,
    pet_id bigint not null references public.v2_pets(id) on delete cascade,
    owner_id uuid not null references auth.users(id) on delete cascade,
    category text not null check (category in ('Hobby', 'Job', 'Family', 'Habit', 'Goal', 'Personal')),
    detail text not null check (char_length(trim(detail)) between 1 and 240),
    source text not null default 'manual' check (source in ('manual', 'chat_ai')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 5. public.v2_pet_messages — Conversation history between owner and pet
-- -----------------------------------------------------------------------------
create table if not exists public.v2_pet_messages (
    id bigint generated always as identity primary key,
    pet_id bigint not null references public.v2_pets(id) on delete cascade,
    owner_id uuid not null references auth.users(id) on delete cascade,
    role text not null check (role in ('user', 'pet')),
    content text not null,
    used_fallback boolean not null default false,
    saved_fact_id bigint references public.v2_owner_facts(id) on delete set null,
    created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 6. public.v2_care_logs — Care actions (feed, pet, play, bless, chat, adopt, level_up)
-- -----------------------------------------------------------------------------
create table if not exists public.v2_care_logs (
    id bigint generated always as identity primary key,
    pet_id bigint not null references public.v2_pets(id) on delete cascade,
    owner_id uuid not null references auth.users(id) on delete cascade,
    action text not null,
    delta_affinity integer not null default 0,
    note text not null default '',
    created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 7. Indexes for fast owner-scoped and pet-scoped lookups
-- -----------------------------------------------------------------------------
create index if not exists idx_v2_pets_owner_id
    on public.v2_pets (owner_id);

create index if not exists idx_v2_pets_combo_id
    on public.v2_pets (combo_id);

create index if not exists idx_v2_pets_owner_active
    on public.v2_pets (owner_id, is_active);

create index if not exists idx_v2_owner_facts_owner_id
    on public.v2_owner_facts (owner_id);

create index if not exists idx_v2_owner_facts_pet_id
    on public.v2_owner_facts (pet_id);

create index if not exists idx_v2_pet_messages_owner_id
    on public.v2_pet_messages (owner_id);

create index if not exists idx_v2_pet_messages_pet_id
    on public.v2_pet_messages (pet_id);

create index if not exists idx_v2_pet_messages_pet_created
    on public.v2_pet_messages (pet_id, created_at);

create index if not exists idx_v2_care_logs_owner_id
    on public.v2_care_logs (owner_id);

create index if not exists idx_v2_care_logs_pet_id
    on public.v2_care_logs (pet_id);

create index if not exists idx_v2_care_logs_pet_created
    on public.v2_care_logs (pet_id, created_at desc);

-- -----------------------------------------------------------------------------
-- 8. Auto-update `updated_at` triggers (idempotent drop + create)
-- -----------------------------------------------------------------------------
drop trigger if exists trg_v2_profiles_updated_at on public.v2_profiles;
create trigger trg_v2_profiles_updated_at
before update on public.v2_profiles
for each row
execute function public.v2_set_updated_at();

drop trigger if exists trg_v2_pets_updated_at on public.v2_pets;
create trigger trg_v2_pets_updated_at
before update on public.v2_pets
for each row
execute function public.v2_set_updated_at();

drop trigger if exists trg_v2_owner_facts_updated_at on public.v2_owner_facts;
create trigger trg_v2_owner_facts_updated_at
before update on public.v2_owner_facts
for each row
execute function public.v2_set_updated_at();
