create table if not exists public.plum_playback_presence (
 visitor_id uuid not null,
 session_id uuid primary key,
 user_id uuid references public.plum_users(id) on delete set null,
 media_type text not null check(media_type in ('title','live')),
 media_id text not null,
 is_active boolean not null default true,
 started_at timestamptz not null default now(),
 last_seen_at timestamptz not null default now(),
 ended_at timestamptz
);
create index if not exists plum_playback_presence_active_idx on public.plum_playback_presence(media_type,last_seen_at desc) where is_active=true;
create index if not exists plum_playback_presence_visitor_idx on public.plum_playback_presence(visitor_id,started_at desc);
create index if not exists plum_playback_presence_user_idx on public.plum_playback_presence(user_id,started_at desc);
