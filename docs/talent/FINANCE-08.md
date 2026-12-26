# Talent 08 — Recruitment Finance

Estado: desarrollo y QA local. No certificado para producción. Dependencia: Prompt 01, SHA `7cded714`. PR dirigido a `integration/garciloga-talent`; no modifica planes de educación.

## Catálogo y operación

La fuente es `2026-commercial-pricing-and-rollout.md`, recuperada de la rama `proposal/garciloga-talent-2026-11-02`; no estaba en `main`. `lib/talent/finance/catalog.ts` separa seis Products Talent (tres planes × dos canales) y doce Prices mensuales/anuales. Nunca se usan los IDs ni las variables de Starter, Pro o Enterprise.

La calculadora usa centavos enteros y aritmética BigInt para proporciones. Base: salario bruto fijo mensual × 12; fee = mayor entre porcentaje y mínimo contractual. El descuento requiere motivo, se autoriza solo por propietario y nunca baja el fee del mínimo. El anual descuenta 15% sobre doce mensualidades. IVA configurable en puntos base, aplicado después del descuento. El reparto acumulado de descuentos e IVA conserva todos los centavos.

Exclusive: mínimo de catálogo $75,000 MXN, 25–30%, hitos 30/40/30; no hay fee de éxito adicional. RPO Boutique/Growth: tres retainers mensuales y fee de éxito reducido; mínimo de éxito negociado obligatorio. RPO Enterprise requiere precio, capacidad y porcentaje pactados. Los seis módulos admiten precio mensual y alcance explícitos en la cotización: no se inventan tarifas ni se habilitan consumos ilimitados. Sus mensualidades se facturan por hitos, separadas de las licencias SaaS.

Evaluaciones adicionales usan el catálogo. Las incluidas en el snapshot del paquete valen cero, y no puede repetirse un SKU en la misma cotización. Cada cotización conserva sus inclusiones, cantidades, precios y descuento. No se carga automáticamente un excedente.

## Consola y API

Ruta: `/talent/finance?organization=<UUID>`. Requiere sesión verificada, rol Talent `owner`, `TALENT_ENABLED=1`, y flags de empresa `talent.core` + `talent.billing`. El estado predeterminado es apagado. `GET/POST /api/talent/finance` reutiliza el adaptador de autorización del Prompt 01. Las mutaciones por cookie exigen Origin del mismo sitio. Identidad y rol no vienen del body ni de `user_metadata`.

Flujo: crear propuesta con condiciones, versión y vigencia → presentar → registrar aceptación por representante autorizado → contrato inmutable con huella SHA-256 → acreditar hitos → preparar factura TEST → revisar/finalizar. La aceptación es un registro auditado por el propietario; no pretende ser firma electrónica certificada ni envía mensajes externos.

Para el hito `effective_start`, la evidencia debe ser el UUID de una colocación activa de esa empresa y vacante, con inicio efectivo alcanzado. El contrato mantiene la base salarial pactada; cambios de salario requieren nueva propuesta, no edición silenciosa del contrato. Un índice impide asociar una colocación a dos contratos con fee. La reposición vinculada a garantía no genera un nuevo fee.

Operaciones API:

| operation | Datos principales | Resultado |
|---|---|---|
| command | command: requestId, projectId, version, action | nueva versión o replay |
| customer | clientId, customerId | vincula cliente TEST exclusivo |
| invoice | projectId, milestone | una reserva/factura por hito |
| invoice_action | invoiceId, action finalize/void | finaliza o anula TEST |
| fiscal | clientId, projectId, data | borrador CFDI sin timbrar |
| checkout | clientId, plan, channel, interval | Checkout TEST |
| subscription | action cancel/resume/preview/change | cancelación al cierre o prorrateo |

Acciones de proyecto: create/revise (solo draft), send, accept, cancel, evidence, work, commission, commission_paid, warranty_start, warranty_claim, replacement. Toda escritura usa CAS con versión e idempotency request UUID. Cancelar exige anular antes las facturas pendientes y comparte bloqueo de proyecto con su reserva financiera.

`adapters.ts` reutiliza `crmCanMove` para preparar el paso a propuesta y `computeEntry` para exportar ingresos al formato financiero existente. No escribe dos veces el ingreso en el ledger global. IVA distinto de 0/16% requiere mapeo fiscal manual en ese exportador existente. La conciliación reutiliza `balanceRow` del módulo Stripe actual, sin mezclar balances live y TEST.

