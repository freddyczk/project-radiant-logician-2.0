-- =============================================================================
-- Tama-Neko v2.2 Phase 4 Migration — Fortune World Plazas, Realtime,
-- Pet-Friend Matching, Anonymous Wishing Board & Fortune Opportunities Board
-- =============================================================================
-- Idempotent SQL safe to paste & re-run in the Supabase SQL Editor.
-- Preserves all existing v2.1 / v2.2 tables, pets, profiles, and data intact.
-- =============================================================================

begin;

-- Ensure updated_at trigger helper exists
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
-- 1. public.v2_plaza_messages — Live Public Plaza Chat across 13 Country Rooms
-- -----------------------------------------------------------------------------
create table if not exists public.v2_plaza_messages (
    id bigint generated always as identity primary key,
    plaza_id text not null,
    user_id uuid not null references auth.users(id) on delete cascade,
    display_name text not null default '',
    avatar_config jsonb not null default '{}'::jsonb,
    pet_snapshot jsonb not null default '{}'::jsonb,
    content text not null check (char_length(trim(content)) between 1 and 500),
    created_at timestamptz not null default now()
);

create index if not exists idx_v2_plaza_messages_plaza_created
    on public.v2_plaza_messages (plaza_id, created_at desc);

create index if not exists idx_v2_plaza_messages_user_id
    on public.v2_plaza_messages (user_id);

-- -----------------------------------------------------------------------------
-- 2. public.v2_pet_friendships — Daily Pet-Friend Match (once/GMT+8 day/pair)
-- -----------------------------------------------------------------------------
create table if not exists public.v2_pet_friendships (
    id bigint generated always as identity primary key,
    user_a uuid not null references auth.users(id) on delete cascade,
    user_b uuid not null references auth.users(id) on delete cascade,
    pet_a_id bigint references public.v2_pets(id) on delete set null,
    pet_b_id bigint references public.v2_pets(id) on delete set null,
    last_matched_date date,
    total_matches integer not null default 0 check (total_matches >= 0),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint v2_pet_friendships_distinct_users check (user_a <> user_b),
    constraint v2_pet_friendships_pair_unique unique (user_a, user_b)
);

create index if not exists idx_v2_pet_friendships_user_a
    on public.v2_pet_friendships (user_a);

create index if not exists idx_v2_pet_friendships_user_b
    on public.v2_pet_friendships (user_b);

drop trigger if exists trg_v2_pet_friendships_updated_at on public.v2_pet_friendships;
create trigger trg_v2_pet_friendships_updated_at
before update on public.v2_pet_friendships
for each row
execute function public.v2_set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. public.v2_board_posts — Anonymous Wishing Board & Fortune Opportunities Board
-- -----------------------------------------------------------------------------
create table if not exists public.v2_board_posts (
    id bigint generated always as identity primary key,
    plaza_id text not null,
    board_type text not null check (board_type in ('wishing', 'fortune')),
    user_id uuid not null references auth.users(id) on delete cascade,
    is_anonymous boolean not null default false,
    display_name text not null default '',
    category text not null default 'General',
    content text not null check (char_length(trim(content)) between 1 and 400),
    networking_snapshot jsonb not null default '{}'::jsonb,
    report_count integer not null default 0 check (report_count >= 0),
    is_hidden boolean not null default false,
    fulfilled_by_count integer not null default 0 check (fulfilled_by_count >= 0),
    created_at timestamptz not null default now()
);

create index if not exists idx_v2_board_posts_plaza_board
    on public.v2_board_posts (plaza_id, board_type, is_hidden, created_at desc);

create index if not exists idx_v2_board_posts_user_created
    on public.v2_board_posts (user_id, created_at desc);

-- -----------------------------------------------------------------------------
-- 4. public.v2_board_reports — Unique Community Reports (Auto-Hide at 3 Reports)
-- -----------------------------------------------------------------------------
create table if not exists public.v2_board_reports (
    id bigint generated always as identity primary key,
    post_id bigint not null references public.v2_board_posts(id) on delete cascade,
    reporter_id uuid not null references auth.users(id) on delete cascade,
    reason text not null default 'Suspicious or unsafe content' check (char_length(trim(reason)) between 1 and 200),
    created_at timestamptz not null default now(),
    constraint v2_board_reports_unique_reporter unique (post_id, reporter_id)
);

