-- Lattice core schema. Every private table is protected by row-level security.
-- The API connects as the database owner, then drops to `lattice_user` and sets
-- `lattice.uid` for each request, so the rules below are enforced by PostgreSQL
-- and not by application code.

create extension if not exists pgcrypto;

do $$ begin
  create role lattice_user nologin;
exception when duplicate_object then null; end $$;

create or replace function uid() returns uuid language sql stable as
$$ select nullif(current_setting('lattice.uid', true), '')::uuid $$;

-- ---------------------------------------------------------------- accounts
-- accounts and sessions hold secrets: lattice_user gets no grant on them at all.
create table accounts (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email) and length(email) between 3 and 254),
  password_hash text not null,
  created_at timestamptz not null default now()
);
create table sessions (
  token_hash bytea primary key,
  user_id uuid not null references accounts(id) on delete cascade,
  expires_at timestamptz not null
);
create index on sessions(user_id);

create table profiles (
  user_id uuid primary key references accounts(id) on delete cascade,
  display_name text not null check (length(display_name) between 1 and 60),
  bio text not null default '' check (length(bio) <= 500),
  world jsonb not null default '{}' check (pg_column_size(world) <= 65536)
);

-- ---------------------------------------------------------------- circles
create table circles (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 64),
  created_at timestamptz not null default now()
);
create table memberships (
  circle_id uuid not null references circles(id) on delete cascade,
  user_id uuid not null references accounts(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','member')),
  joined_at timestamptz not null default now(),
  primary key (circle_id, user_id)
);
create index on memberships(user_id);

create table invites (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references circles(id) on delete cascade,
  created_by uuid not null references accounts(id) on delete cascade,
  token_hash bytea not null unique,
  expires_at timestamptz not null default now() + interval '72 hours',
  used_at timestamptz,
  revoked_at timestamptz
);

create table blocks (
  blocker uuid not null references accounts(id) on delete cascade,
  blocked uuid not null references accounts(id) on delete cascade,
  primary key (blocker, blocked),
  check (blocker <> blocked)
);

-- ---------------------------------------------------------------- content
create table media (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references accounts(id) on delete cascade,
  mime text not null check (mime in ('image/jpeg','image/png','image/webp')),
  bytes bytea not null check (octet_length(bytes) <= 8388608),
  created_at timestamptz not null default now()
);

-- One table for every kind of expression. Visibility is private unless the
-- author chooses otherwise.
create table posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references accounts(id) on delete cascade,
  kind text not null check (kind in ('photo','note','letter','poll','event','taste')),
  title text not null default '' check (length(title) <= 160),
  body text not null default '' check (length(body) <= 20000),
  media_id uuid references media(id) on delete set null,
  visibility text not null default 'private' check (visibility in ('private','circle','people')),
  circle_id uuid references circles(id) on delete cascade,
  provenance text not null default 'undeclared'
    check (provenance in ('human','ai_assisted','ai_generated','mixed','undeclared')),
  memory_date date,
  place text not null default '' check (length(place) <= 120),
  chapter text not null default '' check (length(chapter) <= 120),
  discipline text not null default '' check (length(discipline) <= 40),
  opens_at timestamptz,
  meta jsonb not null default '{}' check (pg_column_size(meta) <= 8192),
  created_at timestamptz not null default now(),
  check ((visibility = 'circle') = (circle_id is not null))
);
create index on posts(author_id, created_at desc);
create index on posts(circle_id, created_at desc);
create index on posts(media_id);

