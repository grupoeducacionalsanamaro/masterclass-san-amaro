-- Las automatizaciones también pueden enviar el mensaje personalizado.
-- (El valor 'personalizado' del enum plantilla_tipo se agregó antes, en su propia ejecución.)
alter table automatizaciones drop constraint if exists automatizaciones_tipo_check;
alter table automatizaciones
  add constraint automatizaciones_tipo_check check (tipo in ('recordatorio','enlace_acceso','personalizado'));
