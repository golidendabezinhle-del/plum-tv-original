-- PLUM TV application data tables for the independent Neon backend.
-- Existing Supabase data is not deleted or modified by this migration.
create table if not exists public.plum_titles (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  category text not null default 'movie' check (category in ('movie','series','drama','sports','shorts')),
  genres text[] not null default '{}',
  release_year integer,
  poster_url text,
  backdrop_url text,
  video_url text,
  source_type text,
  subtitle_url text,
  is_african boolean not null default false,
  is_featured boolean not null default false,
  is_published boolean not null default true,
  views bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists plum_titles_browse_idx on public.plum_titles (is_published, category, created_at desc);
create table if not exists public.plum_episodes (
  id uuid primary key default gen_random_uuid(),
  title_id uuid not null references public.plum_titles(id) on delete cascade,
  season integer not null default 1,
  episode_number integer not null default 1,
  name text not null default '',
  description text not null default '',
  video_url text not null,
  source_type text,
  subtitle_url text,
  thumbnail_url text,
  created_at timestamptz not null default now(),
  unique(title_id, season, episode_number)
);
create table if not exists public.plum_channels (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null default '',
  logo_url text,
  is_realtime boolean not null default false,
  is_published boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.plum_channel_items (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.plum_channels(id) on delete cascade,
  title text not null default '',
  video_url text not null,
  source_type text,
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists plum_channel_items_order_idx on public.plum_channel_items(channel_id, position);
create table if not exists public.plum_watch_history (
  user_id uuid not null references public.plum_users(id) on delete cascade,
  title_id uuid not null references public.plum_titles(id) on delete cascade,
  position_seconds integer not null default 0 check(position_seconds >= 0),
  duration_seconds integer check(duration_seconds is null or duration_seconds >= 0),
  updated_at timestamptz not null default now(),
  primary key(user_id, title_id)
);
create table if not exists public.plum_my_list (
  user_id uuid not null references public.plum_users(id) on delete cascade,
  title_id uuid not null references public.plum_titles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id, title_id)
);
create table if not exists public.plum_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.plum_users(id) on delete cascade,
  plan_code text not null check(plan_code in ('R10_14D','R20_30D')),
  amount_cents integer not null check(amount_cents in (1000,2000)),
  status text not null check(status in ('pending','active','expired','cancelled','failed')),
  starts_at timestamptz,
  ends_at timestamptz,
  payment_reference text unique,
  created_at timestamptz not null default now()
);
create index if not exists plum_subscriptions_user_status_idx on public.plum_subscriptions(user_id, status, ends_at desc);
create table if not exists public.plum_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.plum_users(id) on delete cascade,
  subscription_id uuid references public.plum_subscriptions(id) on delete set null,
  provider text not null default 'paystack',
  reference text not null unique,
  amount_cents integer not null,
  currency text not null default 'ZAR',
  status text not null check(status in ('initialized','verified','failed')),
  provider_response jsonb,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.plum_support_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.plum_users(id) on delete set null,
  email text,
  subject text not null default '',
  message text not null,
  status text not null default 'open' check(status in ('open','in_progress','closed')),
  admin_reply text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.plum_analytics_events (
  id bigserial primary key,
  user_id uuid references public.plum_users(id) on delete set null,
  event_name text not null,
  title_id uuid references public.plum_titles(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists plum_analytics_events_created_idx on public.plum_analytics_events(created_at desc);
create table if not exists public.plum_downloads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.plum_users(id) on delete cascade,
  title_id uuid not null references public.plum_titles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(user_id,title_id)
);
create table if not exists public.plum_playback_settings (
  user_id uuid primary key references public.plum_users(id) on delete cascade,
  data_saver boolean not null default false,
  preferred_quality text not null default 'auto' check(preferred_quality in ('auto','360p','480p','750p','1080p')),
  updated_at timestamptz not null default now()
);
