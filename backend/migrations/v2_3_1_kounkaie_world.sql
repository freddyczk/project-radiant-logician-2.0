-- =============================================================================
-- Tama-Neko 2: Kounkaie — v2.3.1 Migration
-- 13 Landmark Fortune Places & Adoption Sanctuaries, 8,888 1-of-1 Companions
-- (+88 Bonus Drop Ready), Love Meter (0..8), 8-Pet Cap & Main Pet,
-- 24-Hour Rolling Return-Home Travel Economy, 48h Expiring Gifts & Stock Alerts
-- =============================================================================
-- Fully idempotent SQL safe to paste & re-run in the Supabase SQL Editor.
-- Preserves all existing profiles, pets, memories, chats, logs, and plaza posts.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Helper mapping catalog_serial -> permanent native landmark region_id
--    Exact modulo ((serial_num - 1) % 13) across the 13 Landmarks:
--      9 landmarks x 684 + 4 landmarks x 683 = 8,888 exact (and scales for +88 drops)
-- -----------------------------------------------------------------------------
create or replace function public.v2_region_for_serial(serial_num integer)
returns text
language sql
immutable
as $$
    select case ((greatest(1, coalesce(serial_num, 1)) - 1) % 13)
        when 0  then 'titiwangsa_range'
        when 1  then 'marina_bay'
        when 2  then 'mount_fuji'
        when 3  then 'doi_inthanon'
        when 4  then 'mount_bromo'
        when 5  then 'ha_long_bay'
        when 6  then 'mayon_volcano'
        when 7  then 'tonle_sap_lake'
        when 8  then 'kuang_si_falls'
        when 9  then 'li_river_karsts'
        when 10 then 'hallasan_mountain'
        when 11 then 'sun_moon_lake'
        when 12 then 'victoria_harbour'
        else 'titiwangsa_range'
    end;
$$;

