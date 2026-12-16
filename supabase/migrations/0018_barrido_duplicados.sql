-- Barrido automático cada 30 minutos.
--  * Leads: elimina duplicados exactos (mismo nombre + teléfono + correo; deja el más antiguo) y
--    leads idénticos (nombre + teléfono + correo) a una persona ya inscrita.
--  * Inscritos: NUNCA se borran (cada fila es una inscripción real); solo se listan los casos dudosos
--    en la vista inscritos_posibles_duplicados.
-- Cada barrido que elimina algo deja los registros borrados completos en audit_log (columna "antes").
create extension if not exists pg_cron;

create or replace function limpiar_duplicados() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_rep jsonb; v_ins jsonb; n_rep int; n_ins int;
begin
  -- 1) Duplicados exactos entre leads (todos los campos presentes; se conserva el más antiguo)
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

  -- 2) Leads idénticos (nombre + teléfono + correo) a una persona ya inscrita
  with d as (
    delete from leads l
     where nullif(trim(l.nombre), '') is not null
       and nullif(trim(l.email), '') is not null
       and length(regexp_replace(coalesce(l.whatsapp, ''), '\D', '', 'g')) >= 8
       and exists (
         select 1 from inscripciones x
          where lower(regexp_replace(trim(x.nombre), '\s+', ' ', 'g')) = lower(regexp_replace(trim(l.nombre), '\s+', ' ', 'g'))
            and lower(trim(x.email)) = lower(trim(l.email))
            and right(regexp_replace(coalesce(x.whatsapp, ''), '\D', '', 'g'), 9) = right(regexp_replace(l.whatsapp, '\D', '', 'g'), 9))
    returning l.*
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

-- Casos dudosos en inscritos: mismo teléfono con correos distintos, o mismo correo con teléfonos distintos
create or replace view inscritos_posibles_duplicados with (security_invoker = true) as
with b as (
  select i.id, i.nombre, i.email, i.whatsapp, i.masterclass_id, i.created_at,
         lower(trim(i.email)) as e,
         nullif(right(regexp_replace(coalesce(i.whatsapp, ''), '\D', '', 'g'), 9), '') as t
    from inscripciones i
   where i.estado = 'confirmada'
)
select b.id, b.nombre, b.email, b.whatsapp, b.masterclass_id, b.created_at,
       case when exists (select 1 from b o where o.t = b.t and o.e <> b.e) then 'Mismo teléfono, correo distinto'
            else 'Mismo correo, teléfono distinto' end as motivo,
       coalesce(b.t, b.e) as grupo
  from b
 where (b.t is not null and exists (select 1 from b o where o.t = b.t and o.e <> b.e))
    or (b.t is not null and exists (select 1 from b o where o.e = b.e and o.t is not null and o.t <> b.t));

select cron.schedule('masterclass-limpiar-duplicados', '*/30 * * * *', $$ select public.limpiar_duplicados() $$);

grant select on inscritos_posibles_duplicados to authenticated, service_role;
