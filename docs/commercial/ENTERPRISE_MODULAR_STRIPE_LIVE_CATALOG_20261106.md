# Garciloga Enterprise Modular — Stripe Live (auditoría 2026-11-06)

## Estado observado en la cuenta Stripe Live
- Producto `prod_VZwf4aZhU93GD3` **activo**.
- Precio mensual base de Enterprise: `price_1UYzDR2M1CexOW4yUpUhuXGx`, **$40 MXN por empleado por mes**, activo en el catálogo pero **NO vinculado a Checkout Enterprise Live**.
- Cinco precios anuales Enterprise activos: $480, $576, $696, $816 y $960 MXN por empleado/año. Corresponden al modelo equivalente de $40 a $80 por mes, con mínimo cinco.
- Essential y Growth anuales (dos precios adicionales del registro) permanecen inactivos.
- Los precios son antes de impuestos. Registro fiscal de Stripe Tax México activo.
- Webhook Live existente `https://garciloga.com/api/stripe/webhook` habilitado y suscrito a invoice.paid, invoice.payment_failed, checkout.session.completed y eventos de suscripción.
- **Cero** enlaces de cobro activos para este catálogo al cierre de la auditoría.

## Estado observado en Supabase producción
- Tablas Enterprise Live de órdenes, recibos, certificaciones, grants y asientos existentes.
- Siete SKUs registrados en `enterprise_live_sku_certifications`: **0 certificados y 0 entitlement_keys**.
- Cero órdenes, recibos, grants y asignaciones en las tablas del nuevo flujo.
- El código incluye verificación de firma del webhook, relectura de pagos y concesión/revocación por factura pagada, pero permanece con el interruptor comercial desactivado.

## Cambios de esta rama
- `assertEnterpriseLiveSkuCertified`: política pura de validación exacta SKU/precio, sello de propietario, fecha, versión y derechos no vacíos/únicos/permitidos.
- `createEnterpriseLiveCheckout` revalida la certificación actual en Supabase **antes** de crear una Stripe Checkout Session y comprueba que el certificador sea el propietario interno real de Garciloga. Si falla, no cobra.
- Pruebas negativas para permisos ausentes, alterados, inválidos, duplicados o certificados incompletos.
- **No** se alteran SKU, precios, IVA, facturas, clientes, tablas, licencias existentes, automatizaciones ni webhook Live.

## Condiciones para habilitar cobros públicos
1. Reconciliar el catálogo de seis módulos contra funciones realmente disponibles por cliente, evitando Harkat y Finanzas internas, Nara no entregable y funcionalidades planned.
2. Certificar **por separado** cada SKU con derechos reales, versión y propietario correctos, incluyendo la base Enterprise. No asumir que el plan base queda entregado sin licencias.
3. Aprobar términos comerciales e IVA y asegurar que el catálogo web anuncie solo módulos entregables.
4. Cambiar deliberadamente el preflight estricto que sigue rechazando activación por los seis módulos no certificados y las condiciones estáticas; no basta con definir banderas de entorno.
5. Probar cotización → Checkout Stripe TEST → invoice.paid firmado → licencia asignable por empresa → cancelación/renovación e idempotencia, con comprobación de límites de cinco y de cargos.
6. Después de esas verificaciones, habilitar el flujo Live desde una versión concreta y comprobar webhook/entitlement en una compra autorizada.

**Operación actual:** producto y precios Stripe Live activos **solo en catálogo**. Checkout y concesión comercial por ese catálogo permanecen bloqueados para no recibir pagos sin entrega. No modificar los planes Starter/Pro/Enterprise legacy ni Talent.

## Conciliación RH · 16 noviembre 2026

La auditoría Stripe superior es histórica: no se volvió a consultar Live en esta revisión. Producción web observada en6fcb6de; no se ejecutaron SQL, activaciones ni cargos.

El primer alcance comercial se limita a RH: Clock In y Time Tracking comparten módulo; horarios, Time Off, archivero, acuse/firma simple, onboarding existente y offboarding se describen por sus permisos y condiciones. Código y migraciones integrados no equivalen a certificación de entrega del SKU. Documentos conserva acceso incluido para miembros activos; no convertirlo en un nuevo cobro independiente. Las tareas de salida no cancelan licencias ni pagos. No nómina ni e.firma avanzada/NOM-151. Calendario laboral automático pendiente de migración/revisión profesional.

`quoteRhCommercialCandidate` cierra el cálculo candidato del paquete existente Workforce:48 MXN/asiento/mes, facturación MENSUAL por petición expresa del propietario, mínimo5; cinco asientos=240 MXN/mes antes de impuestos. Sin anticipo anual. El precio anual existente no sirve como SKU mensual: stripePriceId=null hasta configuración y certificación autorizadas. Es precio TOTAL con base, no40+48. Workforce solo como suplemento sigue10 equivalente/mes según propuesta previa, no10 por pantalla. La función rechaza contratos existentes hasta conciliación, no concede derechos ni habilita Checkout. No se cambiaron tarifas legacy ni el tope/cálculo del cotizador general.

El propietario eligió modalidad mensual en esta revisión. La oferta no se declara cobrable hasta certificar términos y entrega. Márgenes y costo unitario:N/D sin evidencia de infraestructura, soporte y uso. No declarar lista para venta automática: faltan certificación base/SKU, confirmación de derechos por tenant y ciclo de facturación de prueba. La activación Live y cualquier compra real requieren autorización específica posterior. Harkat, Finanzas internas y Nara autónoma quedan fuera de la oferta RH.

Mapa funcional entregado al propietario con69 nodos y14 decisiones, seis vistas:Garciloga/RH, jornada, Time Off, documentos/firma, incorporación/salida, Prisma. No captura ni publicación de capítulos. Las ilustraciones anteriores no representan este mapa.
