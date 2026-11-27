-- Esquema base (PLAN.md §6 + §17). Fechas en UTC (timestamptz); se muestran en America/Santiago.
create extension if not exists pgcrypto;

create or replace function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create table institutos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique,
  slug text not null unique,
  activo boolean not null default true,
  orden int not null default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create type masterclass_estado as enum ('borrador','publicada','cerrada','archivada');

create table masterclasses (
  id uuid primary key default gen_random_uuid(),
  instituto_id uuid not null references institutos(id),
  titulo text not null,
  slug text not null unique,
  descripcion text,
  temario text,
  docente text,
  imagen_path text,
  fecha_hora timestamptz not null,
  duracion_min int not null default 60 check (duracion_min > 0),
  cupos int not null default 100 check (cupos > 0),
  -- Público objetivo (§17): perfiles a los que se muestra en la lista del formulario
  publico text[] not null default '{pregrado,odontologia,medicina,enfermeria,kinesiologia,otras}'
    check (cardinality(publico) > 0
      and publico <@ array['pregrado','odontologia','medicina','enfermeria','kinesiologia','otras']),
  estado masterclass_estado not null default 'borrador',
  created_by uuid references auth.users(id),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index masterclasses_fecha_idx on masterclasses (fecha_hora);

-- El enlace de Zoom vive aparte: nunca sale en consultas públicas.
create table masterclass_acceso (
  masterclass_id uuid primary key references masterclasses(id) on delete cascade,
  zoom_url text,
  actualizado_por uuid references auth.users(id),
  updated_at timestamptz default now()
);

create type inscripcion_estado as enum ('confirmada','cancelada','sin_cupo','interesado');

create table inscripciones (
  id uuid primary key default gen_random_uuid(),
  masterclass_id uuid references masterclasses(id) on delete cascade, -- null = "avisarme en el futuro" (§17)
  nombre text not null,
  email text not null,
  whatsapp text,
  profesion text,
  perfil text,
  residencia text,
  region text,
  ciudad text,
  respuestas jsonb not null default '{}',
  jotform_submission_id text not null unique,
  utm_source text, utm_medium text, utm_campaign text, utm_content text,
  estado inscripcion_estado not null default 'confirmada',
  asistio boolean,
  cancel_token uuid not null default gen_random_uuid() unique,
  created_at timestamptz default now()
);
create unique index uq_inscripcion_email
  on inscripciones (masterclass_id, lower(email))
  where estado = 'confirmada';
create index inscripciones_mc_idx on inscripciones (masterclass_id, estado);

create type plantilla_tipo as enum
  ('confirmacion','recordatorio','enlace_acceso','sin_cupo','cancelacion','alerta_admin','cambio_fecha');

create table plantillas_correo (
  id uuid primary key default gen_random_uuid(),
  tipo plantilla_tipo not null unique,
  asunto text not null,
  cuerpo text not null,
  updated_by uuid references auth.users(id),
  updated_at timestamptz default now()
);

create type automatizacion_estado as enum ('pendiente','ejecutada','bloqueada_sin_enlace','pausada','cancelada');

create table automatizaciones (
  id uuid primary key default gen_random_uuid(),
  masterclass_id uuid not null references masterclasses(id) on delete cascade,
  tipo plantilla_tipo not null check (tipo in ('recordatorio','enlace_acceso')),
  minutos_antes int not null check (minutos_antes > 0),
  activa boolean not null default true,
  requiere_enlace boolean not null default false, -- true siempre para enlace_acceso; opcional en recordatorio (§9.5)
  estado automatizacion_estado not null default 'pendiente',
  alerta_enviada boolean not null default false,
  ejecutada_en timestamptz,
  unique (masterclass_id, tipo, minutos_antes)
);

create type envio_estado as enum ('pendiente','enviado','error','omitido');

create table envios_correo (
  id uuid primary key default gen_random_uuid(),
  inscripcion_id uuid not null references inscripciones(id) on delete cascade,
  masterclass_id uuid references masterclasses(id) on delete cascade,
  tipo plantilla_tipo not null,
  origen text not null check (origen in ('automatico','manual','sistema')),
  automatizacion_id uuid references automatizaciones(id) on delete set null,
  enviado_por uuid references auth.users(id),
  estado envio_estado not null default 'pendiente',
  resend_id text,
  error text,
  reenvio boolean not null default false,
  enviado_en timestamptz,
  created_at timestamptz default now()
);
create unique index uq_envio_unico
  on envios_correo (inscripcion_id, tipo)
  where reenvio = false and estado in ('pendiente','enviado');
create index envios_mc_idx on envios_correo (masterclass_id, tipo);

create table admin_users (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null,
  email text not null unique,
  activo boolean not null default true
);

create table audit_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id),
  accion text not null,
  entidad text not null,
  entidad_id uuid,
  antes jsonb,
  despues jsonb,
  created_at timestamptz default now()
);
create index audit_created_idx on audit_log (created_at desc);

