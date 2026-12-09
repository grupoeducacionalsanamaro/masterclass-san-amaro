-- Invitaciones por correo a leads: registro de quién ya fue invitado y baja (darse de baja) con enlace propio.
-- Ejecutar completo en el SQL Editor de Supabase.

alter table leads add column if not exists invitado_en timestamptz;
alter table leads add column if not exists invitacion_error text;
alter table leads add column if not exists baja boolean not null default false;
alter table leads add column if not exists baja_token uuid not null default gen_random_uuid();
create unique index if not exists leads_baja_token_uq on leads (baja_token);

-- La vista suma el estado de la invitación (al final, para no alterar las columnas existentes)
drop view if exists captacion;
create view captacion with (security_invoker = true) as
select 'inscrito'::text as tipo, i.id, i.created_at as fecha,
       (date_trunc('month', i.created_at at time zone 'America/Santiago'))::date as mes,
       i.nombre, i.email, i.whatsapp, i.profesion,
       i.masterclass_id, m.titulo as masterclass_titulo,
       m.instituto_id, ins.nombre as instituto_nombre,
       fuente_de(i.utm_source, i.utm_medium) as fuente, i.utm_campaign as campana,
       true as ya_inscrito, null::timestamptz as invitado_en, false as baja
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
       false, l.invitado_en, l.baja
from leads l
left join masterclasses m on m.id = l.masterclass_id
left join institutos ins on ins.id = coalesce(l.instituto_id, m.instituto_id)
where not es_inscrito(l.email, l.whatsapp);

revoke all on captacion from anon;
grant select on captacion to authenticated, service_role;
