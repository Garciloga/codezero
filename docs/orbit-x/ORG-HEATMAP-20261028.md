# Orbit X · Mapa de calor empresarial de actividad diaria

**Corte:** 28/10/2026 · PR maestro #284 (DRAFT) · Ruta: Analytics → Tendencias.

## Implementación y fuente

El mapa es una presentación relativa de `activity_events` por **día UTC** para **toda la organización autorizada**. No registra ni consulta eventos nuevos: lee exclusivamente los puntos `OrbitBusinessView.trend` ya proyectados por `orbitBusinessView` desde el BI en vivo. La página que lo integra conserva la comprobación de sesión, rol y organización; no aparece un nuevo endpoint, filtro de equipo, parámetro de persona, llamada a Supabase ni dato individual.

`organizationActivityHeatmap(data)` verifica rango de 1 a 180 días, secuencia UTC continua y valores enteros seguros no negativos. Diferencia explícitamente:

- `null` = **sin observación**, nunca cero;
- `0` = **cero eventos observados**;
- `1..4` = cuatro intervalos de **intensidad relativa** frente al máximo observado dentro del periodo.

En una escala completamente sin observaciones no se construye una curva ficticia. Si todos los días registran cero, todos se muestran como cero. La escala cambia con el máximo de cada periodo: los colores **no son comparables entre periodos**. La respuesta incluye solo día UTC, nivel y total de días observados; no incluye cantidad exacta de eventos, `organizationId`, nombres de equipos, `user_id`, `team_id` ni árbol de decisiones.

En la UI, cada celda comunica su estado con texto además de color. El mapa tiene título accesible, fechas `<time dateTime>`, tabla cromática verde de la marca, espacio adaptable al ancho móvil y traducción en español, inglés, portugués y francés.

## Código y comprobaciones

- `lib/orbit-business-heatmap.ts`
- `app/components/orbit-business-heatmap.tsx`
- `app/components/orbit-business-panel.tsx`
- `app/components/orbit-surface.module.css`
- `tests/orbit-x-business-heatmap.test.mjs`

Se añadieron cinco pruebas Node para el contrato, la secuencia temporal, ceros frente a ausencia, escalas relativas, accesibilidad y traducciones. La ejecución aislada de la función real tomada del commit GitHub y despojada de anotaciones de tipos pasó **10/10** casos. La lectura posterior a GitHub superó **11/11 comprobaciones estáticas** y confirmó 12 claves de idioma sin ausencias en cada uno de EN/PT/FR. **Esto no constituye un `node --test`, Next build, revisión de navegador o prueba de Android WebView aprobados.**

## Límite de privacidad: OX-30 sigue parcial

El contrato BI v1 admite datos de toda la organización, no una segmentación por equipos con supresión de grupos pequeños y protección ante ataques por diferencias. Este mapa no expone un desglose nuevo: visualiza con menos precisión un dato de agregado diario que ya estaba permitido en Tendencias. No es una certificación de anonimato ni autoriza una visualización por equipos/personas. Para completar OX-30 se requiere contrato de grupo seguro, revisión RLS y privacidad anti-inferencia, además de pruebas funcionales.

**Operación:** ningún cambio en producción, Stripe, Supabase remoto, roles o configuración de GitHub Actions. Los PR #284-287 siguen separados y en borrador.


## Integridad temporal, estado vacío y calendario semanal

Un refuerzo del proyector exige ahora fechas ISO `YYYY-MM-DD` válidas, con año distinto de cero, y la **coincidencia exacta** entre `from`, `to` y el número de días. Antes no verificaba explícitamente `to`, aunque la vista de origen ya la comprobaba; ahora el proyector también falla cerrado ante un objeto manipulado o defectuoso. Se han añadido regresiones para fecha de fin incorrecta, 30 de febrero, mes 13 y año cero. La evaluación aislada del código real cubrió también cambios de mes y de año y el 29 de febrero: **12/12 resultados esperados**.

Para periodos sin **ninguna observación** no se dibuja una cuadrícula repleta de casillas vacías: se muestra un estado accesible `role="status"`, localizado en EN/PT/FR. Los días con cero eventos medidos siguen contando como observación válida y se muestran normalmente.

La visualización de periodos largos usa una **cuadrícula de calendario de siete filas, de lunes a domingo UTC**, con una columna por semana y desplazamiento horizontal acotado al mapa. El contenedor `role="region" tabindex="0"` permite desplazarse con teclado; las fechas y las etiquetas textuales permanecen visibles. A diferencia de una lista vertical de 180 tarjetas, la altura está limitada a siete filas; el máximo de 180 días ocupa hasta 27 columnas según el día inicial. Se añadieron pruebas sintéticas del cálculo de posiciones en semanas, años y días bisiestos. Las pruebas de navegador, lector de pantalla y Android WebView **siguen pendientes**.

La auditoría más reciente de acciones GitHub observó tres workflows completos con `failure` (`CodeZero CI`, `CodeZero Security`, `Release certification evidence`), jobs sin pasos visibles y logs no descargables (404 `BlobNotFound` en los tres jobs consultados). **La causa no está confirmada**. No se alteraron workflows, facturación ni runners.