-- Helper mapping any legacy pre-v2.3.1 region ID (case-insensitive, with spaces/hyphens)
-- cleanly to its canonical landmark ID; falls back to 'titiwangsa_range' for NULL/unknown values.
create or replace function public.v2_normalize_landmark_region(raw_region text)
returns text
language sql
immutable
as $$
    select case regexp_replace(
        lower(regexp_replace(coalesce(raw_region, ''), '^\s+|\s+$', '', 'g')),
        '[\s-]+',
        '_',
        'g'
    )
        when 'titiwangsa_range'  then 'titiwangsa_range'
        when 'marina_bay'        then 'marina_bay'
        when 'mount_fuji'        then 'mount_fuji'
        when 'doi_inthanon'      then 'doi_inthanon'
        when 'mount_bromo'       then 'mount_bromo'
        when 'ha_long_bay'       then 'ha_long_bay'
        when 'mayon_volcano'     then 'mayon_volcano'
        when 'tonle_sap_lake'    then 'tonle_sap_lake'
        when 'kuang_si_falls'    then 'kuang_si_falls'
        when 'li_river_karsts'   then 'li_river_karsts'
        when 'hallasan_mountain' then 'hallasan_mountain'
        when 'sun_moon_lake'     then 'sun_moon_lake'
        when 'victoria_harbour'  then 'victoria_harbour'
        -- Graceful case-insensitive migration for pre-v2.3.1 region/country strings & aliases
        when 'malaysia'          then 'titiwangsa_range'
        when 'my'                then 'titiwangsa_range'
        when 'kuala_lumpur'      then 'titiwangsa_range'
        when 'penang'            then 'titiwangsa_range'
        when 'kek_lok_si'        then 'titiwangsa_range'
        when 'singapore'         then 'marina_bay'
        when 'sg'                then 'marina_bay'
        when 'merlion'           then 'marina_bay'
        when 'japan'             then 'mount_fuji'
        when 'jp'                then 'mount_fuji'
        when 'tokyo'             then 'mount_fuji'
        when 'kyoto'             then 'mount_fuji'
        when 'gotokuji'          then 'mount_fuji'
        when 'thailand'          then 'doi_inthanon'
        when 'th'                then 'doi_inthanon'
        when 'bangkok'           then 'doi_inthanon'
        when 'chiang_mai'        then 'doi_inthanon'
        when 'erawan'            then 'doi_inthanon'
        when 'indonesia'         then 'mount_bromo'
        when 'id'                then 'mount_bromo'
        when 'bali'              then 'mount_bromo'
        when 'jakarta'           then 'mount_bromo'
        when 'tirta_empul'       then 'mount_bromo'
        when 'vietnam'           then 'ha_long_bay'
        when 'vn'                then 'ha_long_bay'
        when 'hanoi'             then 'ha_long_bay'
        when 'hoan_kiem'         then 'ha_long_bay'
        when 'philippines'       then 'mayon_volcano'
        when 'ph'                then 'mayon_volcano'
        when 'manila'            then 'mayon_volcano'
        when 'binondo'           then 'mayon_volcano'
        when 'cambodia'          then 'tonle_sap_lake'
        when 'kh'                then 'tonle_sap_lake'
        when 'angkor'            then 'tonle_sap_lake'
        when 'siem_reap'         then 'tonle_sap_lake'
        when 'brunei'            then 'kuang_si_falls'
        when 'bn'                then 'kuang_si_falls'
        when 'laos'              then 'kuang_si_falls'
        when 'la'                then 'kuang_si_falls'
        when 'kampong_ayer'      then 'kuang_si_falls'
        when 'luang_prabang'     then 'kuang_si_falls'
        when 'china'             then 'li_river_karsts'
        when 'cn'                then 'li_river_karsts'
        when 'beijing'           then 'li_river_karsts'
        when 'guilin'            then 'li_river_karsts'
        when 'temple_of_heaven'  then 'li_river_karsts'
        when 'south_korea'       then 'hallasan_mountain'
        when 'korea'             then 'hallasan_mountain'
        when 'kr'                then 'hallasan_mountain'
        when 'seoul'             then 'hallasan_mountain'
        when 'jeju'              then 'hallasan_mountain'
        when 'namsan'            then 'hallasan_mountain'
        when 'taiwan'            then 'sun_moon_lake'
        when 'tw'                then 'sun_moon_lake'
        when 'taipei'            then 'sun_moon_lake'
        when 'jiufen'            then 'sun_moon_lake'
        when 'hong_kong'         then 'victoria_harbour'
        when 'hongkong'          then 'victoria_harbour'
        when 'hk'                then 'victoria_harbour'
        when 'wong_tai_sin'      then 'victoria_harbour'
        else 'titiwangsa_range'
    end;
$$;

-- -----------------------------------------------------------------------------
-- 2. Upgrade public.v2_pets: 1-of-1 catalog_serial, native landmark, Main Pet & Love Meter
-- -----------------------------------------------------------------------------
-- Drop old & v2.3.1 CHECK constraints FIRST so subsequent ALTER/UPDATE statements never collide
alter table public.v2_pets
    drop constraint if exists v2_pets_combo_id_8888_check,
    drop constraint if exists v2_pets_catalog_serial_8888_check,
    drop constraint if exists v2_pets_native_region_check,
    drop constraint if exists v2_pets_combo_id_positive_check,
    drop constraint if exists v2_pets_catalog_serial_positive_check,
    drop constraint if exists v2_pets_love_score_check,
    drop constraint if exists v2_pets_native_region_landmark_check;

do $$
declare
    con record;
begin
    for con in
        select c.conname
        from pg_constraint c
        join pg_class t on t.oid = c.conrelid
        join pg_namespace n on n.oid = t.relnamespace
        where n.nspname = 'public'
          and t.relname = 'v2_pets'
          and c.contype = 'c'
          and (
              c.conname ilike '%combo_id%'
              or c.conname ilike '%catalog_serial%'
              or c.conname ilike '%native_region%'
              or c.conname ilike '%love_score%'
              or pg_get_constraintdef(c.oid) ilike '%combo_id%'
              or pg_get_constraintdef(c.oid) ilike '%catalog_serial%'
              or pg_get_constraintdef(c.oid) ilike '%native_region%'
              or pg_get_constraintdef(c.oid) ilike '%love_score%'
          )
    loop
        execute format('alter table public.v2_pets drop constraint if exists %I', con.conname);
    end loop;
