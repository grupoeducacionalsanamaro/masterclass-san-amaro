-- Un lead que ya es inscrito (mismo correo o mismo WhatsApp) no se guarda ni se cuenta dos veces.
-- Ejecutar completo en el SQL Editor de Supabase.

alter table lead_importaciones add column if not exists ya_inscritos int not null default 0;

create or replace function es_inscrito(p_email text, p_tel text) returns boolean
language sql stable set search_path = public as $$
  select exists (
    select 1 from inscripciones x
    where x.estado = 'confirmada' and (
      (nullif(trim(p_email), '') is not null and lower(x.email) = lower(trim(p_email)))
      or (length(regexp_replace(coalesce(p_tel, ''), '\D', '', 'g')) >= 8
          and right(regexp_replace(coalesce(x.whatsapp, ''), '\D', '', 'g'), 9) = right(regexp_replace(p_tel, '\D', '', 'g'), 9))
    )
  )
$$;

-- Limpieza de lo ya cargado: se anota cuántos se quitaron en cada importación y se eliminan
update lead_importaciones i
   set ya_inscritos = i.ya_inscritos + c.n, nuevos = greatest(i.nuevos - c.n, 0)
  from (select importacion_id, count(*) as n from leads where es_inscrito(email, whatsapp) group by 1) c
 where c.importacion_id = i.id;
delete from leads where es_inscrito(email, whatsapp);

-- La vista nunca muestra como lead a quien ya está inscrito (también si se inscribe después de la carga)
drop view if exists captacion;
create view captacion with (security_invoker = true) as
select 'inscrito'::text as tipo, i.id, i.created_at as fecha,
       (date_trunc('month', i.created_at at time zone 'America/Santiago'))::date as mes,
       i.nombre, i.email, i.whatsapp, i.profesion,
       i.masterclass_id, m.titulo as masterclass_titulo,
       m.instituto_id, ins.nombre as instituto_nombre,
       fuente_de(i.utm_source, i.utm_medium) as fuente, i.utm_campaign as campana,
       true as ya_inscrito
from inscripciones i
left join masterclasses m on m.id = i.masterclass_id
left join institutos ins on ins.id = m.instituto_id
where i.estado = 'confirmada'
union all
select 'lead'::text, l.id, l.fecha_lead,
       (date_trunc('month', l.fecha_lead at time zone 'America/Santiago'))::date,
       l.nombre, l.email, l.whatsapp, l.profesion,
       l.masterclass_id, m.titulo,
       coalesce(l.instituto_id, m.instituto_id), ins.nombre,
       l.fuente, l.campana,
       false
from leads l
left join masterclasses m on m.id = l.masterclass_id
left join institutos ins on ins.id = coalesce(l.instituto_id, m.instituto_id)
where not es_inscrito(l.email, l.whatsapp);

revoke all on captacion from anon;
grant select on captacion to authenticated, service_role;
