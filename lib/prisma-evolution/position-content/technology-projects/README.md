# Prisma Evolution · Frente 3 — Tecnología y proyectos

**Estado: DRAFT / OFF.** 180 capítulos adicionales (30 por puesto, órdenes 7–36) para `developer`, `tech_support_l1`, `tech_support_l2`, `tech_support_l3`, `pre_sales` y `project_manager`. Simulaciones ficticias: los indicadores no miden productividad laboral real ni certifican competencias.

## Relación con PR #432

- Cada arco completo (`f3Arc(position)`) = las 6 etapas de `position-trees.ts` (órdenes 1–6, nivel 1, sin cambios) + 30 capítulos F3 (órdenes 7–36, niveles 2–6). Total 36 por puesto = 12 meses × `CHAPTERS_PER_MONTH` (3).
- El capítulo 7 de cada puesto lee las deudas `<puesto>_debt_5/6` de las etapas originales (eco `O`) y puede resolver sus hooks `<puesto>_audit_1..4`.
- No se modificó el motor (`lib/detroid/engine.ts`), el compilador, el runtime de temporadas, `causal-graph.ts`, `position-trees.ts`, contratos, migraciones ni rutas públicas.

## Archivos

| Archivo | Rol |
|---|---|
| `types.ts` | Contrato de autoría F3 (`ChapterSpec`, `PositionProfile`). |
| `builder.ts` | Convierte specs en `AuthoredChapter`; calendario causal, niveles y meses. |
| `developer.ts`, `tech-support-l1.ts`, `tech-support-l2.ts`, `tech-support-l3.ts`, `pre-sales.ts`, `project-manager.ts` | Contenido autoral por puesto: hilos causales y 30 capítulos. |
| `index.ts` | `f3Chapters`, `f3Arc`, `f3Manifest`, `f3LearningProjection`, `f3AggregateProjection`. |
| `fingerprints.json` | Bloqueo de huellas por `clave@versión`; cambiar contenido exige subir `F3_CONTENT_VERSION`. |

## Modelo causal

- Cada puesto define seis hilos (A–F) con significado profesional propio (p. ej. Developer A = cobertura de pruebas críticas; L3 C = integridad de datos; PM C = presupuesto y contingencia).
- La acción *expedite* de un capítulo **siembra** un hilo: bandera `<puesto>.<hilo>`, hook fechado al mes del siguiente eco y una lección.
- Un capítulo con **eco** abre el nodo `echo` (recuperación) solo si la bandera o su versión `.watch` siguen activas; si no, aparece `dividend` (la decisión anterior rinde frutos). La historia cambia según las decisiones realmente ejecutadas.
- En `echo`: `repair` limpia bandera y hook; `contain` (recuperación parcial) la sustituye por `.watch`, que vuelve a aflorar; `defer` la mantiene y suma riesgo.
- Las correcciones son **eventos nuevos**; los comandos y estados anteriores no se reescriben (verificado en pruebas).
- Riesgo acumulado: cada hilo abierto suma riesgo y resta capacidad al iniciar los capítulos siguientes (`initialWhen`).

## Dificultad longitudinal

| Nivel | Órdenes | Estructura añadida |
|---|---|---|
| 1 | 1–6 | Etapas originales de PR #432. |
| 2 | 7–12 | Apertura, eco/dividendo, complicación. |
| 3 | 13–18 | + rastreo de dependencias ocultas (requiere evidencia acumulada). |
| 4 | 19–24 | + diagnósticos contradictorios con prueba discriminante (requiere capacidad). |
| 5 | 25–30 | + incidente simultáneo con recursos limitados y efecto diferido intra-capítulo. |
| 6 | 31–36 | + tres estrategias defendibles (conservadora/equilibrada/audaz) con riesgos distintos. |

La capacidad inicial baja y el riesgo inicial sube con el nivel. Los deltas escalan 15% por nivel.

## Analítica

`f3LearningProjection` (privada, del propio participante): finalización, exposición a complejidad, decisiones, consecuencias diferidas enfrentadas/resueltas, recuperaciones parciales, aplazamientos, pruebas discriminantes, vínculos causales históricos, hilos abiertos y, por nivel, confianza media, proporción guiada y proporción de decisiones con razonamiento escrito ≥ 40 caracteres (evidencia revisable). `f3AggregateProjection` suprime grupos < 5 y rechaza mezclas de organizaciones; el llamador debe autorizar el alcance en servidor.