end $$;

alter table public.v2_pets
    add column if not exists catalog_serial integer,
    add column if not exists native_region text default 'titiwangsa_range',
    add column if not exists is_main_pet boolean not null default false,
    add column if not exists love_score double precision not null default 1.0,
    add column if not exists last_interaction_at timestamptz not null default now();

-- Ensure existing native_region default is updated to a valid landmark (not legacy country ID)
alter table public.v2_pets
    alter column native_region set default 'titiwangsa_range';

-- Drop unique indexes briefly if re-running after a partial test deduplication
drop index if exists public.uq_v2_pets_catalog_serial;
drop index if exists public.uq_v2_pets_one_main_per_owner;

-- Safely backfill & deduplicate ANY existing test catalog_serial conflicts
-- before creating the strict global UNIQUE index!
do $$
declare
    pet_rec record;
    candidate integer;
begin
    -- Step A: Populate missing/invalid catalog_serial values from combo_id when free
    for pet_rec in
        select id, combo_id
        from public.v2_pets
        where catalog_serial is null or catalog_serial < 1
        order by created_at asc, id asc
    loop
        candidate := null;
        if pet_rec.combo_id between 1 and 8888 then
            if not exists (
                select 1 from public.v2_pets where catalog_serial = pet_rec.combo_id
            ) then
                candidate := pet_rec.combo_id;
            end if;
        end if;

        if candidate is null then
            select s.n
            into candidate
            from generate_series(1, 8888) as s(n)
            where not exists (
                select 1 from public.v2_pets p where p.catalog_serial = s.n
            )
            order by s.n asc
            limit 1;
        end if;

        update public.v2_pets
        set catalog_serial = candidate,
            combo_id = candidate,
            native_region = public.v2_region_for_serial(candidate)
        where id = pet_rec.id;
    end loop;

    -- Step B: Deduplicate any duplicate catalog_serial rows (keeps oldest owner's serial,
    -- reassigns newer test duplicates to the lowest free serial 1..8888)
    for pet_rec in
        select id
        from (
            select id,
                   row_number() over (partition by catalog_serial order by created_at asc, id asc) as rn
            from public.v2_pets
        ) ranked
        where rn > 1
        order by id asc
    loop
        select s.n
        into candidate
        from generate_series(1, 8888) as s(n)
        where not exists (
            select 1 from public.v2_pets p where p.catalog_serial = s.n
        )
        order by s.n asc
        limit 1;

        update public.v2_pets
        set catalog_serial = candidate,
            combo_id = candidate,
            native_region = public.v2_region_for_serial(candidate)
        where id = pet_rec.id;
    end loop;
end $$;

-- Sync combo_id >= 1 and canonical landmark native_region on every pet BEFORE constraints
update public.v2_pets
set combo_id = case when combo_id is null or combo_id < 1 then catalog_serial else combo_id end,
    native_region = public.v2_region_for_serial(catalog_serial)
where combo_id is null
   or combo_id < 1
   or native_region is null
   or native_region is distinct from public.v2_region_for_serial(catalog_serial);

-- Clamp existing love_score & ensure last_interaction_at is populated
update public.v2_pets
set love_score = greatest(0.0, least(8.0, coalesce(love_score, 1.0))),
    last_interaction_at = coalesce(last_interaction_at, updated_at, adopted_at, created_at, now())
where love_score is null
   or love_score < 0.0
   or love_score > 8.0
   or last_interaction_at is null;

-- Deduplicate any owner who somehow already has > 1 is_main_pet = true (keep oldest)
with ranked_mains as (
    select id,
           row_number() over (
               partition by owner_id
               order by coalesce(adopted_at, created_at) asc, id asc
           ) as rn
    from public.v2_pets
    where is_main_pet = true
)
update public.v2_pets
set is_main_pet = false
where id in (select id from ranked_mains where rn > 1);

