# Correcciones de validación para producción · 22 de octubre de 2026

Base: `ed1c318263092b71bec5a0c241d2f75e57fa5e4c` de Garciloga/codezero.

## Cambios de esta entrega

- 83 textos añadidos en inglés, portugués y francés para Inicio, Mis oportunidades, búsqueda de vacantes, suscripción, espacios internos y avisos de sesión. Se conservan importes, porcentajes, placeholders y condiciones comerciales existentes.
- `public.internal_work_items` queda clasificada como dato personal de operaciones, con dueño y retención; esta entrega no cambia su esquema, RLS ni permisos.
- Los dos enlaces de la portada hacia Cómo funciona y La ruta desactivan la precarga automática, siguiendo el control de integridad existente.
- La auditoría de marca normaliza rutas Windows antes de aplicar las exclusiones de catálogos y las excepciones técnicas existentes.
- Los controles de proveedores IA y consentimiento de sucesión aceptan rutas Windows y saltos CRLF respectivamente. Se conserva la lista permitida de dos archivos proveedores y el requisito de consentimiento.
- El presupuesto UI se comprueba sobre el JSON serializado que se transfiere, con el mismo límite de 230.000 bytes, para evitar que el formato del archivo en Windows altere el resultado.
- Catálogos por sección regenerados dentro de sus presupuestos; el mayor es francés/admin, 229.229 bytes.

## Evidencia local

- `npm test`: 998/998, cero fallos.
- `npm run test:database`: PASS en PostgreSQL descartable (workspace, progreso de práctica, finanzas, integraciones/notificaciones, actividad académica y desarrollo de personas).
- Auditoría de traducciones activas: cero faltantes; los módulos inactivos conservan pendientes y no se activan en esta entrega.
- Auditoría de marca: cero hallazgos.
- `node scripts/roadmap-draft-gate.mjs`: PASS.
- `npm run audit:curriculum`: PASS de integridad; no sustituye revisión editorial humana.
- `npm run build`: PASS, incluidas TypeScript y generación de páginas. Sus logs y el estado productivo se registran en el informe de esta sesión.

## Alcance y reversión

Sin migraciones nuevas, nuevas dependencias, cambios de precios ni activación de servicios. El motor de prácticas no recibe cambios de comportamiento. Para revertir esta entrega, promover la revisión productiva previa; no hay reversión de base de datos necesaria.

Los bloques 1–5 ya integrados en la base no se presentan como funcionalidad creada por estas correcciones. La comprobación HTTP posterior valida disponibilidad, salud de base y acceso inicial; no certifica todos los flujos autenticados ni Android físico.
