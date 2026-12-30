-- =============================================================================
-- Tama-Neko v2.2 Phase 1 Migration — Lucky Tails Sanctuary
-- =============================================================================
-- Idempotent SQL safe to paste & re-run in the Supabase SQL Editor.
-- Preserves all existing v2.1 pets, facts, messages, and care logs intact.
-- =============================================================================

begin;

-- Ensure updated_at trigger helper exists (safe if already present from v2.0/v2.1)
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
-- 1. Create public.v2_profiles (economy, daily check-in streak, PDPA consent)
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

drop trigger if exists trg_v2_profiles_updated_at on public.v2_profiles;
create trigger trg_v2_profiles_updated_at
before update on public.v2_profiles
for each row
execute function public.v2_set_updated_at();

-- Auto-provision profiles with 88 Lucky Coins for existing v2.1 pet owners
insert into public.v2_profiles (user_id, lucky_coins, consent_version)
select distinct p.owner_id, 88, 'v2.2-my-beta'
from public.v2_pets p
where p.owner_id is not null
on conflict (user_id) do nothing;

-- -----------------------------------------------------------------------------
-- 2. Add v2.2 columns to public.v2_pets (IF NOT EXISTS — preserves all v2.1 pets)
-- -----------------------------------------------------------------------------
alter table public.v2_pets
    add column if not exists adopted_at timestamptz not null default now(),
    add column if not exists gender text not null default 'female',
    add column if not exists primary_trait text not null default 'Prosperous',
    add column if not exists traits_json jsonb not null default '{"Prosperous":1,"Playful":1,"Loyal":1,"Gentle":1,"Curious":1,"Bold":1,"Wise":1,"Charming":1}'::jsonb,
    add column if not exists bond_xp integer not null default 0,
    add column if not exists daily_feed_count integer not null default 0,
    add column if not exists last_feed_date date,
    add column if not exists play_burst_count integer not null default 0,
    add column if not exists play_rest_until timestamptz,
    add column if not exists last_focus_at timestamptz,
    add column if not exists last_pet_at timestamptz;

-- Backfill adopted_at from created_at for existing v2.1 pets if they differ only on first migration
update public.v2_pets
set adopted_at = created_at
where created_at is not null
  and adopted_at > created_at;

commit;
