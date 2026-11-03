# Talent — preparación de cobros reales

Estado: **catálogo live creado; código en revisión; cobros desactivados**. El propietario autorizó conectar cobros y eligió **Stripe Tax automático después de completar los registros**, sin IVA manual.

## Recursos live ya configurados

Cuenta existente `acct_1UNXye2M1CexOW4y` de Garciloga. Se crearon seis productos y doce precios: Desk, Growth y Scale, cada uno independiente o complemento de Enterprise, mensual/anual. Importes e identificadores en [live-catalog.json](live-catalog.json). Se verificaron los doce precios por lectura posterior: MXN, live, activos y exclusivos de impuestos. No se creó ninguna suscripción, Checkout de pago, factura ni cargo real.

Se conservó el webhook `we_1UNhCd2M1CexOW4yACbAa3hG`, `https://garciloga.com/api/stripe/webhook`, su URL y secreto existentes. Conserva los siete eventos anteriores y añade invoice.voided, invoice.marked_uncollectible, charge.refunded, charge.dispute.created y radar.early_fraud_warning.created. La configuración del portal Talent `bpc_1UXfWS2M1CexOW4yw9T0sWyJ` permite consultar facturas, cambiar método de pago y cancelar al cierre del periodo; no permite cambiar precios ni acceder a descuentos Enterprise desde el portal.

## Código preparado

- `/talent/planes`: precios antes de impuestos, periodicidad, autoridad empresarial y términos; solo empresas donde la sesión confirmada sea propietaria/administradora.
- `/api/talent/billing/checkout`: origen, límite por usuario, autoridad fresca en SQL y país fiscal inicial México. Cliente Stripe dedicado por organización; no acepta un Customer ID del navegador. Checkout muestra el impuesto y total, con `automatic_tax`, domicilio y tax ID.
- La activación depende de factura verificada, mapeo de cliente y suscripción, precio conocido y recibo persistido. Volver desde Stripe no activa nada. Se reutilizan el motor financiero, las cuotas, la revisión humana y los componentes existentes.
- Webhook firmado compartido con routing por objetos/mapeo, namespace durable `talent-live`, reintentos por mapeo pendiente, conciliación y bloqueo por disputas/fraude/reembolso completo. La reconciliación no se apaga al suspender nuevos checkouts.
- Suscripciones live separadas de las educativas. La facturación manual de proyectos/headhunting conserva TEST y se bloquea desde el modo live; esta entrega habilita **suscripciones de planes**, no todos los servicios facturables.
- Las RPC de contexto quedan en `public`, service-only e INVOKER; los esquemas privados no se exponen por PostgREST. Revocación/past_due/risk_hold corta el acceso staff de cuentas live. El alta pendiente no altera permisos manuales previos y no concede acceso al cliente nuevo.

## Esquema y rechazo de aprobación

Producción `kwfzhpapvpdatdfwhouf`: se comprobó por lectura que `talent_clients` y `talent_live_accounts` siguen ausentes. Dos intentos de adopción fueron **rechazados por revisión automática de riesgo**, sin aplicar SQL productivo. El segundo incluía la autorización del propietario, ensayo QA, límites de bloqueo/tiempo y prueba local de rollback; la revisión exigió autorización explícita del alcance productivo completo y una reversión validada.

QA existente `lfbviwinvgcydgcpfezp`: se aplicó la composición de los once frentes más la extensión live, sin datos sintéticos, memberships ni flags activos. Las migraciones QA se llamaron `talent_live_adoption_validation` y `talent_live_paid_access_completion`. RPC de alta no ejecutable por anon; activación no ejecutable por authenticated; cero flags habilitados. No equivale a una E2E con Auth/PostgREST/Stripe real.

Alcance que se debe aprobar para producción: once archivos del manifest generado por `scripts/talent-live/schema-bundle.mjs`, unos 262 KB de SQL; nuevas tablas, funciones, RLS y esquemas Talent; un bucket privado; constraint único de CRM; grants por columna a service_role para el alta empresarial; trigger en membresías; triggers y ledger de facturación/cuotas. No contiene stubs, seeds, nuevos programas públicos, precios Stripe ni membresías iniciales. No borra datos ni instala planes automáticamente.

