-- PLUM TV audience analytics: privacy-minimal session counts and admin-only reporting.
create table if not exists public.plum_site_sessions (
  session_id uuid primary key,
  visitor_id uuid not null,
  current_path text not null default '/',
  page_views bigint not null default 1,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
create index if not exists plum_site_sessions_visitor_idx on public.plum_site_sessions(visitor_id);
create index if not exists plum_site_sessions_last_seen_idx on public.plum_site_sessions(last_seen desc);
alter table public.plum_site_sessions enable row level security;
revoke all on public.plum_site_sessions from anon, authenticated;
grant all on public.plum_site_sessions to service_role;

create table if not exists public.plum_auth_events (
  id bigint generated always as identity primary key,
  user_id uuid,
  event_type text not null check (event_type in ('signup','signin')),
  occurred_at timestamptz not null default now()
);
create index if not exists plum_auth_events_type_time_idx on public.plum_auth_events(event_type, occurred_at desc);
alter table public.plum_auth_events enable row level security;
revoke all on public.plum_auth_events from anon, authenticated;
grant all on public.plum_auth_events to service_role;

create or replace function public.record_site_visit(
  _visitor_id uuid,
  _session_id uuid,
  _path text,
  _count_pageview boolean default true
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if _visitor_id is null or _session_id is null then
    return;
  end if;
  insert into public.plum_site_sessions(session_id, visitor_id, current_path, page_views, first_seen, last_seen)
  values (_session_id, _visitor_id, left(coalesce(_path, '/'), 500), case when _count_pageview then 1 else 0 end, now(), now())
  on conflict (session_id) do update
    set current_path = excluded.current_path,
        page_views = public.plum_site_sessions.page_views + case when _count_pageview then 1 else 0 end,
        last_seen = now();
end;
$$;
revoke all on function public.record_site_visit(uuid,uuid,text,boolean) from public;
grant execute on function public.record_site_visit(uuid,uuid,text,boolean) to anon, authenticated;

create or replace function public.capture_plum_signup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.plum_auth_events(user_id, event_type) values (new.id, 'signup');
  return new;
end;
$$;
drop trigger if exists plum_capture_signup on auth.users;
create trigger plum_capture_signup after insert on auth.users
for each row execute function public.capture_plum_signup();

create or replace function public.capture_plum_signin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.plum_auth_events(user_id, event_type) values (new.user_id, 'signin');
  return new;
end;
$$;
drop trigger if exists plum_capture_signin on auth.sessions;
create trigger plum_capture_signin after insert on auth.sessions
for each row execute function public.capture_plum_signin();

create or replace function public.get_admin_analytics()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare result jsonb;
begin
  if auth.uid() is null or not public.has_role(auth.uid(), 'admin') then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'visitors', (select count(distinct visitor_id) from public.plum_site_sessions),
    'pageViews', (select coalesce(sum(page_views), 0) from public.plum_site_sessions),
    'signups', (select count(*) from public.plum_auth_events where event_type = 'signup'),
    'signins', (select count(*) from public.plum_auth_events where event_type = 'signin'),
    'watchingNow', (select count(*) from public.plum_site_sessions where last_seen > now() - interval '90 seconds' and current_path ~ '^/(live|watch)/'),
    'activeSessions', (select count(*) from public.plum_site_sessions where last_seen > now() - interval '5 minutes')
  ) into result;
  return result;
end;
$$;
revoke all on function public.get_admin_analytics() from public, anon;
grant execute on function public.get_admin_analytics() to authenticated;