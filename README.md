# gestinexo-crm

CRM multiempresa para Gestinexo.

## Stack

- Next.js (App Router) + TypeScript (strict) + Tailwind CSS
- Supabase (Auth + PostgreSQL + RLS)
- Destino de deploy: Vercel

## Scripts

```bash
npm install
npm run dev      # desarrollo local
npm run build    # verificación de compilación
npm test         # tests (tenant scope + aislamiento RLS A↛B + payloads)
npm run lint
```

Windows (PowerShell) — escribe `.env.local` **línea a línea** (evita `Set-Content` con comas que rompe el archivo):

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\write-env.ps1
```

Linux/macOS:

```bash
chmod +x ./scripts/write-env.sh && ./scripts/write-env.sh
```

Si dejas la URL en blanco, el script escribe exactamente `https://zmjszyfxitcdoxdmvtwh.supabase.co`. Rechaza typos conocidos (`…vthw`, sin `i` en `cdox`, etc.).

## Variables de entorno

Copia `.env.example` → `.env.local`, o usa `scripts/write-env.ps1` / `write-env.sh`.
Nunca expongas secret/`service_role` al cliente. El bootstrap de registro las necesita en el servidor.

| Variable | Dónde | Uso |
|----------|-------|-----|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL | Cliente Auth/DB |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | publishable `sb_publishable_…` o anon JWT | Cliente con RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | secret `sb_secret_…` o service_role JWT | Solo server: bootstrap |

Aliases opcionales (mismo valor): `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`.
La app valida el ref contra `KNOWN_SUPABASE_PROJECT_REF` (`zmjszyfxitcdoxdmvtwh`) en `src/lib/supabase/env.ts`. Opcional en `.env.local`: `SUPABASE_PROJECT_REF=zmjszyfxitcdoxdmvtwh`.

`@supabase/supabase-js` ≥ 2.110 envía `sb_publishable_` / `sb_secret_` en el header `apikey` (no como Bearer JWT). Este repo usa **2.120+**.

Tras editar `.env.local`, reinicia `npm run dev` (Next no recarga env al vuelo).

### Si `/register` falla al conectar

1. Regenera `.env.local` con `write-env.ps1` / `write-env.sh` (no `Set-Content` con listas/comas).
2. URL exacta: `https://zmjszyfxitcdoxdmvtwh.supabase.co` (ref **20** chars). Typos frecuentes: `…vthw` (debe ser `vtwh`), falta una `i` en `…itcdox…`. El mensaje de config muestra *tienes X / esperado típico Y*.
3. Dashboard: proyecto **Active**; Auth URL Site `http://localhost:3000` + Redirect `http://localhost:3000/**`. Si entras por IP LAN (p. ej. `http://192.168.18.87:3000`), añade también esa URL y `http://192.168.18.87:3000/**`.
4. Email provider ON. Confirm email ON → confirma correo antes de `/login`.
5. Migraciones: schema Fase 1 + `bootstrap_new_tenant` (RPC).
6. Abre la Project URL en el navegador — debe resolver DNS (la app no bloquea por DNS lookup).

Si Auth crea users pero el form falla: **Bootstrap** (service/secret key + RPC). Usa **email nuevo** si reintentaste mucho.

`emailRedirectTo` → `/login` si hay Host; no desactivamos confirm email por código.

Recuperar contraseña: `/login` → «Olvidé mi contraseña» → `/recuperar-contrasena` (`resetPasswordForEmail`) → correo → `/nueva-contrasena` (`updateUser`). El enlace vuelve a `{origen}/nueva-contrasena`; esa URL debe estar en Redirect URLs.

## Cómo probar (MVP comercial)