-- Set each existing user's oldest pet as is_main_pet = true (if user has no main pet yet)
with users_without_main as (
    select owner_id
    from public.v2_pets
    group by owner_id
    having not bool_or(is_main_pet)
),
oldest_per_user as (
    select distinct on (p.owner_id) p.id
    from public.v2_pets p
    join users_without_main u on u.owner_id = p.owner_id
    order by p.owner_id, coalesce(p.adopted_at, p.created_at) asc, p.id asc
)
update public.v2_pets
set is_main_pet = true
where id in (select id from oldest_per_user);

alter table public.v2_pets
    alter column catalog_serial set not null,
    alter column native_region set not null;

-- Relax upper bound to >= 1 so future +88 Bonus Drops (serial 8889+) work seamlessly
alter table public.v2_pets
    add constraint v2_pets_combo_id_positive_check
        check (combo_id >= 1),
    add constraint v2_pets_catalog_serial_positive_check
        check (catalog_serial >= 1),
    add constraint v2_pets_love_score_check
        check (love_score >= 0.0 and love_score <= 8.0),
    add constraint v2_pets_native_region_landmark_check
        check (
            native_region in (
                'titiwangsa_range', 'marina_bay', 'mount_fuji', 'doi_inthanon',
                'mount_bromo', 'ha_long_bay', 'mayon_volcano', 'tonle_sap_lake',
                'kuang_si_falls', 'li_river_karsts', 'hallasan_mountain',
                'sun_moon_lake', 'victoria_harbour'
            )
        );

-- STRICT GLOBAL 1-OF-1 OWNERSHIP ENFORCEMENT AT POSTGRESQL LEVEL
create unique index if not exists uq_v2_pets_catalog_serial
    on public.v2_pets (catalog_serial);

-- Ensure at most one Main Pet per player
create unique index if not exists uq_v2_pets_one_main_per_owner
    on public.v2_pets (owner_id)
    where is_main_pet = true;

create index if not exists idx_v2_pets_native_region_species
    on public.v2_pets (native_region, species);

-- -----------------------------------------------------------------------------
-- 3. Upgrade public.v2_profiles: Landmark Origin, Travel Economy & Adoption Cooldown
-- -----------------------------------------------------------------------------
-- STEP 3A: Drop ALL legacy (v2.3) and v2.3.1 region/return CHECK constraints FIRST,
--          before modifying columns, defaults, or migrating existing rows!
alter table public.v2_profiles
    drop constraint if exists v2_profiles_home_region_check,
    drop constraint if exists v2_profiles_current_region_check,
    drop constraint if exists v2_profiles_home_region_landmark_check,
    drop constraint if exists v2_profiles_current_region_landmark_check,
    drop constraint if exists v2_profiles_home_return_count_check;

do $$
declare
    con record;
begin
    for con in
        select c.conname
        from pg_constraint c
        join pg_class t on t.oid = c.conrelid
        join pg_namespace n on n.oid = t.relnamespace
        where n.nspname = 'public'
          and t.relname = 'v2_profiles'
          and c.contype = 'c'
          and (
              c.conname ilike '%region%'
              or c.conname ilike '%home_return%'
              or pg_get_constraintdef(c.oid) ilike '%home_region%'
              or pg_get_constraintdef(c.oid) ilike '%current_region%'
              or pg_get_constraintdef(c.oid) ilike '%home_return_count%'
          )
    loop
        execute format('alter table public.v2_profiles drop constraint if exists %I', con.conname);
    end loop;
end $$;

-- STEP 3B: Add any missing columns AND explicitly overwrite any legacy column DEFAULT
--          (ADD COLUMN IF NOT EXISTS keeps the old v2.3 `DEFAULT 'malaysia'` on existing columns!)
alter table public.v2_profiles
    add column if not exists home_region text,
    add column if not exists current_region text default 'titiwangsa_range',
    add column if not exists home_region_locked boolean not null default false,
    add column if not exists last_adoption_at timestamptz,
    add column if not exists home_return_count integer not null default 0,
    add column if not exists home_return_window_start timestamptz;

alter table public.v2_profiles
    alter column current_region set default 'titiwangsa_range',
    alter column home_region set default null,
    alter column home_return_count set default 0;

