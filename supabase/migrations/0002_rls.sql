-- RLS (PLAN.md §6). Público: solo vista masterclasses_publicas + institutos activos.
create or replace function is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from admin_users where id = auth.uid() and activo)
$$;

alter table institutos enable row level security;
alter table masterclasses enable row level security;
alter table masterclass_acceso enable row level security;
alter table inscripciones enable row level security;
alter table plantillas_correo enable row level security;
alter table automatizaciones enable row level security;
alter table envios_correo enable row level security;
alter table admin_users enable row level security;
alter table audit_log enable row level security;

create policy institutos_publico on institutos for select to anon, authenticated using (activo);
create policy institutos_admin on institutos for all to authenticated using (is_admin()) with check (is_admin());

create policy mc_admin on masterclasses for all to authenticated using (is_admin()) with check (is_admin());
create policy acceso_admin on masterclass_acceso for all to authenticated using (is_admin()) with check (is_admin());
create policy insc_admin on inscripciones for all to authenticated using (is_admin()) with check (is_admin());
create policy plant_admin on plantillas_correo for all to authenticated using (is_admin()) with check (is_admin());
create policy auto_admin on automatizaciones for all to authenticated using (is_admin()) with check (is_admin());
create policy envios_admin on envios_correo for all to authenticated using (is_admin()) with check (is_admin());
create policy admins_leer on admin_users for select to authenticated using (is_admin() or id = auth.uid());
create policy audit_leer on audit_log for select to authenticated using (is_admin());
create policy audit_insertar on audit_log for insert to authenticated with check (is_admin());

-- Vista pública: sin zoom_url, con cupos. Corre con los permisos del dueño (no security_invoker),
-- por eso puede contar inscripciones sin exponerlas.
create view masterclasses_publicas as
select m.id, m.instituto_id, i.nombre as instituto_nombre, i.slug as instituto_slug,
       m.titulo, m.slug, m.descripcion, m.temario, m.docente, m.imagen_path,
       m.fecha_hora, m.duracion_min, m.cupos, m.publico, m.estado,
       coalesce(c.n, 0)::int as cupos_ocupados,
       greatest(m.cupos - coalesce(c.n, 0), 0)::int as cupos_disponibles
from masterclasses m
join institutos i on i.id = m.instituto_id
left join (select masterclass_id, count(*) n from inscripciones where estado = 'confirmada' group by 1) c
  on c.masterclass_id = m.id
where m.estado in ('publicada','cerrada');

revoke all on all tables in schema public from anon;
grant select on masterclasses_publicas to anon, authenticated;
grant select on institutos to anon;

-- Storage: bucket público de solo lectura para imágenes (escritura solo con service role)
insert into storage.buckets (id, name, public) values ('masterclass-imagenes','masterclass-imagenes', true)
on conflict (id) do nothing;