1. Genera `.env.local` (`write-env.ps1` o copia `.env.example`) con URL + publishable/anon + secret/service_role.
2. `npm install` y `npm run dev` → `http://localhost:3000`.
3. `/register` con **email nuevo**. Si Auth pide confirm, confírmalo y entra en `/login`.
4. Flujo demo: Dashboard (contadores) → Contactos → Oportunidades → Embudo (kanban: arrastrar o selector de etapa) → Flujos (mensajes de venta) → WhatsApp (conversaciones y estado de conexión).
5. Detalle: clic en un contacto u oportunidad (Ver) para editar / eliminar / cambiar etapa, o abrir un flujo desde ahí.
6. Teléfono E.164 (ej. `+51987654321`).
7. `npm test` y `npm run build`.

Checklist end-to-end del proyecto: ver docs del agent store `docs/crm-mvp-demo.md` (cuando corras con el proyecto Gestinexo).

## Migraciones

SQL en `supabase/migrations/`. **No aplicar a producción sin autorización explícita** (ver `.cursor/rules`).

Orden local / remoto (SQL Editor o CLI; el agente no aplica remoto sin OK de Dante):

1. `20261117050000_phase1_core_schema.sql`
2. `20261209070000_bootstrap_new_tenant.sql`
3. `20261214060000_yape_pipeline_payment_fields.sql`
4. `20261214070000_shalom_browser_jobs.sql` — cola + RPCs del worker Shalom
5. `20261215060000_contacts_document_number.sql` — DNI / documento en contactos
6. `20261221080000_message_flows.sql` — flujos de mensajes + bucket privado `message-flow-media`
7. `20261226050000_whatsapp_cloud_api.sql` — conversaciones, mensajes y flujo activo para Cloud API
8. `20261230010000_business_payment_accounts.sql` — datos de Yape, BCP y Banco de la Nación
9. `20261230020000_message_flow_step_media.sql` — varios archivos por paso de flujo
10. `20261230030000_whatsapp_sale_capture.sql` — ciudad y agencia en el contacto, pantallazo descargado y bucket privado `whatsapp-inbound-media`

Tras aplicar (2), en SQL Editor: `select proname from pg_proc where proname = 'bootstrap_new_tenant';` debe devolver una fila.
Tras (4): `select proname from pg_proc where proname in ('claim_shalom_browser_jobs','complete_shalom_browser_job');` → 2 filas.
Tras (6): `select tablename from pg_tables where tablename in ('message_flows','message_flow_steps');` → 2 filas; bucket `message-flow-media` en Storage.
Tras (7): `select tablename from pg_tables where tablename in ('whatsapp_connections','whatsapp_conversations','whatsapp_messages');` → 3 filas.
Tras (8): `select tablename from pg_tables where tablename = 'business_payment_accounts';` → 1 fila. Luego, en el CRM, abre **Datos de pago** y guarda Yape, BCP y Banco de la Nación. El código no trae esos números.
Tras (9): `select tablename from pg_tables where tablename = 'message_flow_step_media';` → 1 fila. Sin esta tabla, cada paso sigue guardando un solo archivo.
Tras (10): `select column_name from information_schema.columns where table_name = 'contacts' and column_name in ('city','shalom_agency');` → 2 filas; bucket `whatsapp-inbound-media` en Storage.
En el proyecto `zmjszyfxitcdoxdmvtwh` la RPC bootstrap ya está aplicada. **(6), (7), (9) y (10) hay que aplicarlas** para Flujos, WhatsApp, varios archivos por paso y la captura de la venta (el agente no aplica remoto sin autorización).

## WhatsApp Cloud API

Variables en `.env.local` (solo servidor): `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`.
Webhook: `GET/POST /api/webhooks/whatsapp`. Meta exige una URL **pública HTTPS**; `localhost` no recibe eventos reales.
En `/whatsapp` ves el estado (sin mostrar secretos) y las conversaciones.

La respuesta automática **lee el mensaje del cliente y el historial**. No recorre los pasos del flujo uno por uno. Contesta en español sobre el kit 6 en 1, clips, garantía, plazos, catálogo, precio, ciudad, envío Shalom gratis a todo el Perú, datos (nombre, DNI, celular, agencia), adelanto, guía, saldo y clave.

