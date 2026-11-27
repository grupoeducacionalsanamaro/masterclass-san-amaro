# PLAN — Sistema de Masterclass · Grupo Educacional San Amaro

> Documento de especificación para Claude Code. Léelo completo antes de escribir código.
> Idioma de la interfaz y de los correos: **español (Chile)**. Código y nombres técnicos: inglés o español consistente (ver §16).

---

## 0. Cómo trabajar con este documento

1. Trabaja **por fases** (§13). Termina una fase, verifica sus criterios de aceptación y recién después sigue.
2. **No inventes datos** que el usuario no entregó (correos de los administradores, dominio, remitente, textos finales, claves). Usa placeholders claros y deja la lista de pendientes en §15.
3. Ante una ambigüedad que cambie el diseño, **pregunta** antes de construir.
4. Haz commits pequeños, uno por tarea lógica, con mensajes descriptivos.
5. Nunca expongas el enlace de Zoom en el código que llega al navegador público (ver §11).
6. Al terminar cada fase, actualiza el `README.md` con cómo ejecutarla y probarla.

---

## 1. Objetivo

Web app para **captar leads y gestionar inscripciones** a masterclass gratuitas de los institutos de Grupo Educacional San Amaro, con:

- Una **parte pública** (el participante ve la masterclass, se inscribe y recibe un correo de confirmación).
- Un **panel de administración** (crear/editar/eliminar masterclass, ver inscritos, cargar el enlace de Zoom en el momento oportuno y enviar recordatorios por correo, manual y automáticamente).

Público objetivo: profesionales de la salud en Chile.

---

## 2. Decisiones ya tomadas (no reabrir)

| Tema | Decisión |
|---|---|
| Costo | Todas las masterclass son **gratuitas** |
| Modalidad | **Online por Zoom**, siempre en la **misma sala privada** del Grupo (máx. **100** participantes) |
| Cupos | **Limitados**, **sin lista de espera**. Al llenarse: "Cupos agotados" |
| Marca | Una sola web de **Grupo Educacional San Amaro**, **sin landing por instituto**. El instituto es una **etiqueta/filtro** |
| Institutos iniciales | Harmony Institute · Simetria Institute · AGC Institute · Medical Premier Institute · Circulo Society (la lista debe ser **editable** desde el panel) |
| Dominio | Un **subdominio** del dominio de San Amaro (nombre por definir) |
| Recordatorios | **Solo correo** por ahora (no WhatsApp) |
| Formulario | Se crea en **Jotform**, copiando **exactamente** las preguntas de un **Google Form** existente, y se **incrusta** en la página pública |
| Enlace de Zoom | **Nunca** se entrega al inscribirse. Se carga en el panel **un día antes o minutos antes** y se envía solo cuando el administrador lo decide (o por automatización, si el enlace ya está cargado) |
| Usuarios del panel | 3 personas, **todas con permisos completos**: Zequelly Blanco (Gerente Educacional), Alexis Gonzalez (CVO), Carla Fuenmayor (RR.PP.). Un solo rol: `admin` |
| Frecuencia | Incierta. El sistema debe soportar **cualquier cantidad** de masterclass, administradas según necesidad |
| Modelo | Una masterclass = **un evento con una fecha**. Para repetirla en otra fecha se usa **"Duplicar"** |

---

## 3. Alcance

**Dentro:** parte pública, panel admin, integración Jotform, correos transaccionales, automatización de recordatorios, carga de imagen, registro de cambios, exportación CSV.

**Fuera (por ahora):** pagos, lista de espera, WhatsApp, certificados, integración con el CRM de San Amaro, creación automática de reuniones de Zoom por API, multi-idioma.

---

## 4. Stack

| Capa | Tecnología | Nota |
|---|---|---|
| Framework | **Next.js** (App Router) + **TypeScript** estricto | Usar la versión estable actual |
| Estilos | **Tailwind CSS** + componentes tipo shadcn/ui | |
| Base de datos y auth | **Supabase** (Postgres, Auth, Storage, RLS) | |
| Correos | **Resend** + **React Email** para plantillas | **Plan de pago** desde el inicio (el gratuito tiene tope de 100 correos/día y una sola masterclass llena lo supera) |
| Formularios | **Jotform** (embed + webhook) | |
| Hosting | **Vercel** | |
| Tareas programadas | **Vercel Cron** *o* **Supabase pg_cron + Edge Function** | **Verificar el plan de Vercel**: en el plan gratuito los crons corren como máximo 1 vez al día. Se necesita ejecución cada ~5 min; si el plan no lo permite, usar Supabase pg_cron o un cron externo |
| Validación | **Zod** | |
| Fechas | **date-fns** + **date-fns-tz** | Zona `America/Santiago` (cambia por horario de verano) |
| Pruebas | **Vitest** (unitarias) + **Playwright** (e2e) | |

