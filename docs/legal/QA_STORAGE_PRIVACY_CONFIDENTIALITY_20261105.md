# QA · Storage privado y cola ARCO confidencial — fase 6
**2026-11-05 · PR #586 · aplicación en rama, no fusionada ni desplegada**

## Almacenamiento privado de candidatos en Supabase QA
- Se verificó que el bucket `talent-candidate-private` está configurado como privado (`public=false`), y que las políticas Storage de lectura, inserción y eliminación utilizan el contexto autenticado y rutas asociadas a organización/usuario.
- Se prepararon dos candidatos, enlaces y perfiles de ejemplo en dos organizaciones QA independientes, además de dos referencias sintéticas a objetos `storage.objects`.
- Toda la preparación y consulta se ejecutó entre `BEGIN` y `ROLLBACK`. No se subieron PDF reales ni se cambiaron objetos de clientes.
- Con `SET LOCAL ROLE authenticated` y `request.jwt.claim.sub` de cada candidato, el conteo de objetos visibles fue:
  - Actor A: **1 propio, 0 de la otra organización**.
  - Actor B: **1 propio, 0 de la otra organización**.
- Una prueba de eliminar objetos directamente por SQL fue rechazada por el guard `storage.protect_delete()`; esto es un mecanismo de protección de Supabase, no evidencia de que el endpoint Storage de borrado se haya ensayado.
- El borrado real a través de la API de Storage, incluido su comportamiento tras revocar consentimiento, requiere pruebas HTTP autenticadas con archivos QA y un token de sesión válido.
- Ningún objeto ni perfil sintético quedó persistido.

## Nuevos controles de confidencialidad para solicitudes de privacidad
- `/privacy-requests` solo presenta descripción, tipo de solicitud y seguimiento en tickets propios; mantiene el inicio de sesión obligatorio.
- La API general `/api/support/tickets` rechaza anexos/screenhots cuando `category='privacidad'` **antes** de registrar evidencia o subir a Storage. Esto evita usar el bucket general de soporte para identificaciones, justificantes u otros documentos sensibles.
- El panel principal `/admin` filtra los asuntos, descripciones y conteos de tickets ARCO para administradores que no sean el propietario.
- La mesa avanzada `/admin/support` (sandbox), el detalle `/admin/support/[id]` y los dos endpoints de mutaciones administrativas aplican la misma barrera de acceso, independiente del estado de la interfaz.
- La API de archivos heredados de tickets `/api/support/tickets/[id]/evidence` impide que un administrador no propietario descargue anexos de casos de privacidad; el titular conserva acceso al propio caso.
- Los reportes generales de soporte excluyen los casos ARCO, que deben ser tramitados con acceso restringido.
- `tests/privacy-confidential-support-20261105.test.mjs` añade contratos de regresión que corren con `npm run test:legal-trust`.

## Validaciones de comportamiento incorporadas
- `tests/privacy-admin-mutation-runtime-20261105.test.mjs`: pruebas de ejecución de las APIs de actualización normales y de la mesa avanzada usando clientes aislados simulados y roles de prueba. Comprueba: admin no propietario bloqueado para casos ARCO, propietario autorizado, admin conservando su operación sobre tickets técnicos, ticket inexistente sin mutación privilegiada.
- `tests/support-evidence-runtime.test.mjs`: regresiones reales de las rutas de soporte ejecutadas con mocks. Se agregó comprobación de rechazo de imágenes en ARCO antes de journal/Storage y prohibición de leer evidencia antigua de un caso de privacidad para administradores no propietarios.
- `tests/privacy-confidential-support-20261105.test.mjs`: contratos estáticos de los filtros y rutas.
- Estas pruebas están integradas en `npm run test:legal-trust`, que corre durante `prebuild`. Las comprobaciones de roles se ejecutan sin usuarios ni datos reales. **No constituyen una prueba E2E autenticada con sesiones de producción**.

## Verificación de aplicación (Preview Vercel)
- **Deployment:** `dpl_3qLNz7ZDRdVE9xSVvmXqWG7BjhQ6`, URL `https://codezero-njhbao2bn-codezerov1.vercel.app`.
- **Commit de aplicación sometido a build:** `112a60162cffdcc13e975c2e57f661855faefeb3`.
- **Estado:** `READY`, compilación de Next.js finalizada y sin errores de build.
- **`test:legal-trust`: 54 pruebas aprobadas, 0 fallidas**, incluyendo verificaciones de autorización administrativas y de soporte con módulos/roles simulados.
- **Smoke HTTP de Preview:** `/cookies`, `/terms` y `/privacy` respondieron 200; la visita anónima a `/privacy-requests` terminó en la página de acceso; el endpoint Talent On Demand deshabilitado respondió 404 `NOT_ENABLED`.
- QA: las tablas sintéticas y el inventario Storage del bucket de candidatos permanecieron en cero registros tras el `ROLLBACK`.
- **Limitación:** los tests mock de roles no sustituyen sesiones HTTP reales. No se enviaron formularios ARCO con identidades reales ni se probaron descargas/borrados reales de blobs.

## Advertencias y pendientes
- Los casos ARCO siguen residiendo en `support_tickets`, no en una tabla segregada con ACL específica. Aunque la UI y las rutas administrativas restringen el acceso, se debe auditar cualquier otro consumidor de datos de soporte que utilice service role antes de afirmar segregación completa.
- El propietario debe gestionar la verificación de identidad y aplicar la decisión de privacidad por un canal adecuado. **No hay borrado automático, revocación global de datos ni envío de identificaciones por tickets.**
- No se han examinado los contenidos existentes de los tickets de producción. Los casos antiguos con anexos no se alteraron ni borraron.
- Aún falta un ensayo con sesiones reales de distintos roles y empresas sobre HTTP, Storage, lectura, descarga y borrado en QA. Un test de RLS en SQL no equivale a E2E de navegador.
- Cualquier mecanismo futuro de documentos sensibles necesita bucket específico, roles mínimos, registros auditables, expiración y revisión jurídica.

**Sin SQL en producción, sin cambios a políticas RLS, sin operaciones reales de Stripe y sin despliegue productivo del PR.**
