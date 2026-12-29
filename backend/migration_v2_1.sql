-- =============================================================================
-- Tama-Neko 2.1 Migration (Idempotent — Safe to Paste & Re-Run in Supabase SQL Editor)
-- =============================================================================
-- Upgrades `public.v2_pets` from v2.0 (888 combos, level 1..10) to v2.1:
--   * Adds `collar_color text not null default 'crimson_red'` if missing
--   * Updates CHECK constraints for:
--       - 8 realistic lucky species (cat, rabbit, shiba, dove, goldfish, tortoise, hamster, hedgehog)
--       - combo_id range 1..3600
--       - fortune_level (level) range 1..88
--       - collar_color valid palette
--   * Safely remaps any legacy v2.0 test pet rows so constraint creation never fails
--   * Leaves all v1 tables untouched
-- =============================================================================

begin;

-- 1. Add collar_color column if missing
alter table public.v2_pets
    add column if not exists collar_color text not null default 'crimson_red';

-- 2. Dynamically drop any old CHECK constraints on species, tier, combo_id,
--    fortune_level, level, or collar_color (handles both auto-named & named checks)
do $$
declare
    rec record;
begin
    for rec in
        select c.conname
        from pg_constraint c
        where c.conrelid = 'public.v2_pets'::regclass
          and c.contype = 'c'
          and (
              pg_get_constraintdef(c.oid) ~* '\m(species|tier|combo_id|fortune_level|level|collar_color)\M'
          )
    loop
        execute format('alter table public.v2_pets drop constraint if exists %I', rec.conname);
    end loop;
end;
$$;

-- 3. Safely normalize any legacy v2.0 rows before applying the new strict CHECK constraints
update public.v2_pets
set
    species = case species
        when 'cat' then 'cat'
        when 'rabbit' then 'rabbit'
        when 'shiba' then 'shiba'
        when 'dove' then 'dove'
        when 'goldfish' then 'goldfish'
        when 'tortoise' then 'tortoise'
        when 'hamster' then 'hamster'
        when 'hedgehog' then 'hedgehog'
        when 'fox' then 'shiba'
        when 'bird' then 'dove'
        when 'owl' then 'dove'
        when 'dragon' then 'goldfish'
        else 'cat'
    end,
    tier = 'standard',
    trait_primary = case trait_primary
        when 'ivory_cream' then 'ivory_cream'
        when 'warm_ginger' then 'warm_ginger'
        when 'chestnut_brown' then 'chestnut_brown'
        when 'slate_black' then 'slate_black'
        when 'silver_grey' then 'silver_grey'
        when 'golden_honey' then 'golden_honey'
        when 'ivory' then 'ivory_cream'
        when 'obsidian' then 'slate_black'
        when 'amber' then 'golden_honey'
        when 'jade' then 'silver_grey'
        when 'imperial_gold' then 'golden_honey'
        when 'jade_mist' then 'silver_grey'
        when 'vermilion' then 'warm_ginger'
        else 'ivory_cream'
    end,
    trait_secondary = case trait_secondary
        when 'solid' then 'solid'
        when 'bicolor' then 'bicolor'
        when 'dappled' then 'dappled'
        when 'classic' then 'solid'
        when 'striped' then 'dappled'
        else 'bicolor'
    end,
    trait_tertiary = case trait_tertiary
        when 'gold_bell' then 'gold_bell'
        when 'lucky_coin' then 'lucky_coin'
        when 'red_ribbon' then 'red_ribbon'
        when 'lucky_knot' then 'lucky_knot'
        when 'clover_tag' then 'clover_tag'
        when 'koban' then 'lucky_coin'
        when 'bell' then 'gold_bell'
        else 'lucky_knot'
    end,
    collar_color = case
        when collar_color in ('crimson_red', 'imperial_gold', 'jade_green', 'royal_navy', 'blossom_pink')
            then collar_color
        else 'crimson_red'
    end,
    fortune_level = least(88, greatest(1, coalesce(fortune_level, 1)))
where species not in ('cat', 'rabbit', 'shiba', 'dove', 'goldfish', 'tortoise', 'hamster', 'hedgehog')
   or tier <> 'standard'
   or trait_primary not in ('ivory_cream', 'warm_ginger', 'chestnut_brown', 'slate_black', 'silver_grey', 'golden_honey')
   or trait_secondary not in ('solid', 'bicolor', 'dappled')
   or trait_tertiary not in ('gold_bell', 'lucky_coin', 'red_ribbon', 'lucky_knot', 'clover_tag')
   or collar_color not in ('crimson_red', 'imperial_gold', 'jade_green', 'royal_navy', 'blossom_pink')
   or fortune_level not between 1 and 88;

-- Ensure default tier is 'standard'
alter table public.v2_pets
    alter column tier set default 'standard';

-- 4. Add updated v2.1 CHECK constraints (idempotent)
alter table public.v2_pets
    drop constraint if exists v2_pets_species_check,
    add constraint v2_pets_species_check
        check (species in ('cat', 'rabbit', 'shiba', 'dove', 'goldfish', 'tortoise', 'hamster', 'hedgehog'));

alter table public.v2_pets
    drop constraint if exists v2_pets_tier_check,
    add constraint v2_pets_tier_check
        check (tier in ('standard'));

alter table public.v2_pets
    drop constraint if exists v2_pets_collar_color_check,
    add constraint v2_pets_collar_color_check
        check (collar_color in ('crimson_red', 'imperial_gold', 'jade_green', 'royal_navy', 'blossom_pink'));

alter table public.v2_pets
    drop constraint if exists v2_pets_combo_id_check,
    add constraint v2_pets_combo_id_check
        check (combo_id between 1 and 3600);

alter table public.v2_pets
    drop constraint if exists v2_pets_fortune_level_check,
    add constraint v2_pets_fortune_level_check
        check (fortune_level between 1 and 88);

-- If a `level` column also exists in a custom deployment, enforce 1..88 on it too
do $$
begin
    if exists (
        select 1
        from information_schema.columns
        where table_schema = 'public'
          and table_name = 'v2_pets'
          and column_name = 'level'
    ) then
        execute 'alter table public.v2_pets drop constraint if exists v2_pets_level_check';
        execute 'alter table public.v2_pets add constraint v2_pets_level_check check (level between 1 and 88)';
    end if;
end;
$$;

commit;
