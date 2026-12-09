-- Leads importados (bases de Meta Ads y otras), vista unificada de captación e indicadores mensuales.
-- Ejecutar completo en el SQL Editor de Supabase.

-- 1) Cada archivo importado queda registrado (para medir, respaldar y poder deshacer una carga)
create table if not exists lead_importaciones (
  id uuid primary key default gen_random_uuid(),
  archivo text not null,
  fuente text not null,
  total int not null default 0,
  nuevos int not null default 0,
  duplicados int not null default 0,
  sin_asociar int not null default 0,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists leads (
  id uuid primary key default gen_random_uuid(),
  importacion_id uuid not null references lead_importaciones(id) on delete cascade,
  nombre text,
  email text,
  whatsapp text,
  profesion text,
  origen_texto text,            -- lo que decía la columna de profesión / instituto del archivo
  campana text,
  fuente text not null,
  masterclass_id uuid references masterclasses(id) on delete set null,
  instituto_id uuid references institutos(id) on delete set null,
  fecha_lead timestamptz not null default now(),
  created_at timestamptz not null default now(),
  -- Evita duplicar a la misma persona en el mismo destino (masterclass o instituto)
  clave text generated always as (
    lower(coalesce(nullif(trim(email), ''), nullif(trim(whatsapp), ''), id::text))
    || '|' || coalesce(masterclass_id::text, instituto_id::text, '')
  ) stored
);
create unique index if not exists leads_clave_uq on leads (clave);
create index if not exists leads_fecha_idx on leads (fecha_lead);
create index if not exists leads_mc_idx on leads (masterclass_id);
create index if not exists leads_inst_idx on leads (instituto_id);
create index if not exists leads_imp_idx on leads (importacion_id);

-- Respaldo mensual: foto del consolidado al momento de cerrar el mes
create table if not exists cierres_mensuales (
  mes date primary key,
  inscritos int not null,
  leads int not null,
  detalle jsonb not null default '{}',
  cerrado_por uuid references auth.users(id),
  created_at timestamptz not null default now()
);

alter table lead_importaciones enable row level security;
alter table leads enable row level security;
alter table cierres_mensuales enable row level security;
drop policy if exists li_admin on lead_importaciones;
drop policy if exists leads_admin on leads;
drop policy if exists cm_admin on cierres_mensuales;
create policy li_admin on lead_importaciones for all to authenticated using (is_admin()) with check (is_admin());
create policy leads_admin on leads for all to authenticated using (is_admin()) with check (is_admin());
create policy cm_admin on cierres_mensuales for all to authenticated using (is_admin()) with check (is_admin());

revoke all on lead_importaciones, leads, cierres_mensuales from anon;
grant select, insert, update, delete on lead_importaciones, leads, cierres_mensuales to authenticated;
grant all on lead_importaciones, leads, cierres_mensuales to service_role;

-- 2) Fuente de captación de una inscripción, a partir de sus parámetros UTM
create or replace function fuente_de(src text, med text) returns text
language sql immutable as $$
  select case
    when nullif(trim(coalesce(src, '')), '') is null then 'Directo / orgánico'
    when lower(src) ~ '(^|[^a-z])(fb|ig|facebook|instagram|meta)([^a-z]|$)' then 'Meta Ads'
    when lower(src) like '%google%' then 'Google Ads'
    when lower(src) like '%tiktok%' then 'TikTok'
    when lower(src) like '%linkedin%' then 'LinkedIn'
    when lower(src) like '%youtube%' then 'YouTube'
    when lower(src) ~ '(whatsapp|wsp|wa)' then 'WhatsApp'
    when lower(src) ~ '(mail|correo|newsletter)' then 'Email'
    else initcap(trim(src))
  end
$$;

-- 3) Vista unificada: inscritos confirmados + leads importados (línea de negocio = instituto)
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
       exists (select 1 from inscripciones x
               where x.estado = 'confirmada' and l.email is not null and lower(x.email) = lower(l.email))
from leads l
left join masterclasses m on m.id = l.masterclass_id
left join institutos ins on ins.id = coalesce(l.instituto_id, m.instituto_id);

revoke all on captacion from anon;
grant select on captacion to authenticated;
grant select on captacion to service_role;

-- 4) Conteos agrupados (evita el límite de 1000 filas de la API)
create or replace function indicadores(p_desde date, p_hasta date)
returns table (mes date, tipo text, instituto_id uuid, instituto_nombre text,
               masterclass_id uuid, masterclass_titulo text, fuente text, n bigint)
language sql stable security invoker set search_path = public as $$
  select c.mes, c.tipo, c.instituto_id, c.instituto_nombre, c.masterclass_id, c.masterclass_titulo, c.fuente, count(*)
  from captacion c
  where c.mes between p_desde and p_hasta
  group by 1, 2, 3, 4, 5, 6, 7
$$;
revoke execute on function indicadores(date, date) from anon;
grant execute on function indicadores(date, date) to authenticated, service_role;
