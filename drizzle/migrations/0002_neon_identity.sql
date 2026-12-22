-- PLUM TV independent identity foundation for Neon PostgreSQL.
-- Apply only to the new Neon database. This does not modify the legacy Supabase project.
create extension if not exists pgcrypto;

create table if not exists public.plum_users (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  email_normalized text generated always as (lower(trim(email))) stored,
  password_hash text,
  display_name text not null default '',
  email_verified_at timestamptz,
  disabled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint plum_users_email_nonempty check (length(trim(email)) > 3),
  constraint plum_users_email_normalized_unique unique (email_normalized)
);

create table if not exists public.plum_user_roles (
  user_id uuid not null references public.plum_users(id) on delete cascade,
  role text not null check (role in ('admin')),
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);

create table if not exists public.plum_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.plum_users(id) on delete cascade,
  token_hash bytea not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  user_agent text,
  ip_digest bytea,
  constraint plum_sessions_expiry_after_creation check (expires_at > created_at)
);

create index if not exists plum_sessions_user_active_idx
  on public.plum_sessions (user_id, expires_at desc)
  where revoked_at is null;
create index if not exists plum_sessions_expiry_idx
  on public.plum_sessions (expires_at);

create table if not exists public.plum_email_verification_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.plum_users(id) on delete cascade,
  token_hash bytea not null unique,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists plum_email_verification_user_idx
  on public.plum_email_verification_tokens (user_id, expires_at desc);

create table if not exists public.plum_password_reset_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.plum_users(id) on delete cascade,
  token_hash bytea not null unique,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists plum_password_reset_user_idx
  on public.plum_password_reset_tokens (user_id, expires_at desc);

-- No first-user/admin trigger and no email-only admin bypass.
-- Grant admin only after the designated account has completed verified authentication.