## Limitaciones conocidas

- **DRAFT**: requiere revisión profesional por puesto, traducción, QA editorial, autorización server-side de `positionKey`, RLS y UI antes de publicar.
- El ritmo de siembra/eco comparte una plantilla base (`F3_SCHEDULE`), ajustada por capítulo donde el sentido profesional lo exigía; los textos de nodos genéricos (eco, dividendo, conflicto, estrategia) se parametrizan con el contenido del puesto.
- Los hilos sembrados en el trimestre final (órdenes ≥ 31) pueden quedar como compromisos pendientes para la temporada siguiente (p. ej. PM 33 C y 35 D).
- Un intento guardado que terminó el arco de 6 etapas no abre automáticamente el capítulo 7 con `createSeasonService` (el servicio compartido solo abre el siguiente capítulo al terminar uno). Continuarlo requiere una operación server-side que no se implementó para no modificar el motor compartido. Su replay sí es idéntico.
- En el calendario de 36 capítulos el ejemplo del Developer ocurre en los meses 3, 3, 5, 7, 10 y 12 (las etapas originales ocupan los meses 1–2).

## Inventario de capítulos

Siembra/Eco: hilo causal sembrado por la acción rápida y hilo cuya consecuencia aflora (`O` = deudas de las etapas originales).

### Developer (`developer`) — indicadores ficticios: `reliability`, `maintainability`

| Orden | Mes | Nivel | Clave | Título | Siembra | Eco |
|---|---|---|---|---|---|---|
| 7 | 3 | 2 | `position-developer-x07` | Módulo de facturación | A | O |
| 8 | 3 | 2 | `position-developer-x08` | Integración con proveedor de correo | B | A |
| 9 | 3 | 2 | `position-developer-x09` | Reporte para finanzas | C | — |
| 10 | 4 | 2 | `position-developer-x10` | Campo obligatorio en clientes | D | B |
| 11 | 4 | 2 | `position-developer-x11` | Librería de fechas obsoleta | E | C |
| 12 | 4 | 2 | `position-developer-x12` | Lanzamiento de la app móvil | F | — |
| 13 | 5 | 3 | `position-developer-x13` | Refactorización del servicio de pagos | B | A |
| 14 | 5 | 3 | `position-developer-x14` | Caché para el catálogo | C | D |
| 15 | 5 | 3 | `position-developer-x15` | Motor de descuentos | A | E |
| 16 | 6 | 3 | `position-developer-x16` | Particionado de eventos | D | B |
| 17 | 6 | 3 | `position-developer-x17` | Migración a nuevo runtime | E | F |
| 18 | 6 | 3 | `position-developer-x18` | API pública para socios | F | C |
| 19 | 7 | 4 | `position-developer-x19` | Latencia en checkout | A | — |
| 20 | 7 | 4 | `position-developer-x20` | Inicio de sesión con proveedores externos | B | D |
| 21 | 7 | 4 | `position-developer-x21` | Pedidos duplicados en hora pico | C | A |
| 22 | 8 | 4 | `position-developer-x22` | Reducción de costos de nube | F | E |
| 23 | 8 | 4 | `position-developer-x23` | Fusión de bases de clientes | D | F |
| 24 | 8 | 4 | `position-developer-x24` | SDK de pagos versión mayor | E | B |
| 25 | 9 | 5 | `position-developer-x25` | Flujo de suscripciones | A | — |
| 26 | 9 | 5 | `position-developer-x26` | Separación del monolito | F | C |
| 27 | 9 | 5 | `position-developer-x27` | Auditoría de cumplimiento | E | F |
| 28 | 10 | 5 | `position-developer-x28` | Rotación de credenciales | B | D |
| 29 | 10 | 5 | `position-developer-x29` | Rediseño de búsqueda | C | E |
| 30 | 10 | 5 | `position-developer-x30` | Actualización obligatoria de base de datos | D | A |
| 31 | 11 | 6 | `position-developer-x31` | Plan de estabilización | A | F |
| 32 | 11 | 6 | `position-developer-x32` | Programa de bug bounty | B | E |
| 33 | 11 | 6 | `position-developer-x33` | Plataforma multiempresa | C | B |
| 34 | 12 | 6 | `position-developer-x34` | Consolidación de servicios | D | C |
| 35 | 12 | 6 | `position-developer-x35` | Release anual | A | D |
| 36 | 12 | 6 | `position-developer-x36` | Revisión anual y estrategia de recuperación | — | A |

