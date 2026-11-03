# Garciloga Talent — integración maestra y certificación

**Código de los once frentes incorporado en una rama de revisión. Integración funcional global: BLOCKED. Producción: BLOCKED. Cero módulos certificados.**

Épica [#441](https://github.com/Garciloga/codezero/issues/441). La revisión incorpora los once PR mediante merges conservando sus historiales; base `integration/garciloga-talent` (`1486e48c7488d2c30d6e91c8365e1b3e5d4125bf`). Los resultados locales no certifican baseline/Auth/Storage/Stripe alojados.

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

Se seleccionó #468 en lugar de la propuesta paralela #465 de Hiring Room/colocaciones, y #467 en lugar de la entrega parcial #464 de finanzas. No se agregaron dos comités, motores de evidencia ni adaptadores de facturación alternativos. El pool staff de 03 permanece separado del candidato tenant de 01/04: eliminarlo perdería funcionalidades; su puente requiere contrato, no un cast de tipos.

## Cambios de integración

- Diez merges sobre foundation y preparación 12, sin modificar main ni la rama base. Conflictos de package.json resueltos conservando todos los scripts y prebuild existente. Esbuild 0.25.12 y lockfile provienen de 04; no se agregaron dependencias ajenas. La modificación de assessment/server.ts de 07 conserva la extensión de 05.
- Contrato 1.1.0: adopta el parche 02 para rechazar expected_version SQL NULL/cero/negativo y request_id NULL; valida safe integer positivo en servidor. El fallo previo se reprodujo en PGlite antes de aplicar el parche. Foundation no está instalada en QA y no se aplicó SQL remoto.
- Global TALENT_FLAGS_DISABLED=talent.core ahora bloquea todas las capacidades; intelligence usa su flag compartido y por tanto respeta su kill switch específico. Sourcing/invitación carecían de gate global: ahora exigen global + TALENT_NETWORK_ENABLED y bloquean producción. Su pool no se anuncia como tenant-scoped.
- Navegación compartida ES/EN/PT/FR desde operaciones y assessment, condicionada por permisos/flags existentes, hacia operaciones, entrevistas/evidencias, Hiring Room, finanzas e inteligencia. Las rutas mantienen sus propias comprobaciones. No se concede un nuevo rol por mostrar enlaces.
- Se corrigió una carrera de interfaz en 02: el campo de autorización queda deshabilitado durante operaciones pendientes, evitando perder texto cuando la respuesta de revisión refresca el borrador. Se verificó el recorrido en los cuatro idiomas.
- Se compusieron las ocho extensiones SQL en una PGlite desechable, con RLS en las tablas y vistas INVOKER; el deny-by-default de grants de cliente 02 restringe el acceso más que la fundación. Las propuestas SQL no se promovieron a migraciones sin baseline real.
- Workflow maestro y runners locales independientes de Nara: suites entregadas, composición SQL, navegador, audit de flags y smoke de handlers Next con global apagado. Los PASS locales y los resultados de CI remota se mantienen separados.

## Estado de las conexiones y trabajo pendiente

- **01 — Fundación, contratos, RBAC y RLS:** Baseline QA real ausente; hardening 1.1.0 local; revisar DML directo y orden total de consentimientos.
- **02 — CRM, clientes, vacantes y pipeline:** Faltan grants empresariales QA y composición de proyección pública 04.
- **03 — Sourcing, Network y partners:** Pool staff global separado de candidatos tenant; falta puente de identidad/consentimiento 03/04 y tenant scope; bloqueado en producción.
- **04 — Portal candidato y Career Concierge:** Proyección de vacantes publicadas de 02 y catálogo/ofertas de 07 aún sin componer; Auth/Storage QA pendiente.
- **05 — Interview OS y Evidence Room:** Esquema propuesto compuesto localmente; pendientes baseline/Auth y adopción conjunta del ledger de consentimiento.
- **06 — Simulation Studio y árbol de decisiones:** Artefactos reutilizados por 07; integración visual en Evidence Room 05 y calibración/editorial pendientes.
- **07 — Hiring Room, comité y ofertas:** Reutiliza 05/06; productor outbox requiere consumidor 08 inbox UNIQUE(eventId)+placement+ack atómico.
- **08 — Contratación, garantías, finanzas y Stripe TEST:** Consume placements existentes; falta consumidor del outbox 07, Stripe TEST remoto y conciliación del lifecycle.
- **09 — Dashboards, inteligencia y Workforce Twin:** Extensión probada localmente; requiere baseline y aggregates empresariales autorizados.
- **10 — Academia, onboarding, movilidad y 30/60/90:** Onboarding requiere placement confirmado, membresía previa y consentimiento; sin consumidor 07/08 ni E2E alojada.
- **11 — Web comercial y formularios CRM:** Captura usa CRM; lead no crea vacante/candidato/cobro. Revisión comercial/legal/fiscal/STPS pendiente.

Las capacidades avanzadas comparten gates de módulo; su existencia en el registro no implica que todas las promesas de la épica estén implementadas. Roles externos/operator son personas de QA, no nuevos roles privilegiados del contrato. Se exige reconciliar grants, empresa/cliente y asignación por vacante; ser owner de plataforma no da acceso implícito a todos los tenants.

## Pruebas y evidencia

Consultar `evidence.json`, logs y resultados en `reports/talent-integration-12/`. Los resultados se obtienen ejecutando comandos en esta sesión. Las 240 E2E alojadas permanecen BLOCKED y no se convierten en PASS con los arneses de fixtures. El listado de abajo se consolida con los exit codes finales en evidence.json.

### Resultados ejecutados en esta sesión

| Verificación | Resultado | Alcance |
|---|---|---|
| npm ci, prebuild general y typecheck | PASS | Instalación, regresiones existentes y tsc independiente; final también validado por Next |
| 26 suites locales | PASS | Contratos, dominio, HTTP/servicios, PGlite y hardening; SHA 99fbe9d8 |
| 6 suites de navegador entregadas | PASS | 02/04/05/06/07/09; componentes reales con fixtures; SHA cd829590 |
| 8 extensiones SQL juntas | PASS | Baseline mínimo desechable, RLS/vistas y denegación sin grant; no Supabase real |
| Build optimizado Webpack | PASS | TypeScript, 262 páginas y trazas; heap 4096 MB, sin ignorar errores; SHA 99fbe9d8 |
| 9 checks Playwright de handlers Next | PASS | Build real, global apagado, 0 skips; no E2E autenticada |
| Registro de flags/matriz | PASS | Integridad documental y flags existentes |
| Gate --certify y 240 casos alojados | BLOCKED | Exit 1 intencional; 0 casos certificados |
| Stripe TEST real, Nara y QA Auth/Storage | BLOCKED | No ejecutados |

El build inicial falló por catálogos de localización ausentes; se generaron con el script existente. Un intento posterior agotó memoria del worker; el build final pasó con heap 4096 MB. El smoke inicial tuvo 8/9 PASS por Origin local de simulaciones; el arnés usa localhost canónico y la repetición completa pasó 9/9. Logs y fuente exacta en evidence.json y source-sha256.json. No se relajó la validación de Origin ni se omitieron comprobaciones de tipos.

CI remota de esta PR: [run 41612336578](https://github.com/Garciloga/codezero/actions/runs/41612336578), corte `f9f1f770`. Los jobs `composed-qa` e `inventory-contract` finalizaron en failure con **0 pasos**, sin runner asignado. Ejecución remota BLOCKED; no es una repetición de los PASS locales. El conector no permite consultar las anotaciones de ese job, por lo que no se atribuye una causa oficial nueva. Recibo: `integration-ci-observed.json`.

## Seguridad y bloqueos críticos

1. **Corregido y probado localmente:** NULL de versión en RPC; kill switch core; gate ausente en sourcing. El contrato hardening sigue pendiente de certificación sobre el baseline real.
2. **BLOCKED — consentimiento:** foundation ordena por timestamp y UUID; 07 niega empates del timestamp, mientras 05/06 leen el estado base. Hace falta un orden autoritativo y política de revocación común antes de compartir evidencia. No se presenta la solución conservadora de 07 como reconciliación global.
3. **BLOCKED — DML de etapas:** foundation concede UPDATE(stage,last_request_id) a authenticated para su RPC INVOKER. El guard protege transiciones y tenant, pero DML directo no obliga expected_version. Revisar diseño y demostrar concurrencia/CAS en SQL directo sin resolverlo añadiendo SECURITY DEFINER sin revisión.
4. **BLOCKED — sourcing:** usa service_role y pool global solo staff. No tiene puente certificado de identidad/consentimiento ni grants por cliente a los candidatos core. Permanece deshabilitado por defecto y bloqueado en producción. Revisar también atomicidad de auditoría/cambios y revocación concurrente.
5. **BLOCKED — contratación:** el outbox de oferta aceptada 07 no dispone todavía de consumidor 08 con inbox UNIQUE(eventId), placement y ack atómicos. Una aceptación no demuestra contratación persistida ni habilita onboarding/facturación.
6. **Baseline QA ausente:** READ ONLY en garciloga-qa confirmó crm_accounts presente, talent_clients y talent_feature_flags ausentes. No se ejecutó DDL, no se crearon actores reales y no se tocó producción. Los asesores del baseline previo informan 110 INFO RLS sin política, 18 WARN funciones SECURITY DEFINER ejecutables por authenticated y 1 WARN protección de contraseñas filtradas deshabilitada; no son un análisis del esquema Talent todavía ausente. Ver qa-baseline.json y sus URLs de remediación.

## Comercial, legal y catálogo

Pendientes revisión STPS/trámite vigente, aviso de privacidad y derechos ARCO, retención/borrado y permisos por finalidad, contratos y aceptación electrónica, condiciones de garantía/reposición/rescisión y tratamiento equitativo. No cobrar colocación a candidatos. IVA/CFDI y precios Talent siguen como propuestas hasta validación comercial/legal/fiscal. No se modificaron planes Starter/Pro/Enterprise ni se crearon recursos/cobros Stripe.

Se conserva `lib/position-curricula/published.json` como única fuente de programas públicos; el archivo no cambia respecto de la base. No se activaron posiciones Prisma QA ni se publicaron programas nuevos. Simulaciones y recomendaciones mantienen sus límites sintéticos y revisión humana.

## Readiness y plan de cierre

**Listo para revisión:** composición de código, inventario de once frentes, runners/workflow, contratos/gates reforzados y evidencia local. **No listo para certificación integral ni producción:** puentes y riesgos enumerados, baseline QA real, Auth/PostgREST/Storage, E2E por ocho personas, Stripe TEST real, concurrencia integrada, accesibilidad exhaustiva y aprobaciones legal/comercial.

Primero cerrar contratos y puentes; después ensayar esquemas en branch QA desechable del baseline real, ejecutar advisors y concurrencia, aprovisionar actores sintéticos autorizados y correr los 240 casos con assertions UI/API/SQL. Repetir pruebas tras cada reconciliación. Importar registro/matriz a Nara cuando exista contrato del laboratorio; mientras tanto usar GitHub Actions y los arneses entregados.

No se fusionó a main, no se desplegó y no se aplicaron migraciones remotas. vercel.json mantiene git.deploymentEnabled=false. La rama de revisión no habilita cobros, flags ni publicación.

## Reversión

No hay estado remoto modificado que revertir. Abandonar la rama deja main y base intactas. Tras una futura integración, revertir los merges por primer padre en orden inverso y los commits de integración; mantener flags OFF. SQL solo en QA desechable: restaurar checkpoint comprobado, nunca borrar versiones aceptadas o ejecutar downs de foundation sobre datos reales. Detalle y comandos de QA: RUNBOOK.md.
