ALTER TABLE public.channel_items ADD COLUMN IF NOT EXISTS duration_seconds integer;
ALTER TABLE public.channels ADD COLUMN IF NOT EXISTS schedule_started_at timestamptz NOT NULL DEFAULT now();
UPDATE public.channels SET schedule_started_at = created_at WHERE schedule_started_at > created_at;