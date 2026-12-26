# Orbit X · Excel personal autenticado — 28/10/2026

**PR:** #284, rama `feat/orbit-x-integral-20261028`, **DRAFT / NO MERGE / NO DEPLOY**.

## Entrega

- `/analytics/reports` expone dos descargas personales, **CSV** y **Excel (.xlsx)**, únicamente si el lector existente ha confirmado progreso, evidencia y el registro del usuario conectado.
- `GET /analytics/export?format=xlsx` usa el mismo `readOwnOrbitReport` con sesión viva y el mismo `personalAnalyticsRows` que CSV. El navegador no puede indicar `user_id`, organización ni fuente externa. `format` admite solo `csv` o `xlsx` (CSV por omisión). Los filtros duplicados, desconocidos y el alcance empresarial devuelven HTTP 400 **antes** de consultar los datos.
- La ruta declara `runtime='nodejs'` para la dependencia de compresión `node:zlib`. Cabeceras `private, no-store`, `Vary: Cookie`, `nosniff` y `noindex`.
- `lib/business-intelligence/export.mjs` extrae un escritor `xlsxTable` **del XLSX BI ya existente**, manteniendo la estructura ZIP y los tres formatos BI (`summary`, `detail` y `trend`) sin duplicar un motor. El escritor soporta filas con diferente número de columnas; los textos son celdas `inlineStr` (no fórmulas) y los valores seguros permanecen numéricos.
- El reporte personal contiene únicamente fecha, alcance personal, totales de actividades y competencias con nivel conocido o vacío, evidencias consideradas y objetivos. No añade historiales crudos, decisiones Prisma, razones privadas, registros de terceros ni métricas de equipos.

## Pruebas

`tests/orbit-x-personal-xlsx.test.mjs` comprueba:

1. Que se genere un ZIP XLSX con sus cinco entradas, hoja válida y tipos de dato correctos.
2. Que una competencia cuyo nombre empiece con una fórmula se guarde como texto literal; faltantes de evidencia siguen vacíos y no cero.
3. Que no se filtren campos arbitrarios privados, identificadores de terceros o consultas en nombre de otro usuario.
4. Que los formatos inválidos, repetidos y los alcances empresariales se rechacen antes de invocar al lector.
5. Que CSV siga siendo el formato por defecto y que los XLSX empresariales preexistentes sigan funcionando.

**Validación en este turno:** 15/15 verificaciones estáticas sobre los archivos remotos de GitHub. **Las pruebas de Node, el build, la prueba del binario con Excel, RLS y el despliegue no se han ejecutado aquí ni se dan por aprobados.** Para validar en checkout aislado:

```bash
node --test tests/orbit-x-personal-xlsx.test.mjs tests/orbit-x-analytics.test.mjs tests/business-intelligence-export.test.mjs
npm run typecheck
npm run build
```

## Alcance pendiente

`OX-33` permanece **partial** porque todavía no existe contrato autorizado para informes avanzados por equipo; no crearé exportaciones con datos de miembros de organizaciones sin las barreras anti-inferencia. **Cobertura global sin cambio: 29/38 = 76,3%; +0,0 puntos.** El PR sigue en borrador y producción no se modifica.

## Continuación maestra · Integridad e idiomas de exportación

Si un filtro válido deja al usuario sin fila propia o alguna de las fuentes obligatorias no está disponible, **ambos formatos responden 503** antes de generar un archivo. La comprobación existe en `readOwnOrbitReport` y se repite en el adaptador HTTP para evitar resultados engañosos incluso cuando se invoque directamente la ruta.

La exportación lee el idioma del contexto de sesión y traduce únicamente los **15 rótulos fijos del contenido** más el nombre de la hoja y los mensajes de error. No traduce títulos de competencias, cifras ni otra información personal. CSV y XLSX reciben el mismo traductor; el formato CSV sigue siendo el predeterminado. Se añadieron 20 entradas de soporte para cada idioma EN/PT/FR (16 claves nuevas y cuatro ya existentes).

Regresiones de `tests/orbit-x-personal-xlsx.test.mjs` y `tests/orbit-x-personal-report-i18n.test.mjs` disponibles para su ejecución en checkout. La integración de cuatro frentes tiene un preflight local de conflictos sin GitHub Actions en `scripts/orbit-x-workstream-preflight.mjs`. Documentación: `docs/orbit-x/workstreams/00-master-integration.md`. No se declara que la suite Node o la seguridad hayan pasado.
