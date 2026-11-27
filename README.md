# Masterclass — Grupo Educacional San Amaro

Web app para captar leads e inscribir a masterclass gratuitas (Zoom), con panel de administración, formulario Jotform, correos y recordatorios automáticos.
Especificación completa: [PLAN.md](PLAN.md) (§18: formulario propio y rediseño) (incluye §17: lista de masterclass del formulario sincronizada con el panel y filtrada por perfil).

**Stack:** Next.js 16 (App Router) · TypeScript · Tailwind v4 · Supabase (Postgres/Auth/Storage/RLS) · Resend + React Email · Jotform · Vercel.

## Estado por fase (PLAN.md §13)

| Fase | Estado |
|---|---|
| 0 Base del proyecto | Hecha (compila, lint y tipos limpios). Falta conectar Supabase real y el preview de Vercel |
| 1 Base de datos | **Aplicada** en el proyecto Supabase `masterclass-san-amaro` (migraciones 0001–0005) y verificada (RLS, permisos anónimos, cupos concurrentes) |
| 2 Auth y panel | Hecha y **probada en local contra Supabase**: los 3 administradores ingresan; crear/publicar/Zoom/eliminar masterclass funcionan |
| 3 CRUD masterclass | Hecha en código (crear/editar/duplicar/archivar/eliminar, imagen, cruces, Zoom, auditoría) |
| 4 Parte pública | Hecha y verificada visualmente (sin datos reales) |
| 5 Jotform y webhook | **Probada en producción**: webhook (con confirmación contra la API de Jotform), cupos, perfil y sincronización de listas funcionan. Nota: Jotform no dispara el webhook para envíos creados por API y el formulario real tiene reCAPTCHA; la prueba simuló la llamada de Jotform sobre un envío real |
| 6 Correos | **Probada**: confirmación enviada por Resend desde `no-reply@send.sanamaro.cl` y entregada. Falta probar recordatorios y enlace de acceso con una masterclass real |
| 7 Inscritos y envío manual | Hecha en código |
| 8 Automatizaciones | Cron cada 5 min activo en Supabase (pg_cron) y respondiendo 200; la regla de bloqueo por falta de enlace está cubierta por pruebas unitarias, falta probarla con una masterclass real |
| 9 Cierre | Pendiente (pruebas e2e, dominio/DNS, datos reales, manual de uso) |

Pruebas unitarias (`npm test`): 31 pasan (cupos, zona horaria con horario de verano, hora de envío, cruces, slug, plantillas, reglas de automatización, parseo de Jotform y listas por perfil). Las pruebas e2e con Playwright y las de RLS **no están hechas** porque necesitan un Supabase real.

## Puesta en marcha

1. `npm install` y copiar `.env.example` → `.env.local` (rellenar todo).
2. Crear el proyecto en Supabase y aplicar, en orden, `supabase/migrations/0001…0004`
   (SQL Editor o `supabase db push`). Crea además el bucket de imágenes (lo hace `0002`).
3. Crear los administradores: `SEED_ADMINS="Nombre:correo,…"` (+ `SEED_ADMIN_PASSWORD` si se quiere una contraseña común) y
   `node --env-file=.env.local scripts/seed-admins.mjs`. El panel admite contraseña y enlace por correo. En Supabase Auth → URL Configuration, agregar `NEXT_PUBLIC_SITE_URL/auth/callback`.
4. Jotform: el formulario ya existe (`JOTFORM_FORM_ID`). Crear una API key (cuenta dueña del formulario) y configurar el webhook
   `https://<dominio>/api/webhooks/jotform?token=<JOTFORM_WEBHOOK_TOKEN>`. **Hacer un envío de prueba y revisar el formato real** (PLAN.md §8.3).
5. Resend: verificar el subdominio (SPF, DKIM, DMARC) y fijar `EMAIL_FROM`/`EMAIL_REPLY_TO`. Plan de pago.
6. Vercel: variables de entorno + `CRON_SECRET`. El plan Hobby solo permite crons diarios, así que `vercel.json` deja una pasada diaria de respaldo y la ejecución **cada 5 minutos** la hace Supabase (`pg_cron` + `pg_net`, ver `supabase/migrations/0006_cron.sql`) llamando a `/api/cron/envios` con `Authorization: Bearer <CRON_SECRET>`. Con plan Pro de Vercel se puede volver a `*/5 * * * *` en `vercel.json`.
7. Panel: botón **Sincronizar formulario** (lista de Masterclass) para cargar por primera vez las opciones en Jotform.

Scripts: `npm run dev` · `npm test` · `npm run typecheck` · `npm run lint` · `npm run build`.

## Notas de diseño
- El enlace de Zoom vive solo en `masterclass_acceso` (RLS solo admin). La web pública lee la vista `masterclasses_publicas`, que no lo incluye. Verificado: el HTML de `/` no contiene `zoom.us`.
- Cupos a prueba de carreras: función SQL `inscribir()` con bloqueo por masterclass.
- Colores/tipografía son **provisorios** (faltan logo y marca oficial).
- `proxy.ts` (antes "middleware") solo hace verificación optimista; cada página y acción del panel vuelve a exigir `admin_users.activo`.