-- STEP 3C: Normalize BOTH home_region and current_region on ALL existing rows BEFORE
--          any landmark CHECK constraints are added.
--          - Maps all legacy country/region strings case-insensitively ('malaysia' -> 'titiwangsa_range',
--            'singapore' -> 'marina_bay', 'japan' -> 'mount_fuji', etc.)
--          - Converts any remaining NULL, blank, or unrecognized values to 'titiwangsa_range'
--          - Leaves home_region_locked untouched so existing users can still confirm their home once
update public.v2_profiles
set home_region = public.v2_normalize_landmark_region(
        coalesce(
            nullif(regexp_replace(coalesce(home_region, ''), '^\s+|\s+$', '', 'g'), ''),
            nullif(regexp_replace(coalesce(current_region, ''), '^\s+|\s+$', '', 'g'), ''),
            'titiwangsa_range'
        )
    ),
    current_region = public.v2_normalize_landmark_region(
        coalesce(
            nullif(regexp_replace(coalesce(current_region, ''), '^\s+|\s+$', '', 'g'), ''),
            nullif(regexp_replace(coalesce(home_region, ''), '^\s+|\s+$', '', 'g'), ''),
            'titiwangsa_range'
        )
    ),
    home_return_count = greatest(0, coalesce(home_return_count, 0))
where home_region is null
   or home_region not in (
        'titiwangsa_range', 'marina_bay', 'mount_fuji', 'doi_inthanon',
        'mount_bromo', 'ha_long_bay', 'mayon_volcano', 'tonle_sap_lake',
        'kuang_si_falls', 'li_river_karsts', 'hallasan_mountain',
        'sun_moon_lake', 'victoria_harbour'
   )
   or current_region is null
   or current_region not in (
        'titiwangsa_range', 'marina_bay', 'mount_fuji', 'doi_inthanon',
        'mount_bromo', 'ha_long_bay', 'mayon_volcano', 'tonle_sap_lake',
        'kuang_si_falls', 'li_river_karsts', 'hallasan_mountain',
        'sun_moon_lake', 'victoria_harbour'
   )
   or home_return_count is null
   or home_return_count < 0;

-- STEP 3D: Backfill last_adoption_at from each player's most recent pet if unset
update public.v2_profiles pr
set last_adoption_at = sub.latest_adopt
from (
    select owner_id, max(coalesce(adopted_at, created_at)) as latest_adopt
    from public.v2_pets
    group by owner_id
) sub
where pr.user_id = sub.owner_id
  and pr.last_adoption_at is null;

-- STEP 3E: Enforce NOT NULL on current_region and add landmark CHECK constraints
--          (only AFTER all existing rows and column defaults are clean!)
alter table public.v2_profiles
    alter column current_region set not null,
    add constraint v2_profiles_home_region_landmark_check
        check (
            home_region is null
            or home_region in (
                'titiwangsa_range', 'marina_bay', 'mount_fuji', 'doi_inthanon',
                'mount_bromo', 'ha_long_bay', 'mayon_volcano', 'tonle_sap_lake',
                'kuang_si_falls', 'li_river_karsts', 'hallasan_mountain',
                'sun_moon_lake', 'victoria_harbour'
            )
        ),
    add constraint v2_profiles_current_region_landmark_check
        check (
            current_region in (
                'titiwangsa_range', 'marina_bay', 'mount_fuji', 'doi_inthanon',
                'mount_bromo', 'ha_long_bay', 'mayon_volcano', 'tonle_sap_lake',
                'kuang_si_falls', 'li_river_karsts', 'hallasan_mountain',
                'sun_moon_lake', 'victoria_harbour'
            )
        ),
    add constraint v2_profiles_home_return_count_check
        check (home_return_count >= 0);

-- Migrate any existing Phase 4 plaza messages & board posts to landmark IDs
-- (dropping any legacy plaza_id CHECK constraints first, then normalizing all rows)
do $$
declare
    con record;