---

## 5. Arquitectura y flujo

```
PÚBLICO
  /  (listado + filtro por instituto)
   └─ /m/[slug]  (detalle + Jotform embebido)
        └─ Participante envía el formulario (Jotform)
              ↓ webhook
        /api/webhooks/jotform
              ↓ valida, guarda inscripción, revisa cupos
        Resend → correo de CONFIRMACIÓN (sin Zoom)
              ↓
        Redirección a /gracias

ADMIN (login)
  /admin → masterclass, inscritos, plantillas, institutos, usuarios, registro
        ├─ carga/edita el enlace de Zoom
        ├─ botones de envío manual (recordatorio / enlace de acceso)
        └─ reglas automáticas por masterclass
              ↓
        Cron (cada ~5 min) → /api/cron/envios → Resend
```

---

## 6. Modelo de datos (Supabase / Postgres)

Todas las tablas con `created_at timestamptz default now()` y `updated_at`. Las fechas se guardan en **UTC** (`timestamptz`) y se muestran en `America/Santiago`.

```sql
-- Institutos (filtro). Editable desde el panel.
create table institutos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique,
  slug text not null unique,
  activo boolean not null default true,
  orden int not null default 0
);

create type masterclass_estado as enum ('borrador','publicada','cerrada','archivada');

create table masterclasses (
  id uuid primary key default gen_random_uuid(),
  instituto_id uuid not null references institutos(id),
  titulo text not null,
  slug text not null unique,
  descripcion text,
  temario text,                      -- markdown o lista
  docente text,
  imagen_path text,                  -- ruta en Supabase Storage
  fecha_hora timestamptz not null,
  duracion_min int not null default 60,
  cupos int not null default 100 check (cupos > 0),
  estado masterclass_estado not null default 'borrador',
  created_by uuid references auth.users(id),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- El enlace de Zoom vive APARTE para que nunca salga en consultas públicas.
-- RLS: solo admins pueden leer/escribir. Sin política pública.
create table masterclass_acceso (
  masterclass_id uuid primary key references masterclasses(id) on delete cascade,
  zoom_url text,
  actualizado_por uuid references auth.users(id),
  updated_at timestamptz default now()
);

create type inscripcion_estado as enum ('confirmada','cancelada','sin_cupo');

create table inscripciones (
  id uuid primary key default gen_random_uuid(),
  masterclass_id uuid not null references masterclasses(id) on delete cascade,
  nombre text not null,
  email text not null,
  whatsapp text,
  profesion text,
  respuestas jsonb not null default '{}',   -- TODAS las respuestas del Jotform
  jotform_submission_id text not null unique,  -- idempotencia del webhook
  utm_source text, utm_medium text, utm_campaign text, utm_content text,
  estado inscripcion_estado not null default 'confirmada',
  asistio boolean,                           -- null = sin marcar
  cancel_token uuid not null default gen_random_uuid() unique,
  created_at timestamptz default now()
);
-- Un correo no puede inscribirse dos veces a la misma masterclass (confirmadas)
create unique index uq_inscripcion_email
  on inscripciones (masterclass_id, lower(email))
  where estado = 'confirmada';

create type plantilla_tipo as enum
  ('confirmacion','recordatorio','enlace_acceso','sin_cupo','cancelacion','alerta_admin');

create table plantillas_correo (
  id uuid primary key default gen_random_uuid(),
  tipo plantilla_tipo not null unique,
  asunto text not null,
  cuerpo text not null,        -- markdown/HTML con variables {nombre} etc.
  updated_by uuid references auth.users(id),
  updated_at timestamptz default now()
);

-- Reglas automáticas por masterclass
create type automatizacion_estado as enum ('pendiente','ejecutada','bloqueada_sin_enlace','pausada','cancelada');

create table automatizaciones (
  id uuid primary key default gen_random_uuid(),
  masterclass_id uuid not null references masterclasses(id) on delete cascade,
  tipo plantilla_tipo not null check (tipo in ('recordatorio','enlace_acceso')),
  minutos_antes int not null check (minutos_antes > 0),   -- 1440 = 24 h, 60 = 1 h
  activa boolean not null default true,
  estado automatizacion_estado not null default 'pendiente',
  ejecutada_en timestamptz,
  unique (masterclass_id, tipo, minutos_antes)
);

-- Bitácora de cada correo enviado (también garantiza no duplicar envíos)
create type envio_estado as enum ('pendiente','enviado','error','omitido');

create table envios_correo (
  id uuid primary key default gen_random_uuid(),
  inscripcion_id uuid not null references inscripciones(id) on delete cascade,
  masterclass_id uuid not null references masterclasses(id) on delete cascade,
  tipo plantilla_tipo not null,
  origen text not null check (origen in ('automatico','manual','sistema')),
  automatizacion_id uuid references automatizaciones(id),
  enviado_por uuid references auth.users(id),
  estado envio_estado not null default 'pendiente',
  resend_id text,
  error text,
  reenvio boolean not null default false,
  enviado_en timestamptz,
  created_at timestamptz default now()
);
-- No repetir el mismo tipo a la misma persona salvo reenvío explícito
create unique index uq_envio_unico
  on envios_correo (inscripcion_id, tipo)
  where reenvio = false and estado in ('pendiente','enviado');

create table admin_users (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null,
  email text not null unique,
  activo boolean not null default true
);

create table audit_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id),
  accion text not null,        -- 'crear','editar','eliminar','enviar_correo','cargar_zoom', ...
  entidad text not null,
  entidad_id uuid,
  antes jsonb,
  despues jsonb,
  created_at timestamptz default now()
);
```

