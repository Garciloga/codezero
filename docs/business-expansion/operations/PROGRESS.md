# Frente 1 — Business Operations

Base común: `main` @ `b6011eba2736d3699d6b7d4acc7a89fca2a393ee`. Rama aislada: `feat/business-operations-parallel-20261101`.

## Alcance
Seis módulos planificados: Handoff, Operations, Knowledge, Team Pulse, Onboarding, Coverage.

## Primer incremento
- Núcleo tipado de transiciones de Handoff.
- Reglas de actor remitente/destinatario, alcance organizacional, revisión optimista y checklist obligatoria.
- Cuatro pruebas contractuales Node (flujos, límites de organización, revisiones y entradas inválidas).
- Ningún endpoint, tabla, factura ni feature flag activado.

## Riesgos y siguientes pasos
- **No es un módulo completo**. Falta persistencia, RLS real, UI, endpoints y E2E con Auth real.
- El servidor deberá verificar la identidad, el permiso de pertenencia y el tenant contra la base antes de invocar este núcleo.
- Las actualizaciones concurrentes requieren una operación atómica que compruebe `revision` al persistir.
- Reutilizar organigramas y permisos existentes tras una auditoría de integración.
- No modificar `main`, PR #385, PR #262 ni Stripe/producción.
- Evitar cambios en navegación global o archivos del Frente 2.

Estado: **IN DEVELOPMENT**. QA local de lógica: 4/4 PASS; CI remota pendiente de comprobación.