create index if not exists idx_v2_board_reports_post_id
    on public.v2_board_reports (post_id);

-- -----------------------------------------------------------------------------
-- 5. public.v2_board_blessings — Anonymous Wishing Board Blessings / Offers
-- -----------------------------------------------------------------------------
create table if not exists public.v2_board_blessings (
    id bigint generated always as identity primary key,
    post_id bigint not null references public.v2_board_posts(id) on delete cascade,
    sender_id uuid not null references auth.users(id) on delete cascade,
    sender_display_name text not null default 'Kind Keeper',
    message text not null default 'Sending warm wishes and good timing!' check (char_length(trim(message)) between 1 and 200),
    created_at timestamptz not null default now(),
    constraint v2_board_blessings_unique_sender unique (post_id, sender_id)
);

create index if not exists idx_v2_board_blessings_post_id
    on public.v2_board_blessings (post_id, created_at desc);

-- -----------------------------------------------------------------------------
-- 6. Row Level Security (RLS) Policies for Supabase Realtime & Client Safety
--    Note: FastAPI connects via the server-side Postgres pooler owner role
--    and enforces strict 2-layer moderation + JWT owner_id checks on writes.
-- -----------------------------------------------------------------------------
alter table public.v2_plaza_messages enable row level security;
alter table public.v2_pet_friendships enable row level security;
alter table public.v2_board_posts enable row level security;
alter table public.v2_board_reports enable row level security;
alter table public.v2_board_blessings enable row level security;

-- v2_plaza_messages policies
drop policy if exists "v2_plaza_messages_select_authenticated" on public.v2_plaza_messages;
create policy "v2_plaza_messages_select_authenticated"
    on public.v2_plaza_messages
    for select
    to authenticated
    using (true);

drop policy if exists "v2_plaza_messages_insert_own" on public.v2_plaza_messages;
create policy "v2_plaza_messages_insert_own"
    on public.v2_plaza_messages
    for insert
    to authenticated
    with check (auth.uid() = user_id);

drop policy if exists "v2_plaza_messages_delete_own" on public.v2_plaza_messages;
create policy "v2_plaza_messages_delete_own"
    on public.v2_plaza_messages
    for delete
    to authenticated
    using (auth.uid() = user_id);

-- v2_board_posts policies (SELECT visible posts only; writes moderated via FastAPI backend)
drop policy if exists "v2_board_posts_select_visible" on public.v2_board_posts;
create policy "v2_board_posts_select_visible"
    on public.v2_board_posts
    for select
    to authenticated
    using (is_hidden = false);

drop policy if exists "v2_board_posts_delete_own" on public.v2_board_posts;
create policy "v2_board_posts_delete_own"
    on public.v2_board_posts
    for delete
    to authenticated
    using (auth.uid() = user_id);

-- v2_pet_friendships policies
drop policy if exists "v2_pet_friendships_select_participants" on public.v2_pet_friendships;
create policy "v2_pet_friendships_select_participants"
    on public.v2_pet_friendships
    for select
    to authenticated
    using (auth.uid() = user_a or auth.uid() = user_b);

-- v2_board_reports policies
drop policy if exists "v2_board_reports_select_own" on public.v2_board_reports;
create policy "v2_board_reports_select_own"
    on public.v2_board_reports
    for select
    to authenticated
    using (auth.uid() = reporter_id);

-- v2_board_blessings policies
drop policy if exists "v2_board_blessings_select_authenticated" on public.v2_board_blessings;
create policy "v2_board_blessings_select_authenticated"
    on public.v2_board_blessings
    for select
    to authenticated
    using (true);

-- -----------------------------------------------------------------------------
-- 7. Enable Supabase Realtime on v2_plaza_messages & v2_board_posts (Idempotent)
-- -----------------------------------------------------------------------------
alter table public.v2_board_posts replica identity full;

do $$
begin
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
        if not exists (
            select 1
            from pg_publication_tables
            where pubname = 'supabase_realtime'
              and schemaname = 'public'
              and tablename = 'v2_plaza_messages'
        ) then
            alter publication supabase_realtime add table public.v2_plaza_messages;
        end if;

        if not exists (
            select 1
            from pg_publication_tables
            where pubname = 'supabase_realtime'
              and schemaname = 'public'
              and tablename = 'v2_board_posts'
        ) then
            alter publication supabase_realtime add table public.v2_board_posts;
        end if;
    end if;
end $$;

commit;
