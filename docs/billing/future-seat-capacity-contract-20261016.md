# Garciloga · Contrato de capacidad futura de licencias · Frente 4 (BORRADOR)

**Estado:** sin despliegue, sin migración aplicada, no enlazado con Identidad/RRHH. Rama `workstream/billing-stripe`. Este contrato no autoriza por sí solo una actualización Stripe.

## Problema entre frentes

Una organización contrata siete licencias, ocupa cinco y solicita bajar a cinco en el próximo ciclo. Mientras el contrato actual conserva siete, el flujo de invitaciones puede asignar las dos licencias sobrantes **después de programar la reducción**. El control solo al registrar la solicitud y al finalizar la llamada Stripe no evita nuevas ocupaciones días después.

## Lectura propuesta

El SQL borrador expone exclusivamente a `service_role`:

```sql
select public.billing_future_seat_capacity(:organization_id);
```

Resultado: `min(organization_contracts.seat_limit, min(target_seats de las reducciones pendientes))`. Solo considera intenciones del mismo `organization_id` en estado `pending`, `processing`, `scheduled` o `needs_reconciliation`. Para estado `applied`, el nuevo contrato debe reflejar ya la capacidad menor. Una organización inactiva, un contrato inactivo o caducado devuelve **NULL**; el consumidor debe negar nuevas invitaciones, nunca interpretarlo como capacidad ilimitada. Las decisiones ambiguas de Stripe reservan capacidad hasta su conciliación manual verificada.

## Integración necesaria por el propietario de Identidad

Para cada invitación nueva, reactivación o aceptación que ocupe una licencia:

1. Iniciar una transacción autorizada y obtener el bloqueo de `public.organizations` para esa organización, siguiendo la convención actual de capacidad de Identidad.
2. Leer `public.billing_future_seat_capacity(organization_id)` mediante una función interna confiable con privilegios suficientes (no publicar claves `service_role` al navegador).
3. Consultar `public.company_seat_usage(organization_id)` y contabilizar correctamente la reserva nueva, deduplicando invitaciones del mismo correo ya reservado según el esquema real.
4. Fallar cerrado si el límite es NULL, si no hay contrato vigente o si la operación excede el límite futuro.
5. Registrar el movimiento y liberar el bloqueo al finalizar la transacción.

**Responsabilidad:** este frente solo mantiene la tabla y el RPC de lectura; **no debe editar** los procedimientos, controladores, autenticación ni permisos de Identidad o RRHH. Esos propietarios deberán aceptar el contrato y establecer pruebas de integración conjuntas antes de activar la reducción comercial.

## Casos obligatorios para QA

- Contrato de siete sin reducción: hasta siete ocupadas/reservadas.
- Solicitud válida siete a cinco, cinco ocupadas: nueva invitación número seis bloqueada **después** de encolar.
- Solicitud en `processing`, `scheduled` o `needs_reconciliation`: el límite sigue en cinco; una respuesta Stripe ambigua nunca libera cupos automáticamente.
- Dos organizaciones distintas: la de siete no hereda la restricción de la de cinco.
- Contrato cancelado, vencido u organización desactivada: capacidad no disponible.
- Reducción aplicada y contrato sincronizado: límite físico cinco.
- Reconciliación validada de cancelación de schedule: solo un proceso autorizado puede cancelar la intención y liberar el cupo; nunca mediante un simple mensaje del frontend.
- Pruebas de concurrencia entre creación de invitación, actualización del pedido, reclamación y conciliación del webhook en PostgreSQL real.

## Riesgos y limitaciones

- El RPC devuelve una fotografía transaccional; **sin uso obligatorio bajo el bloqueo de organización en Identidad no elimina la carrera**. La función no ha sido ejecutada aún sobre PostgreSQL; PGlite no está disponible en este entorno.
- Stripe Test no está conectado con este contrato, no existe prueba de facturas ni schedule firmado y **no deben habilitarse mutaciones automáticas de reducción** todavía.
- Esta propuesta no altera las políticas comerciales: Starter MXN 249, Pro MXN 699 por licencia/mes, mínimo cinco; IVA/CFDI se evalúa por separado y no se emiten reembolsos de periodos pagados.


