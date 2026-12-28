-- Fase 1 (fix): Supabase Auth (GoTrue) inserta en auth.users antes de aplicar
-- app_metadata. Por eso el trigger AFTER INSERT puede recibir raw_app_meta_data
-- sin role ni location_slug.
-- Solución:
-- 1) Permitir location_id nulo solo cuando el perfil está inactivo (is_active = false).
-- 2) Si un usuario entra sin role/sede, queda inactivo hasta asignar su sede o rol.
-- 3) Sincronizar automáticamente si cambia raw_app_meta_data en auth.users.

alter table public.profiles
  drop constraint if exists profiles_staff_requires_location;

alter table public.profiles
  add constraint profiles_active_staff_requires_location
  check (not is_active or role = 'admin' or location_id is not null);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.user_role;
  v_location uuid;
  v_active boolean;
begin
  v_role := coalesce(
    nullif(new.raw_app_meta_data ->> 'role', ''),
    'location_staff'
  )::public.user_role;

  if new.raw_app_meta_data ? 'location_slug' then
    select l.id into v_location
    from public.locations l
    where l.slug = new.raw_app_meta_data ->> 'location_slug';
  end if;

  v_active := (v_role = 'admin') or (v_location is not null);

  insert into public.profiles (id, full_name, email, role, location_id, is_active)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.email,
    v_role,
    case when v_role = 'admin' then null else v_location end,
    v_active
  )
  on conflict (id) do update set
    full_name = case
      when excluded.full_name <> '' then excluded.full_name
      else public.profiles.full_name
    end,
    email = excluded.email,
    role = excluded.role,
    location_id = excluded.location_id,
    is_active = excluded.is_active;

  return new;
end;
$$;

drop trigger if exists on_auth_user_app_metadata_updated on auth.users;
create trigger on_auth_user_app_metadata_updated
  after update of raw_app_meta_data on auth.users
  for each row
  when (
    new.raw_app_meta_data is distinct from old.raw_app_meta_data
    and new.raw_app_meta_data ? 'role'
  )
  execute function public.handle_new_user();
