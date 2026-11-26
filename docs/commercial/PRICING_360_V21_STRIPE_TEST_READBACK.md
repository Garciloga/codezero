# Evidencia Stripe Test v2.1 — 26 noviembre 2026

Autorización explícita del propietario para crear tres productos y seis precios en Test con tax_code txcd_10103001 (SaaS business use). Cuenta Test compartida del mismo comercio, livemode=false en todas las operaciones. Antes de crear, búsqueda de las seis lookup keys activas e inactivas sin resultados. Creación con product_data para el mensual de cada plan, seguida de precio anual sobre el mismo producto. Lectura posterior independiente: seis precios activos únicos, tres productos activos, todos livemode=false. Importes exactos en centavos MXN, tax_behavior exclusive, recurring licensed, interval_count=1, per_unit, sin transformaciones, metadata de versión/alcance/plan/producto exacta. Tax code confirmado por API de Stripe y en los tres productos.

| Plan | Intervalo | Centavos MXN | Price ID Test | Product ID Test |
|---|---|---:|---|---|
| essential | month | 5900 | price_1UfyKc2M1CexOW4yQfOxQgon | prod_GCV21Essential |
| essential | year | 56640 | price_1UfyKi2M1CexOW4yHBKoAey3 | prod_GCV21Essential |
| professional | month | 9900 | price_1UfyKk2M1CexOW4y6WvI6SMC | prod_GCV21Professional |
| professional | year | 95040 | price_1UfyKm2M1CexOW4ytbM1xEOD | prod_GCV21Professional |
| 360 | month | 14900 | price_1UfyKo2M1CexOW4yCs41qTBP | prod_GCV21360 |
| 360 | year | 143040 | price_1UfyKq2M1CexOW4yxrm7K9KL | prod_GCV21360 |

Free no tiene precio Stripe; Enterprise cotización individual. No se crearon clientes, facturas, checkout sessions, payment links, suscripciones ni cobros. Stripe Tax Test devuelve status active pero cero registros activos; no se modificó su configuración general. Sin registro activo no se debe presumir cálculo de IVA. No se autorizó publicación ni cambio de Live. El catálogo de Supabase QA continúa cerrado al checkout y grants; este documento es evidencia de proveedor, no habilitación de venta. Próximo paso: vinculación de IDs en entorno QA, adaptar endpoints, validación fiscal y pruebas integrales.