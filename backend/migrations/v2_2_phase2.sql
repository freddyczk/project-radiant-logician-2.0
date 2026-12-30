-- =============================================================================
-- Tama-Neko v2.2 Phase 2 Migration — 12 SEA/East Asia Species, 8 Traits & Wishing Bowl
-- =============================================================================
-- Idempotent SQL safe to paste & re-run in the Supabase SQL Editor.
-- Preserves all existing v2.1 and v2.2 Phase 1 pets, facts, messages, and logs.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Ensure trait XP tracking column exists on public.v2_pets
-- -----------------------------------------------------------------------------
alter table public.v2_pets
    add column if not exists trait_xp_json jsonb not null default '{"Prosperous":0,"Playful":0,"Loyal":0,"Gentle":0,"Curious":0,"Bold":0,"Wise":0,"Charming":0}'::jsonb;

-- Ensure gender & primary_trait defaults exist cleanly on any older rows
update public.v2_pets
set gender = 'female'
where gender is null or gender not in ('male', 'female', 'neutral');

update public.v2_pets
set primary_trait = 'Prosperous'
where primary_trait is null or trim(primary_trait) = '';

-- -----------------------------------------------------------------------------
-- 2. Drop legacy species / combo_id CHECK constraints & owner+combo UNIQUE constraint
--    so all 12 regional species (5,400 combos) and Wishing Bowl rolls work seamlessly
-- -----------------------------------------------------------------------------
do $$
declare
    con record;
begin
    -- Drop any existing CHECK constraints referencing species or combo_id
    for con in
        select c.conname
        from pg_constraint c
        join pg_class t on t.oid = c.conrelid
        join pg_namespace n on n.oid = t.relnamespace
        where n.nspname = 'public'
          and t.relname = 'v2_pets'
          and c.contype = 'c'
          and (
              pg_get_constraintdef(c.oid) ilike '%species%'
              or pg_get_constraintdef(c.oid) ilike '%combo_id%'
          )
    loop
        execute format('alter table public.v2_pets drop constraint if exists %I', con.conname);
    end loop;

    -- Drop UNIQUE(owner_id, combo_id) so Wishing Bowl random rolls never hit 409 collisions
    for con in
        select c.conname
        from pg_constraint c
        join pg_class t on t.oid = c.conrelid
        join pg_namespace n on n.oid = t.relnamespace
        where n.nspname = 'public'
          and t.relname = 'v2_pets'
          and c.contype = 'u'
          and pg_get_constraintdef(c.oid) ilike '%combo_id%'
    loop
        execute format('alter table public.v2_pets drop constraint if exists %I', con.conname);
    end loop;
end $$;

-- Re-add updated v2.2 Phase 2 CHECK constraints (includes legacy dove/hamster for existing pets)
alter table public.v2_pets
    add constraint v2_pets_species_v22_check check (
        species in (
            'cat', 'oyen', 'scottish_fold', 'shiba', 'corgi', 'pomeranian',
            'arowana', 'goldfish', 'sugar_glider', 'hedgehog', 'rabbit', 'tortoise',
            'dove', 'hamster'
        )
    );

alter table public.v2_pets
    add constraint v2_pets_combo_id_v22_check check (combo_id between 1 and 5400);

-- -----------------------------------------------------------------------------
-- 3. Ensure v2_profiles avatar_config & networking_profile JSONB columns exist
-- -----------------------------------------------------------------------------
alter table public.v2_profiles
    add column if not exists avatar_config jsonb not null default '{}'::jsonb,
    add column if not exists networking_profile jsonb not null default '{}'::jsonb;

commit;
