# Evidencia de catálogo v2.1 en QA — 26 noviembre 2026

Proyecto verificado: garciloga-qa (lfbviwinvgcydgcpfezp). Migración remota aplicada con éxito: commercial_pricing_v21_qa_readonly_catalog. SQL reproducible en pricing-360-v21-qa-catalog.sql; no copiar a supabase/migrations ni ejecutar en producción. La migración formal de release sigue pendiente.

Readback real:
| Plan | Mensual MXN | Equivalente anual mensual MXN | Pago anual MXN |
|---|---:|---:|---:|
| Free | 0 | 0 | 0 |
| Essential | 59 | 47.20 | 566.40 |
| Professional | 99 | 79.20 | 950.40 |
| 360 | 149 | 119.20 | 1430.40 |
| Enterprise desde | 199 | 159.20 | 1910.40 |

Cinco filas de catálogo; seis referencias candidatas mensuales/anuales para Essential, Professional y 360; todas con provider_verified=false, checkout_enabled=false. No Stripe IDs ni transacciones. Catálogo grants_entitlements=false.

Ambas tablas: RLS true; anon SELECT false; authenticated SELECT false; service_role SELECT true, INSERT/UPDATE/DELETE/TRUNCATE false. El asesor de seguridad informa RLS sin políticas (INFO) para ambas tablas; es intencional porque no se permite acceso directo de usuarios. No equivale a auditoría integral de QA; hay otros avisos fuera de alcance.

Huellas antes y después idénticas:
- commercial_plan_catalog: f8372d258ac2ba2a8f81eaa3a2cd5f38
- commercial_plan_entitlements: 9328e7c563ae617370111753dff02a48
- organization_contracts: conteo 0 antes/después.
- commercial_plan_test_orders: conteo 0 antes/después.

No se consultó ni modificó producción. No se creó checkout, webhook ni precios Stripe reales. Próximo paso: integrar lector servidor, verificar Stripe Test, diseñar ledger de pedidos y eventos con aislamiento, y certificar permisos, pagos y build.