create table post_viewers (
  post_id uuid not null references posts(id) on delete cascade,
  user_id uuid not null references accounts(id) on delete cascade,
  primary key (post_id, user_id)
);
create table responses (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references posts(id) on delete cascade,
  author_id uuid not null references accounts(id) on delete cascade,
  body text not null check (length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
-- Appreciation is a private note to the author, never a public count.
create table appreciations (
  post_id uuid not null references posts(id) on delete cascade,
  user_id uuid not null references accounts(id) on delete cascade,
  primary key (post_id, user_id)
);
create table choices ( -- poll votes and event attendance
  post_id uuid not null references posts(id) on delete cascade,
  user_id uuid not null references accounts(id) on delete cascade,
  choice smallint not null check (choice between 0 and 7),
  primary key (post_id, user_id)
);
create table reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid not null references accounts(id) on delete cascade,
  post_id uuid not null references posts(id) on delete cascade,
  reason text not null check (length(reason) between 1 and 1000),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- predicates
-- security definer so policies can consult tables without recursing into RLS.
create function is_member(c uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from memberships where circle_id = c and user_id = uid()) $$;

create function is_owner(c uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from memberships where circle_id = c and user_id = uid() and role = 'owner') $$;

create function blocked_with(other uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from blocks where (blocker = uid() and blocked = other) or (blocker = other and blocked = uid())) $$;

create function shares_circle(other uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from memberships a join memberships b using (circle_id)
                 where a.user_id = uid() and b.user_id = other) $$;

create function can_see(p uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(
     select 1 from posts x where x.id = p and (
       x.author_id = uid()
       or (
         not blocked_with(x.author_id)
         and (x.opens_at is null or x.opens_at <= now())
         and (
           (x.visibility = 'circle' and is_member(x.circle_id))
           or (x.visibility = 'people' and exists(select 1 from post_viewers v where v.post_id = x.id and v.user_id = uid()))
         )
       )
     )) $$;

create function owns_post(p uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from posts where id = p and author_id = uid()) $$;

create function owns_media(m uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from media where id = m and owner_id = uid()) $$;

create function can_see_media(m uuid) returns boolean language sql stable security definer set search_path = public as
$$ select owns_media(m) or exists(
     select 1 from posts p join media x on x.id = p.media_id
     where p.media_id = m and p.author_id = x.owner_id and can_see(p.id)) $$;

-- ---------------------------------------------------------------- policies
alter table profiles enable row level security;
alter table circles enable row level security;
alter table memberships enable row level security;
alter table invites enable row level security;
alter table blocks enable row level security;
alter table media enable row level security;
alter table posts enable row level security;
alter table post_viewers enable row level security;
alter table responses enable row level security;
alter table appreciations enable row level security;
alter table choices enable row level security;
alter table reports enable row level security;
alter table accounts enable row level security;
alter table sessions enable row level security;

create policy profile_read on profiles for select using (user_id = uid() or (shares_circle(user_id) and not blocked_with(user_id)));
create policy profile_write on profiles for update using (user_id = uid()) with check (user_id = uid());

create policy circle_read on circles for select using (is_member(id));
create policy circle_update on circles for update using (is_owner(id)) with check (is_owner(id));

create policy member_read on memberships for select using (is_member(circle_id));
create policy member_leave on memberships for delete using (user_id = uid() or is_owner(circle_id));

create policy invite_read on invites for select using (created_by = uid() or is_owner(circle_id));
create policy invite_revoke on invites for update using (created_by = uid() or is_owner(circle_id));

create policy block_own on blocks for all using (blocker = uid()) with check (blocker = uid());

create policy media_read on media for select using (owner_id = uid() or can_see_media(id));
create policy media_add on media for insert with check (owner_id = uid());
create policy media_remove on media for delete using (owner_id = uid());

-- The author test is repeated inline so INSERT ... RETURNING can see the new row.
create policy post_read on posts for select using (author_id = uid() or can_see(id));
create policy post_add on posts for insert with check (
  author_id = uid()
  and (circle_id is null or is_member(circle_id))
  and (media_id is null or owns_media(media_id)));
create policy post_edit on posts for update using (author_id = uid()) with check (
  author_id = uid()
  and (circle_id is null or is_member(circle_id))
  and (media_id is null or owns_media(media_id)));
create policy post_remove on posts for delete using (author_id = uid());

create policy viewer_read on post_viewers for select using (user_id = uid() or owns_post(post_id));
create policy viewer_add on post_viewers for insert with check (
  owns_post(post_id) and shares_circle(user_id) and not blocked_with(user_id));
create policy viewer_remove on post_viewers for delete using (owns_post(post_id));

create policy response_read on responses for select using (can_see(post_id) and not blocked_with(author_id));
create policy response_add on responses for insert with check (author_id = uid() and can_see(post_id));
create policy response_remove on responses for delete using (author_id = uid() or owns_post(post_id));

create policy appreciation_read on appreciations for select using (user_id = uid() or owns_post(post_id));
create policy appreciation_add on appreciations for insert with check (user_id = uid() and can_see(post_id));
create policy appreciation_remove on appreciations for delete using (user_id = uid());

create policy choice_read on choices for select using (can_see(post_id));
create policy choice_add on choices for insert with check (user_id = uid() and can_see(post_id));
create policy choice_change on choices for update using (user_id = uid()) with check (user_id = uid() and can_see(post_id));
create policy choice_remove on choices for delete using (user_id = uid());

create policy report_add on reports for insert with check (reporter = uid() and can_see(post_id));
create policy report_read on reports for select using (
  reporter = uid()
  or exists(select 1 from posts p where p.id = post_id and p.circle_id is not null and is_owner(p.circle_id)));

-- ---------------------------------------------------------------- operations
create function create_circle(n text) returns uuid language plpgsql security definer set search_path = public as $$
declare c uuid;
begin
  if uid() is null then raise exception 'not signed in'; end if;
  insert into circles(name) values (n) returning id into c;
  insert into memberships(circle_id, user_id, role) values (c, uid(), 'owner');
  return c;
end $$;

create function create_invite(c uuid, hash bytea) returns uuid language plpgsql security definer set search_path = public as $$
declare i uuid;
begin
  if not is_owner(c) then raise exception 'only an owner can invite'; end if;
  insert into invites(circle_id, created_by, token_hash) values (c, uid(), hash) returning id into i;
  return i;
end $$;

-- The row lock from UPDATE makes a token usable exactly once, even under races.
create function redeem_invite(hash bytea) returns uuid language plpgsql security definer set search_path = public as $$
declare c uuid; who uuid;
begin
  if uid() is null then raise exception 'not signed in'; end if;
  update invites set used_at = now()
    where token_hash = hash and used_at is null and revoked_at is null and expires_at > now()
    returning circle_id, created_by into c, who;
  if c is null or blocked_with(who) then raise exception 'invite is invalid, used or expired'; end if;
  insert into memberships(circle_id, user_id) values (c, uid()) on conflict do nothing;
  return c;
end $$;

-- Leaving a circle must withdraw what you shared into it and never orphan it.
create function after_leave() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update posts set visibility = 'private', circle_id = null
    where circle_id = old.circle_id and author_id = old.user_id;
  if not exists(select 1 from memberships where circle_id = old.circle_id) then
    delete from circles where id = old.circle_id;
  elsif not exists(select 1 from memberships where circle_id = old.circle_id and role = 'owner') then
    update memberships set role = 'owner' where (circle_id, user_id) =
      (select circle_id, user_id from memberships where circle_id = old.circle_id order by joined_at limit 1);
  end if;
  return null;
end $$;
create trigger leave_circle after delete on memberships for each row execute function after_leave();

-- Ending a shared circle revokes direct shares between people who now share nothing.
create function after_leave_shares() returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from post_viewers v using posts p
   where v.post_id = p.id and (p.author_id = old.user_id or v.user_id = old.user_id)
     and not exists(select 1 from memberships a join memberships b using (circle_id)
                    where a.user_id = p.author_id and b.user_id = v.user_id);
  return null;
end $$;
create trigger leave_circle_shares after delete on memberships for each row execute function after_leave_shares();

grant usage on schema public to lattice_user;
grant select, update (display_name, bio, world) on profiles to lattice_user;
grant select, update (name) on circles to lattice_user;
grant select, delete on memberships to lattice_user;
grant select (id, circle_id, created_by, expires_at, used_at, revoked_at), update (revoked_at) on invites to lattice_user;
grant select, insert, delete on blocks, media, post_viewers, responses, appreciations to lattice_user;
grant select, insert, delete on posts to lattice_user;
grant update (title, body, visibility, circle_id, provenance, memory_date, place, chapter, discipline, opens_at, meta, media_id) on posts to lattice_user;
grant select, insert, update, delete on choices to lattice_user;
grant select, insert on reports to lattice_user;
