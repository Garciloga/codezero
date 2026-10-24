# Garciloga 360° · Cierre de contenido — 2026-10-24

Rama `ccr-d36c70b9-b10vg5`, basada en `main` @ `6ed09ed`. **Ningún contenido de este lote está publicado ni conectado a calificaciones, certificados ni cobros.**

## Inventario de los 15 cursos solicitados

| # | Curso | Fuente | Estado anterior | Estado actual |
|---|---|---|---|---|
| 1 | Retención | practice-packs/retention.json (8 niveles) | Borrador con 72 textos `undefined` | Borrador corregido, pendiente de revisión |
| 2 | Upsell | upsell.json (8) | Borrador con 48 `undefined` | Borrador corregido |
| 3 | Cross-sell | cross-sell.json (8) | Borrador con 48 `undefined` | Borrador corregido |
| 4 | QBR y revisión ejecutiva | next-20261011.json (ficha) | Solo ficha editorial | **Paquete nuevo**: 5 niveles, 15 unidades, 75 prácticas |
| 5 | Forecast y pipeline | ficha | Solo ficha | **Paquete nuevo** 5/15/75 |
| 6 | Discovery y objeciones | ficha | Solo ficha | **Paquete nuevo** 5/15/75 |
| 7 | Laboratorio de métricas | metrics-lab.json (5) | Borrador con 30 `undefined` | Borrador corregido |
| 8 | Detector de red flags | red-flags.json (8) | Borrador con 72 `undefined` | Borrador corregido |
| 9 | Conversaciones difíciles | ficha | Solo ficha | **Paquete nuevo** 5/15/75 |
| 10 | Incidentes y crisis | ficha | Solo ficha | **Paquete nuevo** 5/15/75 |
| 11 | Escritura profesional | ficha | Solo ficha | **Paquete nuevo** 5/15/75 |
| 12 | IA aplicada al puesto | ai-at-work.json (5) | Borrador | Sin cambios (sin defectos detectados) |
| 13 | Idioma profesional | professional-languages.json (5) | Borrador | Sin cambios |
| 14 | GRC avanzado | grc-advanced.json (15) | Borrador | Sin cambios |
| 15 | Casos por industria (SaaS, fintech, logística, retail) | ficha | Solo ficha | **Paquete nuevo** 5/15/75 |

Totales de paquetes de práctica (borrador, solo propietario): 19 cursos, 351 unidades, 1.755 prácticas (antes 12 / 246 / 1.230).

## Qué contiene cada paquete nuevo
Por unidad: principio, caso trabajado, cálculo con datos sintéticos independientes (valor esperado calculado en `scripts/author-next-practice-packs.py`), procedimiento de 8 pasos, error típico, 5 prácticas (auditoría de evidencias, cálculo, decisión encadenada, entregable, defensa), rúbrica 5×20, errores críticos, revisión humana obligatoria y `publication.enabled=false`. Umbral por nivel 80→90; nivel 5 es capstone.

## Validación ejecutada (real)
- `npm run typecheck`: sin errores.
- `npm test`: 1153/1153 PASS (incluye `tests/draft-practice-next-packs.test.mjs`, nuevo: estructura, IDs únicos, longitudes mínimas, rúbricas, ausencia de `undefined` en todos los paquetes, registro solo en módulo `server-only`).
- `npm run build`: ver informe final de la sesión.

## No hecho / bloqueado (requiere intervención)
- Revisión académica humana de los 19 paquetes: **no realizada** (no se inventan dictámenes).
- Traducciones EN/PT/FR: `beta-pending`; no se generó traducción automática.
- Expansión a 15 niveles (`FIFTEEN_LEVEL_TOPICS`) de los 7 cursos nuevos: pendiente; requiere banco de estrategias en `lib/draft-branch-scenarios.ts`.
- 8 laboratorios avanzados, rutas, A01–A09 y calibraciones: no modificados en este lote; no auditados a fondo.
- Notion, Supabase de producción y APK: sin cambios.
- PR #140 (Zona #76) abierto desde 2026-10-19, desfasado respecto a `main`; no se usó.
