-- Roles del panel: 'admin' (todo) y 'comercial' (solo lectura; descarga de leads).
alter table admin_users add column if not exists rol text not null default 'admin';
alter table admin_users drop constraint if exists admin_users_rol_check;
alter table admin_users add constraint admin_users_rol_check check (rol in ('admin','comercial'));

-- is_admin(): ahora solo los administradores completos (escritura). is_staff(): cualquier usuario activo del panel (lectura).
create or replace function is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from admin_users where id = auth.uid() and activo and rol = 'admin')
$$;
create or replace function is_staff() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from admin_users where id = auth.uid() and activo)
$$;

create policy institutos_staff on institutos for select to authenticated using (is_staff());
create policy mc_staff on masterclasses for select to authenticated using (is_staff());
create policy acceso_staff on masterclass_acceso for select to authenticated using (is_staff());
create policy insc_staff on inscripciones for select to authenticated using (is_staff());
create policy plant_staff on plantillas_correo for select to authenticated using (is_staff());
create policy auto_staff on automatizaciones for select to authenticated using (is_staff());
create policy envios_staff on envios_correo for select to authenticated using (is_staff());
create policy admins_staff on admin_users for select to authenticated using (is_staff());
create policy audit_staff on audit_log for select to authenticated using (is_staff());
create policy li_staff on lead_importaciones for select to authenticated using (is_staff());
create policy leads_staff on leads for select to authenticated using (is_staff());
create policy cm_staff on cierres_mensuales for select to authenticated using (is_staff());
