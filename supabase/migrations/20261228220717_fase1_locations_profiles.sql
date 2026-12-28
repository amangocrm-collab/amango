-- Fase 1: sedes, perfiles y roles
-- Roles: admin (dueños, ven todo) y location_staff (solo su sede)

create extension if not exists pgcrypto with schema extensions;

create type public.user_role as enum ('admin', 'location_staff');

-- Utilidad: mantener updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- locations (sedes)
-- ---------------------------------------------------------------------------
create table public.locations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  address text,
  phone text,
  opening_hours jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger locations_set_updated_at
  before update on public.locations
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- profiles (1 a 1 con auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text,
  role public.user_role not null default 'location_staff',
  location_id uuid references public.locations (id) on delete restrict,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_staff_requires_location
    check (role = 'admin' or location_id is not null)
);

create index profiles_location_id_idx on public.profiles (location_id);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Helpers de acceso (security definer para evitar recursión en RLS)
-- ---------------------------------------------------------------------------
create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = (select auth.uid()) and p.is_active
$$;

create or replace function public.current_user_location_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.location_id
  from public.profiles p
  where p.id = (select auth.uid()) and p.is_active
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_user_role() = 'admin', false)
$$;

-- true si el usuario puede ver/operar datos de esa sede
create or replace function public.can_access_location(target_location uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin()
      or (target_location is not null and target_location = public.current_user_location_id())
$$;

revoke execute on function public.current_user_role() from public, anon;
revoke execute on function public.current_user_location_id() from public, anon;
revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.can_access_location(uuid) from public, anon;
grant execute on function public.current_user_role() to authenticated;
grant execute on function public.current_user_location_id() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.can_access_location(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Alta automática de perfil al crear un usuario en Auth.
-- role y location_slug vienen en raw_app_meta_data (solo editable con la
-- secret key desde el servidor), full_name en raw_user_meta_data.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.user_role;
  v_location uuid;
begin
  v_role := coalesce(nullif(new.raw_app_meta_data ->> 'role', ''), 'location_staff')::public.user_role;

  if new.raw_app_meta_data ? 'location_slug' then
    select l.id into v_location
    from public.locations l
    where l.slug = new.raw_app_meta_data ->> 'location_slug';
  end if;

  insert into public.profiles (id, full_name, email, role, location_id)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.email,
    v_role,
    case when v_role = 'admin' then null else v_location end
  );

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.locations enable row level security;
alter table public.profiles enable row level security;

-- locations: cada quien ve su sede; admin ve y edita todas
create policy "locations_select" on public.locations
  for select to authenticated
  using (public.can_access_location(id));

create policy "locations_admin_insert" on public.locations
  for insert to authenticated
  with check (public.is_admin());

create policy "locations_admin_update" on public.locations
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "locations_admin_delete" on public.locations
  for delete to authenticated
  using (public.is_admin());

-- profiles: cada quien ve el suyo; admin ve y edita todos.
-- Los perfiles se crean solo por el trigger (sin política de insert).
create policy "profiles_select" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.is_admin());

create policy "profiles_admin_update" on public.profiles
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Datos de referencia: las 2 sedes
-- ---------------------------------------------------------------------------
insert into public.locations (slug, name, address, phone, opening_hours) values
  ('calle-76', 'Sede Calle 76', 'Cl. 76 #66-41, La Concepción, Barranquilla', '+573113476229',
   '{"mon":[["12:15","19:45"]],"tue":[["12:15","19:45"]],"wed":[["12:15","19:45"]],"thu":[["12:15","19:45"]],"fri":[["12:15","19:45"]],"sat":[["13:00","21:00"]],"sun":[["13:00","21:00"]]}'::jsonb),
  ('calle-82', 'Sede Calle 82', 'Cl. 82 #44-47, Barranquilla', '+573217576530',
   '{"mon":[["12:15","19:45"]],"tue":[["12:15","19:45"]],"wed":[["12:15","19:45"]],"thu":[["12:15","19:45"]],"fri":[["12:15","19:45"]],"sat":[["13:00","21:00"]],"sun":[["13:00","21:00"]]}'::jsonb);
