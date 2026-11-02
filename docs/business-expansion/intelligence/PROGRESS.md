# Frente 2 — Business Intelligence & Services

Base común: `main` @ `b6011eba2736d3699d6b7d4acc7a89fca2a393ee`. Rama aislada: `feat/business-intelligence-parallel-20261101`.

## Alcance
Seis módulos planificados: Quality, Customer Health, Talent Match, Process Intelligence, Voice, Business Services.

## Primer incremento
- Catálogo provisional de precios MXN para 11 módulos SaaS; Business Services se presupuestará por proyecto.
- Cotizador puro para Business Base (399), Select (899), Growth (1,899), Enterprise (3,499) y asiento adicional (49).
- Cálculo de módulos incluidos, complementos y validaciones de entradas.
- Cuatro pruebas contractuales Node.
- **No modifica productos, suscripciones, precios, checkout, facturas ni el acceso a planes históricos.**

## Riesgos y siguientes pasos
- **No es un módulo comercial completo**. Falta backend autenticado, persistencia, tenant RLS, UI y análisis real de costes.
- Los importes son una propuesta; jamás deben utilizarse para conceder acceso ni crear Checkout directamente.
- Cualquier integración Stripe exige aprobación explícita y un precio verificado en el servidor.
- Deben validarse los supuestos de negocio en pilotos antes de publicar tarifas.
- El módulo Business Services requerirá definición de alcance para cada proyecto.
- Mantener separado el código del Frente 1 y no tocar navegación global, PR #385 ni PR #262.

Estado: **IN DEVELOPMENT**. QA local de lógica: 4/4 PASS; CI remota pendiente de comprobación.
