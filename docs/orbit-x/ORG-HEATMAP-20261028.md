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