**Vista pública** `masterclasses_publicas`: solo masterclass con `estado = 'publicada'`, sin `zoom_url`, con `cupos_ocupados` (inscripciones `confirmada`) y `cupos_disponibles`.

**RLS:**
- Lectura pública: únicamente la vista `masterclasses_publicas` e `institutos` activos.
- Todo lo demás: solo usuarios presentes en `admin_users` con `activo = true`.
- El webhook y el cron usan la **service role key**, solo en servidor.

**Seed:** los 5 institutos, las plantillas por defecto y los 3 `admin_users` (los correos reales los entrega el usuario; no inventarlos).

---

## 7. Parte pública

### Rutas
| Ruta | Contenido |
|---|---|
| `/` | Hero breve de Grupo San Amaro + tarjetas de masterclass próximas (imagen, título, instituto, docente, fecha/hora en horario de Chile, cupos). **Filtro por instituto** con chips. Solo `publicada`, ordenadas por fecha. Ocultar las pasadas |
| `/m/[slug]` | Imagen, título, instituto, docente, descripción, temario, fecha/hora, cupos disponibles y **formulario de Jotform incrustado** |
| `/gracias` | "Inscripción recibida. Te enviamos un correo de confirmación". **Sin enlace de Zoom** |
| `/cancelar/[token]` | Confirma y cancela el cupo (libera el lugar). Muestra mensaje de éxito |

### Estados de la página de masterclass
- **Con cupos:** muestra el formulario.
- **Cupos agotados** (`cupos_ocupados >= cupos`): reemplaza el formulario por "Cupos agotados" y enlaza a otras masterclass próximas.
- **Cerrada o pasada:** sin formulario, con mensaje.
- **No publicada o archivada:** 404.

### Requisitos
- Responsive, **mobile first** (gran parte del tráfico vendrá de anuncios en Meta).
- Metadatos Open Graph por masterclass (usar la imagen subida) para compartir bien en redes.
- Identidad visual de Grupo Educacional San Amaro. Si no están disponibles logo, colores y tipografías, **pedirlos** (ver §15).
- Accesibilidad básica (contraste, foco, `alt`).
- Cuando ya no haya cupos, el formulario no debe cargarse en absoluto.

---

## 8. Integración con Jotform

### 8.1 Crear el formulario
1. Obtener el **Google Form original** (enlace público o preguntas pegadas por el usuario). **Si no está disponible, detenerse y pedirlo.**
2. Recrear en Jotform **exactamente**: preguntas, orden, tipo de campo, opciones, textos de ayuda y campos obligatorios.
3. Agregar **campos ocultos**: `masterclass_id`, `masterclass_slug`, `instituto`, `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`.
4. Activar **reCAPTCHA** y **desactivar** notificaciones y autoresponders de Jotform (el correo de confirmación lo envía nuestro sistema).
5. Mostrar un **consentimiento** de tratamiento de datos personales y enlazar el aviso de privacidad (ver §15).
6. Mostrar el formulario al usuario para **aprobación** antes de conectarlo.

