# Harkat · 15 capacidades de headhunting · PR #517

Versión de trabajo: 3–4 noviembre de 2026. El operador Garciloga es **únicamente el propietario**; Talent sigue sin bolsa de trabajo ni postulaciones espontáneas.

## Inventario funcional

| Nº | Componente | Prioridad | Implementación integrada |
| --- | --- | --- | --- |
| 1 | Briefing empresarial inteligente | P0 | Formulario consultivo versionado y guion guiado por rúbrica, presupuesto salarial, modalidad, responsable, urgencia, competencias y ventanas de entrevista |
| 2 | Orden de búsqueda | P0 | Reutiliza `talent_employer_requests`, responsable `handled_by`, eventos, historial y condiciones comerciales; enlace al expediente único de operador |
| 3 | CRM privado de candidatos | P0 | Reutiliza Talent Network, fuentes verificadas, captación manual, outreach y tareas; sin registro voluntario |
| 4 | Motor de compatibilidad | P0 | Reutiliza Evaluaciones: catálogo + brief, coincidencias declaradas y evidencias humanas; añade scorecards enlazados, nunca contratabilidad automática |
| 5 | Agenda de entrevistas | P0 | Vista por fecha y hora CDMX, disponibilidad en briefing, límites de solapamiento, recordatorios internos y acciones de atendido |
| 6 | Scorecards de entrevista | P0 | 1–6 criterios observables, valoración humana 1–5, evidencia y limitaciones; historial versionado con consentimiento actual |
| 7 | Laboratorio de casos y roleplays | P0 | Reutiliza motores nativos Talent05/Talent06 con sesiones y evidencias revisadas |
| 8 | Shortlist empresarial | P0 | Límite transaccional máximo 5, mínimo 2 para liberar, revocación de consentimiento comprobada en cada lectura |
| 9 | Centro de decisiones del cliente | P0 | Reutiliza entrevista/avance/aclaración/selección/descartar; oculta detalle de personas antes de liberar shortlist |
| 10 | Seguimiento de ofertas | P1 | Reutiliza aprobación cliente, respuesta candidata, fecha propuesta e incorporación; agrega motivo empresarial de rechazo |
| 11 | SLA y alertas | P1 | Prioridad derivada de días y compromisos; recordatorios privados creados con programación y cierre de entrevistas |
| 12 | Garantía de reemplazo | P1 | Reutiliza fechas contractuales, reglas y RPC transaccional de reemplazo; informa etapas sin decisiones automáticas |
| 13 | Postcontratación 30/60/90 | P1 | Formulario de observación efectiva, versiones por hito, revisión nunca acreditada por solo transcurrir días |
| 14 | Rentabilidad por búsqueda | P1 | Contabilidad de costos reales + Stripe LIVE de facturas pagadas, minutos invertidos separados de costos monetarios |
| 15 | Radar de demanda de posiciones | P2 | Tendencia descriptiva de 90 días por posición y habilidades, cruzada sin identidad con inventario de habilidades declaradas y consentidas |

## Conexiones y privacidad

- Harkat `/admin/crm/headhunting`: nuevas entradas a `/agenda` y `/radar`, y enlaces de caso a `/operador?case=...`.
- Operador `/admin/crm/headhunting/operador?case=<uuid>`: briefing, scorecards, revisiones postcontratación y navegación hacia sesiones, cotización, costos y recomendaciones humanas.
- Talent mesa `/admin/crm/talent/operaciones`: calendario con hora, registro de esfuerzo, sesión, roleplay y garantía.
- Empresa solo accede al caso propio, consentimiento vigente y shortlist publicada; nunca ve costos/horas ni notas privadas.
- Nuevas tablas con RLS y **sin SELECT/INSERT directos para anon y authenticated**. API owner-only, csrf/origen y límite de solicitudes. Datos personales de candidatos no se usan en el radar.
- Los alertas y recordatorios son internos al tablero; **no se han conectado notificaciones externas automáticas**, ni sincronización con Google Calendar / Outlook. La disponibilidad sigue siendo declarativa y debe confirmarse.
- El motor de compatibilidad no asigna puntajes globales, rankings ni decisiones laborales automáticas. La validación práctica y cualquier recomendación siguen siendo humanas.

## Migraciones QA

Aplicadas exclusivamente a Supabase QA, en este orden:

1. `20261103_harkat_15_operations_extension.sql`: briefing versionado, scorecards, posthire 30/60/90, minutos y motivos, máximo cinco.
2. `20261103_harkat_15_integrity_guards.sql`: control transaccional de agenda, consentimiento actual y fechas efectivas.
3. `20261103_harkat_15_reminder_automation.sql`: recordatorio interno atómico, vínculo sesión y cierre.
4. `20261103_harkat_15_case_audit_trigger_fix.sql`: corrige el trigger de auditoría previo que referenciaba campos ausentes de otras tablas.

**QA SQL real y reversible PASS**: briefing registrado, agenda no permite solapamiento, creación/cierre recordatorio, scorecard con permiso y rechazo posterior a revocación, máximo cinco perfiles publicados. Cada prueba terminó con ROLLBACK y cero empresas sintéticas residuales.

**QA de permisos**: las tres tablas nuevas tienen RLS activo, nadie con rol anon/authenticated puede leer directamente; están activas las protecciones de shortlist, calendario, scorecard y posthire.

## Pruebas y política de liberación

- Prueba de contrato y funciones: `node --experimental-strip-types --test tests/harkat-15-operations.test.mjs` en `test:visual:fullhd`, que forma parte del prebuild.
- Playwright opcional: `tests/talent-employer-qa/harkat-15.spec.mjs`. Requiere estados de sesión QA owner, empresa y outsider; **no se declara PASS si no se ejecuta**.
- **E2E NO obligatorias y NO bloquean merge/despliegue**, instrucción expresa del propietario.
- La compilación e integridad real sí deben verificarse antes de publicar.
- El PR permanece en revisión hasta que el build del SHA final se confirme. No afirmar producción sin Vercel production READY.

## Definición del porcentaje

Mediremos **avance funcional** sobre 15 componentes: se acredita un componente cuando su API/pantalla o su módulo preexistente integrado funciona con el esquema QA y contratos estáticos, sin exigir E2E; se separa claramente de certificación E2E (pendiente no bloqueante). Si no hay evidencia de compilación o flujos completos, se informa avance provisional, no el 100%.
