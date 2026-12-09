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

## Variables de entorno

Copia `.env.example` → `.env.local` y completa valores de tu proyecto Supabase
(Project Settings → API). Nunca expongas `SUPABASE_SERVICE_ROLE_KEY` al cliente.
`SUPABASE_SERVICE_ROLE_KEY` es necesaria en el servidor para el bootstrap de
organización/negocio al registrarse.

| Variable | Dónde | Uso |
|----------|-------|-----|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL | Cliente Auth/DB |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon `public` | Cliente con RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | `service_role` (secret) | Solo server: bootstrap al registrarse |

Tras editar `.env.local`, reinicia `npm run dev` (Next no recarga env al vuelo).

### Si `/register` falla al conectar

1. Confirma que existe `.env.local` (no solo `.env.example`) con las 3 variables.
2. URL debe ser `https://<ref>.supabase.co` (sin barra final rara, sin comillas).
3. Dashboard Supabase: proyecto **Active** (no paused).
4. **Authentication → URL Configuration**: Site URL `http://localhost:3000`; Redirect URLs incluye `http://localhost:3000/**`.
5. **Authentication → Providers → Email**: habilitado. Si "Confirm email" está ON, tras registrarte confirma el correo antes de `/login` (el formulario mostrará mensaje de éxito, no error de red).
6. Migraciones aplicadas en ese proyecto (sin org/negocio el bootstrap falla con error de tabla/RLS, no con "fetch failed").
7. Prueba en el navegador abrir `NEXT_PUBLIC_SUPABASE_URL` — debe responder, no DNS muerto.

Un `fetch failed` crudo suele ser URL/red/proyecto pausado, no contraseña ni confirmación de email.

## Cómo probar (Fase 2 / 2.5 UI)

1. Copia `.env.example` → `.env.local` y completa las tres variables Supabase de la tabla.
2. `npm install` y `npm run dev` → abre `http://localhost:3000` (redirige a `/login`).
3. En `/register` crea cuenta (organización + negocio). Si Auth exige confirmar email, confírmalo y entra en `/login`.
4. Revisa la UI Fase 2.5:
   - Sidebar (móvil: botón Menú) con Dashboard, Contactos, Oportunidades.
   - `/dashboard`: tarjetas Total Contactos / Total Oportunidades.
   - `/contacts`: buscador + botón **Crear Nuevo Contacto** (modal).
   - `/leads`: CRUD de oportunidades.
5. Teléfono de contacto en E.164 (ej. `+51987654321`).
6. Verificación: `npm test` y `npm run build`.

## Migraciones

SQL en `supabase/migrations/`. **No aplicar a producción sin autorización explícita** (ver `.cursor/rules`).

## Estructura

```
supabase/migrations/    # schema + RLS (Fase 1)
src/
  proxy.ts              # refresh sesión + guards (Next 16)
  app/
    (auth)/             # login / registro
    (dashboard)/        # dashboard, contactos, leads
    api/webhooks/whatsapp/  # reservado: webhook WhatsApp
  components/
  lib/
    auth/               # sesión + membresía activa
    contacts/ leads/    # payloads con tenant scope
    supabase/           # client / server / admin / proxy
    rls/                # helpers + tests de aislamiento
    tenant/             # scope + bootstrap registro
  types/
```

Documentación de alcance: `MVP_SCOPE.md`. Decisiones: `DECISIONS.md`. Reglas del agente: `.cursor/rules`.