### Technical Support L1 (`tech_support_l1`) — indicadores ficticios: `resolution`, `documentation`

| Orden | Mes | Nivel | Clave | Título | Siembra | Eco |
|---|---|---|---|---|---|---|
| 7 | 3 | 2 | `position-tech_support_l1-x07` | Restablecimiento de contraseña | A | O |
| 8 | 3 | 2 | `position-tech_support_l1-x08` | Error al descargar facturas | B | A |
| 9 | 3 | 2 | `position-tech_support_l1-x09` | Integración de calendario | C | — |
| 10 | 4 | 2 | `position-tech_support_l1-x10` | Cliente molesto por demoras | D | B |
| 11 | 4 | 2 | `position-tech_support_l1-x11` | Pregunta frecuente sin artículo | E | C |
| 12 | 4 | 2 | `position-tech_support_l1-x12` | Cambio de turno con casos abiertos | F | — |
| 13 | 5 | 3 | `position-tech_support_l1-x13` | Cambio de correo de la cuenta | B | A |
| 14 | 5 | 3 | `position-tech_support_l1-x14` | Pico de llamadas por actualización | C | D |
| 15 | 5 | 3 | `position-tech_support_l1-x15` | Mensaje de error desconocido | A | E |
| 16 | 6 | 3 | `position-tech_support_l1-x16` | Cliente con discapacidad auditiva | D | B |
| 17 | 6 | 3 | `position-tech_support_l1-x17` | Contraseñas por correo | E | F |
| 18 | 6 | 3 | `position-tech_support_l1-x18` | Encuesta de satisfacción baja | F | C |
| 19 | 7 | 4 | `position-tech_support_l1-x19` | Fallo de acceso masivo | A | — |
| 20 | 7 | 4 | `position-tech_support_l1-x20` | Solicitud de datos personales | B | D |
| 21 | 7 | 4 | `position-tech_support_l1-x21` | Caída durante la noche | C | A |
| 22 | 8 | 4 | `position-tech_support_l1-x22` | Cliente pide hablar con un ingeniero | F | E |
| 23 | 8 | 4 | `position-tech_support_l1-x23` | Campaña de phishing | D | F |
| 24 | 8 | 4 | `position-tech_support_l1-x24` | Clientes de un nuevo mercado | E | B |
| 25 | 9 | 5 | `position-tech_support_l1-x25` | Fallo de pagos en la aplicación | A | — |
| 26 | 9 | 5 | `position-tech_support_l1-x26` | Reapertura de tickets antiguos | F | C |
| 27 | 9 | 5 | `position-tech_support_l1-x27` | Nuevo sistema de tickets | E | F |
| 28 | 10 | 5 | `position-tech_support_l1-x28` | Ingreso de agentes nuevos | B | D |
| 29 | 10 | 5 | `position-tech_support_l1-x29` | Cliente amenaza con redes sociales | C | E |
| 30 | 10 | 5 | `position-tech_support_l1-x30` | Cambio de titular de cuenta | D | A |
| 31 | 11 | 6 | `position-tech_support_l1-x31` | Indicadores de primer contacto | A | F |
| 32 | 11 | 6 | `position-tech_support_l1-x32` | Incidente con riesgo de privacidad | B | E |
| 33 | 11 | 6 | `position-tech_support_l1-x33` | Revisión de identidad reforzada | C | B |
| 34 | 12 | 6 | `position-tech_support_l1-x34` | Fallo recurrente sin causa | D | C |
| 35 | 12 | 6 | `position-tech_support_l1-x35` | Reestructuración del escalamiento | A | D |
| 36 | 12 | 6 | `position-tech_support_l1-x36` | Revisión anual y plan de recuperación | — | A |

### Technical Support L2 (`tech_support_l2`) — indicadores ficticios: `diagnostic`, `recurrence_control`

