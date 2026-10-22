# Garciloga 360° · Bloque 5 — Expansión

Corte: 2026-10-22. Fuente: roadmap oficial de seis bloques en Notion.

## Orden de implementación

| Fase | Función | Reutilizar | Criterio de cierre |
| --- | --- | --- | --- |
| 5.1 | Conocimiento / recursos | /help, /guides/companies, /positions, /role-skills | Directorio buscable multilingüe, sin índice privado; QA móvil |
| 5.2 | Comunidad y mentorías | /community, /mentoring | Consentimiento, moderación, reportes y retiro verificados |
| 5.3 | Empleabilidad y movilidad interna | /growth, /employment-kit, /portfolio | Brechas y evidencias reales; acceso multiempresa seguro |
| 5.4 | Integraciones y API | Motor F7 y roles | Scopes, idempotencia, auditoría, contratos y pruebas |
| 5.5 | Importación | /teams/[organizationId]/import | Validar filas, permisos, errores, seguridad y RLS |
| 5.6 | Marketplace | Entitlements y módulos | Catálogo con licencias, precios/IVA aprobados antes de cobros |
| 5.7 | Plataforma transversal | Logs y operaciones | Rendimiento, telemetría con privacidad, límites y seguridad |
| 5.8 | IA modular FUTURA | Sin activar Tutor IA | Diseño del contrato; NO activar proveedores ni gastos |

**Bloque 6 separado:** el buscador de vacantes externas con evaluación del artefacto de Claude no se duplica aquí.

## Lote implementado: fase 5.1

- `lib/expansion/resource-catalog.mjs` y `.d.mts`: nueve recursos existentes, filtrado por categoría y términos sin tildes, copys ES/EN/PT/FR. Sin índice de documentos de empresas ni usuarios.
- `app/resources/page.tsx`: ruta nueva autenticada `/resources`, búsqueda GET, formulario accesible, estados vacíos, etiquetas de permisos, tarjetas adaptativas. No enlazar aún desde navegación principal.
- `tests/expansion-resource-catalog.test.mjs`: seis pruebas de contratos. Ejecutadas en sandbox aislado: 6/6 PASS.
- Sin SQL, Stripe, API externa, IA o cambios a producción.

## Puertas de QA

1. `/resources` sin sesión redirige a `/login`.
2. E2E por sesión/plan: cada destino conserva la autorización del backend.
3. Zoom/teclado/lector de pantalla y anchuras 320, 360, 390, 412 px, Android real.
4. `npm run typecheck`, `npm test` y `npm run build` del checkout de la rama (NO EJECUTADOS aún).
5. Preview Vercel y revisión antes de cualquier merge; no tocar PR #76 ni Stripe Live.

**Estado:** implementación parcial de 5.1 en rama separada, PR DRAFT. No certificada, ni fusionada, ni desplegada.

## Siguiente lote

Añadir acceso contextual al centro desde navegación por rol después de QA; probar filtros y permisos en sesiones reales. Después avanzar 5.2 sin duplicar moderación y 5.3 sin confundir empleabilidad interna con vacantes externas.
