alter table public.plum_watch_history add column if not exists episode_id uuid references public.plum_episodes(id) on delete set null;
