# Garciloga Enterprise Modular · Fase 11 · Dirección comercial

Fecha: 5 de noviembre de 2026. Rama del PR #589, borrador sin despliegue.

## Rutas propuestas
- `/admin/direccion/cotizaciones` — bandeja de expedientes, filtro por estado y máximo de 25 registros.
- `/admin/direccion/cotizaciones/[quoteId]` — revisión individual, monto recalcado y comparado, vigencia, historial de revisiones y consentimientos.

Las páginas solo exponen **lectura**. No se añade ningún formulario o botón que ejecute aprobaciones, rechazos, cambios de plan, contratos, asientos o Stripe.

## Seguridad y alcance
- Requiere usuario autenticado, perfil activo de propietario verificado, sin sesión de soporte, y relación vigente con la organización interna de Garciloga.
- Todas las lecturas provienen de `server-only`. La clave de administración nunca aparece en cliente.
- Se activa exclusivamente cuando las condiciones de sandbox están verificadas y además `GARCILOGA_ENTERPRISE_QUOTES_SCHEMA_VERIFIED=1` y `GARCILOGA_ENTERPRISE_QUOTE_OWNER_REVIEW=1`. Una bandera no sustituye la revisión del esquema.
- No leer tablas nuevas si la función de revisión está apagada.
- Al consultar un detalle, se compara el precio persistido con el catálogo firmado de propuesta y se oculta el importe ante inconsistencia. La cantidad y bundles tampoco se aceptan sin comprobarlos.
- Los listados son acotados; se indica expresamente cuando se truncan los resultados.
- No se crean endpoints de lectura públicos ni APIs de aprobación.
- En el panel de Dirección general solo se enlaza el nuevo módulo en un sandbox autorizado.

## Verificación pendiente
1. Preparar un sandbox desechable con esquema y propietario consistentes.
2. Aplicar SQL solo allí; comprobar RLS y ejecutar advisors Supabase.
3. Probar aislamientos entre clientes, perfiles no owner, sesión de soporte e identidad de fundador.
4. Confirmar que un monto alterado o paquete cambiado no aparece como validado.
5. Ejecutar los tests estáticos, TypeScript y CI.
6. Validar contraste e interacción móvil y PC.
7. Diseñar acciones explícitas de aprobación/rechazo con registro transaccional y una confirmación independiente antes de cualquier contratación.

## Limitaciones
El proyecto QA revisado carecía de `platform_internal_organizations` y de las nuevas tablas de cotización. Por tanto, no se afirma que esta interfaz esté operativa allí. No se aplicó SQL a QA ni a producción y no se han almacenado cotizaciones reales.

Los pagos y el control de licencias existentes de Garciloga continúan intactos.
