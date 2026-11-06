# Garciloga · Enterprise modular · Fase 3 (borrador técnico)

**Estado:** Propuesta sin activación comercial. No migración ni despliegue.

## Código añadido
- `lib/enterprise-modular-pricing-proposal.ts`: catálogo y cotizador de anualidad.
- `lib/enterprise-feature-mapping-proposal.ts`: puente editorial hacia el inventario actual.
- `lib/enterprise-seat-policy-proposal.ts`: auditoría de cupos/asignaciones y previsualización de incremento.

## Límite de confianza

**Ningún resultado de estas utilidades concede acceso.** El contexto de contrato debe venir del backend y consultarse con filtros estrictos por organización y usuario. Los accesos definitivos siguen gobernados por las RLS y los entitlements actuales; no confiar en `organizationId` enviado por un cliente.

### Flujo futuro de asignación
1. Autenticar sesión en servidor y obtener tenant desde una membresía verificada.
2. Comprobar que el actor es owner/admin autorizado para administrar asientos (el líder solo gestiona empleados dentro de su alcance si la política lo permite).
3. Leer contrato vigente y sus módulos desde fuentes operativas existentes. Verificar `organization_id`, periodo, estado, seats contratados y si es organización interna.
4. Bloquear duplicados y cross-tenant; transacción con bloqueo o restricción de unicidad, idempotencia y auditoría de quién cambia un seat.
5. No activar módulos `planned`, sin inventario, sin entitlement comercial confirmado o sin validación operativa.
6. Upgrades con consentimiento explícito y aprobación comercial del propietario cuando la propuesta todavía es borrador. Prorrateo real se calcula con una factura de previsualización de Stripe Test, no con este simulador.
7. Bajas diferidas al cierre del periodo, respetando el contrato existente. Evitar pérdida de documentos y registros al bajar de plan.
8. Solo tras aprobación de la oferta, crear productos y precios de Stripe en **test**; nunca escribir Stripe Live con este PR.

## QA no E2E (pendiente de ejecutar en CI)
```sh
node --experimental-strip-types --test \
  tests/enterprise-modular-pricing-proposal.test.mjs \
  tests/enterprise-feature-mapping-proposal.test.mjs \
  tests/enterprise-seat-policy-proposal.test.mjs
npm run typecheck
```

## Riesgos pendientes / bloqueos comerciales
- Harkat, Finance Pro y Nara: inventarios multiempresa y límites de consumo no reconciliados.
- Time Off y documentos: registro canónico aún marca `planned`; verificar estado real sin fiarse de rutas existentes.
- Contratos anteriores y módulos ya incluidos: no recobrar dos veces.
- Min. de cinco asientos: la restricción es de una nueva **oferta**, no de contratos legados.
- La cuota de Nara necesita presupuesto y rate-limits.
- Falta RLS y tabla de asignaciones comercial (si se determina necesaria tras revisar el esquema).
- Falta integración real de portal, soporte móvil y procesos de cobro.
