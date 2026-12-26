# Riesgos y puntos de integración (Frente 1)

Cambios **deliberadamente no realizados** porque tocan áreas compartidas; requieren revisión de integración.

| # | Punto | Estado | Propuesta |
|---|---|---|---|
| 1 | Navegación global | No modificada | Añadir entrada "Business Operations" para roles con membresía; navegación local ya existe |
| 2 | Notificaciones globales | Bandeja local | Adaptar `business_ops_notifications` al centro de notificaciones/email existente |
| 3 | Escaneo periódico de plazos | Manual (botón para líderes, RPC `business_ops_scan_alerts`) | Cron en `vercel.json` / `app/api/cron` (configuración global) |
| 4 | `npm test` / `prebuild` / `ci.yml` | No modificados | Workflow propio `.github/workflows/business-operations.yml`; sumar al CI global en integración |
| 5 | Directorio de miembros | `business_ops_directory(org)` expone nombre visible, rol y puesto de miembros activos **de la propia organización** a cualquier miembro (necesario para asignar responsables) | Confirmar con Identidad/RH; la RLS de `organization_memberships` sigue intacta |
| 6 | Onboarding de People Development (`onboarding_milestone_confirmations`) | Coexisten | Unificar hitos 30/60/90 o enlazar ambos flujos |
| 7 | Traducciones pt/fr | Caen a inglés | Revisión editorial e inclusión en el pipeline de localización |
| 8 | Outbox → BI | Sin transporte | Acordar consumo en revisión conjunta (ver CONTRACT_V1) |
| 9 | Storage | Bucket `business-ops` en migración separada (`20261104100100`) | Aplicar junto con la migración principal en QA |
| 10 | Nara | Endpoint/adaptador local `business-ops-knowledge/1` | Conectar cuando exista una versión de Nara certificada |

No hay archivos del Frente 2 modificados ni imports de `lib/business-intelligence`.
