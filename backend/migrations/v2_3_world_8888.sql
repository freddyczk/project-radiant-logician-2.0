-- =============================================================================
-- Tama-Neko 2: Kounkaie — v2.3 Migration
-- 8,888 Unique 1-of-1 Companions, 13-Region Travel Economy & Companion Gifting
-- =============================================================================
-- Idempotent SQL safe to paste & re-run in the Supabase SQL Editor.
-- Preserves all existing profiles, pets, notes, chats, logs, and plaza posts.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Helper function mapping catalog_serial (1..8888) -> permanent native_region
--    Round-robin modulo ((serial_num - 1) % 13) matches backend/catalog.py 1-to-1:
--    9 regions get 684 serials + 4 regions get 683 serials = 8,888 total,
--    and every region hosts 56–57 unique variants of all 12 species!
-- -----------------------------------------------------------------------------
create or replace function public.v2_region_for_serial(serial_num integer)
returns text
language sql
immutable
as $$
    select case ((greatest(1, least(8888, coalesce(serial_num, 1))) - 1) % 13)
        when 0  then 'malaysia'
        when 1  then 'singapore'
        when 2  then 'indonesia'
        when 3  then 'thailand'
        when 4  then 'philippines'
        when 5  then 'vietnam'
        when 6  then 'japan'
        when 7  then 'south_korea'
        when 8  then 'taiwan'
        when 9  then 'hong_kong'
        when 10 then 'china'
        when 11 then 'brunei'
        when 12 then 'cambodia'
        else 'malaysia'
    end;
$$;

-- -----------------------------------------------------------------------------
-- 2. Upgrade public.v2_pets for 8,888 Global 1-of-1 Serial Ownership
-- -----------------------------------------------------------------------------
alter table public.v2_pets
    add column if not exists catalog_serial integer,
    add column if not exists native_region text;

-- Drop legacy combo_id / catalog_serial CHECK constraints so 1..8888 is allowed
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
              pg_get_constraintdef(c.oid) ilike '%combo_id%'
              or pg_get_constraintdef(c.oid) ilike '%catalog_serial%'
              or pg_get_constraintdef(c.oid) ilike '%native_region%'
          )
    loop
        execute format('alter table public.v2_pets drop constraint if exists %I', con.conname);
    end loop;
end $$;

-- Safely backfill catalog_serial on existing rows without ever creating duplicates
do $$
declare
    pet_rec record;
    candidate integer;
begin
    for pet_rec in
        select id, combo_id
        from public.v2_pets
        where catalog_serial is null
        order by id asc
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
end $$;

-- Sync native_region on every row so it always matches v2_region_for_serial(catalog_serial)
update public.v2_pets
set native_region = public.v2_region_for_serial(catalog_serial)
where catalog_serial between 1 and 8888
  and native_region is distinct from public.v2_region_for_serial(catalog_serial);

alter table public.v2_pets
    alter column catalog_serial set not null,
    alter column native_region set not null;

alter table public.v2_pets
    add constraint v2_pets_combo_id_8888_check
        check (combo_id between 1 and 8888),
    add constraint v2_pets_catalog_serial_8888_check
        check (catalog_serial between 1 and 8888),
    add constraint v2_pets_native_region_check
        check (
            native_region in (
                'malaysia', 'singapore', 'indonesia', 'thailand', 'philippines',
                'vietnam', 'japan', 'south_korea', 'taiwan', 'hong_kong',
                'china', 'brunei', 'cambodia'
            )
        );

-- STRICT GLOBAL 1-OF-1 OWNERSHIP ENFORCEMENT AT POSTGRESQL LEVEL
-- Guarantees no two players (even in simultaneous requests) can ever own the same #1..#8888 serial.
create unique index if not exists uq_v2_pets_catalog_serial
    on public.v2_pets (catalog_serial);

create index if not exists idx_v2_pets_native_region_species
    on public.v2_pets (native_region, species);

-- -----------------------------------------------------------------------------
-- 3. Upgrade public.v2_profiles for User Home Origin & Distance-Based Travel
-- -----------------------------------------------------------------------------
alter table public.v2_profiles
    add column if not exists home_region text,
    add column if not exists current_region text not null default 'malaysia',
    add column if not exists home_region_locked boolean not null default false;

update public.v2_profiles
set current_region = coalesce(nullif(trim(home_region), ''), 'malaysia')
where current_region is null
   or current_region not in (
        'malaysia', 'singapore', 'indonesia', 'thailand', 'philippines',
        'vietnam', 'japan', 'south_korea', 'taiwan', 'hong_kong',
        'china', 'brunei', 'cambodia'
   );

update public.v2_profiles
set home_region = null
where home_region is not null
  and home_region not in (
        'malaysia', 'singapore', 'indonesia', 'thailand', 'philippines',
        'vietnam', 'japan', 'south_korea', 'taiwan', 'hong_kong',
        'china', 'brunei', 'cambodia'
  );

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
              pg_get_constraintdef(c.oid) ilike '%home_region%'
              or pg_get_constraintdef(c.oid) ilike '%current_region%'
          )
    loop
        execute format('alter table public.v2_profiles drop constraint if exists %I', con.conname);
    end loop;
end $$;

alter table public.v2_profiles
    add constraint v2_profiles_home_region_check
        check (
            home_region is null
            or home_region in (
                'malaysia', 'singapore', 'indonesia', 'thailand', 'philippines',
                'vietnam', 'japan', 'south_korea', 'taiwan', 'hong_kong',
                'china', 'brunei', 'cambodia'
            )
        ),
    add constraint v2_profiles_current_region_check
        check (
            current_region in (
                'malaysia', 'singapore', 'indonesia', 'thailand', 'philippines',
                'vietnam', 'japan', 'south_korea', 'taiwan', 'hong_kong',
                'china', 'brunei', 'cambodia'
            )
        );

-- -----------------------------------------------------------------------------
-- 4. public.v2_companion_gifts — Cozy Non-Commercial Companion Gifting / Pass On
-- -----------------------------------------------------------------------------
create table if not exists public.v2_companion_gifts (
    id bigint generated always as identity primary key,
    pet_id bigint not null references public.v2_pets(id) on delete cascade,
    catalog_serial integer not null check (catalog_serial between 1 and 8888),
    sender_id uuid not null references auth.users(id) on delete cascade,
    recipient_id uuid not null references auth.users(id) on delete cascade,
    coin_thank_you integer not null default 0 check (coin_thank_you between 0 and 9999),
    note text not null default '' check (char_length(note) <= 200),
    status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
    created_at timestamptz not null default now(),
    resolved_at timestamptz,
    constraint v2_companion_gifts_distinct_users check (sender_id <> recipient_id)
);

-- Prevents double-gifting the same companion while a gift offer is still pending
create unique index if not exists uq_v2_companion_gifts_one_pending_pet
    on public.v2_companion_gifts (pet_id)
    where status = 'pending';

create index if not exists idx_v2_companion_gifts_recipient_status
    on public.v2_companion_gifts (recipient_id, status, created_at desc);

create index if not exists idx_v2_companion_gifts_sender_status
    on public.v2_companion_gifts (sender_id, status, created_at desc);

alter table public.v2_companion_gifts enable row level security;

drop policy if exists "v2_companion_gifts_select_participants" on public.v2_companion_gifts;
create policy "v2_companion_gifts_select_participants"
    on public.v2_companion_gifts
    for select
    to authenticated
    using (auth.uid() = sender_id or auth.uid() = recipient_id);

commit;
