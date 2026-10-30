# Prisma — Mapa de decisiones del equipo (base inicial)

Issue: #333. **Código inicial / vista de ejemplo**, no autorización para producción.

## Entregado
- Proyección pura `lib/detroid/team-decision-map.ts`: secuencia real y conexiones causales observadas; alternativas **inmediatas elegibles** mostradas exclusivamente como siluetas, sin etiquetas ni IDs internos. `recordedAt` procede de un diario confiable en la futura implementación corporativa.
- Vista Orbit X para PC y Android: `app/components/prisma-team-decision-map/team-decision-map.tsx`, zoom, selección y panel lateral, con CSS responsive.
- Ruta privada `/analytics/prisma/equipo/decisiones?empresa=UUID` y enlace condicionado en analítica del equipo.
- Caso de **demostración sintético** de 7 meses, claramente identificado y desconectado de todos los historiales de empleados.
- Pruebas de seguridad de DTO y elegibilidad: `node --test tests/prisma-team-decision-map.test.mjs`.

## Habilitar SOLO la vista sintética en un preview aislado
Se requieren las dos banderas del servidor:
```text
CODEZERO_PRISMA_ANALYTICS=1
CODEZERO_PRISMA_TEAM_DECISION_MAP_PREVIEW=1
```
Ambas están apagadas por defecto. La nueva pantalla requiere una sesión y el scope activo `prisma_analytics_scope` (lectura de equipo), con verificación antes y después de proyectar.

## No incluido y bloqueadores de producción
1. **Ningún historial real de empleado está conectado.** El repositorio de intentos personal `supabase-attempt-repository.ts` acepta únicamente `organizationId === null` y bloquea lecturas de terceros.
2. Falta crear/validar un diario de intentos corporativos con vinculación explícita `organizationId/teamId/memberId`, consentimiento/aviso aplicable, versiones inmóviles de escenario, fechas reales por evento y políticas RLS.
3. Implementar endpoint/servicio corporativo separado; autorizar organización, miembro, equipo y rol en cada lectura; 404 uniforme; revocar en caliente; comprobación transaccional, paginación, no-store, límites de grafos y protección frente a exfiltración.
4. Añadir navegación por capítulo y periodo, traducciones es/en/pt/fr, zoom/minimapa avanzado y comparativas de equipo; etiquetas de competencias solo si hay evidencia realmente revisada.
5. Complementar las pruebas con aislamiento entre empresas, prueba de revocación, test de no-escape de escenarios y revisión de seguridad del endpoint ANTES de activar con datos reales.

## Invariantes
- El frontend nunca recibe escenario crudo, comandos, condiciones, puntuaciones, motivos libres del empleado, alternativas no tomadas ni consecuencias pendientes.
- Las siluetas representan solo elecciones inmediatas que **sí eran elegibles en el paso que ocurrió**, no ramas futuras fabricadas.
- No se derivan evaluaciones laborales, rankings ni certificaciones de una simulación.
- Este trabajo permanece en un **PR DRAFT**, sin merge ni deploy.

> El mockup aprobado de 7 meses es una referencia visual; esta base utiliza 7 pasos ficticios (uno por mes). Las cifras 22 decisiones, 8 competencias y 75% eran ilustrativas, no métricas verificadas ni datos de empleados.
