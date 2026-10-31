# Nara QA — Tickets idempotentes y concurrencia (31 oct 2026)

**Alcance:** únicamente Supabase QA `lfbviwinvgcydgcpfezp` y Preview de la rama de laboratorio; no producción, no Stripe y no notificaciones externas.

- Código probado: `85cb62ad6f104cc19f15cd5e40599eaacc3a32ac`.
- Despliegue de Preview: `dpl_nU3z2J9KTgtyjyfHBfJEf9v4wABx` (`codezero-4cl8r76c7-codezerov1.vercel.app`).
- PR: #385 DRAFT, sin fusionar.
- Contratos locales en Vercel Sandbox: **7 PASS / 0 FAIL**; Sandbox detenido tras la ejecución.
- Etapa de prebuild con cuatro usuarios y dos organizaciones temporales en Supabase QA: **PASS**. El estado final READY del despliegue se comprueba aparte.

## Recorrido real en la base QA

La nueva suite `lib/qa-master/support-journey.mjs` ejercitó `mutate_support_ticket` usando la misma semántica de `request_id` + huella SHA-256 que el controlador real de la aplicación.

1. Crear un ticket temporal con una solicitud única.
2. Reenviar la misma solicitud **dos veces en paralelo**.
3. Confirmar que ambas respuestas devuelven el ID del ticket original, sin duplicar el registro.
4. Reenviar el identificador con una huella distinta y exigir rechazo.
5. Releer tickets y mensajes en la base: **exactamente un ticket y un mensaje inicial**.
6. Validar RLS: el propietario puede consultar ticket y mensajes, el usuario ajeno no.
7. Intentar modificar el ticket y escribir mensajes desde la empresa ajena; comprobar denegación y estado persistido inalterado.
8. Eliminar registros de la prueba con actor/identificador únicos y verificar la ausencia de mensajes huérfanos.

Extractos sanitizados de los logs del build:
```text
NARA_QA_SUPPORT_SMOKE PASS · TICKET_CREATED_READ_ISOLATED_AND_MESSAGE_PERSISTED · cleanup=PASS
NARA_QA_AUTH_SMOKE PASS · FOUR_REAL_AUTH_USERS_TWO_ORGS_RLS_AND_LOGOUT · cleanup=PASS
NARA_QA_NEGATIVE_RLS PASS · role_escalation=DENIED · cross_company_write=DENIED · profile_read=DENIED
NARA_QA_PROFILE_WRITE_GUARD PASS · owner_escalation=DENIED · paid_plan_change=DENIED · foreign_profile_write=DENIED
```
El nombre del resultado de soporte es histórico; el código actual incluye las pruebas adicionales de concurrencia e idempotencia descritas arriba.

## Verificación independiente posterior

La consulta de agregados en Supabase QA dio **0** filas temporales en seis categorías: `auth.users`, `profiles`, `organizations`, `organization_memberships`, `support_tickets` y `support_ticket_messages` marcados por la suite.

## Limitaciones

- No prueba dos envíos simultáneos realizados **desde la interfaz**. Es una prueba real de RPC/REST de Supabase con la lógica de idempotencia de la aplicación.
- No prueba subida de imágenes, correo ni otros servicios externos; el Playwright autenticado sigue **BLOCKED** por la falta de un ejecutor seguro con acceso privado a la Preview.
- Un resultado PASS de un módulo no implica certificación de la plataforma ni autorización para fusionar este PR.
