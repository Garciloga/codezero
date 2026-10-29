# Orbit X · Comparativa organizacional autorizada

Fecha: 28/10/2026 · PR maestro #284 · Sin despliegues

## Funcionalidad añadida

La vista **Analytics → Tendencias**, cuando se consulta una empresa con permisos de administrador/propietario, presenta una comparativa de **dos periodos UTC consecutivos** y de igual longitud con cuatro series canónicas:
- Usuarios activos al corte (snapshot, personas).
- Usuarios registrados al corte (snapshot, personas).
- Eventos de actividad (flujo, eventos).
- Personas activas en plantilla (snapshot, personas).

Esta vista obtiene exclusivamente la proyección `OrbitBusinessView` desde `orbitBusinessView`; la fuente `loadBIReport` ya exige sesión y permisos organizacionales. No se agregan llamadas adicionales, no se crea un servicio RLS nuevo, ni se serializan observaciones detalladas, equipos, cohortes, identidades o decisiones privadas de Prisma.

`organizationComparisonRows()` permite solo cuatro claves conocidas, rechaza duplicados y claves ajenas y conserva el significado exacto de los valores recibidos. Únicamente muestra una variación porcentual si el servicio BI ya la declaró `comparisonStatus === 'valid'` con ambas medidas disponibles; no recalcula cocientes ni fabrica ceros cuando falta información. Las columnas incluyen unidades, cobertura actual/anterior y el estado de la comparación.

La presentación `OrbitBusinessComparison` es un componente servidor, con encabezados accesibles `scope=col`/`scope=row`; reutiliza la superficie y scroll responsive ya existente. Traduce desde el idioma autorizado de sesión con `serverTranslator`, incluidos motivos de comparación, y conserva nombres y unidades canónicas.

## Evidencia y límites

- `lib/orbit-business-comparison.ts`: proyección minimizada y tipos.
- `app/components/orbit-business-comparison.tsx`: tabla responsive y estados.
- `app/components/orbit-business-panel.tsx`: conexión **solo a la sección Tendencias**.
- `tests/orbit-x-business-comparison.test.mjs`: verificación de dos periodos, cuatro claves, valores/variación, datos ausentes, origen/tenant no permitido, privacidad, rótulos y navegación.
- Catálogos EN/PT/FR actualizados con 21 claves revisadas por idioma. Se inspeccionó que no faltan rótulos estáticos ni estados de comparación.
- Se ejecutaron **10 comprobaciones aisladas de la función real de proyección** cargada de GitHub y todas fueron conformes; **no es un resultado de `node --test` en un checkout completo**.

**Condiciones para ver datos:** BI en vivo aprobado y lectura autorizada a nivel de empresa, con datos de la vista aprobada. Si la fuente no está configurada o no cumple contrato, la pantalla conserva el mensaje de no disponibilidad existente.

**No se considera completo OX-44.** La comparación agrupada por equipos sigue bloqueada hasta contar con un contrato corporativo expreso contra inferencias, poblaciones pequeñas y comparaciones diferenciales. No se ha habilitado una forma alternativa de visualizar personas o revelar información de otros usuarios.

**No hay merge, despliegue ni cambio en Stripe o Supabase remoto.** La compilación Next, la suite Node y CI siguen pendientes de ejecución.


## Refuerzo de exportaciones empresariales

Se revisó el adaptador HTTP de `/api/bi/[organizationId]/export` para aplicar dos condiciones adicionales sin crear rutas nuevas:

- **Denegar antes de leer:** las solicitudes `scope=detail&mode=live` que carezcan de los permisos de segmentos de la organización reciben `403 LIVE_DETAIL_NOT_APPROVED` **antes de invocar** `loadBIReport`. No evita la autorización obligatoria de sesión en el servicio; es un rechazo adicional que previene lecturas innecesarias.
- **Contrato temporal completo:** tanto CSV como Excel requieren que la fuente devuelva el mismo `from`, `to`, `days`, `previousFrom` y `previousTo` calculados por `periodBounds()`. Si divergen, se devuelve `503 REPORT_UNAVAILABLE` sin enviar un archivo que mezcle periodos.

Se ampliaron pruebas en `tests/business-intelligence-http.test.mjs` que comprueban que la denegación no llama al lector y que alteraciones de la ventana temporal no producen descargas, también en CSV de tendencias y Excel de resumen.

