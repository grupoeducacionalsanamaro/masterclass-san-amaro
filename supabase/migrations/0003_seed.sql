-- Seed: institutos y plantillas por defecto (textos provisorios: los finales los entrega el cliente, PLAN.md §15).
-- Los administradores NO se siembran aquí (requieren usuarios de Auth): usar scripts/seed-admins.mjs.

insert into institutos (nombre, slug, orden) values
  ('Harmony Institute', 'harmony-institute', 1),
  ('Simetria Institute', 'simetria-institute', 2),
  ('AGC Institute', 'agc-institute', 3),
  ('Medical Premier Institute', 'medical-premier-institute', 4),
  ('Circulo Society', 'circulo-society', 5)
on conflict (slug) do nothing;

-- Sintaxis de plantillas:
--   Variables: {nombre} {masterclass} {instituto} {docente} {fecha} {hora} {enlace_zoom} {enlace_cancelar}
--   Bloques condicionales: [[si_enlace]]...[[/si_enlace]]  y  [[no_enlace]]...[[/no_enlace]]
--   Botón: [boton: Texto | {enlace_zoom}]
--   Párrafos separados por una línea en blanco.
insert into plantillas_correo (tipo, asunto, cuerpo) values
('confirmacion', 'Inscripción confirmada: {masterclass}',
$$Hola {nombre},

¡Tu inscripción a la masterclass "{masterclass}" de {instituto} está confirmada!

Docente: {docente}
Fecha: {fecha}
Hora: {hora} (hora de Chile)

El enlace de acceso te llegará por correo antes del inicio de la actividad.

[boton: Cancelar mi cupo | {enlace_cancelar}]$$),

('recordatorio', 'Recordatorio: {masterclass} es el {fecha}',
$$Hola {nombre},

Te recordamos que la masterclass "{masterclass}" de {instituto} es el {fecha} a las {hora} (hora de Chile).

[[si_enlace]]Ingresa con el siguiente botón:

[boton: Ingresar a la masterclass | {enlace_zoom}][[/si_enlace]][[no_enlace]]Te enviaremos el enlace de acceso antes del inicio.[[/no_enlace]]

Si ya no puedes asistir, libera tu cupo para otra persona: {enlace_cancelar}$$),

('enlace_acceso', 'Tu enlace de acceso: {masterclass}',
$$Hola {nombre},

Este es tu enlace para ingresar a la masterclass "{masterclass}" de {instituto}, hoy {fecha} a las {hora} (hora de Chile).

[boton: Ingresar a la masterclass | {enlace_zoom}]

Te recomendamos conectarte unos minutos antes. No compartas este enlace.

Si ya no puedes asistir: {enlace_cancelar}$$),

('sin_cupo', 'Cupos agotados: {masterclass}',
$$Hola {nombre},

Recibimos tu solicitud para "{masterclass}", pero lamentablemente los cupos ya se agotaron.

Te avisaremos de las próximas masterclass de {instituto} y del Grupo Educacional San Amaro.$$),

('cancelacion', 'Cancelaste tu cupo: {masterclass}',
$$Hola {nombre},

Cancelamos tu cupo para la masterclass "{masterclass}". Tu lugar quedó disponible para otra persona.

Si fue un error, puedes volver a inscribirte mientras queden cupos.$$),

('cambio_fecha', 'Cambió la fecha de {masterclass}',
$$Hola {nombre},

Te informamos que la masterclass "{masterclass}" de {instituto} cambió su fecha y hora.

Nueva fecha: {fecha}
Nueva hora: {hora} (hora de Chile)

Si ya no puedes asistir: {enlace_cancelar}$$),

('alerta_admin', 'ALERTA: envío bloqueado, falta el enlace de Zoom — {masterclass}',
$$Hola,

Un envío automático de "{masterclass}" ({fecha} {hora}, hora de Chile) fue BLOQUEADO porque aún no se ha cargado el enlace de Zoom.

Cárgalo en el panel (pestaña "Acceso Zoom"). El envío saldrá automáticamente en la siguiente pasada, si aún no empieza la masterclass.$$)
on conflict (tipo) do nothing;