Cuando ya tiene nombre, DNI, celular y agencia, manda un resumen con esos datos y la fecha, y pregunta si el adelanto de S/ 20 va por Yape, BCP o Banco de la Nación. No pide el pantallazo hasta que el cliente elige el medio. Si ese medio está guardado en **Datos de pago**, envía esos datos. Si no está guardado, lo dice en el chat interno de WhatsApp y no inventa números.

Cuando el chat ya tiene nombre, DNI, celular, ciudad y agencia, el CRM guarda esos datos en el contacto y registra o actualiza la venta. El estado de pago queda en pendiente. Si llega el pantallazo, descarga la imagen, la muestra en el chat y en la venta, y sigue diciendo que lo revisa. No marca el adelanto como aprobado ni encola Shalom.

Si marcas un flujo como activo, sus textos se usan como oferta y precio. Las fotos y videos de ese flujo (o del flujo más reciente si no hay activo) se envían cuando el cliente pide pruebas o cuando no contesta. En cada paso puedes subir varias imágenes o videos a la vez; WhatsApp los manda en el orden en que se subieron. Sube JPG/PNG y MP4; WhatsApp no envía WEBP, GIF ni MOV.

### Cómo probar la respuesta en local

1. Deja `npm run dev` en marcha, con las variables de WhatsApp y Supabase en `.env.local`.
2. En Meta el webhook debe apuntar a una URL HTTPS pública (túnel) hacia `/api/webhooks/whatsapp`.
3. Desde el teléfono, escribe por ejemplo: `Hola, quiero lentes`, `¿Cuánto cuestan?`, `Arequipa`, `el envío es gratis?`, `cuánto tarda en llegar`, `qué clips trae`, `tienen modelos para niños` o `qué información necesito para el envío`.
4. Para el cierre: manda ciudad, nombre, DNI, celular y agencia. Debe llegar el resumen y la pregunta del medio. Luego escribe `Yape`, `BCP` o `Banco de la Nación`.
5. Abre el contacto: deben verse ciudad, agencia y DNI. En **Oportunidades** debe aparecer la venta, con pago pendiente.
6. Manda el pantallazo del adelanto. En `/whatsapp` y en la venta se ve la imagen, con el aviso de que está en revisión. El pago no pasa a Adelanto OK y no se encola Shalom.
7. La respuesta debe hablar de eso, no repetir un paso fijo ni «Un asesor continuará la conversación».
8. Mira el hilo en `/whatsapp`. Si faltan datos de pago, ahí aparece la nota de chat interno.

Recordatorio: si el cliente no escribe durante 10 minutos, el CRM manda un aviso corto. Si pasan otros 10 minutos, reenvía la oferta y las fotos o el video que hayas subido. Con `npm run dev` el servidor revisa solo cada 30 segundos.

Para ver el recordatorio sin esperar 10 minutos, en local abre:

`http://localhost:3000/api/whatsapp/follow-ups?forzar=1`

Eso solo adelanta la espera en desarrollo. En producción el recordatorio respeta los 10 minutos.

## Estructura

```
supabase/migrations/    # schema + RLS (Fase 1)
src/
  proxy.ts              # refresh sesión + guards (Next 16)
  app/
    (auth)/             # login / registro / recuperar contraseña
    (dashboard)/        # dashboard, contactos, leads, embudo, flujos, whatsapp
    api/webhooks/whatsapp/  # GET verify + POST mensajes Cloud API
  components/
  lib/
    auth/               # sesión + membresía activa
    contacts/ leads/    # payloads con tenant scope
    pipeline/           # etapas cerradas + payloads de etapa
    crm/                # errores UI en español
    supabase/           # client / server / admin / proxy
    rls/                # helpers + tests de aislamiento
    tenant/             # scope + bootstrap registro
  types/
```

Documentación de alcance: `MVP_SCOPE.md`. Decisiones: `DECISIONS.md`. Reglas del agente: `.cursor/rules`.
