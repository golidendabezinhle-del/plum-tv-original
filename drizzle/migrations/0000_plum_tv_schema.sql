create type public.app_role as enum ('admin');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;
create policy "Users read own roles" on public.user_roles for select to authenticated using (user_id = auth.uid());

create or replace function public.has_role(_user_id uuid, _role app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create or replace function public.admin_exists()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where role = 'admin')
$$;
grant execute on function public.admin_exists() to anon, authenticated;

create or replace function public.grant_first_admin()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.user_roles where role = 'admin') then
    insert into public.user_roles (user_id, role) values (new.id, 'admin');
  end if;
  return new;
end;
$$;
create trigger on_auth_user_created_first_admin after insert on auth.users
  for each row execute function public.grant_first_admin();

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end;
$$;

-- Titles
create table public.titles (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  category text not null default 'movie',
  genres text[] not null default '{}',
  release_year int,
  poster_url text,
  backdrop_url text,
  video_url text,
  source_type text,
  subtitle_url text,
  is_african boolean not null default false,
  is_featured boolean not null default false,
  is_published boolean not null default true,
  views int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint titles_category_check check (category in ('movie','series','drama','sports','shorts'))
);
grant select on public.titles to anon, authenticated;
grant insert, update, delete on public.titles to authenticated;
grant all on public.titles to service_role;
alter table public.titles enable row level security;
create policy "Public reads published titles" on public.titles for select to anon, authenticated using (is_published or public.has_role(auth.uid(), 'admin'));
create policy "Admin inserts titles" on public.titles for insert to authenticated with check (public.has_role(auth.uid(), 'admin'));
create policy "Admin updates titles" on public.titles for update to authenticated using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "Admin deletes titles" on public.titles for delete to authenticated using (public.has_role(auth.uid(), 'admin'));
create trigger titles_touch before update on public.titles for each row execute function public.touch_updated_at();
create index titles_category_idx on public.titles (category, created_at desc);

-- Episodes
create table public.episodes (
  id uuid primary key default gen_random_uuid(),
  title_id uuid not null references public.titles(id) on delete cascade,
  season int not null default 1,
  episode_number int not null default 1,
  name text not null default '',
  description text not null default '',
  video_url text not null,
  source_type text,
  subtitle_url text,
  thumbnail_url text,
  created_at timestamptz not null default now()
);
grant select on public.episodes to anon, authenticated;
grant insert, update, delete on public.episodes to authenticated;
grant all on public.episodes to service_role;
alter table public.episodes enable row level security;
create policy "Public reads episodes of visible titles" on public.episodes for select to anon, authenticated
  using (exists (select 1 from public.titles t where t.id = title_id and (t.is_published or public.has_role(auth.uid(), 'admin'))));
create policy "Admin inserts episodes" on public.episodes for insert to authenticated with check (public.has_role(auth.uid(), 'admin'));
create policy "Admin updates episodes" on public.episodes for update to authenticated using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "Admin deletes episodes" on public.episodes for delete to authenticated using (public.has_role(auth.uid(), 'admin'));
create index episodes_title_idx on public.episodes (title_id, season, episode_number);

-- Channels
create table public.channels (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null default '',
  logo_url text,
  is_realtime boolean not null default false,
  is_published boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
grant select on public.channels to anon, authenticated;
grant insert, update, delete on public.channels to authenticated;
grant all on public.channels to service_role;
alter table public.channels enable row level security;
create policy "Public reads published channels" on public.channels for select to anon, authenticated using (is_published or public.has_role(auth.uid(), 'admin'));
create policy "Admin inserts channels" on public.channels for insert to authenticated with check (public.has_role(auth.uid(), 'admin'));
create policy "Admin updates channels" on public.channels for update to authenticated using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "Admin deletes channels" on public.channels for delete to authenticated using (public.has_role(auth.uid(), 'admin'));

create table public.channel_items (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels(id) on delete cascade,
  title text not null default '',
  video_url text not null,
  source_type text,
  position int not null default 0,
  created_at timestamptz not null default now()
);
grant select on public.channel_items to anon, authenticated;
grant insert, update, delete on public.channel_items to authenticated;
grant all on public.channel_items to service_role;
alter table public.channel_items enable row level security;
create policy "Public reads items of visible channels" on public.channel_items for select to anon, authenticated
  using (exists (select 1 from public.channels c where c.id = channel_id and (c.is_published or public.has_role(auth.uid(), 'admin'))));
create policy "Admin inserts channel items" on public.channel_items for insert to authenticated with check (public.has_role(auth.uid(), 'admin'));
create policy "Admin updates channel items" on public.channel_items for update to authenticated using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "Admin deletes channel items" on public.channel_items for delete to authenticated using (public.has_role(auth.uid(), 'admin'));
create index channel_items_idx on public.channel_items (channel_id, position);

-- View counter
create or replace function public.record_view(_title_id uuid)
returns void language sql security definer set search_path = public as $$
  update public.titles set views = views + 1 where id = _title_id and is_published;
$$;
grant execute on function public.record_view(uuid) to anon, authenticated;

-- Storage rules (buckets created separately)
create policy "Public reads plum media" on storage.objects for select to anon, authenticated using (bucket_id in ('posters','videos'));
create policy "Admin uploads plum media" on storage.objects for insert to authenticated with check (bucket_id in ('posters','videos') and public.has_role(auth.uid(), 'admin'));
create policy "Admin updates plum media" on storage.objects for update to authenticated using (bucket_id in ('posters','videos') and public.has_role(auth.uid(), 'admin'));
create policy "Admin deletes plum media" on storage.objects for delete to authenticated using (bucket_id in ('posters','videos') and public.has_role(auth.uid(), 'admin'));