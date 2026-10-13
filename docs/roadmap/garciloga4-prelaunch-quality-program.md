# Garciloga 4.0 — plan de implementación académica y técnica · BORRADOR

**Estado:** diseño de calidad + código inicial de investigación en PR #59. Ninguna de las 27 propuestas se considera publicada por incluirse aquí. Marketing de octubre suspendido, ventana condicional noviembre 2026.

## Principios de producto aprobados
- Aprender por puesto en problemas de verdad simulados, no por velocidad de completar casillas.
- **Sin límite artificial de duración**: la dificultad surge de desempeños comprobables, nuevas variantes, proyectos y dominio progresivo. No ralentizar clases ni aprobar de forma deliberadamente imposible para forzar renovaciones.
- Cada trayectoria requiere definición de competencias, material didáctico profundo, ejemplos resueltos, pruebas prácticas, alternativas justificadas, revisión humana en decisiones críticas, feedback explicable y oportunidades de mejora.
- Ningún usuario pierde su progreso ni sus evidencias cuando termina el periodo de pago. Free retiene el alcance gratuito; premium se reactiva tras confirmar el cobro. El acceso depende de periodo comprado, no del cambio de mes calendario.
- El propietario usa entornos y datos de prueba aislados. No activar integraciones externas pagadas o un gasto de IA sin presupuesto aprobado.

## Sistema académico común: niveles, evidencia, revisión
Se reutilizan los 15 niveles y las 9 rutas existentes. Las 27 capacidades **son experiencias transversales**, no 27 nuevas rutas ni otro motor de calificaciones.
Por cada competencia de nivel:
1. Marco conceptual con condiciones de uso, excepciones, anti-patrones y datos de entrada.
2. Ejemplo completamente trabajado, incluyendo cálculos reproducibles y posibles soluciones correctas alternativas.
3. Práctica guiada con una herramienta real de la plataforma, no respuesta automática.
4. Caso adversarial con información incompleta, rol explícito, presión, SLA/contrato, riesgos y dependencias.
5. Evidencia persistente: documento, configuración, análisis, plan, ticket, diff o decisión argumentada.
6. Revisión usando rúbrica versionada; discusión razonada sobre qué cambió, efecto siguiente y límites.
7. Proyecto/capstone con varios sistemas y verificación humana independiente.
8. Variantes equivalentes y repetición espaciada después de error; no bloquear indefinidamente por un solo fallo.

**Rúbrica modelo 100 puntos (ajustable editorialmente por actividad):** Diagnóstico y evidencia 25, razonamiento y alternativas 20, ejecución técnica 20, impacto/riesgo/costo 15, documentación/handoff 10, autocrítica y respuesta al feedback 10. Un error crítico de seguridad, privacidad o fraude impide certificar sin revisión; no sustituir al revisor humano por puntajes de IA. Puntuaciones no miden personalidad o capacidad laboral general.

**Profundidad de las rutas:** fundamentos (L1–3), aplicación guiada (L4–6), autonomía y procesos cruzados (L7–9), casos críticos (L10–12), dirección/evaluación sistémica (L13–15). Una unidad solo se acredita si demuestra la competencia propia del nivel; repetir texto de otro puesto no cuenta como contenido nuevo.

## 27 experiencias: criterio de aceptación individual
| ID | Experiencia | Entregable observable | Veto crítico / condición de calidad |
|---|---|---|---|
| P01 | Service Desk + documentación | Ticket clasificado, escalado, SLA e FAQ firmada | No cerrar incidentes sin prueba de resolución |
| P02 | GRC Lab | Matriz inherente/residual, controles, evidencias y auditoría | No confundir procedimiento documentado con control probado |
| P03 | KAM Enterprise | Mapa de sponsors, plan de cuenta, forecast de renovación | No autorizar descuentos ni promesas sin poder |
| P04 | Portafolio | Evidencias privadas con rúbrica y consentimiento granular | Nunca publicar datos de cliente/NDA |
| P05 | Peer Review | Dictamen verificable sobre evidencia ajena anonimizada | Identidad moderada, acoso/abuso reportable |
| P06 | IA conversacional | Diálogo con criterio, empatía, resolución y recap | IA no certifica sola competencias profesionales |
| P07 | GitHub | Commits y PR con tests, review y log de cambios | Repositorios ajenos inaccesibles por defecto |
| P08 | Analítica personal | Mapa longitudinal basado en al menos 2 evidencias por señal | Sin inferir rasgos personales con datos insuficientes |
| P09 | Sandbox SaaS | Configuración CRM/Helpdesk reparada en espacio aislado | OAuth mínimo, no producción ajena |
| P10 | Roleplay síncrono | Acta de sesión, rúbrica y debrief con consentimiento | No grabación sin consentimiento |
| P11 | Post-mortems | Línea de tiempo, causa raíz, lecciones y plan preventivo | No usar incidentes confidenciales sin permiso |
| N01 | Gemelo digital | Estado de empresa persistente con causalidad/versiones | Replay idempotente, aislamiento multiempresa |
| N02 | War room asimétrico | Timeline de incident commander, handoffs y acuerdos | No revelar el contexto privado de otro rol |
| N03 | WFM | Forecast intervalado, AHT, turnos, ocupación, shrinkage, SLA/costo | Prohibido prometer SLA usando fórmula de capacidad simple |
| N04 | Crisis pública | Página de status, comunicado y correo ejecutivos | No ETA inventada ni divulgar información privada |
| N05 | No-code/low-code | Workflow diseñado, test positivo y negativo, rollback | No ejecutar automatizaciones externas sin autorización |
| N06 | Auditoría inversa | Hallazgos priorizados, evidencia y plan correctivo | No acusar incumplimiento sin norma y evidencia |
| N07 | Caja negra | Hipótesis, preguntas útiles, pruebas y causa raíz | Preguntas revelan datos según permisos |
| N08 | Contratos cuantitativos | Margen, uplift, descuentos, cláusulas y approvals | No alterar contratos reales |
| N09 | Metacognición/sesgos | Reflexión comparativa de evidencia y revisión de decisión | No psicometría ni afirmaciones sobre personalidad |
| N10 | Museo de errores | Retos espaciados con variación y resultado histórico | No manipular nota retroactivamente |
| N11 | Handover | Transferencia de turno con datos, dueño, ETA y pendientes | No pérdida deliberada de información esencial |
| N12 | API/white-label | Contrato OpenAPI, claves por tenant y control de costos | Aislamiento y rate-limit certificados antes de apertura |
| N13 | Open Badges | Credencial firmada, emisor, evidencia, revocación | La firma no demuestra por sí sola aptitud profesional |
| N14 | Micro-pasantía | Brief real, supervisión y feedback del socio | Acuerdos, privacidad, derechos laborales aplicables |
| N15 | Bienestar/carga mental | Plan de capacidad y gestión de guardias sostenible | Nunca diagnosticar burnout de personas |
| N16 | Matching ATS | Consentimiento opt-in, filtros transparentes y revocación | Nunca selección laboral automática opaca |