Preflight de solo lectura: `scripts/talent-live/preflight.sql`. El bundle no se aplica automáticamente por CI ni despliegue. No dividir el paquete ni usar SQL indirecto para eludir el rechazo.

## Configuración fiscal pendiente

Lectura live: Stripe Tax `status=pending`, falta `head_office`; cero registros fiscales activos. No se añadió ni expiró registro alguno ni se eligió una clasificación fiscal nueva. El catálogo hereda el código fiscal por defecto ya configurado en la cuenta; su corrección debe validarse para Talent.

El propietario debe completar domicilio y registros fiscales válidos en Stripe. Registrar una ubicación en Stripe no registra al negocio ante la autoridad. Antes de habilitar, verificar el cálculo con dirección real del mercado soportado y el código aplicable: `taxability_reason` debe ser coherente y no `not_collecting`; no se ejecutó esa verificación live con datos inventados. Fuera del alcance: emisión/timbrado CFDI ante SAT; la factura de Stripe no se presenta como CFDI.

## Activación posterior

Solo después de aprobación del esquema y validación fiscal:

- `TALENT_ENABLED=1`, `TALENT_LIVE_SCHEMA_APPROVED=1.0.0`, `TALENT_LIVE_BILLING_ENABLED=1`, `TALENT_LIVE_TAX_VERIFIED=1`.
- `TALENT_LIVE_PORTAL_CONFIGURATION=bpc_1UXfWS2M1CexOW4yw9T0sWyJ`. Reutilizar STRIPE_SECRET_KEY y STRIPE_WEBHOOK_SECRET actuales; no copiar secretos a Git.
- Para los puentes integrados: `TALENT_INTEGRATION_ENABLED=1`, `TALENT_INTEGRATION_SCHEMA_APPROVED=1.2.0`, `TALENT_PRODUCTION_ENABLED=1`; gates de módulo correspondientes. No habilitar simulaciones/editoriales sin sus aprobaciones.
- Las capacidades por organización se habilitan tras pago verificado, sin reactivar roles/grants desactivados explícitamente. No habilitar globalmente clientes ajenos.

Estas variables **no se han modificado en producción**. Los gates continúan cerrados.

## Reversión

Antes de aplicar: comprobar el backup/checkpoint productivo y procedimiento de recuperación, además de revisar el manifest y preflight. En caso de fallo DDL, una única transacción revierte la adopción; la prueba local completa verifica que tablas, ACL, triggers y storage vuelven al baseline. Es una prueba sobre un baseline mínimo, no una restauración productiva certificada.

Después de una adopción: detener nuevos checkouts con `TALENT_LIVE_BILLING_ENABLED=0`, preservar la reconciliación firmada mientras existan pagos y restaurar la aplicación anterior `bc46a005` si es necesario. Conservar schema/ledger y los datos financieros; no ejecutar un DROP CASCADE ni borrar recibos como rollback. Archivar únicamente los productos/precios Talent nuevos si se abandona el lanzamiento; no tocar los planes educativos ni revertir los eventos añadidos si ya hay transacciones Talent pendientes.

## Validación final del código preparado

Fuente de aplicación `9d373ffc5fd2cecab564b8a474a7da5be467d7c9`: build optimizado completo PASS y tipos comprobados por Next. Nueve pruebas live locales PASS, 28 suites de regresión PASS, suite financiera/DB PASS y nueve checks de handlers Next con global apagado PASS. En servidor Next real local, `/talent/planes` devuelve 200 sin credenciales privilegiadas y un checkout anónimo devuelve 403. Son pruebas locales; no una compra real ni certificación alojada. Comandos, SHA, logs y límites en `reports/talent-live/evidence.json`.

Stripe Tax monitoring devolvió `computed_at=null` y ninguna ubicación: no aporta fecha de cálculo ni señales de jurisdicción para inferir obligaciones. El ensayo QA mantiene las advertencias previas de [funciones SECURITY DEFINER públicas](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable) y [protección de contraseñas filtradas](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). Las tablas Talent internas sin políticas están cerradas a anon/authenticated por ACL y RLS; no se abren para eliminar el [aviso informativo](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy).
