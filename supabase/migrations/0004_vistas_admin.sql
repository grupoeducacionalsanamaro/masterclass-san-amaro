-- Vista para la tabla de inscritos del panel (§9.3). security_invoker: respeta RLS (solo admins ven filas).
create view inscripciones_admin with (security_invoker = true) as
select i.*,
       m.titulo as masterclass_titulo,
       m.fecha_hora as masterclass_fecha,
       m.instituto_id,
       ins.nombre as instituto_nombre,
       exists (select 1 from envios_correo e where e.inscripcion_id = i.id and e.tipo = 'recordatorio' and e.estado = 'enviado') as recibio_recordatorio,
       exists (select 1 from envios_correo e where e.inscripcion_id = i.id and e.tipo = 'enlace_acceso' and e.estado = 'enviado') as recibio_enlace,
       (select max(e.enviado_en) from envios_correo e where e.inscripcion_id = i.id and e.estado = 'enviado') as ultimo_envio
from inscripciones i
left join masterclasses m on m.id = i.masterclass_id
left join institutos ins on ins.id = m.instituto_id;

revoke all on inscripciones_admin from anon;
grant select on inscripciones_admin to authenticated;
