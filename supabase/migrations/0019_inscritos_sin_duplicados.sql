-- 1) Una persona no puede quedar inscrita dos veces con el mismo correo en la misma masterclass
--    (antes solo se vigilaban las confirmadas; ahora también las «sin cupo»), ni dos veces en la lista de interesados.
create unique index if not exists uq_inscripcion_email_activa
  on inscripciones (masterclass_id, lower(email))
  where estado in ('confirmada', 'sin_cupo') and masterclass_id is not null;

create or replace function inscribir(
  p_masterclass uuid, p_nombre text, p_email text, p_whatsapp text, p_profesion text,
  p_perfil text, p_residencia text, p_region text, p_ciudad text,
  p_respuestas jsonb, p_submission text, p_utm jsonb
) returns table(resultado text, inscripcion_id uuid, cancel_token uuid)
language plpgsql security definer set search_path = public as $$
declare
  v_cupos int; v_ocupados int; v_id uuid; v_token uuid; v_estado inscripcion_estado;
begin
  select i.id, i.cancel_token into v_id, v_token from inscripciones i where i.jotform_submission_id = p_submission;
  if found then return query select 'duplicada'::text, v_id, v_token; return; end if;

  if p_masterclass is null then
    perform pg_advisory_xact_lock(hashtext('interesados:' || lower(p_email)));
    select i.id, i.cancel_token into v_id, v_token from inscripciones i
     where i.masterclass_id is null and lower(i.email) = lower(p_email) and i.estado = 'interesado';
    if found then return query select 'duplicada'::text, v_id, v_token; return; end if;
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

  select i.id, i.cancel_token, i.estado into v_id, v_token, v_estado from inscripciones i
   where i.masterclass_id = p_masterclass and lower(i.email) = lower(p_email) and i.estado in ('confirmada', 'sin_cupo')
   order by (i.estado = 'confirmada') desc limit 1;
  if found then
    return query select (case when v_estado = 'confirmada' then 'ya_inscrito' else 'duplicada' end)::text, v_id, v_token; return;
  end if;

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

-- 2) Cuando alguien se inscribe, sale de la base de leads (mismo correo o mismo WhatsApp).
--    Los leads quitados quedan respaldados completos en audit_log.
create or replace function trg_lead_a_inscrito() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_tel text := right(regexp_replace(coalesce(new.whatsapp, ''), '\D', '', 'g'), 9); v_n int; v_det jsonb;
begin
  with d as (
    delete from leads l
     where (nullif(trim(new.email), '') is not null and lower(trim(l.email)) = lower(trim(new.email)))
        or (length(v_tel) >= 8 and length(regexp_replace(coalesce(l.whatsapp, ''), '\D', '', 'g')) >= 8
            and right(regexp_replace(l.whatsapp, '\D', '', 'g'), 9) = v_tel)
    returning l.*
  ) select count(*), coalesce(jsonb_agg(to_jsonb(d)), '[]'::jsonb) into v_n, v_det from d;
  if v_n > 0 then
    insert into audit_log (accion, entidad, entidad_id, antes, despues)
    values ('lead_a_inscrito', 'leads', new.id, v_det, jsonb_build_object('inscripcion', new.id, 'leads_quitados', v_n));
  end if;
  return new;
end $$;
drop trigger if exists t_lead_a_inscrito on inscripciones;
create trigger t_lead_a_inscrito after insert on inscripciones for each row execute function trg_lead_a_inscrito();

-- 3) El barrido de cada 30 minutos también quita los leads que ya están inscritos (mismo correo o WhatsApp)
create or replace function limpiar_duplicados() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_rep jsonb; v_ins jsonb; n_rep int; n_ins int;
begin
  with k as (
    select id, row_number() over (
             partition by lower(regexp_replace(trim(nombre), '\s+', ' ', 'g')),
                          right(regexp_replace(whatsapp, '\D', '', 'g'), 9),
                          lower(trim(email))
             order by created_at, id) as rn
      from leads
     where nullif(trim(nombre), '') is not null
       and nullif(trim(email), '') is not null
       and length(regexp_replace(coalesce(whatsapp, ''), '\D', '', 'g')) >= 8
  ), d as (
    delete from leads where id in (select id from k where rn > 1) returning *
  ) select count(*), coalesce(jsonb_agg(to_jsonb(d)), '[]'::jsonb) into n_rep, v_rep from d;

  with d as (
    delete from leads l where es_inscrito(l.email, l.whatsapp) returning l.*
  ) select count(*), coalesce(jsonb_agg(to_jsonb(d)), '[]'::jsonb) into n_ins, v_ins from d;

  if n_rep + n_ins > 0 then
    insert into audit_log (accion, entidad, antes, despues)
    values ('barrido_duplicados', 'leads',
            jsonb_build_object('repetidos', v_rep, 'ya_inscritos', v_ins),
            jsonb_build_object('repetidos', n_rep, 'ya_inscritos', n_ins));
  end if;
  return jsonb_build_object('repetidos', n_rep, 'ya_inscritos', n_ins);
end $$;
revoke all on function limpiar_duplicados() from public, anon, authenticated;
