alter table public.plum_users
 add column if not exists admin_pin_hash text,
 add column if not exists recovery_answer_hash text,
 add column if not exists failed_pin_attempts integer not null default 0,
 add column if not exists pin_locked_until timestamptz;