## Conciliación y liberación de cupos · contrato ampliado 16/10/2026

Cuando una reducción futura quedó en estado `scheduled` o `needs_reconciliation`, solo puede liberarse su reserva una vez que el backend de Billing obtenga **evidencia nueva** de Stripe Test: schedule conocido `released` o `canceled`, suscripción y customer originales, un único Price ID aprobado y cantidad de licencias original, invoice actual realmente `paid` y sin pago fuera de Stripe, ninguna modificación pendiente, y **fecha anterior a la renovación**.

La puerta pura `lib/billing/reconcile-cancelled-reduction.ts` devuelve únicamente autorización para **revisión manual**, nunca ejecuta Stripe, emite pagos, cancela schedules ni escribe contratos. Su entrada debe construirse de lecturas confiables del backend, **nunca** con flags de un cliente. El backend debe volver a vincular `intentId`, `organizationId` y `seatOrderId` con los registros reales.

Una vez aprobada la revisión, el borrador SQL define `public.billing_release_reconciled_seat_reduction(intent,subscription,schedule,customer,verified_at)`, disponible solo para `service_role`. La función verifica que la evidencia tenga máximo 120 segundos de antigüedad respecto al reloj SQL, que el pedido/cliente y la programación coincidan (con comparación segura ante NULL), que la organización y contrato estén activos con la **capacidad original todavía pagada**, y que la fecha efectiva no se haya alcanzado. Adquiere locks en orden **pedido → organización → intención**. Si es elegible pasa a `cancelled`; si ya fue cancelada devuelve false sin liberar nuevamente. Si falla, no libera cupos.

**Límite crítico:** SQL **no puede comprobar por sí solo** el estado ni el pago en Stripe. Solo un adaptador backend confiable, todavía pendiente, puede combinar la validación del proveedor, la lectura actual de organización/cliente y la transición transaccional. No habilitar la liberación automática ni tratar este borrador como migración aplicada.

**QA de este ciclo:** 14/14 tests Node locales del nuevo validador PASS y TypeScript PASS, blobs cotejados con GitHub; 19/19 invariantes estáticas de SQL, contratos y fixtures PASS. Los casos PostgreSQL sobre dos tenants, RLS, fecha de evidencia, idempotencia, ownership y capacidad futura **están escritos pero no ejecutados** por ausencia de PGlite/postgres.


## Corrección según la semántica oficial de Stripe · 16/10/2026

La API distingue operaciones con efectos distintos:
- [Release a schedule](https://docs.stripe.com/api/subscription_schedules/release): **mantiene la suscripción vigente** y mueve el vínculo al campo `released_subscription` dejando `subscription=null`. Solo este estado `released`, con `released_subscription` coincidente con la suscripción original, puede considerarse para la revisión de liberación de cupos.
- [Cancel a schedule](https://docs.stripe.com/api/subscription_schedules/cancel): **puede cancelar de inmediato la suscripción asociada**. Por ello un schedule `canceled` nunca autoriza directamente la liberación de los cupos en el flujo de reducción; requiere un procedimiento separado de recuperación del servicio/pagos.

Se actualizó `verifyStripeTestScheduleCancellation` para **rechazar `status=canceled`**, exigir `status=released`, `subscriptionId=null` y `releasedSubscriptionId` original. Se añadió la verificación de factura vigente con una única línea de precio y cantidad aprobados, importe base de 249 o 699 MXN por licencia y total cobrado concordante. Las promociones/descuentos/facturas complejas no pasan automáticamente.

El borrador SQL registra `SCHEDULE_VERIFIED_RELEASED` como motivo interno, dejando `status='cancelled'` para **la intención local de reducción**, no para la suscripción Stripe. No confundir ambos estados ni activar este RPC sin verificación Stripe Test real.

**Ejecución local en el ciclo:** 21/21 pruebas Node del validador PASS y contrato TypeScript PASS; hashes de los dos archivos cotejados exactamente con los blobs de GitHub. PostgreSQL, RLS, E2E y llamadas Stripe Test reales siguen pendientes.
