# Garciloga · Facturación y administración financiera · 13 octubre 2026
**Estado:** DRAFT técnico; no publicado ni validado con Stripe Test, banco, PAC/SAT o usuarios reales.

## Base heredada, conservada sin duplicación
- Finanzas internas: ingresos/gastos, IVA orientativo, retenciones a proveedores orientativas, auditoría atómica, CxC/CxP, pagos parciales, vencimientos y proyecciones 30/60/90.
- El centro se mantiene inaccesible si GARCILOGA_INTERNAL_CENTER_ENABLED != 1. No habilitar hasta verificar migraciones/RBAC/QA sandbox.
- Checkout, portal y webhook Stripe existentes no se modificaron. Las PR #67 y #68 siguen en borrador.

## Desarrollo nuevo
1. Motor puro de conciliación con evidencias Stripe/banco/manual, importes enteros en centavos MXN, referencia por fuente, detección de duplicados/conflictos, excedentes de saldo, pendientes/fallidos, reembolsos y comisiones. **Solo propone** decisiones; no contabiliza, abona cuentas ni activa suscripciones.
2. Prevalidación de campos CFDI 4.0: RFC receptor/emisor, nombre, CP, régimen, uso, UUID, importes y fecha. La sintaxis y un flag externo nunca prueban timbrado, existencia o vigencia ante el SAT.
3. Serializador CSV de columnas fijas para libro interno, desactivador de fórmulas inyectadas, validación de periodos. **No hay endpoint de exportación habilitado**: antes se requiere sesión, roles, auditoría de exportación, paginación, control de volumen y privacidad.
4. SQL aislado bajo supabase/drafts/2026-10 para evidencias externas, referencias CFDI, revisión dual y RPC con locks, idempotencia, auditoría, grants únicamente service_role y RLS activado. No moverlo a supabase/migrations sin QA y aprobación.

## Pruebas
- Unitarias: `node --test tests/finance-reconciliation.test.mjs tests/finance-cfdi.test.mjs tests/finance-export-security.test.mjs tests/finance-integration-guards.test.mjs`.
- Sandbox PostgreSQL efímero: crear esquema base más drafts 11/oct y 13/oct, ejercer rol anon/authenticated sin acceso, race condition de liquidaciones, reintentos con misma evidencia, auditoría que falla, revisión por persona distinta y restauración.
- Stripe exclusivamente TEST: firma webhook, renovación, duplicados, factura impagada, refund, fee, cancelación, montos netos vs brutos y cargos fuera de orden.
- E2E de exportación futura: 401/403/404/429/503, roles y límites, CSV no cacheado ni filtrado a tenants.
- CFDI: validación independiente SAT/PAC, cancelación, notas de crédito, factura global y dictamen fiscal de persona física, sin guardar RFC reales durante QA.
- Test de conciliación contable sobre pago Stripe, recibo del banco, movimiento contable e identificador CFDI; nunca confundir invoice Stripe con CFDI.

## Pendiente para producción
Revisión de contador (régimen efectivamente inscrito, IVA/ISR/retenciones), PAC autorizado, credenciales Stripe Test aisladas, RBAC/RLS y flujo de aprobación humanos probados, cierre mensual, reportes multi-periodo, exportación auditada, backups, QA y autorización explícita.
**NUNCA** alterar precios/cuotas, Stripe Live, datos reales, Vercel, migraciones activas o Supabase alojado en este desarrollo.
