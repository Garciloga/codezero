# RV-3 · Núcleo empresarial y desarrollo del talento interno

**Corte:** 2026-10-23. **Rama:** `ccr-72b1c6b9-92b151`. **Estado:** las 10 iniciativas EXP-ENT con código (5 previas + 5 en esta rama), en rama, **sin desplegar** y sin migración aplicada. Despliegue solo cuando el propietario diga «despliega todo».
**Fuente:** Notion, «Roadmap visual RV-1 a RV-6 · avance real y guía Codex» (bloque RV-3, EXP-ENT-01…10).

## Matriz de reconciliación

| EXP | Iniciativa | Situación antes de esta rama | En esta rama |
|---|---|---|---|
| ENT-01 | Skills 360° | Matrices, Team Radar, competencias validadas (`/teams/[org]/skills`, `/radar`, `/evidence`) | Sin cambio; enlaces nuevos desde Skills |
| ENT-02 | Growth Planner | Planes de formación B3.2 y Career GPS (#196) | Sin cambio |
| ENT-03 | Training Scheduler | **No existía** | **Nuevo**: `/teams/[org]/schedule` |
| ENT-04 | Compliance Center | Solo credenciales internas B3.5 | **Nuevo**: `/teams/[org]/compliance` sobre credenciales |
| ENT-05 | Internal Projects | **No existía** | **Nuevo**: `/teams/[org]/projects` |
| ENT-06 | Partner Academy | Miembros partner y academias B3.3/B3.7 | Sin cambio; partners excluidos de requisitos y proyectos |
| ENT-07 | Learning Impact | Estudios de impacto B3.8 | Sin cambio |
| ENT-08 | Garciloga Connect | API de empresa 5.4 (flag) e importación de personas | **Nuevo**: `/teams/[org]/connect` (Slack/Teams) y feed ICS en la agenda |
| ENT-09 | Skill Passport | Pasaporte profesional / portafolio | **Nuevo**: `/teams/[org]/passport` y vista pública `/passport/[token]` con QR |
| ENT-10 | Diferenciación por perfil | Roles y RLS existentes | Aplicado en las tres vistas nuevas |

## Qué hace el código nuevo

- **Training Scheduler (ENT-03):** sesiones con actividad opcional, facilitador, lugar, cupo y duración ≤ 12 h. Inscripción por gestor con `can_manage`; bloqueo en SQL por cupo y por choque con otra sesión o con indisponibilidad declarada por la persona. Reprogramar o cancelar avisa a las personas inscritas. Asistencia la registra otra persona tras el inicio; retirarse solo antes del inicio. No lee calendarios.
- **Compliance Center (ENT-04):** requisitos por rol y/o puesto ligados a una credencial interna de la misma empresa, con días de plazo. Estado: Cumple, Por vencer, En plazo, Vencido. Aviso mensual idempotente a quien está vencido (tarea `compliance.reminders`, creada **apagada**). Texto explícito: no equivale a cumplimiento legal.
- **Internal Projects (ENT-05):** proyectos voluntarios con lugares, horas y habilidades. Solo empleados se postulan a sí mismos; decide y evalúa una persona distinta (responsable, gestor o owner/admin); evaluación exige evidencia previa. Separado de vacantes externas; no cambia puesto ni sueldo.
- Todo detrás de `GARCILOGA_TALENT_CORE_ENABLED=1` (fail-closed: 404 sin el flag). `authenticated` solo lee por RLS; escrituras solo vía funciones `service_role` con auditoría.

- **Skill Passport (ENT-09):** la persona titular elige credenciales vigentes y proyectos evaluados «Cumple», con vigencia de 7 a 365 días, revocación y contador de consultas. Solo se guarda el hash SHA-256 del enlace. La vista pública calcula el estado en vivo (vigente, vencida, revocada, renovada), muestra QR y nunca expone notas de evidencia ni evaluaciones textuales.
- **Garciloga Connect (ENT-08):** owner/admin autoriza un webhook entrante de Slack o Teams con consentimiento explícito, eligiendo eventos (nuevas sesiones, nuevos proyectos, resumen semanal agregado de cumplimiento). Lista blanca de dominios en SQL y en el runner (sin redirecciones), mensajes sin nombres, bitácora de cada entrega, límite de 5 conectores y revocación inmediata. La URL del webhook no es legible por clientes.
- **Calendario:** feed ICS privado de solo lectura por persona (Google/Outlook/Apple), rotable y revocable; Garciloga no lee calendarios.

## Connect avanzado (adelanta EXP-GRW-01 de RV-6) · `/teams/[org]/integrations`

- **SCIM 2.0** (`/api/scim/v2`): Users con GET/filtro, POST, PUT, PATCH (formatos Okta y Entra ID) y DELETE; ServiceProviderConfig, ResourceTypes y Schemas. Altas = invitación con límite de asientos; bajas = mismo offboarding que una baja manual. Token por organización (solo hash), deja de funcionar si quien lo creó pierde owner/admin.
- **Webhooks firmados**: alta/baja de personas, credenciales, asistencia, proyectos evaluados y requisitos vencidos. Firma HMAC-SHA256 `t=…,v1=…`, solo HTTPS público (DNS resuelto y redes privadas bloqueadas), sin redirecciones, bitácora y reintentos.
- **BambooHR** (HRIS): directorio → altas por la lógica SCIM; bajas automáticas solo si se elige y nunca con lista vacía.
- **HubSpot** (CRM): solo socios de Partner Academy y sus credenciales vigentes; nunca empleados. Token de aplicación privada del cliente.
- **Calendario**: importación opcional por persona de ocupado/libre desde su ICS privado (sin títulos), usada en los choques de horario.
- **SSO**: verificación de dominio por TXT y flujo SAML (`signInWithSSO`) listos, **apagados** hasta contratar SAML en Supabase.
- Secretos de terceros cifrados con AES-256-GCM (`GARCILOGA_INTEGRATIONS_KEY`), nunca legibles por clientes; revocar borra la credencial.

## Fuera del alcance de código (dependencias externas)

- SSO: activarlo requiere SAML en el plan de Supabase (costo pendiente de autorizar) y dar de alta cada proveedor SAML del cliente.
- Conectores OAuth de marketplace (Workday, Salesforce) y lectura de mensajes de Slack/Teams: requieren registrar aplicaciones con cuentas de Garciloga en cada proveedor. Lectura de mensajes excluida por privacidad.
- Certificación con sesiones reales (E2E autenticado en preview, Android físico) y aplicación de migraciones: requieren desplegar, en espera de la orden «despliega todo».

## Pruebas

- `node --test tests/talent-core.test.mjs`: lógica pura, parsers, cableado y garantías SQL.
- `node scripts/talent-core-db-check.mjs`: ejecuta la migración real en PGlite con **dos empresas** y roles owner/manager/learner/partner: permisos, denegación cross-tenant, cupo, conflictos, autoevaluación prohibida y lecturas RLS.
- No certificado: E2E autenticado en preview, Android físico, aplicación de la migración en Supabase QA.

## Para activar (tras «despliega todo»)

1. Aplicar `20261026090000_rv3_talent_core.sql` en QA y luego producción.
2. Encender `GARCILOGA_TALENT_CORE_ENABLED=1` en preview, validar recorridos por rol y luego producción.
3. `update public.ops_schedules set enabled=true where kind='compliance.reminders';`
