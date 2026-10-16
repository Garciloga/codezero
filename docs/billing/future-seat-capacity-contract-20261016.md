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
