# Garciloga · lote del próximo despliegue preparado SOLO COMO BORRADOR INERTE

**Corte:** 12/oct/2026, PR #64 [rama integración](https://github.com/Garciloga/codezero/pull/64), SHA de código y documentos evaluada `440df54659a971cd413525752724cef898771910`.
**Estado autorizado por el propietario:** pasar *únicamente* el subconjunto que ya tiene CI validada a **`BORRADOR_LISTO_PARA_PAQUETE_INERTE`**. Esto NO equivale a desplegable para usuarios, permiso de fusionar la PR completa ni autorización para publicar, iniciar Stripe Live, SQL productivo o activar flags.

### Fuentes de evidencia
- [Build + navegador Chromium/Firefox/WebKit: SUCCESS](https://github.com/Garciloga/codezero/actions/runs/38236975089).
- [Security: SUCCESS](https://github.com/Garciloga/codezero/actions/runs/38236975270), GitGuardian: SUCCESS.
- Rúbricas A01–A09: 9/9 decisiones humanas de diseño aprobadas; las **9 calibraciones de respuestas siguen PENDING**, como consta en `docs/academy/garciloga4-A01-A09-calibration-probes.DRAFT.json`.
- Los tests actuales son mayormente motores puros, código sintético, páginas con flags OFF y revisiones estáticas. No sustituyen Auth/RLS en dos empresas reales, contenido por idioma ni pruebas físicas Android.

### Lista blanca para el paquete INERTE
- **K01: Motor de simulación Faro** — `BORRADOR_LISTO_PARA_PAQUETE_INERTE`; fuente: `lib/garciloga4-simulation.ts`; QA: `tests/garciloga4-simulation.test.mjs`, `tests/garciloga4-longitudinal-pilot.test.mjs`.
- **K02: Conexión sintética entre cursos** — `BORRADOR_LISTO_PARA_PAQUETE_INERTE`; fuente: `lib/garciloga4-cross-course.ts`; QA: `tests/garciloga4-cross-course-integration.test.mjs`.
- **K03: Motor de simulación WFM** — `BORRADOR_LISTO_PARA_PAQUETE_INERTE`; fuente: `lib/garciloga4-wfm.ts`; QA: `tests/garciloga4-wfm.test.mjs`.
- **K04: Service Desk y conocimiento ficticios** — `BORRADOR_LISTO_PARA_PAQUETE_INERTE`; fuente: `lib/garciloga4-synthetic-workbench.ts`, `docs/academy/garciloga4-synthetic-workbench-content.DRAFT.ts`; QA: `tests/garciloga4-synthetic-workbench.test.mjs`, `tests/garciloga4-draft-fixture-isolation.test.mjs`.
- **K05: Matrices de riesgo GRC sintéticas** — `BORRADOR_LISTO_PARA_PAQUETE_INERTE`; fuente: `lib/garciloga4-synthetic-workbench.ts`; QA: `tests/garciloga4-synthetic-workbench.test.mjs`.
- **K06: CRM y KAM ficticios** — `BORRADOR_LISTO_PARA_PAQUETE_INERTE`; fuente: `lib/garciloga4-synthetic-workbench.ts`; QA: `tests/garciloga4-synthetic-workbench.test.mjs`.
- **K07: Roleplays guionizados sin API** — `BORRADOR_LISTO_PARA_PAQUETE_INERTE`; fuente: `lib/garciloga4-synthetic-workbench.ts`; QA: `tests/garciloga4-synthetic-workbench.test.mjs`.
- **K08: Simulador de Git, issues y PR** — `BORRADOR_LISTO_PARA_PAQUETE_INERTE`; fuente: `lib/garciloga4-synthetic-workbench.ts`; QA: `tests/garciloga4-synthetic-workbench.test.mjs`.
- **K09: Tres postmortems ficticios** — `BORRADOR_LISTO_PARA_PAQUETE_INERTE`; fuente: `lib/garciloga4-synthetic-workbench.ts`; QA: `tests/garciloga4-synthetic-workbench.test.mjs`.
- **K10: Políticas privadas de portafolio y revisión** — `BORRADOR_LISTO_PARA_PAQUETE_INERTE`; fuente: `lib/garciloga4-draft-governance.ts`; QA: `tests/garciloga4-draft-governance.test.mjs`.
- **K11: Motor de feedback educativo privado** — `BORRADOR_LISTO_PARA_PAQUETE_INERTE`; fuente: `lib/garciloga4-learning-feedback.ts`; QA: `tests/garciloga4-learning-feedback.test.mjs`.
- **K12: Rúbricas automáticas bloqueadas e informes finales** — `BORRADOR_LISTO_PARA_PAQUETE_INERTE`; fuente: `lib/garciloga4-draft-academic-policy.ts`, `lib/assessment-debrief.ts`, `lib/assessment-development-feedback.ts`; QA: `tests/garciloga4-draft-academic-policy.test.mjs`, `tests/assessment-debrief.test.mjs`, `tests/garciloga-next-release-integration.test.mjs`.
- **K13: Inicio por rol desactivado** — `BORRADOR_LISTO_PARA_PAQUETE_INERTE`; fuente: `app/inicio/page.tsx`; QA: `tests/garciloga-next-release-integration.test.mjs`.
- **K14: Vista Faro privada desactivada** — `BORRADOR_LISTO_PARA_PAQUETE_INERTE`; fuente: `app/internal/faro-lab-preview/page.tsx`; QA: `tests/garciloga4-preview-gate.test.mjs`.
- **K15: Nueve rúbricas profesionales versionadas** — `BORRADOR_LISTO_PARA_PAQUETE_INERTE`; fuente: `docs/academy/garciloga4-A01-A09-individual-review.DRAFT.json`, `docs/academy/garciloga-V01-V09-owner-review-20261012.DRAFT.md`; QA: `tests/garciloga4-master-decisions.test.mjs`, `tests/garciloga-freeze-release-integrity.test.mjs`.
- **K16: Controles técnicos y guías de QA** — `BORRADOR_LISTO_PARA_PAQUETE_INERTE`; fuente: `scripts/garciloga-real-tenant-readonly-check.mjs`, `docs/operations/drafts/GARCILOGA_CIERRE_FASE0_20261012.md`; QA: `tests/garciloga-real-tenant-readonly-check.test.mjs`.

### Interpretación técnica obligatoria
1. **No fusionar PR #64 completa como una única liberación segura**: contiene más de 90 archivos y migraciones/rutas que no han superado las pruebas Auth/RLS y de usuario final. Solo la lista blanca se considera candidata técnica apagada.
2. `BORRADOR_LISTO_PARA_PAQUETE_INERTE` significa **archivo/lógica de simulación listo para ser empaquetado exclusivamente sin activación**. El término `LISTO_PARA_DESPLIEGUE_PUBLICO` se mantiene **FALSO** para los 72 ítems.
3. El recurso con rutas internas (K13 y K14) debe conservar `GARCILOGA_ROLE_HOME` y `GARCILOGA_FARO_INTERNAL_PREVIEW` OFF por defecto, y K12 mantiene `GARCILOGA_ASSESSMENT_DEBRIEF` y `GARCILOGA_ASSESSMENT_FEEDBACK` OFF.
4. No volver a pedir nueve dictámenes de rúbrica ya concedidos. El bloqueo académico real se limita a calibrar nueve respuestas ejemplo, conectar progreso/entregas reales, revisar traducciones ES/EN y pruebas de finalización.
5. No declarar pagos, datos entre organizaciones, reinicios, certificados, Android APK, iOS, empleabilidad ni marketing público como preparados para activación.
6. Después de cualquier modificación de la rama, la CI del nuevo SHA debe superar los checks; la evidencia de `440df54659a971cd413525752724cef898771910` no acredita automáticamente commits futuros.

### Diferencia respecto al corte previo
- Antes: 1/9 rúbricas aprobadas, luego 9/9 tras decisión del propietario; el **cambio nuevo de este corte** es la clasificación explícita de **16 componentes internos** listos para *paquete inerte en borrador* después de comprobar CI final.
- Las 9 rúbricas profesionales pasan como documentos aprobados en borrador, sin habilitar una sola oferta académica.
- Se mantienen en **cero** los módulos listos para uso público. No se ha retirado ninguna de las dependencias de seguridad, pagos, Android, idiomas o rollback.
- Se reserva Stripe Test y B01–B10 para el martes 13 de octubre de 2026.

Documento asociado: [lista blanca machine-readable](./garciloga-next-deploy-inert-whitelist-20261012.DRAFT.json). No borrar artefactos no incluidos; conservarlos en borrador bloqueado.