| Orden | Mes | Nivel | Clave | Título | Siembra | Eco |
|---|---|---|---|---|---|---|
| 7 | 3 | 2 | `position-tech_support_l2-x07` | Sincronización de inventario | A | O |
| 8 | 3 | 2 | `position-tech_support_l2-x08` | Errores 500 intermitentes | B | A |
| 9 | 3 | 2 | `position-tech_support_l2-x09` | Integración con paquetería | C | — |
| 10 | 4 | 2 | `position-tech_support_l2-x10` | Usuarios sin acceso a reportes | D | B |
| 11 | 4 | 2 | `position-tech_support_l2-x11` | Error de conversión de moneda | E | C |
| 12 | 4 | 2 | `position-tech_support_l2-x12` | Regresión tras release | F | — |
| 13 | 5 | 3 | `position-tech_support_l2-x13` | Exportaciones lentas | B | A |
| 14 | 5 | 3 | `position-tech_support_l2-x14` | Webhooks perdidos | C | D |
| 15 | 5 | 3 | `position-tech_support_l2-x15` | Cambio de API del proveedor de correo | A | E |
| 16 | 6 | 3 | `position-tech_support_l2-x16` | Single sign-on corporativo | D | B |
| 17 | 6 | 3 | `position-tech_support_l2-x17` | Notificaciones duplicadas | E | F |
| 18 | 6 | 3 | `position-tech_support_l2-x18` | Release de emergencia | F | C |
| 19 | 7 | 4 | `position-tech_support_l2-x19` | Errores en conciliación bancaria | A | — |
| 20 | 7 | 4 | `position-tech_support_l2-x20` | Lentitud en una región | B | D |
| 21 | 7 | 4 | `position-tech_support_l2-x21` | Pagos rechazados | C | A |
| 22 | 8 | 4 | `position-tech_support_l2-x22` | Datos faltantes en reportes | F | E |
| 23 | 8 | 4 | `position-tech_support_l2-x23` | Caídas del job de facturación | D | F |
| 24 | 8 | 4 | `position-tech_support_l2-x24` | Integración con ERP | E | B |
| 25 | 9 | 5 | `position-tech_support_l2-x25` | Migración de clientes a nueva versión | A | — |
| 26 | 9 | 5 | `position-tech_support_l2-x26` | Incidente multicliente | F | C |
| 27 | 9 | 5 | `position-tech_support_l2-x27` | Nuevo conector de pagos | E | F |
| 28 | 10 | 5 | `position-tech_support_l2-x28` | Auditoría de accesos | B | D |
| 29 | 10 | 5 | `position-tech_support_l2-x29` | Fallas recurrentes de exportación | C | E |
| 30 | 10 | 5 | `position-tech_support_l2-x30` | Bug reproducible solo en producción | D | A |
| 31 | 11 | 6 | `position-tech_support_l2-x31` | Estrategia de recuperación de datos | A | F |
| 32 | 11 | 6 | `position-tech_support_l2-x32` | Problema de rendimiento recurrente | B | E |
| 33 | 11 | 6 | `position-tech_support_l2-x33` | Fin de soporte de una integración | C | B |
| 34 | 12 | 6 | `position-tech_support_l2-x34` | Permisos en nueva funcionalidad | D | C |
| 35 | 12 | 6 | `position-tech_support_l2-x35` | Informe anual de recurrencias | A | D |
| 36 | 12 | 6 | `position-tech_support_l2-x36` | Revisión anual y estrategia de recuperación | — | A |

### Technical Support L3 (`tech_support_l3`) — indicadores ficticios: `stability`, `data_integrity`

