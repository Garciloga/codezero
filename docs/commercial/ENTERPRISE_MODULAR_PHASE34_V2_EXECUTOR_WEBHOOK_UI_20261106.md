# Enterprise Modular — Fase 34: ejecutor v2, webhook firmado v2, interfaz y reconciliación con main

**Fecha:** 6 de noviembre de 2026. **Rama:** `claude/enterprise-modular-completion-gp7mp0` (desde `main` 79e1f4a + merge de `integration/enterprise-modular-main-20261105` 4f7020d).

## Reconciliación con main
- Merge sin force; único conflicto `package.json`: se conservan `test:pocket` y `prebuild` de main y se añade `test:enterprise-modular:offline` al final de `prebuild`.
- Los cambios de la rama de integración eran aditivos (191 archivos) salvo dos enlaces protegidos por flag (`/admin/direccion`, `mi-plan`).

## Implementado
| Pieza | Archivo |
|---|---|
| Verificación pura de factura v2 (pago real vía PaymentIntent `succeeded`, sin `paid_out_of_band`, sin parciales, ≤ reserva, cronología, predecesor) | `lib/enterprise-qa-v2-seat-invoice-policy.ts` |
| Estados (enviada/pendiente/aprobada/rechazada/en conciliación/pagada), alertas, estimado, continuidad anual (5→8→12, renovación, 2º año, reducción sin reembolso, cancelación al vencimiento, pago pendiente/rechazado, replay) | `lib/enterprise-qa-v2-seat-lifecycle.ts` |
| Ejecutor v2 Stripe TEST | `lib/enterprise-qa-v2-seat-execution-server.ts`, `POST /api/enterprise-modular/test-seat-v2-execute` |
| Webhook firmado v2 (secreto propio, distinto de v1 y anual) | `lib/enterprise-qa-v2-seat-webhook-server.ts`, `POST /api/enterprise-modular/test-seat-v2-webhook` |
| Lectura del expediente con aislamiento por empresa | `lib/enterprise-qa-v2-seat-read-server.ts` |
| Vista empresarial | `/teams/[organizationId]/ampliaciones-licencias` |
| Bandeja de Dirección (aprobación comercial / prueba TEST / cobro real no disponible) | `app/admin/direccion/cotizaciones/enterprise-qa-v2-seat-panel.tsx` |
| SQL aditivo QA | `docs/commercial/sql/ENTERPRISE_QA_SEAT_V2_EXECUTION_AND_RECEIPTS_QA_ONLY_20261106.sql` |

Nota técnica: Stripe no admite `metadata` en actualizaciones `pending_if_incomplete`; v2 no la envía y la reserva inmutable en PostgreSQL es la autoridad de vinculación. **Riesgo abierto:** el ejecutor v1 sí envía `metadata` con `pending_if_incomplete`; debe verificarse contra Stripe Test antes de certificar v1.

## Flags nuevas (OFF por defecto)
```
GARCILOGA_ENTERPRISE_QA_SEAT_V2_EXECUTION_SCHEMA_VERIFIED=0
GARCILOGA_ENTERPRISE_QA_SEAT_V2_EXECUTION_WRITES=0
GARCILOGA_ENTERPRISE_QA_SEAT_V2_EXECUTION_MAX_CENTS=0
GARCILOGA_ENTERPRISE_QA_SEAT_V2_RECEIPTS_SCHEMA_VERIFIED=0
GARCILOGA_ENTERPRISE_QA_SEAT_V2_WEBHOOKS=0
STRIPE_TEST_SEAT_V2_WEBHOOK_SECRET=whsec_… (endpoint dedicado)
```

## Evidencia
- Supabase QA `lfbviwinvgcydgcpfezp`: funciones `enterprise_qa_seat_v2_reserve_execution` (INVOKER) y `enterprise_qa_seat_v2_record_receipt` (DEFINER) aplicadas. anon/authenticated sin EXECUTE; service_role con EXECUTE y **sin INSERT directo** en recibos. Pruebas negativas revertidas: pago parcial → `RECEIPT_INPUT_INVALID`; sin reserva → `RECEIPT_RESERVATION_MISSING`; solicitud inexistente → `RESERVATION_REQUEST_INVALID`. 0 filas v2.
- Offline: 302/302 pruebas PASS; `tsc --noEmit` PASS.
- NO ejecutado: llamadas Stripe Test reales, prueba autenticada E2E, segunda ampliación pagada real, `next build` completo, producción.