> Si hay un conector de Jotform disponible en la sesión, se puede crear el formulario con él.

### 8.2 Incrustación
- Cargar el formulario en `/m/[slug]` por iframe, **precargando los campos ocultos por parámetros de URL** (`masterclass_id`, `masterclass_slug`, `instituto`) y capturando los `utm_*` de la URL de la página.
- Redirigir a `/gracias` al enviar (usar el evento `postMessage` de envío completado de Jotform o la redirección configurada con destino a la ventana superior). Verificar el comportamiento real.

### 8.3 Webhook → `/api/webhooks/jotform`
1. Configurar el webhook de Jotform hacia esa ruta, con un **secreto largo en la URL** (`?token=...`) validado en servidor.
2. Jotform envía `submissionID` y `rawRequest` (JSON). **Verificar el formato real con un envío de prueba** y no asumir nombres de campo.
3. **Confirmar la inscripción consultando la API de Jotform** (`GET /submission/{id}`) con la API key, en lugar de confiar solo en el cuerpo recibido. Tener en cuenta que las cuentas europeas usan `eu-api.jotform.com`.
4. **Idempotencia:** si `jotform_submission_id` ya existe, responder 200 sin duplicar.
5. Mapear a `nombre`, `email`, `whatsapp`, `profesion`; guardar **todo** en `respuestas` (jsonb).
6. **Control de cupos (a prueba de carreras):** dentro de una transacción, contar `confirmada` de esa masterclass:
   - Si hay cupo → crear `confirmada` y enviar correo de **confirmación**.
   - Si no → crear `sin_cupo` y enviar la plantilla `sin_cupo`. No cuenta como cupo ocupado.
7. Si el correo ya está inscrito (confirmada) en esa masterclass → no duplicar; reenviar la confirmación sin crear otra fila.
8. Responder rápido (200) y registrar errores en `audit_log` o en logs; el envío de correo no debe bloquear la respuesta si falla (queda `error` en `envios_correo`).

---

## 9. Panel de administración

Acceso con **Supabase Auth** (enlace mágico por correo o Google Workspace si lo usan). Solo entran correos presentes en `admin_users`. Sin registro público.

### Rutas
| Ruta | Función |
|---|---|
| `/admin/login` | Acceso |
| `/admin` | Panel: próximas masterclass, inscritos totales, cupos por masterclass, alertas (p. ej. "sin enlace de Zoom y empieza en <24 h") |
| `/admin/masterclasses` | Lista con filtros (instituto, estado, fecha) y búsqueda |
| `/admin/masterclasses/nueva` | Crear |
| `/admin/masterclasses/[id]` | Pestañas: **Datos · Inscritos · Correos y automatización · Acceso Zoom** |
| `/admin/inscritos` | Vista global de todos los inscritos con filtros |
| `/admin/plantillas` | Editar plantillas de correo |
| `/admin/institutos` | Agregar/editar/ordenar/desactivar institutos |
| `/admin/usuarios` | Ver usuarios del panel |
| `/admin/registro` | Registro de cambios (audit log) |

### 9.1 Masterclass (CRUD minucioso)
- **Campos:** instituto (selector), título, slug (autogenerado y editable), docente, descripción, temario, fecha y hora, duración, cupos (por defecto 100, editable; advertir si supera 100 por el límite de la sala), estado.
- **Imagen:** subir archivo (JPG/PNG/WebP, máx. 5 MB, recomendado 16:9, mínimo 1200×675). Vista previa, reemplazar y quitar. Guardar en Supabase Storage (bucket público de solo lectura) y redimensionar en servidor. La imagen se usa en la web, en Open Graph y en los correos.
- **Duplicar:** copia todos los datos, deja estado `borrador`, sin inscritos y **sin enlace de Zoom**, y pide nueva fecha.
- **Editar:** cualquier campo, con validación. Si se cambia la **fecha u hora** y hay inscritos, mostrar aviso y ofrecer enviar un correo informando el cambio, y **reprogramar** las automatizaciones pendientes.
- **Estados:** `borrador` (no visible), `publicada`, `cerrada` (visible sin formulario), `archivada` (oculta, conserva datos).
- **Eliminar:** confirmación escribiendo el título. Si hay inscritos, mostrar cuántos se perderán y ofrecer **Archivar** como alternativa. Eliminar borra en cascada y deja el registro en `audit_log`.
- **Cruce de horarios:** como la sala de Zoom es única, al crear o mover una masterclass validar solapamiento con otras no archivadas (considerando duración). Si hay cruce: advertir y exigir confirmación explícita.
- **Cupos:** mostrar `ocupados / cupos`.