begin
    if to_regclass('public.v2_plaza_messages') is not null then
        for con in
            select c.conname
            from pg_constraint c
            join pg_class t on t.oid = c.conrelid
            join pg_namespace n on n.oid = t.relnamespace
            where n.nspname = 'public'
              and t.relname = 'v2_plaza_messages'
              and c.contype = 'c'
              and (
                  c.conname ilike '%plaza_id%'
                  or pg_get_constraintdef(c.oid) ilike '%plaza_id%'
              )
        loop
            execute format('alter table public.v2_plaza_messages drop constraint if exists %I', con.conname);
        end loop;

        execute 'alter table public.v2_plaza_messages alter column plaza_id set default ''titiwangsa_range''';

        execute $sql$
            update public.v2_plaza_messages
            set plaza_id = public.v2_normalize_landmark_region(plaza_id)
            where plaza_id is null
               or plaza_id not in (
                    'titiwangsa_range', 'marina_bay', 'mount_fuji', 'doi_inthanon',
                    'mount_bromo', 'ha_long_bay', 'mayon_volcano', 'tonle_sap_lake',
                    'kuang_si_falls', 'li_river_karsts', 'hallasan_mountain',
                    'sun_moon_lake', 'victoria_harbour'
               )
        $sql$;

        execute $sql$
            alter table public.v2_plaza_messages
                add constraint v2_plaza_messages_plaza_id_landmark_check
                    check (
                        plaza_id in (
                            'titiwangsa_range', 'marina_bay', 'mount_fuji', 'doi_inthanon',
                            'mount_bromo', 'ha_long_bay', 'mayon_volcano', 'tonle_sap_lake',
                            'kuang_si_falls', 'li_river_karsts', 'hallasan_mountain',
                            'sun_moon_lake', 'victoria_harbour'
                        )
                    )
        $sql$;
    end if;

    if to_regclass('public.v2_board_posts') is not null then
        for con in
            select c.conname
            from pg_constraint c
            join pg_class t on t.oid = c.conrelid
            join pg_namespace n on n.oid = t.relnamespace
            where n.nspname = 'public'
              and t.relname = 'v2_board_posts'
              and c.contype = 'c'
              and (
                  c.conname ilike '%plaza_id%'
                  or pg_get_constraintdef(c.oid) ilike '%plaza_id%'
              )
        loop
            execute format('alter table public.v2_board_posts drop constraint if exists %I', con.conname);
        end loop;

        execute 'alter table public.v2_board_posts alter column plaza_id set default ''titiwangsa_range''';

        execute $sql$
            update public.v2_board_posts
            set plaza_id = public.v2_normalize_landmark_region(plaza_id)
            where plaza_id is null
               or plaza_id not in (
                    'titiwangsa_range', 'marina_bay', 'mount_fuji', 'doi_inthanon',
                    'mount_bromo', 'ha_long_bay', 'mayon_volcano', 'tonle_sap_lake',
                    'kuang_si_falls', 'li_river_karsts', 'hallasan_mountain',
                    'sun_moon_lake', 'victoria_harbour'
               )
        $sql$;

        execute $sql$
            alter table public.v2_board_posts
                add constraint v2_board_posts_plaza_id_landmark_check
                    check (
                        plaza_id in (
                            'titiwangsa_range', 'marina_bay', 'mount_fuji', 'doi_inthanon',
                            'mount_bromo', 'ha_long_bay', 'mayon_volcano', 'tonle_sap_lake',
                            'kuang_si_falls', 'li_river_karsts', 'hallasan_mountain',
                            'sun_moon_lake', 'victoria_harbour'
                        )
                    )
        $sql$;
    end if;
end $$;

-- -----------------------------------------------------------------------------
-- 4. Companion Gifting ("Pass On" / "Gift") with 48-Hour Auto-Expiry
--    Created as `public.companion_gifts` (and upgraded cleanly if v2_companion_gifts exists)
-- -----------------------------------------------------------------------------
create table if not exists public.companion_gifts (
    id bigint generated always as identity primary key,
    pet_id bigint not null references public.v2_pets(id) on delete cascade,
    catalog_serial integer not null check (catalog_serial >= 1),
    sender_id uuid not null references auth.users(id) on delete cascade,
    recipient_id uuid not null references auth.users(id) on delete cascade,
    coin_thank_you integer not null default 0 check (coin_thank_you between 0 and 9999),
    note text not null default '' check (char_length(note) <= 200),
    status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled', 'expired')),
    created_at timestamptz not null default now(),
    expires_at timestamptz not null default (now() + interval '48 hours'),
    resolved_at timestamptz,
    constraint companion_gifts_distinct_users check (sender_id <> recipient_id)
);

