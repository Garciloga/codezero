# Garciloga — Centro Corporativo y Finanzas MX (borrador de seguridad)

**Fecha:** 2026-10-11. **Estado:** desarrollo propuesto, sin merge ni despliegue. La migración SQL NO se ha aplicado. Sin ella, los nuevos módulos no pueden utilizarse.

## Acceso
- /internal: navegación del personal habilitado.
- /internal/team: exclusivamente propietario: altas internas, cambios de rol, revocación y excepción individual. Sin suscripciones Stripe ni asientos de empresa.
- /internal/finance: propietario y colaboradores con finance.view; sólo finance.write registra movimientos.
- profiles.role=owner conserva todos los permisos y es inmodificable mediante el nuevo panel; legacy admin no es propietario.
- Cuentas cliente no se convierten automáticamente en colaboradores. Excepciones customer.* quedan registradas, pero no afectan rutas legacy hasta conectar autorizaciones con todas las API.
- Validaciones de servidor y RLS server-only. Auditoría de permisos y cambios críticos antes de liberar.

## Hipótesis fiscales de 2026
- IVA general 16% sujeto al acto, lugar y excepciones; IVA acreditable sólo cuando reúna requisitos legales y CFDI válido.
- ISR para persona moral del régimen general: 30% del resultado fiscal anual, nunca 30% de los cobros. El panel muestra una proyección ilustrativa a partir de margen simple; NO estima correctamente pagos provisionales.
- Pago de honorarios PM a PF general: retención ISR 10% de base y para los supuestos que procedan 2/3 de IVA.
- PM a PF RESICO: retención ISR 1.25%; cuando el acto esté sujeto a retención IVA conforme reglamento, 2/3 de IVA.
- Las retenciones sobre pagos a proveedores son obligaciones separadas; no se descuentan automáticamente de los impuestos de ventas.

**Ejemplo orientativo: servicios profesionales de MXN 1,000 base:** IVA 160; retención ISR 100; retención IVA 106.67; neto a transferir proveedor 953.33. Validar caso con contador antes de aplicar.

Fuentes:
- https://wwwmatnp.sat.gob.mx/articulo/19848/articulo-1
- https://wwwmat.sat.gob.mx/articulo/93578/articulo-9
- https://wwwmatnp.sat.gob.mx/articulo/36658/articulo-106
- https://wwwmatnp.sat.gob.mx/articulo/59511/articulo-113-j
- https://www.sat.gob.mx/cs/Satellite?blobcol=urldata&blobkey=id&blobtable=MungoBlobs&blobwhere=1461172548439&ssbinary=true

## Gates antes de integración
1. Identificar entidad fiscal Garciloga: PF/PM, régimen, RFC y lugar de prestación. Validar con contador.
2. Revisar RLS, service-role, CSRF, roles, tenant isolation, suspensión y auditoría. Asegurar protección del backend existente.
3. Ejecutar pruebas, build y pruebas negativas por permiso.
4. Actualizar rutas legacy que siguen usando requireAdmin y que podrían conferir acceso demasiado amplio.
5. Integración Stripe Test/CFDI, reembolsos, cancelaciones, neto de comisiones y conciliación bancaria (fuera del alcance del borrador actual).
6. Fiscalización real sólo después de reglas versionadas, validación de timbrado y políticas contables.
7. Mantener este PR borrador; no anunciar funcionalidades no publicadas.

## Mejoras pendientes
Multi-rol; búsqueda/paginación y filtros, aprobaciones dobles, exportación auditada, gestión de CFDI, movimientos automáticos idempotentes, módulos operativos y ajustes finos por organizaciones.