### 9.2 Acceso Zoom
- Campo `zoom_url` (validar formato de URL de Zoom), **vacío por defecto**.
- Guardar con registro en `audit_log` (quién y cuándo).
- Mostrar claramente "Enlace no cargado" o "Enlace cargado" en la lista y el panel.
- Recordar en pantalla que conviene activar sala de espera/clave en Zoom.

### 9.3 Inscritos
- Tabla con: nombre, correo, WhatsApp, profesión, masterclass, instituto, fecha de registro, estado, asistencia, último correo enviado.
- **Filtros combinables:** masterclass, instituto, rango de fecha de registro, profesión, estado, asistencia, "recibió recordatorio sí/no", "recibió enlace sí/no".
- Búsqueda por nombre o correo, ordenamiento y paginación.
- **Marcar asistencia** (individual y masiva).
- **Exportar CSV** (respetando los filtros). Registrar la exportación en `audit_log`.
- Ver el detalle completo de la inscripción (todas las respuestas del formulario).
- Cancelar o reactivar una inscripción manualmente.

### 9.4 Envío manual de correos
- Botones: **"Enviar recordatorio"** y **"Enviar enlace de acceso"**.
- Destinatarios: todos los inscritos `confirmada` de la masterclass, o **solo la selección/filtro** activo.
- **Modal de confirmación** con: plantilla, cantidad exacta de destinatarios y vista previa del correo.
- **Envío de prueba** al correo del administrador.
- **"Enviar enlace de acceso" queda bloqueado si `zoom_url` está vacío.**
- Por defecto no repite el mismo tipo a la misma persona (índice `uq_envio_unico`). Opción **"Reenviar"** explícita que marca `reenvio = true`.
- Envío en lotes (API batch de Resend) respetando límites de tasa; registrar cada correo en `envios_correo` con su estado.
- Pantalla de **historial de envíos** por masterclass: qué, cuándo, cuántos enviados y cuántos con error, con opción de reintentar los fallidos.

### 9.5 Automatizaciones (por masterclass)
- Interfaz con reglas del tipo "Enviar [plantilla] **N horas/minutos antes**", cada una con interruptor de **activa/pausada**. Sugeridas por defecto (desactivadas hasta que el admin las active): recordatorio a 24 h y a 1 h.
- Mostrar el estado de cada regla: pendiente, ejecutada, pausada, **bloqueada por falta de enlace**.
- **Regla de seguridad:** si llega la hora y la plantilla requiere enlace (`enlace_acceso`, o `recordatorio` configurado "con enlace") y `zoom_url` está vacío → **no enviar**, marcar `bloqueada_sin_enlace` y enviar un correo `alerta_admin` a los 3 administradores. Si luego se carga el enlace antes del inicio, el cron lo ejecuta en la siguiente pasada.
- Si se mueve la fecha, recalcular; si se cancela o archiva la masterclass, pasar las reglas a `cancelada`.
- Nunca enviar automáticamente después de iniciada la masterclass.

### 9.6 Plantillas de correo
- Editar `asunto` y `cuerpo` de cada plantilla, con **vista previa** y **envío de prueba**.
- Variables disponibles: `{nombre}`, `{masterclass}`, `{instituto}`, `{docente}`, `{fecha}`, `{hora}`, `{enlace_zoom}`, `{enlace_cancelar}`.
- La plantilla `recordatorio` admite un **bloque condicional**: si hay `zoom_url` incluye el botón de acceso; si no, muestra "Te enviaremos el enlace de acceso antes del inicio".
- Validar al guardar que las variables usadas existan.

### 9.7 Registro de cambios
Cada acción relevante (crear/editar/eliminar masterclass, cargar o cambiar Zoom, enviar correos, exportar CSV, editar plantillas, cambios de institutos) se guarda en `audit_log` con usuario, fecha y valores antes/después. Pantalla con filtros por usuario, acción y fecha.

---

## 10. Correos

