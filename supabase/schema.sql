-- ============================================================================
--  Visit Scheduler — Supabase schema
--  Run this ONCE: Supabase Dashboard → SQL Editor → New query → paste → Run.
--  It creates the bookings table, locks it down, stores your access code as a
--  hash, and exposes three code-gated functions the website calls.
-- ============================================================================

create extension if not exists pgcrypto;

-- ── Tables ──────────────────────────────────────────────────────────────────

create table if not exists public.bookings (
  id           uuid primary key default gen_random_uuid(),
  slot_date    date        not null,
  slot_hour    int         not null,   -- 12,13,14,15,16 (start hour; 16 = 4–5pm)
  visitor_name text        not null,
  note         text,
  cancel_token text        not null default gen_random_uuid()::text,  -- secret, never exposed
  created_at   timestamptz not null default now()
);

create table if not exists public.app_config (
  id         int  primary key default 1,
  code_hash  text not null,   -- family access code (hashed)
  admin_hash text,            -- organizer/admin code (hashed) — can manage all bookings
  constraint app_config_singleton check (id = 1)
);

-- ── Lock everything down (RLS on, no policies = no direct API access) ────────

alter table public.bookings   enable row level security;
alter table public.app_config enable row level security;

revoke all on public.bookings   from anon, authenticated;
revoke all on public.app_config from anon, authenticated;

-- ── Set the access code ─────────────────────────────────────────────────────
--  >>> CHANGE the code below to the one you'll share with family. <<<
--  Use something not-guessable (e.g. berg-family-2026). Only its hash is stored;
--  the plaintext lives nowhere in the database or the repo.

insert into public.app_config (id, code_hash)
values (1, crypt('change-me-to-a-strong-code', gen_salt('bf')))
on conflict (id) do update set code_hash = excluded.code_hash;

-- ── Helper: validate the code (raises if wrong) ─────────────────────────────

create or replace function public.check_code(p_code text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  -- accept either the family code OR the admin code
  if not exists (
    select 1 from app_config
    where id = 1 and (
      code_hash = crypt(p_code, code_hash)
      or (admin_hash is not null and admin_hash = crypt(p_code, admin_hash))
    )
  ) then
    perform pg_sleep(0.5);            -- slow down brute-force guessing
    raise exception 'invalid_code';
  end if;
end;
$$;

-- Is this code the admin code?
create or replace function public.is_admin(p_code text)
returns boolean
language sql
security definer
set search_path = public, extensions
as $$
  select exists (
    select 1 from app_config
    where id = 1 and admin_hash is not null and admin_hash = crypt(p_code, admin_hash)
  );
$$;

-- Tell the site which role a code has ('admin' or 'family'); raises if neither.
create or replace function public.get_role(p_code text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform check_code(p_code);
  if is_admin(p_code) then return 'admin'; else return 'family'; end if;
end;
$$;

-- Admin: remove ANY booking (no per-booking token needed).
create or replace function public.admin_cancel(p_code text, p_id uuid)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not is_admin(p_code) then raise exception 'not_authorized'; end if;
  delete from bookings where id = p_id;
end;
$$;

-- Admin: clear the entire schedule.
create or replace function public.admin_clear(p_code text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not is_admin(p_code) then raise exception 'not_authorized'; end if;
  delete from bookings where true;   -- Supabase blocks DELETE with no WHERE
end;
$$;

-- ── RPC: get all bookings (requires a valid code) ───────────────────────────

create or replace function public.get_bookings(p_code text)
returns table (id uuid, slot_date date, slot_hour int, visitor_name text, note text)
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform check_code(p_code);
  return query
    select b.id, b.slot_date, b.slot_hour, b.visitor_name, b.note
    from bookings b
    order by b.slot_date, b.slot_hour, b.created_at;
end;
$$;

-- ── RPC: book a slot (valid code + capacity of 2 enforced) ──────────────────

create or replace function public.book_slot(
  p_code text, p_date date, p_hour int, p_name text, p_note text default null
)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_count int;
  v_id    uuid;
  v_token text;
  v_name  text := trim(p_name);
begin
  perform check_code(p_code);

  if v_name is null or length(v_name) = 0 then
    raise exception 'name_required';
  end if;

  -- serialize concurrent bookings for the SAME slot so capacity can't be exceeded
  perform pg_advisory_xact_lock(hashtextextended(p_date::text || '#' || p_hour::text, 0));

  select count(*) into v_count
  from bookings
  where slot_date = p_date and slot_hour = p_hour;

  if v_count >= 2 then
    raise exception 'slot_full';
  end if;

  if exists (
    select 1 from bookings
    where slot_date = p_date and slot_hour = p_hour
      and lower(visitor_name) = lower(v_name)
  ) then
    raise exception 'duplicate_name';
  end if;

  insert into bookings (slot_date, slot_hour, visitor_name, note)
  values (p_date, p_hour, v_name, nullif(trim(p_note), ''))
  returning id, cancel_token into v_id, v_token;

  return json_build_object('id', v_id, 'token', v_token);
end;
$$;

-- ── RPC: cancel a booking (valid code required) ─────────────────────────────

drop function if exists public.cancel_slot(text, uuid);
create or replace function public.cancel_slot(p_code text, p_id uuid, p_token text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare v_deleted int;
begin
  perform check_code(p_code);
  delete from bookings where id = p_id and cancel_token = p_token;
  get diagnostics v_deleted = row_count;
  if v_deleted = 0 then
    raise exception 'not_your_booking';
  end if;
end;
$$;

-- ── Expose ONLY the three RPCs to the public (anon) API role ─────────────────

grant execute on function public.get_bookings(text)                to anon;
grant execute on function public.book_slot(text, date, int, text, text) to anon;
grant execute on function public.cancel_slot(text, uuid, text)     to anon;
grant execute on function public.get_role(text)                    to anon;
grant execute on function public.admin_cancel(text, uuid)          to anon;
grant execute on function public.admin_clear(text)                 to anon;

-- Internal helpers — never grant to anon (called only by the functions above).
revoke all on function public.check_code(text) from anon, authenticated;
revoke all on function public.is_admin(text)   from anon, authenticated;
