# Free → Empresarial: actualización segura, 4-nov-2026

## Producto
- El responsable de Free elige Starter o Pro, MXN (USD si está configurado), y la cantidad de usuarios; mínimo 5 licencias y nunca menos que el responsable más empleados/invitaciones pendientes.
- Usa la facturación existente de Stripe para licencias de empresa: **ningún acceso premium antes de suscripción activa y factura pagada**.
- Se conserva el **mismo UUID de organización**, nombre, responsable, empleados e invitaciones sin aceptar. Las invitaciones usan los mismos IDs para que los enlaces existentes funcionen.
- Una conversión exitosa archiva el espacio Free (con su historial y auditoría intactos) y pasa a las rutas de equipo de pago; no duplica organizaciones.
- El usuario puede contratar módulos adicionales disponibles desde la plataforma de pago. No se inventan precios Enterprise ni se promete activar módulos no publicados.

## Cambios
- `supabase/migrations/20261108110000_free_org_upgrade_paid_activation.sql`: columnas de origen Free en órdenes de licencias, congelamiento temporal de altas durante Checkout, conversión atómica dentro de `sync_company_seat_subscription` pagado/verificado, migración de miembros/invitaciones.
- `/api/organizations/free/upgrade`: validación de propietario y correo, cupos, precio de Stripe, consentimiento explícito, orden idempotente, checkout; Stripe webhook anterior sigue siendo la autoridad.
- `/organizations/free/[organizationId]/upgrade`: cotización y pago; `/organizations/free/[organizationId]`: acceso y estados de pago; invitaciones vigentes redirigen al flujo empresarial.
- Cancelación sin cargo: `/api/organizations/free/upgrade/cancel` expira de forma verificada un checkout abierto antes de liberar el cupo temporal.
- `/teams/[organizationId]/ampliar`: portal empresarial de ampliación para licencias y módulos aprobados; nuevos módulos con Checkout, módulos en suscripción existente con vista previa de prorrateo y confirmación. `/api/commercial/checkout` vuelve a ruta de módulo válida.
- No se modifican las claves Stripe ni se crean cobros de prueba en Live.

## Controles
- Los Checkout concurrentes utilizan una reserva de orden y una clave idempotente, evitando cobros duplicados al repetir el formulario.
- La función RPC crea el registro pagado solo tras el ciclo de pago verificado de Stripe y revalida capacidad bajo bloqueo SQL.
- Datos Gratis no se fusionan con datos de otra empresa; la identidad del propietario se verifica en el servidor.
- Invitaciones nuevas y aceptaciones en Free se bloquean temporalmente hasta 41 minutos durante Checkout para evitar sobreocupación. En cancelaciones, el bloqueo vence con la sesión más 60 segundos.
- Las notificaciones repetidas no duplican el tenant.
- Una cancelación de un plan pagado no borra datos; su contrato expira y los permisos premium dejan de concederse. La reducción automática a cinco empleados y la elección de qué empleados mantener requieren un flujo posterior.

## Validación completada
- Migración de Free + migración de upgrade aplicadas en **Supabase QA**.
- SQL QA transaccional con rollback comprobó: ningún tenant pagado antes de confirmación, preservación de UUID, miembros, invitación pendiente y enlace, orden activa, revocación de Free, idempotencia de evento, bloqueo de nuevas invitaciones durante Checkout.
- El entorno QA tiene un guard adicional `codezero_private.qa_organization_seat_limits`: en el test se empleó un trigger temporal transaccional para configurar la capacidad de la empresa simulada, y todo se revirtió.
- Test de contrato de código: `node --test tests/free-org-upgrade-contract.test.mjs`.
- E2E navegador autenticadas y pago Stripe Test real: **no ejecutadas**; no declarar PASS.
- Los pagos por módulos adicionales dependen del feature flag comercial y del catálogo de precios aprobados. Sin flag, la UI permanece informativa sin checkout.

## Secuencia de despliegue
1. Fusionar PR #556 (Free) antes de este PR; desplegar su migración primero.
2. Fusionar el PR de upgrade tras compilación y chequeos.
3. Aplicar migración upgrade de forma secuencial en Supabase producción; comprobar funciones/privilegios y referencias.
4. Desplegar commit preciso en Vercel producción y confirmar READY y alias.
5. Crear empresa Free con una cuenta cliente de QA autorizada, invitar usuarios verificados, iniciar Checkout en Stripe Test y esperar webhook pagado; comprobar mismo ID y acceso. No ejecutar cobros Live para pruebas.
6. Verificar ausencia de fuga multi-empresa y módulos de pago sin contrato.
7. Monitorear webhooks y alertas. Si falla UI, revertir solo el código sin eliminar datos de la BD.

## Exclusiones deliberadas
- No hay compra de Enterprise sin contrato autorizado; ni automatización de downgrade si excede cinco empleados.
- No se crean artificialmente precios ni módulos de pago.
