# Nara · inventario externo de programación (lectura, 2026-11-05)

Origen: consultas autorizadas de solo lectura a Buffer y Metricool.
No se creó, editó, eliminó, importó ni republicó contenido.
Los estados descritos son los reportados por cada plataforma en la consulta, **no son comprobantes de publicación real**.

## Conexiones vistas
- Buffer organización `6aebe46b95256ef5ab1d9eba`: un canal de LinkedIn, página Garciloga, channel ID `6aebe4a5e29c69a17167edfc`, conectado.
- Metricool marca `7325810` (Garciloga): Facebook, Instagram y TikTok; zona horaria `America/Mexico_City`.
- En esta observación Metricool no reportó un canal de LinkedIn; Buffer no reportó Facebook, Instagram ni TikTok.

## Publicaciones pendientes/programadas al consultar
Todas las fechas son **hora de Ciudad de México**.

| Proveedor | Red | ID externo | Fecha/hora | Estado remoto |
| --- | --- | --- | --- | --- |
| Buffer | LinkedIn | `6aebe98fbc551efdea39dd3e` | 6 nov 2026 · 14:35 | scheduled |
| Metricool | Facebook | `417208950` | 5 nov 2026 · 10:30 | PENDING |
| Metricool | Facebook | `417209239` | 7 nov 2026 · 11:00 | PENDING |
| Metricool | Facebook | `417209259` | 10 nov 2026 · 09:30 | PENDING |
| Metricool | Facebook | `417209277` | 12 nov 2026 · 10:15 | PENDING |
| Metricool | Instagram | `417270107` | 5 nov 2026 · 17:45 | PENDING |
| Metricool | TikTok | `417270242` | 6 nov 2026 · 18:00 | PENDING |

Total = **7 publicaciones existentes en servicios externos**. Buffer y Metricool continúan gestionándolas bajo sus configuraciones actuales. No se trata de siete entradas en la nueva cola interna Nara: QA quedó con cero registros internos.

## Reconciliación segura
- `lib/nara/external-reconciliation.ts` introduce un decisor puro de solo lectura.
- La cobertura debe ser completa, fresca, por proveedor/red/cuenta canónica; si falta algún proveedor, devuelve `missing_coverage`.
- Coincidencias exactas de contenido normalizado en la misma red y cuenta canónica se señalan como `possible_duplicate`.
- Si no se encuentran coincidencias, el resultado es **`manual_review_required`**, nunca autorización para publicar o repetir.
- El texto es insuficiente para validar imagen/video, citas de medios, publicaciones transformadas o duplicados semánticos; se requiere revisión humana.
- Este inventario es una fotografía del momento: **no sustituye la consulta remota en tiempo real inmediatamente anterior a una acción futura**.

## Pendientes
1. Verificar y registrar `accountIdentity` por red/cuenta a partir del identificador social real.
2. Crear adaptadores de lectura paginados y con comprobación de frescura de Buffer y Metricool; manejar credenciales exclusivamente en servidor.
3. No habilitar el worker hasta tener comprobantes reales, idempotencia o conciliación de resultado incierto, más autorización final del propietario.
