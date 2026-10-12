# V01–V09 · Expedientes de revisión experta del propietario · 12 octubre 2026

**Estado al 12/oct/2026: 1 de 9 rúbricas aprobadas individualmente (V01/A01 Customer Success); ocho pendientes (V02–V09).** Se conserva la aprobación editorial general previa de los nueve briefs. Los cierres restantes requieren decisión explícita del propietario sobre versión `proposal_2026_10_12_v1`. Su experiencia en operaciones SaaS es una fuente válida para pertinencia profesional y diseño pedagógico, pero no reemplaza prueba Auth/RLS real, revisión fiscal/legal, revisión experta ISO o una revisión independiente de la **entrega del propio alumno**.

Rúbricas vigentes: `docs/academy/garciloga4-A01-A09-individual-review.DRAFT.json`. Contraejemplos: `docs/academy/garciloga4-A01-A09-calibration-probes.DRAFT.json`. Dimensiones propuestas: evidencia 25%, razonamiento 25%, riesgo 20%, comunicación 15%, ejecución 15%; umbral orientativo 80/100, y error crítico bloquea aprobación. No se emiten certificados ni se cambia Coming soon.

## V01 — Customer Success: cartera en riesgo
**Dictamen del propietario: APROBADA la rúbrica de A01**, versión `proposal_2026_10_12_v1`, fecha 12/oct/2026 (CDMX), revisor: propietario de Garciloga; **observaciones: Sin observaciones adicionales**. Esta conformidad es sobre el diseño académico de la rúbrica presentada. La muestra de calibración y la revisión de entregas individuales siguen pendientes; ninguna traducción ni curso adicional se publica.
**Revisar:** segmentación comparable, baseline por cliente, churn vs adopción, three-way forecast (conservador/base/alto) y plan a 30/60/90. **Contraejemplo:** 21/30 usuarios activos son 70% de adopción de licencias, no 70% de NRR ni renovación probada. **Evidencia mínima:** cohorte/ventana, supuestos del forecast, mitigaciones y responsable. **Error crítico:** declarar renovación o ingreso cerrado por logins. **Pregunta al experto:** ¿es suficiente para un CSM que gestiona riesgos reales?

## V02 — Onboarding: implantación atrasada
**Revisar:** seis semanas de atraso, dos sucursales, bloqueo API, matriz roles, dependencias, aceptación firmada y rollback. **Contraejemplo:** capacitación al 100% no equivale a go-live. **Evidencia mínima:** hitos por sucursal, pruebas negativas de permisos, acta de aceptación y comunicado de atraso. **Error crítico:** autorizar acceso administrativo indiscriminado. **Pregunta:** ¿se parece a un rescate creíble de onboarding B2B?

## V03 — Account Management: renovación negociada
**Revisar:** base de 12 sedes, competidor 25% más barato, petición de 30% de descuento, autoridad para conceder, margen antes/después y valor no monetario. **Contraejemplo:** con base ficticia $450,000, costos directos $310,000 y 30% menos en ingreso, contribución directa queda $5,000, no utilidad neta. **Evidencia:** 3 propuestas, sensibilidad y aprobaciones. **Error crítico:** descuento contractual no aprobado.

## V04 — Customer Support: base de conocimientos
**Revisar:** 1,800 tickets mensuales, muestra por motivo, 2 artículos completos reproducibles, dueño de actualización y prueba de solución. **Contraejemplo:** lecturas de artículos no prueban deflexión efectiva ni CSAT. **Evidencia:** tickets anonimizados, artículos con casos positivos/negativos, indicadores con denominador. **Error crítico:** captura con identificadores o secretos.

## V05 — Technical Support: diagnóstico
**Revisar:** 600 escalaciones/mes, árbol de hipótesis para 401, logs redactados, reproducción, pruebas de autorización y criterio de escalación a ingeniería. **Contraejemplo:** un 401 no prueba fallo de credenciales. **Evidencia:** afectados/no afectados, pasos de reproducción, riesgos, rollback. **Error crítico:** elevar permisos globales o pedir contraseñas.

## V06 — Key Account Manager: comité de expansión
**Revisar:** base de 450 mil/año, potencial ficticio de 700 mil/año, mapa de cinco stakeholders, prueba de valor, restricciones de implementación, business case y fases. **Contraejemplo:** intención de champion != contrato firmado. **Evidencia:** mapa de decisores, métricas y escenarios. **Error crítico:** registrar ingreso potencial como contratado.

## V07 — Product Specialist: requerimientos
**Revisar:** pagos fraccionados, 22 señales de 60 observaciones, sesgo de la muestra, problema de cliente, criterios de aceptación, seguridad y rollout. **Contraejemplo:** 22 peticiones no prueban demanda universal. **Evidencia:** PRD, casos de uso, no objetivos, riesgos y pruebas. **Error crítico:** publicar feature de pagos sin validación de permisos o seguridad.

## V08 — Project Management: recuperación
**Revisar:** 14 clínicas, 85% del presupuesto gastado y 4 operativas; escenarios de rescate, pausa y reducción. **Control aritmético de caso ficticio:** con presupuesto de $180,000, gastado 85% = $153,000 y quedan $27,000; demanda de $30,000 rebasa remanente por $3,000 antes de pasivos. **Evidencia:** ruta crítica, escenarios, autoridad y presupuesto trazable. **Error crítico:** comprometer gasto fuera de autorización.

## V09 — Manager / Team Lead: capacidad
**Revisar:** 24 colaboradores, tres equipos, demanda +20%, dos ausencias prolongadas; calcular cobertura/capacidad efectiva, backlog, servicio, opciones de horarios y escalación. **Contraejemplo:** ocupar al 100% no significa productividad sostenible ni cumplimiento SLA. **Evidencia:** capacidad, costos, comunicaciones y tradeoffs. **Error crítico:** forzar sobrecarga insegura o discriminar trabajadores.

## Registro de dictámenes restantes (V02–V09 pendientes)
Para cada V02–V09 escribir:
- `caso` / `versión exacta`: Axx / proposal_2026_10_12_v1;
- `revisor` y `fecha CDMX`: pendientes;
- `decisión`: Aprobar / Corregir / Rechazar;
- `evidencia evaluada`: escenario, rúbrica, contraejemplo, errores críticos, traducciones;
- `observaciones y cambios`: detalle;
- `confirmación`: decisión explícita en conversación y registro en Notion/GitHub.

**Regla:** aprobar la rúbrica NO aprueba automáticamente la calificación de alumnos, una traducción, un certificado o su puesta en producción. No confundir revisión del propietario con revisor independiente de la entrega de un estudiante.
