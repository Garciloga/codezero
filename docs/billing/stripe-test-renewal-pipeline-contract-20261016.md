# Garciloga · Billing F4 · cadena de verificación de renovación Stripe TEST

**Estado:** código de prevalidación de **solo lectura** y pruebas locales, todavía **NO-GO** para producción o modificación de asientos.  
**Rama:** `workstream/billing-stripe`. **No** editar `main`, webhook compartido, Stripe Live, Supabase QA/producción ni PR #76.

## Implementación

- [stripe-test-renewal-pipeline.ts](https://github.com/Garciloga/codezero/blob/workstream/billing-stripe/lib/billing/stripe-test-renewal-pipeline.ts) compone las puertas existentes **sin copiarlas ni modificarlas**: `inspectSignedStripeTestInvoiceEvent` → `fetchStripeTestPaidRenewal` → carga de intención **desde base confiable** → `verifyStripeTestRenewalReceipt`.
- **Paso 1:** el backend pasa el cuerpo raw y el SDK oficial `stripe.webhooks.constructEvent`. Una firma inválida impide consultas Stripe y DB. La interfaz `StripeWebhookVerifier` permite mocks en tests; **estos mocks no demuestran HMAC real**. La implementación de producción debe inyectar el SDK real.
- **Paso 2:** se vuelve a consultar únicamente Stripe TEST: invoice, subscription, schedule, invoice_payment y payment_intent. Se verifica que coincidan sus identificadores, cliente, estado pagado, precio, importe, impuestos, servicio mensual, cantidad y fecha efectiva. Los eventos `invoice.paid` de otras suscripciones no autorizan una reducción.
- **Paso 3:** la interfaz `PaidRenewalLookup.findScheduledForPaidStripeRenewal` usa como llave de búsqueda la terna **subscriptionId/customerId/scheduleId** obtenida de los objetos verificados, nunca de parámetros del navegador. Se exige `intent.id` y `organizationId` UUID válidos. El cargador es solo lectura y se conecta más adelante al adaptador DB autorizado, sin bloquear la base durante llamadas a Stripe.
- **Paso 4:** se ejecuta el validador de la intención local con estado `scheduled`, plan, price ID, cantidad exacta, subtotal MXN y factura perteneciente al periodo debido. La salida se congela superficialmente y expone indicadores explícitos: `mayWriteDatabase=false`, `mayMutateStripe=false`, `requiresLockedOrderOrgIntentRevalidation=true`, `requiresCurrentSeatAndReservationCheck=true`, `requiresGlobalInvoiceAndEventDeduplication=true`.
- **Garantía negativa crucial:** la salida **no es un permiso de escritura**, recibo persistido, autorización criptográfica ni derecho de acceso de un usuario. El consumidor backend debe tomar locks ORDER→ORGANIZACIÓN→INTENCIÓN y volver a verificar tenant, plan, contrato pagado, ocupación+reservas, evento/factura globalmente únicos e idempotencia **dentro de una transacción**. No enviar el objeto al cliente.
- **No se cambió** el handler compartido `app/api/stripe/webhook/route.ts`; la conexión final requiere coordinación con el propietario de Identidad/Webhooks.

## Evidencia ejecutada

- [16 pruebas nuevas](https://github.com/Garciloga/codezero/blob/workstream/billing-stripe/tests/billing-stripe-test-renewal-pipeline.test.mjs): **16/16 PASS** ejecutadas sobre el **contenido exacto** de cinco módulos de GitHub mediante motor JavaScript, quitando solo anotaciones TypeScript e imports y usando las mismas aserciones de test, y con Stripe/DB *mocks*.
- Código nuevo idéntico byte por byte al blob publicado `95e81eb7cf04a2ab06e828ce98fd5fdec6633238`; test blob `cc0357a050828c4c991f3a19dc3dc94999206df5`.
- `tsc --noEmit --strict --skipLibCheck --target ES2022 --module nodenext --moduleResolution nodenext --allowImportingTsExtensions`: **PASS** en copia aislada del módulo exacto, con **declaraciones stub** para imports dependientes. Es una comprobación de sintaxis y tipado aislado, **no** un typecheck del repositorio completo.
- Cubiertos: firma rechazada sin llamadas posteriores, live vs Test, ID de invoice distinto, factura no pagada, cliente cruzado, intención inexistente o sin UUID, status `processing`, price distinto, renovación futura, reloj previo al periodo pagado, fallo de DB, dependencias ausentes y gateway Live. La prueba positiva devuelve **solo evidencia sin permiso de escritura**.
- **NO ejecutados:** SDK Stripe criptográfico real, factura de renovación TEST real, PostgreSQL con locks/RLS/concurrencia, migración, suite CI, CFDI.

## Bloqueos de certificación vigentes

1. Supabase Database Branching rechazó la rama aislada porque requiere plan Pro o superior, pese a que estaba autorizado el costo por hora de la rama. No se autorizó ni realizó cambio de plan.
2. npm y repositorios apt siguen con resolución DNS fallida para instalar PGlite/PostgreSQL, que tampoco están ya instalados.
3. `billing_future_seat_capacity` y el borrador SQL no están aplicados; los flujos de invitación de Identidad aún no respetan capacidad futura.
4. Stripe Test no tiene schedule ni factura `subscription_cycle` de reducción 7→5 que permitan ejecutar E2E firmado.

**Veredicto:** avance de desarrollo verificable, **NO CERTIFICADO / NO-GO** para producción.


## Actualización 17 de octubre de 2026 · validación fiscal antes del recibo

**Riesgo resuelto:** la proyección anterior verificaba que `amount_paid = subtotal + tax` y que existieran importes de impuestos coherentes, pero no comparaba esos impuestos con una **política fiscal aprobada** para la organización. Bajo un IVA estándar aplicable del 16%, una factura TEST con IVA 0 y un total ajustado a subtotal podía pasar la validación aritmética y preparar un recibo.

- **Nuevo guard sin efectos secundarios:** `lib/billing/stripe-test-renewal-tax.ts` exporta `verifyStandardMxRenewalTax`. Requiere política `kind='mx_standard_iva_16'`, `rateBasisPoints=1600`, `currency='mxn'`, `approvedByBackend=true`, identificador de organización UUID y subscription ID Stripe válidos, además de vinculación exacta con `organizationId/subscriptionId/periodStart` de la renovación verificada. Compara IVA cobrado `paidTaxCents` con `Math.round(paidBaseCents*1600/10000)` y falla cerrado con `BILLING_PAID_IVA_MISMATCH`.
- **Integración backend segura:** el pipeline exige un método adicional en la interfaz confiable `PaidRenewalLookup.findApprovedStandardMxRenewalTax({organizationId,subscriptionId,periodStart})`. Se llama solo DESPUÉS de validar firma con el SDK inyectado, recuperar Stripe TEST y aprobar la intención programada (estado, plan, precio, fecha). El navegador nunca selecciona la tasa ni el tratamiento fiscal; el backend debe cargar una política revisada y vigente, sin tratar un booleano recibido del cliente como autoridad real.
- **Tratamientos fuera de alcance:** servicios con IVA 0%, exentos, retenciones, tasa fronteriza, situaciones internacionales o cualquier tratamiento fiscal distinto **no son descartados como ilegales** ni se les impone 16% universalmente: requieren un flujo fiscal distinto y revisado, actualmente **no implementado**. El retorno `requiresCfdiVerification:true` y `mayIssueCfdi:false` significa que **no certifica CFDI ni emite factura fiscal**.
- **Ejemplo:** cinco asientos Starter de 249 MXN (base de `124500` centavos) requieren IVA de `19920` centavos (199.20 MXN) en el caso estándar gravado; siete asientos Pro de 699 MXN (base `489300`) requieren `78288` centavos (782.88 MXN). Se mantienen base, IVA y cobro separados.
- **Ejecución comprobada:** `tests/billing-stripe-test-renewal-pipeline.test.mjs` → **21/21 PASS** en motor JS V8 contra fuentes exactas de GitHub, con Stripe/verificador HMAC/DB **simulados**. `tests/billing-stripe-test-renewal-tax.test.mjs` → **9/9 PASS** realmente en **Node v22** con `node --experimental-strip-types --test`, hash exacto de tests `37bb60d2a69473474b1468e706df71387b57d753` y módulo `198227f054d2cbb6b0f94cbf2b76d19dbb41cf9f` coincidentes con GitHub. `tsc --strict --noEmit` **PASS** en el módulo fiscal real y pipeline real, con stubs de tipo para importaciones externas en copia aislada; el pipeline local tiene hash `a0b0d4255175c76fbebdb7cfb5ee8d2651fad966` igual al remoto. Ningún CI/repo build o verificación de SDK criptográfico real.
- **Fuentes legales de referencia:** [SAT, Ley de IVA, artículo 1](https://wwwmat.sat.gob.mx/articulo/19848/articulo-1) (tasa general 16%, impuesto trasladado expresamente y por separado). La determinación fiscal efectiva corresponde al módulo fiscal/comercial aprobado; este guard cubre **únicamente** el escenario estándar explícitamente autorizado.

**Estado:** código y pruebas agregados en `workstream/billing-stripe`. **NO-GO** para producción: pendiente PostgreSQL transaccional y E2E Stripe Test con calendario y webhook real, política fiscal persistida y CFDI.


## Actualización de seguridad · 17 octubre 2026 · vigencia de aprobación fiscal

La marca `approvedByBackend=true` **no basta** por sí sola para validar una renovación. Aun siendo un registro de origen confiable, puede encontrarse caducado o tener vigencia futura.

**Contrato actualizado:** `StandardMxRenewalTaxPolicy` agrega `validFrom` y `validUntil` como timestamps UTC canónicos de milisegundos, cuyo intervalo válido es **[validFrom, validUntil)**; `VerifiedPaidRenewalTax` añade `verifiedAt`, que proviene del timestamp del `fetchStripeTestPaidRenewal` usando reloj de backend. `verifyStandardMxRenewalTax` exige:

1. Inicio y fin de política válidos, con `validFrom < validUntil`.
2. Fecha de inicio de servicio facturado contenida en el intervalo de vigencia de la aprobación.
3. Fecha de verificación Stripe contenida en el mismo intervalo, con rechazo **en el instante exacto del vencimiento**.
4. Identidad idéntica (organización, suscripción y periodo) y el IVA exacto del caso estándar MX 16% ya aprobado.
5. Cualquier falta, vigencia invertida, periodo no canónico, aprobación futura o caducada produce `BILLING_TAX_POLICY_EXPIRED_OR_NOT_EFFECTIVE` (fail-closed); no crea un recibo ni hace cambios de Stripe.

El resultado incorpora `taxPolicyValidUntil` **solo como información de evidencia**. **No autoriza** operaciones después del vencimiento: un futuro consumidor de base de datos debe reconsultar la aprobación fiscal vigente bajo su propio contrato de autorización y transacción. La ausencia de esa integración sigue bloqueando producción.

### Ejecución y verificación

- **13/13** pruebas del módulo fiscal en Node.js v22 `node --experimental-strip-types --test` (**incluye cuatro nuevos casos de límites, vigencia futura y caducidad**). Código y tests locales tienen hashes Git idénticos a los remotos:
  - `lib/billing/stripe-test-renewal-tax.ts`: `f114359f5ff2e308d83b578cb17fe82f6e8c4e57`.
  - `tests/billing-stripe-test-renewal-tax.test.mjs`: `404d30d9053cca379454a135c177a8e835309683`.
- **24/24** tests de `tests/billing-stripe-test-renewal-pipeline.test.mjs` ejecutados sobre las funciones fuente TypeScript sin anotaciones mediante motor JS V8, con gateway Stripe y DB simulados. **Tres nuevos casos** comprueban aprobación vencida, aprobación posterior al periodo y vencimiento exacto. No corresponde a `node --test` del repositorio ni a HMAC con SDK.
  - Pipeline `2892de9b556c711f3a4a31c6bcc9cab325a0e107`.
  - Suite de integración simulada `ca594b823f052ecd7071bf61b72d984735d9dd5e`.
- **TypeScript strict PASS** para los dos módulos modificados en copia aislada con declaraciones stub de dependencias; el primer typecheck detectó un stub local sin campo `verifiedAt`, corregido **solo en el entorno de pruebas**, sin cambios al tipo real del repositorio.

**Fuera de alcance:** policy backend persistida y revisada, revocación de aprobaciones en transacción, CFDI, Stripe Test firmado real y base PostgreSQL aislada con locks/RLS. **NO-GO continúa.**