## Persistencia y cuotas

La migración `20261105090100_talent_recruitment_finance.sql` fue creada con CLI Supabase y ordenada después del timestamp futuro de Prompt 01. Agrega proyectos, solicitudes, auditoría, clientes Stripe, facturas, suscripciones, recibos, eventos, datos fiscales y consumo. No altera tablas ni precios de educación. Referencias compuestas y RLS por organización; usuarios autenticados solo leen como propietario, sin acceso directo de escritura. RPC financieras solo para servicio. Las mutaciones operativas generan auditoría atómica sin copiar datos fiscales personales al log. Los SECURITY DEFINER de cuotas tienen search_path vacío, parámetros internos, privilegios revocados y propósito limitado a consultar cuotas desde triggers.

Usuarios Talent y vacantes abiertas se limitan mediante triggers serializados. Perfiles se cuentan una vez por candidato por mes UTC, incluso si se actualizan varias veces. Scorecards se cuentan una vez por candidatura por mes UTC; los puntajes por competencia no multiplican el consumo. Sin suscripción SaaS nueva, sigue permitido el flujo manual por proyecto de Prompt 01. Una suscripción pendiente, vencida, impagada o con retención por riesgo no otorga capacidad.

El dashboard muestra ingreso cobrado sin IVA, costos por minutos/hora, costos externos, fees Stripe, comisiones sobre cobros netos de devoluciones, margen por vacante y cliente. Incluye recibos SaaS. Los montos cotizados y el pipeline CRM no se reconocen como ingreso cobrado. Al alcanzar 1,000 registros en cualquier tabla, la consola falla con FINANCE_PAGINATION_REQUIRED en lugar de mostrar totales incompletos; se debe añadir paginación antes de operación a esa escala.

Garantía: una reposición, misma vacante, 30/60/90 días según paquete, inicio y pago a tiempo revisados por operador. Excluye reestructura, impago, cambio de puesto y causas no admitidas; no promete reembolso. El pago de comisiones se registra con referencia externa, sin transferir fondos. CFDI conserva RFC, razón social, CP, régimen, uso, claves SAT y forma/método de pago suministrados por cliente; solo prepara datos, no valida obligaciones fiscales ni timbra.

## Stripe TEST y seguridad

Se comprobó el conector: solo existe contexto live para `codezero-nine.vercel.app`. No hay `STRIPE_TEST_*` configuradas en el proceso. **No hubo acceso a Stripe TEST remoto ni se crearon recursos o cobros.** Ninguna operación se ejecutó contra la cuenta live.

Configuración de QA en un sandbox aislado, mediante gestor de secretos:

- `STRIPE_TEST_SECRET_KEY`: restringida `rk_test_…` preferida, o `sk_test_…`; todo otro prefijo falla cerrado.
- `STRIPE_TEST_WEBHOOK_SECRET`: secreto de endpoint TEST.
- `STRIPE_TEST_APP_URL`: origen del entorno QA.
- `TALENT_SUBSCRIPTION_TEST_TAX_BPS`: IVA pactado; explícito, incluso cero.
- `TALENT_SUBSCRIPTION_TEST_TAX_RATE_ID`: TaxRate TEST activo y exclusivo con porcentaje igual al pactado si aplica.

No hay fallback a `STRIPE_SECRET_KEY`. No se habilita `automatic_tax`: este desarrollo aplica IVA explícito y configurable. Si se integra Stripe Tax posteriormente, deben verificarse configuración y registros fiscales activos antes de habilitarlo; no basta con cambiar un flag.

`node --experimental-strip-types scripts/talent-finance-test-catalog.mjs` solo muestra dry run. `--provision-test` provisiona únicamente el catálogo TEST con la clave anterior; nunca se ejecuta por build, CI, migración ni arranque. Los Products tienen IDs deterministas y Prices lookup_keys, con validación de drift. Vincular un Customer TEST exclusivo al cliente antes de facturar. No reutilizar el Customer de educación.

Facturas: `send_invoice`, 10 días, borrador y `auto_advance=false`; no se envían correos ni se invoca `pay`. Se excluyen invoice items pendientes. IVA explícito por línea conserva el ajuste de centavos del último hito. La finalización valida cliente, moneda y total. Checkout es TEST; las suscripciones renuevan por Billing, sin bucle manual de PaymentIntents.

