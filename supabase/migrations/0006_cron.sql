-- Pasada de automatizaciones cada 5 minutos desde Supabase (el plan Hobby de Vercel solo permite crons diarios).
-- Antes de ejecutar: reemplazar <URL_DEL_SITIO> (ej. https://masterclass-san-amaro.vercel.app) y <CRON_SECRET>
-- por los valores reales. El secreto queda en el job (solo lo ve quien administra la base).
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'masterclass-envios',
  '*/5 * * * *',
  $$ select net.http_get(
       url := '<URL_DEL_SITIO>/api/cron/envios',
       headers := jsonb_build_object('Authorization', 'Bearer <CRON_SECRET>')
     ) $$
);
