# Alcance del MVP

## Lo que SÍ está incluido en el MVP (Fase 1–2)
- [x] Autenticación con Supabase Auth (email/password). (Fase 2 UI + proxy)
- [x] Modelo multi-tenant: organizaciones, negocios, miembros. (schema + RLS Fase 1)
- [x] RLS en todas las tablas de negocio. (migración + tests de aislamiento)
- [x] CRUD de contactos (con campos básicos: nombre, teléfono, email). (Fase 2)
- [x] Embudos/etapas: seed al registro + tablero kanban + crear/renombrar etapa + mover oportunidad. (MVP comercial)
- [x] CRUD de oportunidades (leads) vinculadas a contactos y etapas. (Fase 2)
- [x] Integración básica con WhatsApp: recibir webhook, enviar texto, imagen y video; respuesta según el mensaje del cliente.
- [x] Registro básico de mensajes enviados/recibidos (para el módulo de costos).
- [x] Dashboard: contactos, oportunidades abiertas y monto pipeline del negocio. (MVP comercial)
- [x] Detalle usable de contacto y oportunidad (editar/eliminar/cambiar etapa). (MVP comercial)
- [x] Diseño visual UI: sidebar, auth moderna, tablas, embudo kanban. (Fase 2.5 + MVP)
- [x] Encolar envío Shalom (job Supabase) desde detalle de oportunidad + editar guía/clave/tracking. (MVP Shalom)

## Lo que NO está incluido (no construir todavía)
- ❌ Inteligencia Artificial con modelo externo (LLM). La respuesta de WhatsApp usa el mensaje y el historial con reglas de venta.
- ❌ Automatizaciones avanzadas (reglas condicionales).
- ❌ Integración con Meta Ads / Facebook Lead Ads.
- ❌ SaaS self-service (pagos, suscripciones, facturación SUNAT).
- ❌ Conciliación automática de costos con Meta.
- ❌ Múltiples números de WhatsApp por negocio.
- ❌ Roles y permisos avanzados (solo admin/vendedor por ahora).

## Regla de oro
Si una tarea no está en la lista "SÍ incluido", el agente debe preguntar antes de implementarla.