Se evaluaron bloques del adaptador HTTP obtenidos directamente de GitHub con fuentes y respuestas simuladas: **3 de 3** solicitudes sin permiso negadas sin lectura y **9 de 9** coincidencias/discordancias de fechas, fuente, tenant y segmento clasificadas como se esperaba. **No se ejecutó el `node --test` completo, ni un Postgres real, ni el build Next.**

La funcionalidad de comparativas corporativas sigue basada en el agregado organizacional certificado; estos cambios no habilitan segmentos, cohortes ni información individual.


## Validación adicional de variaciones

La proyección `organizationComparisonRows` impide mostrar variaciones porcentuales si una fuente BI defectuosa devuelve `comparisonStatus='valid'` con **base anterior cero**, cambio no finito o una caída inferior a -100% para conteos no negativos. Los valores de conteo originales no se alteran y la variación pasa a `—` para evitar explicaciones aritméticas falsas. Se añadieron pruebas de regresión; **6 de 6** escenarios aislados de la función real pasaron, entre ellos la caída legítima del -100%.

En conjunto, el adaptador de exportación rechaza detalle sin permiso antes de la lectura, valida ambos rangos UTC antes de generar archivos y no envía `Content-Disposition` ante datos inválidos. La interfaz de comparativas y las descargas **no añaden** acceso por equipo ni personal. La suite completa, el build Next, Postgres y Android siguen pendientes de ejecución.


## Consistencia de estados y cobertura en Analytics

La comparación de periodos ahora presenta un **resumen de cobertura**: cuántos de los cuatro indicadores autorizados permiten una variación válida. Se muestra `Sin cobertura disponible` cuando el origen no ha informado una pareja de días, en lugar de la leyenda ambigua `— días`. Estos rótulos tienen traducciones EN/PT/FR sin introducir campos de identificación.

Se corrigió una inconsistencia preexistente: cuando el servicio BI devuelve `comparisonStatus=valid` pero el denominador es cero, falta una de las medidas, el porcentaje no es finito o indica una caída imposible inferior a -100%, ahora **tanto el resumen de indicadores como la tabla de Tendencias** explican el motivo correcto (`zero_baseline`, `missing_previous`, `missing_current`, `unsafe_ratio`) y no muestran el porcentaje. No se calculan porcentajes alternativos ni se sustituyen ausencias por cero.

Archivos: `lib/orbit-bi-view.ts`, `lib/orbit-business-comparison.ts`, `app/components/orbit-business-comparison.tsx` y `tests/orbit-x-business-comparison.test.mjs`. Verificación aislada de nueve escenarios sobre la proyección de comparación, 9/9 conformes; el conjunto de pruebas Node/Next y la revisión visual real permanecen sin ejecutar. OX-44 se mantiene **partial** porque no se ha aprobado la comparación por cohortes/equipos.


## Presentación móvil de la comparación empresarial

Se añadió una presentación específica de **Analytics → Tendencias** para teléfonos y Android WebView, sin modificar las rutas de navegación globales de F3.

- En escritorio (>640 px), continúa la tabla semántica de seis columnas, con encabezados de fila/columna, datos y contexto temporal UTC.
- En pantallas de hasta 640 px, los mismos cuatro elementos de `organizationComparisonRows(data)` se muestran como tarjetas de una columna o cuadrícula adaptable, con encabezados, valores anterior/actual, variación, cobertura y estado. El texto explicativo de las fechas UTC permanece visible también en móvil.
- En pantallas inferiores a 380 px, la información dentro de cada tarjeta pasa a una sola columna para evitar números amontonados.
- Al imprimir, se usa la tabla completa, incluso si se imprime desde un navegador estrecho.
- **Ambas versiones comparten la misma proyección autorizada, construida una sola vez en el servidor**. No se agregan `fetch`, llamadas a Supabase, identificaciones personales ni lógica de permisos cliente. La leyenda de variaciones ausentes conserva su estado, no reemplaza los valores con cero.

Archivos: `app/components/orbit-business-comparison.tsx`, `app/components/orbit-surface.module.css` y `tests/orbit-x-business-comparison.test.mjs`. La inspección de lectura posterior a GitHub validó **11/11 contratos estructurales** (clases CSS, reutilización del DTO, render móvil/escritorio, disponibilidad de fechas, impresión y ausencia de consultas nuevas). Son verificaciones estáticas; aún **no** se ha hecho una revisión de navegador real/Android WebView ni compilación Next de la integración.
