# Alcance del MVP

## Lo que SÍ está incluido en el MVP (Fase 1–2)
- [x] Autenticación con Supabase Auth (email/password). (Fase 2 UI + proxy)
- [x] Modelo multi-tenant: organizaciones, negocios, miembros. (schema + RLS Fase 1)
- [x] RLS en todas las tablas de negocio. (migración + tests de aislamiento)
- [x] CRUD de contactos (con campos básicos: nombre, teléfono, email). (Fase 2)
- [ ] CRUD de embudos (pipelines) y etapas. (seed al registro; UI CRUD pendiente)
- [x] CRUD de oportunidades (leads) vinculadas a contactos y etapas. (Fase 2)
- [ ] Integración básica con WhatsApp: recibir webhook, enviar mensaje de texto.
- [ ] Registro básico de mensajes enviados/recibidos (para el módulo de costos).
- [x] Dashboard simple: conteo de contactos y oportunidades. (Fase 2)
- [x] Diseño visual UI: sidebar, auth moderna, tabla contactos con buscador/modal, métricas. (Fase 2.5)

## Lo que NO está incluido (no construir todavía)
- ❌ Inteligencia Artificial (asistente, clasificación, resúmenes).
- ❌ Automatizaciones avanzadas (reglas condicionales).
- ❌ Integración con Meta Ads / Facebook Lead Ads.
- ❌ SaaS self-service (pagos, suscripciones, facturación SUNAT).
- ❌ Conciliación automática de costos con Meta.
- ❌ Múltiples números de WhatsApp por negocio.
- ❌ Roles y permisos avanzados (solo admin/vendedor por ahora).

## Regla de oro
Si una tarea no está en la lista "SÍ incluido", el agente debe preguntar antes de implementarla.
