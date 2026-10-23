# MXN y USD juntos

Referencia comercial fija autorizada por Isaac el 22/oct/2026: **19.60 MXN = 1 USD**. Redondeo por unidad al centavo más cercano, mitad hacia arriba. No se usa cotización en tiempo real.

| Plan mensual | MXN por persona | USD por persona | USD mínimo 5 personas |
| --- | ---: | ---: | ---: |
| Starter | 249.00 | 12.70 | 63.50 |
| Pro | 699.00 | 35.66 | 178.30 |

La cantidad de asientos multiplica el precio unitario ya redondeado. No convertir el total MXN porque produciría diferencias de centavos con Stripe. Los importes de impuestos y el total final se revisan en Stripe; no se habilita cálculo fiscal automático ni se aplica la tasa MXN a una proyección USD.

## Configuración pendiente

Crear dos **Prices mensuales separados en USD**, con esquema por unidad y uso licensed, en el entorno aislado de Stripe y después en producción:

- `STRIPE_STARTER_USD_PRICE_ID`: 1270 centavos USD.
- `STRIPE_PRO_USD_PRICE_ID`: 3566 centavos USD.
- `GARCILOGA_USD_BILLING_ENABLED=1`: habilita nuevas compras USD solo después de validar el proveedor. Sin el flag o sin ambos IDs únicos, el servidor rechaza la compra USD y la web muestra disponibilidad pendiente.

Los Prices existentes MXN conservan sus IDs y precios. USD admite mensual; anual MXN conserva su implementación y USD anual no se anuncia. Los add-ons independientes conservan sus gates actuales; no se vende un add-on solo por tener precio de referencia.

Checkout recibe `currency: mxn|usd`; si falta, usa MXN. El servidor elige el Price autorizado y comprueba moneda, importe, recurrencia y cantidad. No acepta importes ni Price IDs enviados por el cliente. El webhook resuelve los nuevos IDs al mismo plan y concede acceso tras la confirmación verificada existente. Las renovaciones reconocen el Price original y lo conservan en ambas fases; los cambios de seats rechazan un cambio de moneda. La conciliación conserva grupos por moneda sin sumarlos como si fueran equivalentes.

## Aceptación antes de activar

Probar checkout personal y de cinco asientos en ambas monedas, firma y repetición de webhook, pago fallido, cancelación, reintentos y renovación con la moneda original. Confirmar que un Price con importe o moneda incorrectos no crea sesión. Verificar que no se pueden mezclar o reutilizar IDs MXN/USD. No se crearon Prices ni cobros en una cuenta remota durante esta entrega.

Fiscal: el usuario aún no dispone de proveedor PAC. Se conserva la preparación CFDI existente y el timbrado pendiente. No declarar facturación fiscal operativa hasta configurar proveedor, credenciales de pruebas y aceptación contable.

Referencia de implementación: [Stripe: productos y precios](https://docs.stripe.com/products-prices/manage-prices).