Endpoint separado: `/api/talent/stripe-test/webhook`, firma sobre body crudo, rechazo de livemode, namespace de lease `talent-test:<event>`. Reutiliza los helpers existentes claimStripeEvent/finishStripeEvent mediante adaptador a RPC y tabla de leases propios de Talent: las RPC legacy no estaban definidas en el baseline versionado y no se presupone su existencia. Registrar eventos soportados: checkout.session.completed/async_payment_succeeded, customer.subscription.created/updated/deleted, invoice.paid/payment_failed/voided/marked_uncollectible, charge.refunded, charge.dispute.created y radar.early_fraud_warning.created. Checkout pagado vincula la suscripción; sus objetos se recuperan de Stripe, nunca se autoriza por metadata.

El pago actualiza factura, evento y recibo en una transacción. Unicidad por invoice ID evita contabilizar dos eventos distintos del mismo pago. Eventos atrasados no degradan facturas pagadas; recursos actuales y fences temporales protegen suscripciones. Fallos/busy responden 503 para reintento, con lease recuperable. Riesgos suspenden capacidad para revisión. Reembolsos sincronizan importe acumulado; la conciliación guarda balance ID y fee sin crear un segundo ingreso.

Reserva local por hito antes de llamar Stripe, claves estables y ventana máxima de reintento de 23 horas para creaciones ambiguas. Pasada la ventana, revisión manual de Workbench, recuperación del invoice ID y conciliación de la reserva; nunca crear otra factura para resolver la duda. Pagos parciales, créditos y totales que difieren del contrato quedan en revisión y no se reconocen automáticamente. Para estos casos debe ampliarse el ledger antes de certificación empresarial.

## Validación y límites de la entrega

Ejecutar:

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run typecheck
npm run test:talent:finance
node --experimental-strip-types scripts/talent-foundation-db-check.mjs
node --experimental-strip-types scripts/talent-finance-ui-check.mjs
```

Resultado local: 17 pruebas de dominio/webhooks PASS; PostgreSQL desechable PASS para RLS multiempresa, roles, CAS, idempotencia, auditoría, duplicados semánticos, rollback por pagos parciales, cuotas, riesgo y eventos atrasados; 13 checks de foundation PASS; typecheck PASS. El render React usa datos sintéticos y se inspeccionó en Edge headless a 1440 y 390 px, sin overflow horizontal. Esto no sustituye un E2E con sesiones reales.

Pendiente por entorno: Checkout/Billing/Invoicing remoto TEST, ciclo de renovación con reloj de Stripe, usuarios autenticados contra baseline completo de Supabase y advisors del branch QA. El asesor local no pudo conectarse a 127.0.0.1:54322 (no hay stack Docker local). No se usó un proyecto remoto como sustituto. La migración solo se aplicó en PGlite; `[db.migrations] enabled=false` del repositorio se conserva. No ejecutar db push/reset ni aplicar a producción.

El build global se ejecutó inicialmente y detectó conversión CRLF en hashes de fuentes editoriales aprobadas ajenas al módulo. Se restauraron los 27 blobs LF exactos y la prueba de aprobación pasó, sin cambios de contenido ni diff en esas fuentes. La validación de finanzas y typecheck no dependen de ese contenido.

La compilación directa con Turbopack se bloqueó por permisos de Windows para crear junctions de sharp en `.next/node_modules`. Con Webpack y tras generar los catálogos locales requeridos (`node scripts/localization-sections.mjs`), `node node_modules/next/dist/bin/next build --webpack` pasó completo: bundles, TypeScript, 253 páginas estáticas y trazas. Las rutas Talent aparecen en el manifiesto. Esto es compilación local, no despliegue ni certificación de producción.

PR independiente: [#467](https://github.com/Garciloga/codezero/pull/467), en borrador. GitGuardian pasó sin detectar secretos. GitHub Actions no inició el job safe-finance: la anotación del proveedor indica pagos de cuenta fallidos o límite de gasto insuficiente. Esto requiere resolver Billing & plans de GitHub; no se modificó la facturación de esa cuenta ni se trató como fallo de las pruebas locales.

Fuentes técnicas consultadas: [Stripe invoice line tax amounts](https://docs.stripe.com/api/invoices/update_line), [Stripe webhooks](https://docs.stripe.com/webhooks), [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security). La guía de Next instalada se consultó para rutas y separación cliente/servidor. El módulo permanece en desarrollo seguro hasta cerrar las validaciones pendientes.
