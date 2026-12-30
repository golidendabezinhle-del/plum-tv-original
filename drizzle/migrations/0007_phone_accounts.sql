alter table public.plum_users alter column email drop not null;
alter table public.plum_users add column if not exists phone_e164 text;
alter table public.plum_users add column if not exists phone_password_hash text;
create unique index if not exists plum_users_phone_e164_unique on public.plum_users(phone_e164) where phone_e164 is not null;