create trigger t_institutos_upd before update on institutos for each row execute function set_updated_at();
create trigger t_masterclasses_upd before update on masterclasses for each row execute function set_updated_at();

-- Inscripción atómica (§8.3 punto 6): evita carreras al repartir los últimos cupos.
create or replace function inscribir(
  p_masterclass uuid, p_nombre text, p_email text, p_whatsapp text, p_profesion text,
  p_perfil text, p_residencia text, p_region text, p_ciudad text,
  p_respuestas jsonb, p_submission text, p_utm jsonb
) returns table(resultado text, inscripcion_id uuid, cancel_token uuid)
language plpgsql security definer set search_path = public as $$
declare
  v_cupos int; v_ocupados int; v_id uuid; v_token uuid;
begin
  select i.id, i.cancel_token into v_id, v_token from inscripciones i where i.jotform_submission_id = p_submission;
  if found then return query select 'duplicada'::text, v_id, v_token; return; end if;

  if p_masterclass is null then
    insert into inscripciones(nombre,email,whatsapp,profesion,perfil,residencia,region,ciudad,respuestas,jotform_submission_id,
      utm_source,utm_medium,utm_campaign,utm_content,estado)
    values (p_nombre,p_email,p_whatsapp,p_profesion,p_perfil,p_residencia,p_region,p_ciudad,p_respuestas,p_submission,
      p_utm->>'utm_source',p_utm->>'utm_medium',p_utm->>'utm_campaign',p_utm->>'utm_content','interesado')
    returning id, inscripciones.cancel_token into v_id, v_token;
    return query select 'interesado'::text, v_id, v_token; return;
  end if;

  perform pg_advisory_xact_lock(hashtext(p_masterclass::text));
  select cupos into v_cupos from masterclasses where id = p_masterclass;
  if v_cupos is null then return query select 'no_existe'::text, null::uuid, null::uuid; return; end if;

  select i.id, i.cancel_token into v_id, v_token from inscripciones i
   where i.masterclass_id = p_masterclass and lower(i.email) = lower(p_email) and i.estado = 'confirmada';
  if found then return query select 'ya_inscrito'::text, v_id, v_token; return; end if;

  select count(*) into v_ocupados from inscripciones where masterclass_id = p_masterclass and estado = 'confirmada';

  insert into inscripciones(masterclass_id,nombre,email,whatsapp,profesion,perfil,residencia,region,ciudad,respuestas,jotform_submission_id,
    utm_source,utm_medium,utm_campaign,utm_content,estado)
  values (p_masterclass,p_nombre,p_email,p_whatsapp,p_profesion,p_perfil,p_residencia,p_region,p_ciudad,p_respuestas,p_submission,
    p_utm->>'utm_source',p_utm->>'utm_medium',p_utm->>'utm_campaign',p_utm->>'utm_content',
    case when v_ocupados >= v_cupos then 'sin_cupo'::inscripcion_estado else 'confirmada'::inscripcion_estado end)
  returning id, inscripciones.cancel_token into v_id, v_token;

  return query select (case when v_ocupados >= v_cupos then 'sin_cupo' else 'confirmada' end)::text, v_id, v_token;
end $$;
revoke all on function inscribir(uuid,text,text,text,text,text,text,text,text,jsonb,text,jsonb) from public, anon, authenticated;

-- Reactivar una inscripción respetando cupos (uso admin vía service role)
create or replace function reactivar_inscripcion(p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v_mc uuid; v_cupos int; v_oc int;
begin
  select masterclass_id into v_mc from inscripciones where id = p_id;
  if v_mc is null then return 'sin_masterclass'; end if;
  perform pg_advisory_xact_lock(hashtext(v_mc::text));
  select cupos into v_cupos from masterclasses where id = v_mc;
  select count(*) into v_oc from inscripciones where masterclass_id = v_mc and estado = 'confirmada';
  if v_oc >= v_cupos then return 'sin_cupo'; end if;
  update inscripciones set estado = 'confirmada' where id = p_id;
  return 'ok';
end $$;
revoke all on function reactivar_inscripcion(uuid) from public, anon, authenticated;
