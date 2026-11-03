# Talent Intelligence y Digital Workforce Twin — frente 09

Rama: `feature/talent-09-intelligence`. Dependencia: #455, contrato v1.0.0,
SHA `7cded714d9df9e1c1fc1682ddff297ede9ee14ae`. PR apilado sobre
`ccr-18ea941f-7a6j0j`; cambiar base a main después de integrar la fundación.
No se modifican contratos core, autorización compartida ni migraciones del frente 01.
No se aplicó SQL remoto, no se activaron flags y no se modificó producción.

## Superficies y datos

- `/talent/inteligencia`: dashboard observado, planner por departamento/posición,
  radar de demanda y puestos críticos, matching explicable, brechas, alternativas,
  reporte ejecutivo, historial y exportación JSON explícitamente autorizada.
- `/api/talent/intelligence`: lectura RLS por organización y **cliente CRM**,
  simulación, guardado, reproducción y descarga con auditoría append-only.
- Motor determinista `lib/talent/intelligence/engine.ts`, transporte inyectable
  `http.ts`, adaptador de sesión `server.ts`. No llamadas a un modelo generativo.
- `scripts/talent-09/schema.sql`: propuesta aditiva para adopción/versionado por
  el frente 01. No es una migración de producción. Incluye rollback de QA.

| Capacidad solicitada                         | Implementación y límites                                                                                                                                                                                                                       |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dashboard / Hiring Intelligence Benchmark    | Vacantes, aperturas, postulaciones y conversión por cohortes con eventos observados; referencia interna del cliente seleccionado.                                                                                                              |
| Demand Radar / Workforce Planner / Twin      | Carga por grupo, capacidad por persona, horizonte 1–60 meses y multiplicador explícito 0–20. No pronóstico estadístico.                                                                                                                        |
| Matching / brechas / Academia                | Competencias canónicas, nivel 1–4, evidencia mínima de tres observaciones, objetivos y pesos declarados. Desconocido permanece null. Ruta a `/positions?position=…` con autorización propia de Academia; sin inscripción automática.           |
| Disponibilidad                               | Conteo agregado declarado y fechado; null cuando falta. No se infiere disponibilidad del mercado ni se consulta PII de candidatos.                                                                                                             |
| Posiciones críticas / pérdida clave          | Revisión cuando falta capacidad o quedan como máximo una persona en el grupo; pérdidas agregadas, sin inferir riesgo individual.                                                                                                               |
| Crecimiento / demanda futura / departamentos | Necesidad adicional por grupo y departamento bajo el escenario declarado. No suma cargas de unidades distintas entre departamentos.                                                                                                            |
| Rotación                                     | Salidas / plantilla promedio, período y fuente autorizados; no anualiza ni predice renuncias individuales. Importación opcional.                                                                                                               |
| Promoción / reorganización                   | Transferencias conservan personas y descuentan capacidad del origen; se muestra backfill. Preparación del destino requiere validación humana.                                                                                                  |
| Contratar vs capacitar                       | Costo de alta + salarios del horizonte vs costo incremental de formación y personas preparables. Capacitar no crea plantilla ni productividad automáticamente.                                                                                 |
| Contratar vs automatizar                     | Capacidad automatizada y costo total cotizado declarados. No decide reemplazar personas. No imputa ahorros sin hipótesis.                                                                                                                      |
| Salary & Market Intelligence                 | Rangos internos de vacantes separados por moneda, sin asumir periodicidad. Importación opcional de cohortes salariales anuales, geografía y fuente, mínimo cinco observaciones, mediana exacta; sin extrapolación ni feeds externos ficticios. |
| Indicadores / tiempo / costos / fuentes      | Tiempo observado postulación→hired y conversiones con denominadores. Agregados autorizados importables por fuente canónica: costos por contratación, conversión y tiempos con procedencia propia. No se suman monedas o cohortes.              |
| Reporte / exportación / historial            | Informes con fórmula, versión, supuestos, fuente, fecha y límites. Guardado inmutable; últimos 50 registros; replay desde inputs versionados; descarga del informe reconstruido y evento de auditoría obligatorio.                             |

El catálogo `lib/position-curricula/published.json` es la única lista de posiciones
permitidas (nueve). `CompetencyKey` de `lib/competency-matrix.ts` verifica las claves
de competencias. No se reutiliza una puntuación de simulación educativa como
productividad, desempeño laboral o preparación para una promoción.

CRM y posiciones se consultan mediante las tablas del contrato compartido;
`talent_clients` delimita la empresa, no basta con `organization_id` de la agencia.
La analítica de reclutamiento usa datos existentes y paginación completa. La
estructura y las competencias laborales se importan como agregados autorizados;
**no existe sincronización automática con nómina ni lectura de empleados de una
empresa cliente desde la agencia**. El puente con analítica empresarial es esta
entrada con procedencia, no una transferencia implícita de datos educativos.