| Orden | Mes | Nivel | Clave | Título | Siembra | Eco |
|---|---|---|---|---|---|---|
| 7 | 3 | 2 | `position-tech_support_l3-x07` | Despliegue con error en producción | A | O |
| 8 | 3 | 2 | `position-tech_support_l3-x08` | Saldos inconsistentes | B | A |
| 9 | 3 | 2 | `position-tech_support_l3-x09` | Corrección masiva de datos | C | — |
| 10 | 4 | 2 | `position-tech_support_l3-x10` | Crecimiento del almacenamiento | D | B |
| 11 | 4 | 2 | `position-tech_support_l3-x11` | Respaldo sin verificar | E | C |
| 12 | 4 | 2 | `position-tech_support_l3-x12` | Postmortem pendiente | F | — |
| 13 | 5 | 3 | `position-tech_support_l3-x13` | Actualización del clúster | B | A |
| 14 | 5 | 3 | `position-tech_support_l3-x14` | Colas distribuidas degradadas | C | D |
| 15 | 5 | 3 | `position-tech_support_l3-x15` | Migración de base de datos | A | E |
| 16 | 6 | 3 | `position-tech_support_l3-x16` | Latencia en temporada alta | D | B |
| 17 | 6 | 3 | `position-tech_support_l3-x17` | Réplica retrasada | E | F |
| 18 | 6 | 3 | `position-tech_support_l3-x18` | Incidente de seguridad menor | F | C |
| 19 | 7 | 4 | `position-tech_support_l3-x19` | Bloqueos en base de datos | A | — |
| 20 | 7 | 4 | `position-tech_support_l3-x20` | Caída de un nodo de caché | B | D |
| 21 | 7 | 4 | `position-tech_support_l3-x21` | Inconsistencia entre servicios | C | A |
| 22 | 8 | 4 | `position-tech_support_l3-x22` | Límite de conexiones | F | E |
| 23 | 8 | 4 | `position-tech_support_l3-x23` | Recuperación ante desastre | D | F |
| 24 | 8 | 4 | `position-tech_support_l3-x24` | Degradación de rendimiento gradual | E | B |
| 25 | 9 | 5 | `position-tech_support_l3-x25` | Cambio de esquema concurrente | A | — |
| 26 | 9 | 5 | `position-tech_support_l3-x26` | Incidente de integridad de datos | F | C |
| 27 | 9 | 5 | `position-tech_support_l3-x27` | Migración a la nube | E | F |
| 28 | 10 | 5 | `position-tech_support_l3-x28` | Tráfico inesperado | B | D |
| 29 | 10 | 5 | `position-tech_support_l3-x29` | Corrupción de índice | C | E |
| 30 | 10 | 5 | `position-tech_support_l3-x30` | Incidente recurrente | D | A |
| 31 | 11 | 6 | `position-tech_support_l3-x31` | Recuperación de datos | A | F |
| 32 | 11 | 6 | `position-tech_support_l3-x32` | Ventana de recuperación con riesgo contractual | B | E |
| 33 | 11 | 6 | `position-tech_support_l3-x33` | Auditoría de integridad | C | B |
| 34 | 12 | 6 | `position-tech_support_l3-x34` | Arquitectura de resiliencia | D | C |
| 35 | 12 | 6 | `position-tech_support_l3-x35` | Informe anual de incidentes | A | D |
| 36 | 12 | 6 | `position-tech_support_l3-x36` | Revisión anual y estrategia de recuperación | — | A |

### Pre-Sales (`pre_sales`) — indicadores ficticios: `feasibility`, `commitment_fidelity`

| Orden | Mes | Nivel | Clave | Título | Siembra | Eco |
|---|---|---|---|---|---|---|
| 7 | 3 | 2 | `position-pre_sales-x07` | RFP con integración a ERP | A | O |
| 8 | 3 | 2 | `position-pre_sales-x08` | Demo para comité directivo | B | A |
| 9 | 3 | 2 | `position-pre_sales-x09` | Cuestionario de seguridad | C | — |
| 10 | 4 | 2 | `position-pre_sales-x10` | Dimensionamiento de infraestructura | D | B |
| 11 | 4 | 2 | `position-pre_sales-x11` | Función faltante | E | C |
| 12 | 4 | 2 | `position-pre_sales-x12` | Cierre con implementación | F | — |
| 13 | 5 | 3 | `position-pre_sales-x13` | Conector con sistema heredado | B | A |
| 14 | 5 | 3 | `position-pre_sales-x14` | Demo en vivo | C | D |
| 15 | 5 | 3 | `position-pre_sales-x15` | Requisito de cifrado | A | E |
| 16 | 6 | 3 | `position-pre_sales-x16` | Licitación pública | D | B |
| 17 | 6 | 3 | `position-pre_sales-x17` | Expansión de cliente existente | E | F |
| 18 | 6 | 3 | `position-pre_sales-x18` | Prueba de concepto extensa | F | C |
| 19 | 7 | 4 | `position-pre_sales-x19` | Integración con nube del cliente | A | — |
| 20 | 7 | 4 | `position-pre_sales-x20` | Benchmark competitivo | B | D |
| 21 | 7 | 4 | `position-pre_sales-x21` | Cumplimiento de datos personales | C | A |
| 22 | 8 | 4 | `position-pre_sales-x22` | Precio por volumen | F | E |
| 23 | 8 | 4 | `position-pre_sales-x23` | Demostración de IA | D | F |
| 24 | 8 | 4 | `position-pre_sales-x24` | Arquitectura para cliente estratégico | E | B |
| 25 | 9 | 5 | `position-pre_sales-x25` | Piloto con volumen real | A | — |
| 26 | 9 | 5 | `position-pre_sales-x26` | Demo con datos del cliente | F | C |
| 27 | 9 | 5 | `position-pre_sales-x27` | Auditoría técnica del cliente | E | F |
| 28 | 10 | 5 | `position-pre_sales-x28` | Migración desde competidor | B | D |
| 29 | 10 | 5 | `position-pre_sales-x29` | Cambio de roadmap | C | E |
| 30 | 10 | 5 | `position-pre_sales-x30` | Renovación con nuevos requisitos | D | A |
| 31 | 11 | 6 | `position-pre_sales-x31` | Propuesta con arquitectura antigua | A | F |
| 32 | 11 | 6 | `position-pre_sales-x32` | Demo para inversionistas | B | E |
| 33 | 11 | 6 | `position-pre_sales-x33` | Contrato marco multinacional | C | B |
| 34 | 12 | 6 | `position-pre_sales-x34` | Arquitectura de referencia | D | C |
| 35 | 12 | 6 | `position-pre_sales-x35` | Informe anual de compromisos | A | D |
| 36 | 12 | 6 | `position-pre_sales-x36` | Revisión anual y estrategia de recuperación | — | A |

