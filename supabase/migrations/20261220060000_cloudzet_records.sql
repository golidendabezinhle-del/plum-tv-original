-- PLUM CloudZet cloud record projection.
-- The Android SD-card database remains the primary local working copy.
create table if not exists public.cloudzet_records (
  owner_id uuid not null references auth.users(id) on delete cascade,
  collection text not null check (collection in ('content','accounts','subscriptions','payment-references')),
  record_id text not null check (length(record_id) between 1 and 100),
  device_id text not null check (length(device_id) between 8 and 100),
  payload jsonb not null default '{}'::jsonb,
  is_deleted boolean not null default false,
  last_event_id uuid not null,
  updated_at timestamptz not null default now(),
  primary key (owner_id, collection, record_id)
);

alter table public.cloudzet_records enable row level security;
grant select on public.cloudzet_records to authenticated;

drop policy if exists cloudzet_records_admin_read_own on public.cloudzet_records;
create policy cloudzet_records_admin_read_own
on public.cloudzet_records
for select
to authenticated
using (
  owner_id = (select auth.uid())
  and exists (
    select 1
    from public.user_roles r
    where r.user_id = (select auth.uid())
      and r.role::text = 'admin'
  )
);

create index if not exists cloudzet_records_owner_updated_idx
on public.cloudzet_records(owner_id, updated_at desc);
