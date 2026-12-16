-- Si Resend avisa que se agotó el cupo diario de correos, la automatización queda pendiente
-- y se reintenta recién después de esta hora (en vez de darse por ejecutada).
alter table automatizaciones add column if not exists reintentar_despues timestamptz;