## Modelo y explicabilidad

Por grupo: `personas = actuales + altas − pérdidas + entradas − salidas`;
`demanda = carga base × multiplicador`; `capacidad = personas × capacidad individual

- capacidad automatizada`; `brecha = max(0, ceil((demanda − capacidad) / capacidad individual))`.
  La hipótesis es capacidad lineal. No hay probabilidades, elasticidad aprendida ni
  validación predictiva afirmada. No se mezclan cargas de diferentes unidades.

Matching = media ponderada de `min(1, observado/objetivo)` exclusivamente sobre
competencias con evidencia suficiente. Se muestran cobertura y contribuciones;
una cobertura parcial no se presenta como evidencia completa. Los objetivos son
declarados por el administrador, no estándares salariales o de contratación.

Los resultados de simulación están marcados `hypothetical`. Rotación y benchmarks
importados se marcan `observed` dentro de una sección separada. La autorización de
un administrador no acredita por sí misma la veracidad de una fuente: corresponde
verificar referencia, muestra, fecha, geografía, licencia y limitaciones antes de
usar el informe. Ningún dato de fixture se incluye como estadística comercial.

## Autorización y privacidad

OFF por defecto: `TALENT_ENABLED=1`, core del tenant, `TALENT_INTELLIGENCE_ENABLED=1`
y fila `talent.intelligence=true`. Kill switches compartidos conservados.
Acceso owner mediante `requireTalent(...,'billing.read','talent.core')` y comprobación
explícita del rol hasta que frente 01 publique permiso dedicado. Recruiter,
hiring_manager y candidate quedan denegados. Sesión verificada en cada operación;
no se leen roles de user_metadata y no se usa service_role para los datos.

Scope validado en API, motor, queries y FKs compuestas. Exportar exige owner actual,
cliente activo, opt-in explícito y auditoría persistida antes de descargar. POST
exige Origin exacto; cuerpo limitado a 128 kB por streaming y campos permitidos.
Sin actualizaciones o borrado de historial desde authenticated; suspensión y
desactivación de membresía revocan acceso por las funciones de la fundación.
Historial inválido/de otra empresa o versión desconocida no se exporta.

No se consultan nombres, correos, CV, candidatos o empleados identificables.
El formulario pide grupos, no personas; campos desconocidos/sensibles se rechazan.
Las etiquetas y referencias libres deben mantenerse sin datos personales: no se
afirma detectar automáticamente PII dentro de texto libre. Al cambiar empresa se
limpian resultados, formularios y autorizaciones y se descartan respuestas antiguas.
Sin almacenamiento local, inferencias sensibles o decisiones laborales definitivas.

## QA y activación

Ejecutado localmente con Node 24.19.0:

```sh
node --experimental-strip-types tests/talent-intelligence.test.mjs
node scripts/talent-09/db-check.mjs
npm run test:talent
npm run test:talent:db
npm run typecheck
npm install --prefix /tmp/talent-browser-tools --ignore-scripts esbuild@0.25.12
CHROMIUM_PATH=/usr/bin/chromium TALENT_ESBUILD_PATH=/tmp/talent-browser-tools/node_modules/esbuild/lib/main.js node --experimental-strip-types scripts/talent-09/browser-check.mjs
```

11 pruebas dominio/HTTP; tres escenarios completos (duplicar demanda, perder
capacidad clave, promoción con backfill); costos, nulos, procedencia, aislamiento,
CSRF, cuerpo excesivo, replay, autorización y auditoría de exportación. PostgreSQL
PGlite con SQL real de la fundación y extensión: dos tenants, cliente de otro tenant,
segundo cliente del mismo tenant, roles denegados, actor falsificado, historial
append-only, suspensión y rollback/reaplicación sin afectar foundation. Regresión
foundation: nueve contratos y trece bloques DB.

Navegador Chromium: componente React y handler HTTP reales con repositorio y
autorización de fixture; tres recorridos, guardar/replay/exportar, limpieza al cambiar
cliente y cero errores JS/overflow en 320/390/768/1440 px. Capturas y resultado en
`docs/talent/evidence/talent-09/`. Esto **no certifica Auth/Supabase reales ni routing
completo Next**. La prueba DB usa el baseline mínimo de #455. Workflow propio sin
despliegue; su estado remoto debe consultarse, no inferirse de resultados locales.

Antes de integrar: adopción del esquema por frente 01 con bump contractual,
baseline real, asesores de seguridad, QA de Auth/PostgREST y concurrencia reales,
revisión humana de fuentes y de accesibilidad. No activar en producción. No se
ejecutó build completo ni se afirma sincronización con proveedores de mercado.