## Arquitectura compartida
- **Motor de simulación**: identificador/versionado de empresa, reloj simulado, eventos de decisión y efectos cruzados con replay determinista. Primer prototipo local en `lib/garciloga4-simulation.ts`. Persistencia, RLS y sincronización pendientes.
- **Motor de capacidad**: forecast por intervalos, variabilidad, AHT, shrinkage, ocupación, colas y simulación. Estimador determinista ya prototipado **no predice SLA**.
- **Motor de evidencias**: reutilizar entregas/proyectos/feedback/rúbricas; firmas y compatibilidad Open Badges en un release futuro.
- **Laboratorios**: módulos de tickets, documentación, CRM, automatización, contratos, riesgos y métricas comparten dataset sintético.
- **Roles y visibilidad**: Soporte, CS, Onboarding, Ingeniería, Legal, Comunicación, Finanzas, Liderazgo y auditor. El war room no debe compartir información que su rol no permite.
- **Conectores**: Notion, GitHub, Helpdesk y CRM sólo en OAuth autorizado, alcance mínimo, test tenant y desconexión verificable.

## Validaciones antes de cada exposición pública
- CI build/TypeScript/unit/DB; Chrome/Firefox/WebKit; Android con dispositivo real; WCAG AA; ES/EN/PT/FR con revisor nativo.
- RLS cruzado: alumno A no lee empresa B, mentor no ve notas privadas, reviewer no concede certificación sin permiso, owner sólo ejecuta reset en demo.
- Stripe Test: paid/failed/past_due/canceled/trialing/renewal/annual/plan-change/seat-change, webhook replay/reordenado, ciclo pagado en UTC y visibilidad de banner, datos preservados. Dashboard y APIs no deben confiar en `plan_name` sin vencimiento.
- Evaluaciones: pruebas con respuestas buenas/parciales/conflictivas, criterios independientes y experto del puesto; equivalencia entre versiones, alternativas defendibles.
- Costes: presupuestos por módulo, logs de gasto y límites; no suscribir proveedores sin autorización.
- QA comercial: prometer sólo funciones verificadas, medición de utilidad, piloto controlado antes del marketing.

## Priorización de ingeniería
1. Lote de baja dependencia: auditoría inversa, caja negra, handover, crisis y cálculo contractual con casos propios.
2. Primeros simuladores: Service Desk, WFM, GRC y KAM + panel personal y portafolio privado.
3. Gemelo persistente y War Room guionizado; pruebas de consistencia longitudinal/seguridad.
4. IA conversacional, Peer Review, sesiones en vivo, GitHub, No-Code y sandbox SaaS externos.
5. Open Badges interoperable, API Enterprise, matching y micro-pasantías (condicionadas a socios).
No mover una propuesta a `Hecha` hasta código final probado, revisión humana y despliegue aprobado.

## Facturación y acceso continuo
La rama de investigación [PR #59](https://github.com/Garciloga/codezero/pull/59) incorpora política de vencimiento **feature flag OFF por defecto** y banner. *NO está completa*: producción no contiene `profiles.paid_access_until`, falta backfill Stripe, gate consistente de cuotas/RPC/RLS, QA Stripe Test y pruebas E2E. El prototipo no se debe desplegar ni activar.
El SQL de análisis está en `docs/drafts/2026-10/garciloga4-paid-period-schema.DRAFT.sql` fuera de migraciones ejecutables. Los límites mensuales actuales se gestionan por mes calendario; el derecho de acceso debe derivarse del periodo exacto comprado (mes/anual) y renovarse sólo tras confirmación del pago.