### Project Manager (`project_manager`) — indicadores ficticios: `delivery`, `budget_health`

| Orden | Mes | Nivel | Clave | Título | Siembra | Eco |
|---|---|---|---|---|---|---|
| 7 | 3 | 2 | `position-project_manager-x07` | Plan maestro del programa | A | O |
| 8 | 3 | 2 | `position-project_manager-x08` | Petición del director comercial | B | A |
| 9 | 3 | 2 | `position-project_manager-x09` | Presupuesto del primer trimestre | C | — |
| 10 | 4 | 2 | `position-project_manager-x10` | Riesgo técnico detectado | D | B |
| 11 | 4 | 2 | `position-project_manager-x11` | Acuerdo entre áreas | E | C |
| 12 | 4 | 2 | `position-project_manager-x12` | Recurso compartido | F | — |
| 13 | 5 | 3 | `position-project_manager-x13` | Integración con sistema de nómina | B | A |
| 14 | 5 | 3 | `position-project_manager-x14` | Cambio regulatorio | C | D |
| 15 | 5 | 3 | `position-project_manager-x15` | Proveedor con sobrecosto | A | E |
| 16 | 6 | 3 | `position-project_manager-x16` | Reporte de avance | D | B |
| 17 | 6 | 3 | `position-project_manager-x17` | Stakeholder nuevo | E | F |
| 18 | 6 | 3 | `position-project_manager-x18` | Horas extra del equipo | F | C |
| 19 | 7 | 4 | `position-project_manager-x19` | Retraso de un equipo de desarrollo | A | — |
| 20 | 7 | 4 | `position-project_manager-x20` | Solicitudes del cliente interno | B | D |
| 21 | 7 | 4 | `position-project_manager-x21` | Revisión de presupuesto | C | A |
| 22 | 8 | 4 | `position-project_manager-x22` | Riesgo de proveedor | F | E |
| 23 | 8 | 4 | `position-project_manager-x23` | Negociación entre patrocinadores | D | F |
| 24 | 8 | 4 | `position-project_manager-x24` | Equipo distribuido | E | B |
| 25 | 9 | 5 | `position-project_manager-x25` | Dependencia entre proyectos | A | — |
| 26 | 9 | 5 | `position-project_manager-x26` | Cambio de alcance sin presupuesto | F | C |
| 27 | 9 | 5 | `position-project_manager-x27` | Sobrecosto en infraestructura | E | F |
| 28 | 10 | 5 | `position-project_manager-x28` | Entrega con riesgos no comunicados | B | D |
| 29 | 10 | 5 | `position-project_manager-x29` | Dos hitos estratégicos | C | E |
| 30 | 10 | 5 | `position-project_manager-x30` | Equipo con desgaste | D | A |
| 31 | 11 | 6 | `position-project_manager-x31` | Programa retrasado | A | F |
| 32 | 11 | 6 | `position-project_manager-x32` | Revisión de cartera | B | E |
| 33 | 11 | 6 | `position-project_manager-x33` | Presupuesto del próximo año | C | B |
| 34 | 12 | 6 | `position-project_manager-x34` | Negociación final con stakeholders | D | C |
| 35 | 12 | 6 | `position-project_manager-x35` | Cierre del programa | A | D |
| 36 | 12 | 6 | `position-project_manager-x36` | Revisión anual y estrategia de recuperación | — | A |
