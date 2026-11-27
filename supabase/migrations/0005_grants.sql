-- Permisos explícitos (el proyecto se creó SIN "Grant API access to new tables automatically").
-- El acceso real lo controlan las políticas RLS de 0002; aquí solo se habilita el rol para que PostgREST pueda consultar.
grant usage on schema public to anon, authenticated, service_role;

-- Panel de administración (usuarios con sesión): RLS limita todo a admin_users activos
grant select, insert, update, delete on all tables in schema public to authenticated;
-- service role (servidor: webhook, cron, acciones)
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Público anónimo: SOLO la vista pública y los institutos activos (las demás tablas quedan cerradas por RLS y sin permisos)
revoke all on all tables in schema public from anon;
grant select on masterclasses_publicas to anon;
grant select on institutos to anon;

-- Las funciones de negocio no se pueden llamar con claves públicas
revoke execute on function inscribir(uuid,text,text,text,text,text,text,text,text,jsonb,text,jsonb) from anon, authenticated;
revoke execute on function reactivar_inscripcion(uuid) from anon, authenticated;
