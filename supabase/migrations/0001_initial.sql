-- NEXUS v1 schema
-- The application uses the Supabase service-role key only on the server.
-- Browser/anon access remains blocked by RLS and explicit grants.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  username text not null unique check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text not null check (char_length(display_name) between 2 and 32),
  password_hash text not null,
  avatar_key text not null default 'orbit',
  created_at timestamptz not null default now()
);

create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists sessions_token_expiry_idx on public.sessions(token_hash, expires_at);
create index if not exists sessions_user_idx on public.sessions(user_id);

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','blocked')),
  created_at timestamptz not null default now(),
  constraint friendships_distinct_users check (requester_id <> addressee_id),
  constraint friendships_pair_unique unique (requester_id, addressee_id)
);
create index if not exists friendships_addressee_status_idx on public.friendships(addressee_id, status);
create index if not exists friendships_requester_status_idx on public.friendships(requester_id, status);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  title text,
  kind text not null default 'direct' check (kind in ('direct','group')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','admin','member')),
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index if not exists conversation_members_user_idx on public.conversation_members(user_id, joined_at desc);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 4000),
  reply_to uuid references public.messages(id) on delete set null,
  edited_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists messages_conversation_created_idx on public.messages(conversation_id, created_at desc);

create table if not exists public.communities (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 60),
  description text not null default '',
  invite_code text not null unique default encode(gen_random_bytes(8), 'hex'),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.community_members (
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','admin','moderator','member')),
  joined_at timestamptz not null default now(),
  primary key (community_id, user_id)
);
create table if not exists public.channels (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 50),
  kind text not null default 'text' check (kind in ('text','voice','video','gaming')),
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.gaming_parties (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles(id) on delete cascade,
  game_title text not null check (char_length(game_title) between 2 and 50),
  note text not null default '' check (char_length(note) <= 180),
  status text not null default 'open' check (status in ('open','closed')),
  created_at timestamptz not null default now()
);
create table if not exists public.gaming_party_members (
  party_id uuid not null references public.gaming_parties(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  is_ready boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (party_id, user_id)
);
create index if not exists gaming_parties_open_idx on public.gaming_parties(status, created_at desc);

create table if not exists public.channel_messages (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists channel_messages_channel_created_idx on public.channel_messages(channel_id, created_at desc);

create table if not exists public.auth_rate_limits (
  rate_key text primary key,
  window_started_at timestamptz not null,
  attempts integer not null default 0
);

create or replace function public.consume_auth_attempt(
  p_key text, p_max_attempts integer, p_window_seconds integer
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare v_attempts integer;
begin
  insert into public.auth_rate_limits(rate_key, window_started_at, attempts)
  values (p_key, now(), 1)
  on conflict (rate_key) do update
    set attempts = case
      when auth_rate_limits.window_started_at <= now() - make_interval(secs => p_window_seconds) then 1
      else auth_rate_limits.attempts + 1
    end,
    window_started_at = case
      when auth_rate_limits.window_started_at <= now() - make_interval(secs => p_window_seconds) then now()
      else auth_rate_limits.window_started_at
    end
  returning attempts into v_attempts;
  return v_attempts <= p_max_attempts;
end;
$$;

create or replace function public.create_direct_conversation(p_user_id uuid, p_other_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare v_id uuid;
begin
  if p_user_id = p_other_user_id then raise exception 'invalid participants'; end if;
  if not exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.requester_id = p_user_id and f.addressee_id = p_other_user_id)
        or (f.requester_id = p_other_user_id and f.addressee_id = p_user_id))
  ) then raise exception 'friendship required'; end if;

  perform pg_advisory_xact_lock(hashtextextended(
    least(p_user_id::text, p_other_user_id::text) || ':' ||
    greatest(p_user_id::text, p_other_user_id::text), 0
  ));

  select c.id into v_id
  from public.conversations c
  where c.kind = 'direct'
    and exists (select 1 from public.conversation_members m where m.conversation_id = c.id and m.user_id = p_user_id)
    and exists (select 1 from public.conversation_members m where m.conversation_id = c.id and m.user_id = p_other_user_id)
    and (select count(*) from public.conversation_members m where m.conversation_id = c.id) = 2
  limit 1;
  if v_id is not null then return v_id; end if;

  insert into public.conversations(kind, created_by) values ('direct', p_user_id) returning id into v_id;
  insert into public.conversation_members(conversation_id, user_id, role)
  values (v_id, p_user_id, 'owner'), (v_id, p_other_user_id, 'member');
  return v_id;
end;
$$;

alter table public.profiles enable row level security;
alter table public.sessions enable row level security;
alter table public.friendships enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.communities enable row level security;
alter table public.community_members enable row level security;
alter table public.channels enable row level security;
alter table public.channel_messages enable row level security;
alter table public.gaming_parties enable row level security;
alter table public.gaming_party_members enable row level security;
alter table public.auth_rate_limits enable row level security;

revoke all on all tables in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
revoke execute on function public.consume_auth_attempt(text, integer, integer) from public, anon, authenticated;
revoke execute on function public.create_direct_conversation(uuid, uuid) from public, anon, authenticated;
grant execute on function public.consume_auth_attempt(text, integer, integer) to service_role;
grant execute on function public.create_direct_conversation(uuid, uuid) to service_role;

-- Old auth attempts can be pruned periodically by a scheduled database job.