-- Ensure expires_at column & status constraint exist if table was already created
alter table public.companion_gifts
    add column if not exists expires_at timestamptz not null default (now() + interval '48 hours');

-- Migrate any rows from legacy v2_companion_gifts if present
do $$
begin
    if to_regclass('public.v2_companion_gifts') is not null then
        insert into public.companion_gifts (
            pet_id, catalog_serial, sender_id, recipient_id,
            coin_thank_you, note, status, created_at, expires_at, resolved_at
        )
        select
            g.pet_id, g.catalog_serial, g.sender_id, g.recipient_id,
            g.coin_thank_you, g.note, g.status, g.created_at,
            g.created_at + interval '48 hours', g.resolved_at
        from public.v2_companion_gifts g
        where not exists (
            select 1
            from public.companion_gifts cg
            where cg.pet_id = g.pet_id
              and cg.sender_id = g.sender_id
              and cg.created_at = g.created_at
        );
    end if;
end $$;

create unique index if not exists uq_companion_gifts_one_pending_pet
    on public.companion_gifts (pet_id)
    where status = 'pending';

create index if not exists idx_companion_gifts_recipient_status
    on public.companion_gifts (recipient_id, status, created_at desc);

create index if not exists idx_companion_gifts_sender_status
    on public.companion_gifts (sender_id, status, created_at desc);

create index if not exists idx_companion_gifts_pending_expiry
    on public.companion_gifts (expires_at)
    where status = 'pending';

alter table public.companion_gifts enable row level security;

drop policy if exists "companion_gifts_select_participants" on public.companion_gifts;
create policy "companion_gifts_select_participants"
    on public.companion_gifts
    for select
    to authenticated
    using (auth.uid() = sender_id or auth.uid() = recipient_id);

-- -----------------------------------------------------------------------------
-- 5. Developer Stock Alerts & Future +88 Bonus Drops Registry
-- -----------------------------------------------------------------------------
create table if not exists public.region_stock_alerts (
    id bigint generated always as identity primary key,
    region_id text not null check (
        region_id in (
            'titiwangsa_range', 'marina_bay', 'mount_fuji', 'doi_inthanon',
            'mount_bromo', 'ha_long_bay', 'mayon_volcano', 'tonle_sap_lake',
            'kuang_si_falls', 'li_river_karsts', 'hallasan_mountain',
            'sun_moon_lake', 'victoria_harbour'
        )
    ),
    sanctuary_name text not null default '',
    remaining_count integer not null check (remaining_count >= 0),
    threshold_type text not null default 'low_10pct' check (threshold_type in ('low_10pct', 'sold_out')),
    status text not null default 'open' check (status in ('open', 'acknowledged', 'dropped')),
    created_at timestamptz not null default now()
);

create index if not exists idx_region_stock_alerts_region_status
    on public.region_stock_alerts (region_id, status, created_at desc);

-- Optional registry table for future +88 Bonus Companion Drops per landmark
create table if not exists public.v2_region_bonus_drops (
    id bigint generated always as identity primary key,
    region_id text not null check (
        region_id in (
            'titiwangsa_range', 'marina_bay', 'mount_fuji', 'doi_inthanon',
            'mount_bromo', 'ha_long_bay', 'mayon_volcano', 'tonle_sap_lake',
            'kuang_si_falls', 'li_river_karsts', 'hallasan_mountain',
            'sun_moon_lake', 'victoria_harbour'
        )
    ),
    batch_number integer not null default 1 check (batch_number >= 1),
    serial_start integer not null check (serial_start > 8888),
    serial_end integer not null check (serial_end >= serial_start),
    bonus_count integer not null default 88 check (bonus_count >= 1),
    released_at timestamptz not null default now(),
    unique (region_id, batch_number)
);

alter table public.region_stock_alerts enable row level security;
alter table public.v2_region_bonus_drops enable row level security;

commit;
