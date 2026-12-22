alter table public.plum_channels add column if not exists schedule_started_at timestamptz;
alter table public.plum_channel_items add column if not exists duration_seconds integer check(duration_seconds is null or duration_seconds >= 0);
