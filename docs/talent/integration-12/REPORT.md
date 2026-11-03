# Garciloga Talent — integración 12

**Puentes funcionales implementados y verificados localmente. Preparado para ensayo sobre baseline QA alojado. Certificación integral y producción: BLOCKED; cero módulos certificados.**

Épica [#441](https://github.com/Garciloga/codezero/issues/441), rama `review/garciloga-talent-12`, PR de revisión [#469](https://github.com/Garciloga/codezero/pull/469) hacia `integration/garciloga-talent`. No se despliega ni se fusiona automáticamente.

## Inventario y procedencia

| Frente | Módulo | PR | SHA fuente | Estado de certificación |
|---|---|---|---|---|
| 01 | Fundación, contratos, RBAC y RLS | [#455](https://github.com/Garciloga/codezero/pull/455) | `7cded714d9df9e1c1fc1682ddff297ede9ee14ae` | BLOCKED |
| 02 | CRM, clientes, vacantes y pipeline | [#466](https://github.com/Garciloga/codezero/pull/466) | `5d9b71b4dfc4bf1349f07c3eef7e10a5c0199cfd` | BLOCKED |
| 03 | Sourcing, Network y partners | [#456](https://github.com/Garciloga/codezero/pull/456) | `788979fc4f93b2ddad5eee306dcb29b98e4984fa` | BLOCKED |
| 04 | Portal candidato y Career Concierge | [#457](https://github.com/Garciloga/codezero/pull/457) | `5cf654855c88ace1dd18ab3d06ce0b2d2c45a8af` | BLOCKED |
| 05 | Interview OS y Evidence Room | [#459](https://github.com/Garciloga/codezero/pull/459) | `e91f1b9f1e27d919a6ae13ed3fb292744f76ec3b` | BLOCKED |
| 06 | Simulation Studio y árbol de decisiones | [#458](https://github.com/Garciloga/codezero/pull/458) | `cec679f42def7e150c241aaba5b1140dc77f8759` | BLOCKED |
| 07 | Hiring Room, comité y ofertas | [#468](https://github.com/Garciloga/codezero/pull/468) | `e13e16faf8f598d8135a5e76eec8b04ee33b75eb` | BLOCKED |
| 08 | Contratación, garantías, finanzas y Stripe TEST | [#467](https://github.com/Garciloga/codezero/pull/467) | `8d9947616ae5975a718319568e1b161e09b44f21` | BLOCKED |
| 09 | Dashboards, inteligencia y Workforce Twin | [#462](https://github.com/Garciloga/codezero/pull/462) | `b4c73a04002a77395bd5bec5f672847c74fcd77d` | BLOCKED |
| 10 | Academia, onboarding, movilidad y 30/60/90 | [#460](https://github.com/Garciloga/codezero/pull/460) | `dd776edbd980642568cc09c4db744eb45592dd8e` | BLOCKED |
| 11 | Web comercial y formularios CRM | [#461](https://github.com/Garciloga/codezero/pull/461) | `3f3adba16125ce0f84ccde1ffabdf97128a1ef2f` | BLOCKED |

Ramas, bases, SHA, resultados CI observados y flags: `source-prs.json` y `certification-registry.json`. Todos los SHA seleccionados son ancestros del commit de composición, verificado con git merge-base. La fuente 07 #468 se apila sobre 05; se incorporó después de 05.

Se seleccionó #468 en lugar de la propuesta paralela #465 de Hiring Room/colocaciones, y #467 en lugar de la entrega parcial #464 de finanzas. No se agregaron dos comités, motores de evidencia ni adaptadores de facturación alternativos. El pool staff de 03 permanece separado del candidato tenant de 01/04: eliminarlo perdería funcionalidades; su puente explícito de identidad y consentimiento queda implementado en el contrato 1.2.

## Implementación de los puentes pendientes

El contrato 1.2 compone las once entregas existentes. Reutiliza sus servicios, RPC, componentes y adaptadores; no introduce otro motor de ofertas, evaluación o facturación.

- Publicación 02 → portal 04: proyección atómica de vacante autorizada con campos públicos, verificación actual del aprobador y grants CRM. Retirar aprobación o acceso oculta la publicación. El candidato no puede leer notas ni criterios privados de la vacante fuente.
- Sourcing 03 → candidato 04 → CRM 02: invitación ligada a organización/cliente/vacante autorizada; identidad derivada del Auth confirmado y hash de email, preview privado de empresa/vacante, consentimientos explícitos e independientes. Aceptación, perfil, postulación, asignación de cliente y auditoría se guardan juntos. Sin reutilización implícita de CV o evaluaciones; sin envío automático de mensajes.
- Consentimientos: un ledger ordenado por servidor bajo bloqueo del candidato; timestamps del cliente no deciden vigencia. Revocación y expiración alimentan el mismo estado para 04/05/06/07. Sin UPDATE/DELETE autenticado del historial. Las etapas exigen versión y request ID incluso en DML directo.
- Simulaciones 06 → Evidence Room 05: consume el adaptador existente de evidencia revisada, procedencia, límites y rúbrica; no muestra transcript ni inventa resultados. Revocar consentimiento elimina la tarjeta del dossier.
- Portal 04 → ofertas 07: pestaña de ofertas carga el Workbench existente en modo candidato, con catálogo propio y sin controles de staff. Retirada CAS y botón de reintento conservan la intención original.
- Ofertas 07 → contratación/finanzas 08: consumidor transaccional de outbox, inbox único por eventId, placement único, transición hired con auditoría de actor, evidencia de inicio del contrato y acuse. Exige propietario con grants, oferta aceptada, consentimiento vigente, contrato aceptado de la misma vacante y confirmación humana del inicio efectivo. Usa honorario acordado MXN; no inventa impuesto ni crea factura/cobro.
- Contratación 08 → Academia/onboarding 10: cola en finanzas y enlace con placement al flujo existente. Mantiene membresía empresarial previa y consentimiento independiente; contratar no crea seats automáticamente.
- Permisos: wrappers de 07 y finanzas verifican el cliente/vacante actual además del rol. Lecturas financieras restringidas al cliente; recibos/auditoría conservan su cliente original ante cambios de suscripción. Identidades externas no reciben privilegios nuevos.
- Comercial 11 → CRM, dashboards 09 y navegación localizada existentes se conservan. El catálogo público sigue siendo `lib/position-curricula/published.json`, sin alteraciones.

## Evidencia ejecutada

Comandos, exit codes, alcance y huella de fuentes: `evidence.json` y `reports/talent-integration-12/`. Cada PASS se limita a la ejecución indicada. Los resultados locales no sustituyen los 240 casos alojados.

La batería incorpora suites entregadas, recorrido SQL combinado, handlers reales con todos los esquemas, navegador móvil combinado, composición RLS y pruebas con dos sesiones PostgreSQL 17 en contenedor sin red. El recorrido de navegador usa componentes y handlers reales, con Auth y transporte SDK de fixtures. El recorrido SQL enlaza publicación, candidatura, pipeline, oferta aceptada, contratación, contrato financiero y onboarding con consentimiento.

Se provoca un fallo al final de contratación y se comprueba rollback de placement, inbox, acuse, etapa y versión financiera antes de reintentar. Dos sesiones reales comprueban CAS obsoleto, consumo único del outbox y orden de grant/revocación. Se prueban acceso entre empresas/clientes, revocación de aprobador, consentimiento expirado y persistencia del cliente histórico en recibos. No hay llamadas reales a Stripe en estas pruebas.

## Resultados finales

| Ejecución | Resultado | Evidencia |
|---|---|---|
| 28 suites locales | PASS | local/results.json; núcleo 2a57f81a |
| 7 suites de navegador | PASS | browser/results.json; incluye recorrido móvil combinado |
| HTTP combinado ampliado | PASS 3/3 | local/12-http-expanded.log |
| Dos sesiones PostgreSQL 17 | PASS 3/3 | concurrency/results.json |
| 9 extensiones SQL y RLS | PASS | schema.json; baseline mínimo desechable |
| Typecheck y build completo | PASS | aplicación cc7caa15; 262 páginas |
| Handlers Next con global apagado | PASS 9/9, 0 skips | playwright.json |
| Certificación alojada | BLOCKED 240/240 | qa-matrix.json; no ejecutados |
| GitHub Actions remoto | BLOCKED | run 41619537475: failure, ambos jobs con 0 pasos |

SHA y comandos completos en `evidence.json`. El último cambio de aplicación agrega el retorno estricto de login a invitación; build/tipos finales lo incluyen. El arnés HTTP ampliado queda en 53fca19c. No hay FAIL local pendiente en las ejecuciones finales; esto no implica ausencia de defectos fuera de su alcance.

## Estado por módulo

- **01 — Fundación, contratos, RBAC y RLS:** Contrato 1.2: ledger común, CAS directo y RPC; validación local combinada y concurrencia PostgreSQL. Baseline/Auth alojados pendientes.
- **02 — CRM, clientes, vacantes y pipeline:** Proyección pública aprobada y grants CRM conectados al portal; pruebas combinadas locales. Grants y baseline QA reales pendientes.
- **03 — Sourcing, Network y partners:** Puente transaccional de invitación/identidad/consentimientos por vacante y cliente, preview privado y auditoría. Auth y revisión de fuentes reales pendientes.
- **04 — Portal candidato y Career Concierge:** Portal conectado a publicación 02 y ofertas 07 reutilizadas, retirada CAS y reintento. Auth/Storage alojados pendientes.
- **05 — Interview OS y Evidence Room:** Evidence Room consume adaptador 06 y ledger compartido; revocación inmediata probada con servicio real y SQL compuesto. Calibración humana y QA alojada pendientes.
- **06 — Simulation Studio y árbol de decisiones:** Adaptador original reutilizado en 05 y 07; sin motor duplicado. Calibración/editorial y certificación alojada pendientes.
- **07 — Hiring Room, comité y ofertas:** Ofertas propias en portal, scope CRM y outbox consumido con inbox/eventId/placement/ack atómico; concurrencia PostgreSQL local probada. Auth alojado pendiente.
- **08 — Contratación, garantías, finanzas y Stripe TEST:** Confirmación humana crea placement y evidencia financiera en una transacción; no cobra. Recibos conservan cliente original. Stripe TEST real y conciliación alojada pendientes.
- **09 — Dashboards, inteligencia y Workforce Twin:** Extensión compuesta y regresiones locales verificadas; aggregates empresariales autorizados y QA alojada pendientes.
- **10 — Academia, onboarding, movilidad y 30/60/90:** Enlace contextual desde contratación a onboarding existente; membresía previa y consentimiento conservados, puente SQL probado. Academia/Auth alojados pendientes.
- **11 — Web comercial y formularios CRM:** Captura existente CRM conservada y regresiones locales ejecutadas; revisión comercial/legal/fiscal/STPS y QA alojada pendientes.

## Bloqueos de certificación y producción

- El baseline QA inspeccionado en modo lectura tiene CRM pero carece de foundation Talent. No se aplicó SQL remoto. Hace falta ensayar el orden completo sobre una copia desechable del baseline real, revisar políticas/advisors y adoptar migraciones con el procedimiento de la plataforma. PGlite/PostgreSQL local usan stubs de Auth/Storage/Academia.
- Los 240 casos de 8 personas × 30 escenarios permanecen BLOCKED en `qa-matrix.json`; no se afirma ejecución alojada. Auth/PostgREST/Storage reales, Stripe TEST con firmas y reintentos reales, dispositivos/lector de pantalla/axe y calibración humana siguen pendientes.
- Asesores del baseline previo: 110 INFO RLS sin política, 18 WARN funciones SECURITY DEFINER ejecutables por authenticated y 1 WARN protección de contraseñas filtradas apagada. No corresponden a un esquema Talent alojado, todavía ausente. Ver `qa-baseline.json`.
- Registro Nara preparado en JSON con flags y escenarios requeridos; no se afirma ingestión en un backend cuyo contrato no está disponible. GitHub Actions puede ejecutar los arneses independientes; el último recibo remoto previo tuvo 0 pasos ejecutados, sin atribuir causa no comprobada.
- Legal/comercial: validar fuentes y consentimientos, privacidad/retención, autorización para presentar candidatos, términos laborales y garantía, STPS, IVA/CFDI y autoridad comercial. Precios y planes siguen siendo propuestas; ninguna prueba técnica constituye aprobación legal.

El readiness local es **READY_FOR_HOSTED_QA**. El readiness de integración certificada y de producción permanece **BLOCKED**. Esto no declara terminadas todas las promesas comerciales de la épica.

## Activación y reversión

Extensión QA en `scripts/talent-integration-12/schema.sql`, aplicada al final del orden documentado. Runtime exige `TALENT_ENABLED=1`, `TALENT_INTEGRATION_ENABLED=1`, `TALENT_INTEGRATION_SCHEMA_APPROVED=1.2.0`, flags por organización y gates de módulo. Producción Vercel sigue bloqueada. No activar estos valores antes del ensayo/adopción del esquema.

No hay despliegue, migración remota, precio ni cobro nuevo que revertir. Apagar `talent.integration` o global y los gates de módulo detiene los puentes. Si se incorpora después a integración, revertir commits de integración conservando historiales/auditoría; restaurar checkpoint en QA desechable. No borrar ofertas aceptadas, placements ni ledger como mecanismo de rollback. Ver `RUNBOOK.md`.