- **Remitente:** nombre "Grupo Educacional San Amaro" desde una dirección del subdominio (por definir). `Reply-To` a una casilla real del Grupo.
- **Dominio:** configurar en Resend **SPF, DKIM y DMARC** del subdominio de envío y verificar antes de producción.
- **Diseño:** React Email, responsive, con logo, imagen de la masterclass y pie con datos del Grupo.
- Todos los correos incluyen enlace **"Cancelar mi cupo"** (`/cancelar/[token]`), excepto `alerta_admin`.
- Hora de la masterclass siempre en **horario de Chile**, indicando la zona (p. ej. "19:00 hrs, hora de Chile").

| Plantilla | Cuándo | ¿Lleva Zoom? |
|---|---|---|
| `confirmacion` | Automática al inscribirse | **No** |
| `recordatorio` | Manual y/o automática | Solo si ya está cargado |
| `enlace_acceso` | Manual o automática | Sí (obligatorio) |
| `sin_cupo` | Si llegó un envío sin cupos | No |
| `cancelacion` | Al cancelar el cupo | No |
| `alerta_admin` | Automatización bloqueada | No |

**Contenido de `confirmacion`:** confirma la inscripción, nombre de la masterclass, instituto, docente, fecha y hora, botón "Agregar a mi calendario" (archivo `.ics`), aviso de que **el enlace de acceso llegará por correo antes del inicio**.

---

## 11. Seguridad y privacidad

