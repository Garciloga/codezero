# Prisma Evolution 2.0 · Frente 2 — Comercial y Liderazgo (DRAFT)

150 capítulos adicionales (5 puestos × 30), órdenes 7–36, meses 3–12, tres por mes.
Las seis etapas del PR #432 (`position-trees.ts`) quedan intactas como órdenes 1–6 (meses 1–2).

## Auditoría de las seis etapas existentes

| Orden | Mes | Función editorial en la trayectoria de 36 |
|---|---|---|
| 1 | 1 | Diagnóstico; su atajo planta `<puesto>_debt_1`, que el capítulo 7 retoma |
| 2 | 1 | Tensiones |
| 3 | 1 | Dependencias; primera recuperación posible |
| 4 | 2 | Consecuencias |
| 5 | 2 | Crisis combinada |
| 6 | 2 | Integración; puede cerrar `debt_1` antes del F2 (ruta alternativa) |

## Modelo causal

- Una opción `plant` crea una bandera y un hook con el mes del primer capítulo que la retoma.
- Un `echo` sólo existe para quien tiene la bandera: cambia las métricas iniciales y abre un nodo de consecuencia.
- Ese nodo permite **reparar** (limpia bandera y hook) o **contener** (la consecuencia sigue y vuelve a aparecer).
- `f2CausalMap(puesto)` lista dónde se planta y dónde vuelve cada consecuencia.

Cadenas principales:
- **Account Manager:** descuento (mes 1/3) → Prado cita a Norte (4) → margen congelado (6) → presupuesto de servicio (8) → auditoría (9) → crisis combinada (11) → corrección en la renovación (12). Alternativas: precio por volumen, caso de valor (prueba en mes 5) o política publicada.
- **KAM:** concesión global → Helios pide trato equivalente → erosión de cartera → cascada a cuentas medianas → renegociación del contrato marco.
- **SDR/BDR:** reuniones sin calificar → rechazos de la AE → confianza del pipeline → reasignación de territorio → recalificación de fin de año.
- **Account Executive:** excepción de precio no autorizada → rechazo de finanzas → precedente → comité que confronta promesas → renovación.
- **Manager / Team Leader:** horas extra → desgaste de Valeria → riesgo de salida → falta de capacidad → crisis de confianza → compromisos que hay que reparar.

## Medición (`f2Progress`)

Mide por separado: capítulos completados, complejidad vivida (nivel + consecuencias enfrentadas), consecuencias creadas, enfrentadas, recuperadas y contenidas.
`academicRubric` siempre es `null`; la calidad académica sólo sale de `f2RubricSummary` con al menos dos revisores independientes (mediana por criterio, sin puntuación global).
Nada de esto es desempeño laboral ni sirve para contratar o promover.

## Pendientes editoriales (antes de pasar a in_review)

1. Revisión profesional por puesto (AM, KAM, SDR, AE, liderazgo) de la verosimilitud de cifras y diálogos.
2. ~~Preguntas finales rotadas~~: los 150 capítulos tienen su propia pregunta final (`chapter-followups.ts` para 7–33 y `fo` para 34–36).
3. ~~Cierres repetidos~~: la retrospectiva del capítulo 36 ya es distinta en cada puesto. Falta revisión profesional.
4. Variantes: `team_leader` y `admin` reciben una opción propia del puesto, y también `new` (pedir apoyo estructurado) y `senior` (jugada de más alcance y más riesgo). Falta revisión profesional.
5. Traducción `en`, revisión de sesgos y lenguaje inclusivo.
6. Persistir `positionKey` con autorización del servidor, RLS y E2E antes de cualquier ruta pública.
