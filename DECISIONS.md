# Registro de Decisiones Técnicas

Este archivo sirve para que el Agente registre las decisiones importantes que toma, para que el dueño del proyecto (Dante Rojas) las revise cuando tenga tiempo.

## Formato
| Fecha | Decisión | Alternativas | Motivo |
|-------|----------|--------------|--------|

## Decisiones registradas
| Fecha | Decisión | Alternativas | Motivo |
|-------|----------|--------------|--------|
| 2026-11-16 | Usar `phone_e164` para contactos | String libre | E.164 es el estándar para WhatsApp |
| 2026-11-17 | Scaffold con `src/` + App Router + Tailwind v4 (Next 16) | App en raíz sin `src/`; Tailwind v3 | Alineado a create-next-app actual; alias `@/*` → `src/*` |
| 2026-11-17 | Vitest para tests unitarios de tenant | Jest; solo Playwright | Ligero para helpers de aislamiento multi-tenant en Fase 0 |
| 2026-11-17 | Route groups `(auth)` / `(dashboard)` + `api/webhooks/whatsapp` vacíos | Crear rutas reales ya | Reserva estructura del MVP sin UI ni endpoints prematuros |
| 2026-11-17 | Tabla `users` = membresía (`auth_user_id` + `organization_id` + `business_id` + role) | `profiles` separado + `memberships`; 1 user = 1 negocio | Un auth user puede pertenecer a varios negocios; roles MVP `admin`/`vendedor` |
| 2026-11-17 | RLS vía `is_business_member(org, business)` SECURITY DEFINER | Policies con JOIN directo a `users` | Evita recursión RLS al consultar `users`; misma regla en todas las tablas de negocio |
| 2026-11-17 | Tabla `pipeline_stages` además de `pipelines` | Solo `pipelines` + stage como texto en leads | MVP exige leads vinculados a etapas; etapas con `organization_id`+`business_id` y RLS |
| 2026-11-17 | Tests RLS con store in-memory que refleja policies (+ asserts del SQL) | Solo tests contra Supabase live / Docker Postgres | CI sin proyecto Supabase ni migraciones aplicadas; no se ejecutan migraciones sin autorización |
| 2026-11-17 | Clientes `@supabase/ssr` (browser/server) + admin service-role separado | Un solo cliente supabase-js | Cookies de sesión en App Router; service role nunca en frontend |
| 2026-11-17 | Next.js 16 `proxy.ts` (no `middleware.ts`) para refresh de sesión Auth | Mantener middleware deprecated | Convención actual de Next 16.4; misma función de refresh + guards |
| 2026-11-17 | Bootstrap de tenant en registro vía service-role (`bootstrapTenantForUser`) | Insertar org/business solo con sesión anon+RLS; RPC SECURITY DEFINER | RLS de `businesses` exige `is_org_member` antes de existir membresía (chicken-egg); admin solo en server |
| 2026-11-17 | Al registrarse se crea embudo "Ventas" + etapas por defecto | UI CRUD de pipelines en Fase 2; etapas libres en leads | Leads requieren `pipeline_id`/`stage_id`; MVP prioriza contactos/oportunidades |
| 2026-11-17 | `organizationId`/`businessId` siempre desde membresía (`users`), nunca del form | Aceptar tenant ids del cliente | Evita que un usuario escriba en otro negocio aunque RLS falle o se omita |
| 2026-11-17 | Rutas CRM con `export const instant = false` (Cache Components) | Suspense + `use cache: private` en toda la UI | MVP autenticado entero es request-time; opt-out evita bloqueos de build |
| 2026-11-17 | Una membresía activa = primer `users` row del auth user | Selector multi-negocio en UI | Alcance Fase 2; multi-negocio ya modelado en schema |
| 2026-12-09 | Layout CRM con sidebar (desktop) + drawer (móvil) vía `AppShell` | Mantener top-nav de Fase 2 | Navegación clara Dashboard/Contactos/Oportunidades; brand Gestinexo hero en sidebar |
| 2026-12-09 | Tipografía Fraunces (marca) + Plus Jakarta Sans (UI) vía `next/font` | Inter/system; shadcn tipografía default | Cumple brief visual sin stacks genéricos; sin añadir dependencia shadcn |
| 2026-12-09 | Tokens CSS `--gx-*` (teal profundo + arena cálida suave) | Purple-on-white; cream+terracotta; dark mode forzado | Identidad Gestinexo ya marcada en Fase 2; evita clichés AI |
| 2026-12-09 | Alta de contactos en modal + buscador client-side en tabla | Formulario siempre visible; página `/contacts/new` | Menos clutter en la vista tabla; filtros locales sin cambiar queries RLS |
| 2026-12-09 | Errores Auth/red mapeados a mensaje accionable (`toUserFacingAuthError`) | Mostrar `error.message` crudo (p.ej. `fetch failed`) | En registro local el fallo típico es URL/env/red; el mensaje debe indicar qué revisar en `.env.local` y dashboard |
| 2026-12-09 | Bootstrap de registro vía RPC `bootstrap_new_tenant` (SECURITY DEFINER) llamada con service-role server-only | Seguir con inserts multi-paso PostgREST; aflojar RLS de `businesses`/`users` | Chicken-egg: `businesses_insert` exige `is_org_member` y pipelines `is_business_member` antes de la 1.ª membresía; RPC atómica evita orfans y no debilita RLS multi-tenant |
| 2026-12-09 | Errores de registro etiquetados Auth vs Bootstrap + `emailRedirectTo` opcional | Un solo mensaje genérico; desactivar confirm email por código | Dante vio Auth OK (~10 users) y fallo posterior; el UI debe separar fases. Confirm email sigue en dashboard; solo documentamos redirect a `/login` |
| 2026-12-11 | Aceptar keys `sb_publishable_` / `sb_secret_` (+ aliases) con `@supabase/supabase-js` 2.120; validar ref URL 20 chars + DNS previo a signUp; `scripts/write-env.ps1` | Solo JWT anon/service_role; confiar en Set-Content de PowerShell | Dashboard nuevo ya emite keys cortas; typo de ref y `.env.local` roto por comas eran la causa de no entrar a la UI |
| 2026-12-11 | DNS preflight soft: `ipv4first` + no bloquear registro por `ENOTFOUND` de `dns.lookup`; validación de longitud de ref (20 chars) sigue hard | Quitar probe; seguir bloqueando hard en lookup | En Windows Node puede ENOTFOUND aunque el host resuelva por HTTP; el error útil es el de Auth/Bootstrap real |
| 2026-12-11 | Eliminar preflight `dns.lookup` del registro; solo validación estructural de env/URL/ref | Soft warning; mantener probe | Copy hard `Configuración: DNS failed…` seguía apareciendo (código viejo o residual); el alta debe ir directo a Auth |
| 2026-12-13 | `KNOWN_SUPABASE_PROJECT_REF` + rechazo de typos conocidos; mensajes *tienes X / esperado típico Y* + tip `vtwh`; `write-env.ps1`/`write-env.sh` con URL canónica por defecto | Solo validar longitud 20; dejar typo `vthw` pasar | Typos de 2 letras (p.ej. `vthw`) siguen siendo 20 chars y rompían registro sin guía clara |
| 2026-12-13 | Embudo kanban en `/pipeline` con drag-and-drop HTML5 + selector; etapas cerradas = nombres Ganado/Perdido para métricas | Librería DnD; flag `is_closed` en schema | Schema seed ya usa esos nombres; evita migración; selector cubre móvil/accesibilidad |
| 2026-12-13 | Dashboard: contactos + oportunidades abiertas + monto pipeline (suma montos no cerrados) | Solo totales crudos; charts | MVP demoable con números reales del negocio actual vía RLS |
| 2026-12-13 | Detalle `/contacts/[id]` y `/leads/[id]` con editar/eliminar/cambiar etapa | Solo edición inline en tablas | Flujo usable sin romper listados; enlaces Ver desde filas |
| 2026-12-13 | Pulido demo Contactos/Oportunidades: empty CTAs, búsqueda client-side en leads, delete con confirm + estado ES, `toUserFacingCrmError` | Reconstruir CRUD; toasts; UI embudos | CRUD ya existía (Fase 2); gaps eran feedback silencioso, empty sin CTA y errores EN de PostgREST |
| 2026-12-14 | Cola Shalom en CRM: tablas `shalom_browser_jobs` + `shalom_browser_job_events` + RPCs `claim_shalom_browser_jobs` / `complete_shalom_browser_job` (mismo contrato que gestinexo-shalom-worker); enqueue desde detalle de oportunidad | Schema distinto al worker; solo campos texto sin cola | El worker ya hace RPC claim/complete y POST a events; sin SQL en su repo, el CRM define el schema canónico en el mismo proyecto Supabase |
| 2026-12-14 | Encolar solo si `payment_status=adelanto_ok` o etapa «Adelanto OK»; payload con placeholders `PENDIENTE_ORIGEN`/`PENDIENTE_DESTINO` y `confirm=false` | Encolar siempre; confirm automático | Flujo negocio Yape→Shalom; review seguro hasta que Dante valide origen/destino |
| 2026-12-21 | Flujos de venta: tablas `message_flows` + `message_flow_steps`, bucket privado `message-flow-media`, UI copiar/vista previa. Sin envío Cloud API | Solo URLs pegadas; envío WhatsApp real | Pedido de Dante: elaborar el flujo (texto/imagen/video) y usarlo en la venta; WhatsApp Cloud API aún no existe |
| 2026-12-26 | WhatsApp Cloud API oficial: webhook GET/POST, firma si hay `WHATSAPP_APP_SECRET`, idempotencia por wamid, tablas de conversación/mensaje, auto-respuesta del flujo activo o mensaje fijo de asesor | WhatsApp Web no oficial; LLM | Pedido: el CRM recibe y contesta por Cloud API. Sin IA. Un flujo `is_active` por negocio. Migración en repo, no aplicada remoto |
| 2026-12-26 | Recuperar contraseña con Supabase Auth: `/recuperar-contrasena` + `resetPasswordForEmail` (`redirectTo` `{origin}/nueva-contrasena`) + `/auth/callback` (PKCE `code` o `token_hash`) + `updateUser` | Solo pantalla cliente; `redirectTo` fijo a Site URL | Pedido de Dante. El origen sale del Host para que funcione localhost y la IP LAN. Sin secretos nuevos |
| 2026-12-26 | Páginas públicas `/privacidad` y `/eliminacion-datos` sin sesión; el proxy las deja pasar sin exigir login | Meterlas detrás del CRM; inventar correo o razón social de contacto | Meta pide URLs públicas para publicar la app de WhatsApp. Las solicitudes se hacen por el mismo chat de WhatsApp del negocio |