- `zoom_url` **solo** en `masterclass_acceso` (RLS solo admin). Nunca en la vista pública, en respuestas de API públicas, en el HTML ni en el bundle del cliente.
- Claves (`SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `JOTFORM_API_KEY`, secretos de webhook y cron) **solo en variables de entorno del servidor**.
- Validar toda entrada con Zod. Limitar tasa en endpoints públicos (`/api/webhooks/jotform`, `/cancelar/[token]`).
- Rutas `/api/cron/*` protegidas con `CRON_SECRET`.
- El token de cancelación es aleatorio y de un solo propósito.
- Proteger las rutas `/admin/*` con middleware y revisar el permiso también en cada acción de servidor, no solo en la interfaz.
- Los datos de inscritos son **datos personales**: mínimos necesarios, acceso solo a admins, aviso de privacidad y consentimiento visibles en el formulario. Revisar el cumplimiento con la normativa chilena de protección de datos personales (consultar al área legal del Grupo).
- Enlace de Zoom: recordar que quien lo recibe puede reenviarlo; recomendar **sala de espera** y/o clave en Zoom.

---

## 12. Variables de entorno (`.env.example`)

```
NEXT_PUBLIC_SITE_URL=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
RESEND_API_KEY=
EMAIL_FROM=            # "Grupo Educacional San Amaro <...@subdominio>"
EMAIL_REPLY_TO=
JOTFORM_API_KEY=
JOTFORM_API_BASE=      # https://api.jotform.com  o  https://eu-api.jotform.com
JOTFORM_FORM_ID=
JOTFORM_WEBHOOK_TOKEN=
CRON_SECRET=
ADMIN_ALERT_EMAILS=    # los 3 correos de los administradores
```

---

## 13. Fases de implementación

Cada fase termina con sus criterios cumplidos y verificados.

### Fase 0 — Base del proyecto
- Crear proyecto Next.js + TypeScript + Tailwind, ESLint/Prettier, estructura de carpetas, `.env.example`, `README.md`.
- Conectar Supabase y preparar despliegue en Vercel (preview).
- **Listo cuando:** la app arranca localmente y se despliega en un preview.

### Fase 1 — Base de datos
- Migraciones con el esquema de §6, RLS, vista pública, bucket de imágenes, seed de institutos y plantillas.
- **Listo cuando:** un usuario anónimo puede leer solo `masterclasses_publicas` e `institutos`, y **no puede** leer `masterclass_acceso`, `inscripciones` ni `envios_correo` (probado con consultas de prueba).

### Fase 2 — Auth y estructura del panel
- Login, middleware, layout del panel, tabla `admin_users`.
- **Listo cuando:** un correo no autorizado no puede entrar y los 3 administradores sí.

### Fase 3 — CRUD de masterclass
- Lista, crear, editar, duplicar, eliminar/archivar, imagen, validación de cruce de horarios, campo Zoom, `audit_log`.
- **Listo cuando:** todos los flujos de §9.1 y §9.2 funcionan y dejan registro de cambios.

### Fase 4 — Parte pública
- `/`, `/m/[slug]`, `/gracias`, filtro por instituto, estados de cupo, Open Graph.
- **Listo cuando:** solo se ven masterclass publicadas, el filtro funciona, el estado "agotada" oculta el formulario y el HTML público **no contiene** ningún enlace de Zoom.

### Fase 5 — Jotform y webhook
- Crear el formulario copiando el Google Form (con aprobación del usuario), campos ocultos, incrustación, webhook, validación contra la API de Jotform, idempotencia y control de cupos.
- **Listo cuando:** un envío de prueba crea la inscripción correcta, un reenvío del mismo `submissionID` no la duplica, y con cupos llenos queda `sin_cupo`.

### Fase 6 — Correos base
- Resend, dominio verificado, plantillas React Email, correo de confirmación, `.ics`, cancelación de cupo.
- **Listo cuando:** al inscribirse llega la confirmación **sin Zoom**, y "Cancelar mi cupo" libera el lugar.

### Fase 7 — Inscritos y envío manual
- Tabla con filtros, asistencia, exportación CSV, botones de recordatorio y enlace de acceso, modal de confirmación, envío de prueba, historial y reintentos.
- **Listo cuando:** se puede filtrar por masterclass y enviar solo a esa selección, sin duplicar, y el botón de enlace de acceso se bloquea si no hay Zoom.

### Fase 8 — Automatizaciones
- Reglas por masterclass, cron, regla de seguridad por enlace faltante, correo `alerta_admin`, reprogramación al mover fecha.
- **Listo cuando:** un recordatorio programado sale a la hora correcta, no sale sin enlace cuando lo requiere, y mover la fecha reprograma lo pendiente.

### Fase 9 — Cierre
- Pruebas completas (§14), revisión de seguridad, dominio y DNS, datos reales, manual breve de uso del panel para los 3 usuarios.
- **Listo cuando:** pasa la lista de pruebas y los administradores completan un ciclo completo en producción de prueba.

---

## 14. Pruebas

**Unitarias (Vitest):** cálculo de cupos, cálculo de hora de envío según `minutos_antes`, conversión de zona horaria (incluyendo cambio de horario de verano), detección de cruce de horarios, generación de slug, reemplazo de variables de plantilla.

**End-to-end (Playwright):**
1. Visitante filtra por instituto y abre una masterclass.
2. Se inscribe, llega a `/gracias` y recibe la confirmación sin Zoom.
3. La masterclass llega al tope de cupos y desaparece el formulario.
4. Cancela su cupo y el lugar se libera.
5. El admin crea una masterclass con imagen, la publica, la edita y la elimina.
6. El admin carga el Zoom y envía el enlace solo a una masterclass filtrada.
7. Automatización bloqueada por enlace faltante genera la alerta y luego se ejecuta al cargarlo.
8. Un correo no autorizado no accede a `/admin`.
9. Verificar que el HTML y las respuestas públicas **no contienen** `zoom.us`.

---

## 15. Pendientes que debe entregar el usuario

- [ ] **Enlace del Google Form** (abierto a "cualquier persona con el enlace") o sus preguntas.
- [ ] Correos reales de Zequelly Blanco, Alexis Gonzalez y Carla Fuenmayor.
- [ ] Si el coordinador de marketing (quien administra el sistema) necesita **su propio acceso** al panel.
- [ ] Nombre del **subdominio** y quién administra los **DNS**.
- [ ] Dirección de **remitente** y de **Reply-To**.
- [ ] **Logo, colores y tipografías** de Grupo Educacional San Amaro.
- [ ] Textos finales de las plantillas de correo.
- [ ] Texto del **aviso de privacidad** y consentimiento.
- [ ] Confirmar planes: **Vercel** (frecuencia de cron), **Resend** (de pago), **Supabase**, **Jotform** (límite de envíos y API).
- [ ] Confirmar que la licencia de **Zoom** admite 100 participantes y activar sala de espera/clave.

---

## 16. Convenciones de código

- TypeScript estricto; sin `any` salvo justificación.
- Lógica de negocio en módulos de servidor (`/lib`), no en componentes.
- Server Actions o Route Handlers con validación Zod en cada entrada.
- Nombres de tablas y columnas en español (como en §6); nombres de código en inglés, de forma consistente.
- Interfaz y mensajes de error en **español**; fechas con formato chileno (`dd-MM-yyyy`, 24 h).
- Sin secretos en el repositorio. Migraciones versionadas.
- Cada fase actualiza el `README.md`.

---

## 17. Cambio acordado (2026-11-27): lista de masterclass sincronizada con el panel y filtrada por perfil

El formulario de Jotform pregunta **"¿Cuál es la masterclass de tu interés?"** y las opciones **se generan desde el panel de administración**, mostrando a cada persona **solo las masterclass de su perfil** (como en el Google Form original).

### Perfiles (público objetivo)
`pregrado` · `odontologia` · `medicina` · `enfermeria` · `kinesiologia` · `otras` (cualquier "Otro" de la situación profesional).

### En el panel
- Cada masterclass tiene un campo **"Público objetivo"** (selección múltiple de los 6 perfiles; al menos uno). Se agrega a §9.1 y al modelo: `masterclasses.publico text[] not null` con check de valores permitidos. "Duplicar" lo copia.

### En Jotform
- Hay **6 listas desplegables** con la misma etiqueta, cada una visible solo según la respuesta a "¿Cuál es tu situación profesional actual?": `masterclass_pregrado`, `masterclass_odontologia`, `masterclass_medicina`, `masterclass_enfermeria`, `masterclass_kinesiologia`, `masterclass_otras`.
- **Sincronización:** al publicar, editar (título, fecha, público), cerrar, archivar, eliminar o llenarse de cupos una masterclass, el servidor reescribe las opciones de cada lista vía API de Jotform (`PUT /form/{id}/question/{qid}`). Cada lista incluye solo las masterclass `publicada`, con cupos, fecha futura y que contengan ese perfil, más la opción fija **"Me registro para que puedan avisarme en una futura instancia"**. Si un perfil no tiene ninguna masterclass, queda solo esa opción.
- **Valor de cada opción:** Jotform guarda el texto de la opción, así que la etiqueta es "Título · dd-MM-yyyy" (se agrega la hora si dos coinciden). El webhook resuelve la masterclass en este orden: campo oculto `masterclass_id` → `masterclass_slug` → etiqueta de la lista. Para "futura instancia" se guarda la inscripción sin masterclass (estado `interesado`, no consume cupo ni recibe confirmación con fecha).
- "Futura instancia": la inscripción se guarda sin masterclass (lista de interesados), no consume cupo ni recibe confirmación con fecha. Esto exige `inscripciones.masterclass_id` **nullable**; el índice único y los cupos solo aplican si no es null.
- **En `/m/[slug]`:** se precarga esa masterclass y los campos ocultos `masterclass_id`/`masterclass_slug` son la fuente de verdad. Si el perfil de la persona no está en el público de esa masterclass, se la deja inscribirse igual (la página es pública), pero queda registrado el perfil en `respuestas`.
- **Respaldo:** si la sincronización falla, se registra en `audit_log`, se alerta a los admins y el panel muestra el botón **"Sincronizar formulario"** para reintentar.
- **Cupos llenos:** el webhook sigue validando cupos (la lista puede quedar desfasada unos segundos); sin cupo -> `sin_cupo`.
- Se incorpora a la **Fase 3** (campo "Público objetivo") y a la **Fase 5** (sincronización); se prueba en la Fase 9.

---

## 18. Cambio acordado (2026-11-27): formulario propio y rediseño visual

- **Formulario propio** (`src/components/InscripcionForm.tsx`) en lugar del iframe de Jotform: tres pasos (datos, perfil, confirmar), validación en línea, sin marca ni logos de terceros. Se usa en `/m/[slug]` (masterclass fija) y en `/inscripcion` (el perfil elegido filtra las masterclass disponibles desde la base, más la opción "avísenme").
- **Jotform queda como respaldo**: la acción `inscribirse` guarda la inscripción en nuestra base (fuente de verdad, cupos atómicos) y crea el envío equivalente en Jotform por API (`lib/jotform-envio.ts`). Si Jotform no responde, la inscripción igual se guarda con un identificador propio (`web-<uuid>`).
- El webhook de Jotform sigue vigente para envíos hechos directamente en Jotform; ambos caminos comparten `lib/inscripcion.ts`.
- **Anti-spam** sin reCAPTCHA visible: campo trampa, tiempo mínimo de llenado y límite de intentos por IP. (Cloudflare Turnstile sería el siguiente paso si hubiera spam.)
- **Diseño**: web pública con la estructura de sanamaro.cl (menú flotante de vidrio, hero con video, marquesina, tarjetas oscuras, Fraunces + Inter, botones en píldora); panel con la estructura del CRM de San Amaro (menú lateral oscuro, tarjetas, KPIs, píldoras de estado, modo claro/oscuro). Logos y video tomados de sanamaro.cl (`public/brand/`).
