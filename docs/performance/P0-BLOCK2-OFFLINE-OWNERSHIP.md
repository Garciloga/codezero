# Garciloga P0 — bloque 2: propiedad y recuperación de captura offline

> Informe histórico. Estado consolidado y nombres vigentes de migraciones: [aceptación del #677](P0-CONSOLIDATED-ACCEPTANCE.md).

Base: `main` e2474aa contrastado el 10 noviembre, más el bloque 1 del PR #677 (4e9257b). Rama de trabajo `fix/clock-offline-ownership-p0-20261110`; PR incremental con base en la rama de #677. PR borrador #679: https://github.com/Garciloga/codezero/pull/679. Sin merge, despliegue, migraciones remotas ni cambios comerciales.

## Diagnóstico

1. `Checada` guardaba la cola en `tt-queue:${organizationId}`. El cliente no separaba empleados de la misma empresa; `/api/v1/punches` resuelve el empleado a partir de la sesión autenticada que recibe el envío. Una cuenta distinta podía enviar marcas pendientes capturadas por otro usuario.
2. El servidor acepta un máximo de 50 marcas; el cliente enviaba la cola completa. Más de 50 marcas bloqueaban la sincronización.
3. Se retiraba todo el lote ante cualquier 2xx, aunque faltaran confirmaciones. Las respuestas de error pueden incluir veredictos calculados antes de persistir: no son comprobantes de guardado.
4. El almacenamiento ignoraba excepciones de lectura/escritura; la UI podía afirmar que guardó una marca pese a cuota agotada o almacenamiento bloqueado. Un JSON corrupto podía ser reemplazado silenciosamente al agregar otra marca.
5. La revisión de compatibilidad encontró que clientes anteriores al bloque 1 borraban la cola ante errores HTTP distintos de `RATE_LIMITED`. Rechazar abruptamente todo envío antiguo sin identidad podría perder los registros que se intenta proteger.

## Implementación y archivos

- `lib/time-tracking/offline-queue.ts`: claves v2 por empresa/usuario (componentes escapados), lectura validada sin sobrescribir datos corruptos, append idempotente por ID y retirada exclusiva de IDs enviados con confirmación terminal `ACCEPTED`, `DUPLICATE` o `REJECTED`. Serializa actualizaciones mediante Web Locks donde esté disponible; conserva compatibilidad en navegadores sin esa API.
- `lib/time-tracking/actor-binding.ts`: compara la identidad esperada con la identidad autenticada por el servidor. El ID recibido sirve para rechazar contexto obsoleto; no selecciona empleado ni concede permisos.
- `app/api/v1/punches/route.ts`: autentica/autoriza con `ttActor` primero. El protocolo `offlineQueueVersion:2` exige `expectedUserId`; versión inválida o actor distinto se rechazan antes de leer el contexto del empleado o escribir. Se conservan autorización de kiosco, licencias, Ver/Editar, contratos, periodos, ausencias e idempotencia existentes.
- `app/api/v1/employees/[id]/shift-status/route.ts`: el encabezado opcional `X-Garciloga-Actor` evita cargar el estado de otra sesión en una página antigua.
- `app/inicio/time-clock-widget.tsx` y `app/asistencia/page.tsx`: pasan el usuario verificado en servidor y usan una key de empresa/usuario para remontar el componente al cambiar contexto. Inicio/Pocket siguen usando el componente y las autorizaciones existentes.
- `app/asistencia/checada.tsx`: envía la identidad y versión, drena lotes de hasta 50 conservando IDs originales, retiene respuestas parciales/errores y muestra reintento y progreso inmediato de sincronización; bloquea la captura mientras procesa el lote. Las colas antiguas se conservan intactas y se avisa para revisión mediante corrección autorizada. Un fallo de almacenamiento conserva la intención en memoria y ofrece reintento con el mismo ID; no afirma persistencia. Se mantiene la captura offline en la vista completa; un cambio de sesión detectado bloquea acciones de ese contexto.
- `app/asistencia/api.ts`: mensajes recuperables de versión, sesión y cola corrupta.
- Pruebas: `tests/time-tracking-offline-queue.test.mjs`, `tests/time-tracking-actor-binding-runtime.test.mjs`, regresiones existentes de Inicio y navegación adaptadas; ampliación de `scripts/p0-workforce-browser-check.mjs`.

No cambia CSS, logo, paleta, transparencias, preferencias guardadas, obligatoriedad de Pocket, permisos laborales, saldos, nómina ni automatizaciones comerciales. No añade paquetes ni servicios.

## Transición y límites de seguridad

Los clientes v2 envían siempre identidad. Los clientes sin versión mantienen temporalmente el contrato anterior, tanto online como offline; los GET sin encabezado también conservan compatibilidad. **El riesgo de clientes antiguos todavía activos no está cerrado.** El endurecimiento global requiere comprobar primero actualización/retirada de esos clientes y recuperación supervisada de sus colas. No se activa un corte ni se infiere autoría de datos antiguos.

La clave local y la identidad declarada no son firma criptográfica ni protección contra un usuario con acceso al almacenamiento del navegador. La autorización sigue residiendo en sesión, permisos y servidor. Sin Web Locks se mantiene el comportamiento compatible y la idempotencia de servidor; no se certifica concurrencia completa entre múltiples pestañas. El bloqueo de almacenamiento solo permite retener en memoria: cerrar o recargar antes de confirmar puede perder esa intención; la UI lo advierte. No se prometen garantías de durabilidad que el dispositivo no ofrece.

La cola antigua solo se detecta para un aviso genérico: no se muestran sus marcas, nombres ni localizaciones a otro usuario; no se migra, elimina ni envía. La corrección requiere identificar al empleado y usar las aprobaciones/auditoría existentes. No se crea una importación automática de registros de autor desconocido.

## Pruebas y evidencia

- Helper de cola/identidad: 4/4 PASS. Aislamiento A/B y empresa A/B, ID estable, confirmaciones parciales/ajenas, JSON corrupto, almacenamiento fallido y colas antiguas intactas.
- Rutas reales POST/GET con autenticación y dependencias simuladas: 5/5 PASS. Owner/admin/employee, denegaciones previas de autenticación/permisos, v2 sin actor, actor distinto, versiones malformadas y compatibilidad de solicitudes antiguas; se verifica que los rechazos no alcancen lecturas/escrituras del empleado. No son sesiones reales de Supabase ni certificación RLS.
- Chromium de escritorio y Pixel 7 emulado, claro/oscuro: 4/4 PASS en la matriz ampliada, con HTTP simulado. Verifica una petición por ráfaga, B no envía cola de A, otra empresa intacta, cola antigua intacta, 51 marcas en lotes 50+1, sesión cambiada sin escrituras, 2xx incompleto conservado, fallo de almacenamiento sin falso éxito y reintento del mismo ID.
- Regresiones focalizadas de engine, navegación, Inicio, Pocket, permisos, contrato/periodos y Time Off: ocho archivos PASS. El runner reporta archivos; no se presenta ese número como cantidad de assertions ni como E2E.
- Typecheck y build: se ejecutan sobre el código final; el resultado de cierre se registra al finalizar. No se modifica el prebuild ni se declara PASS un workflow remoto no ejecutado.

```sh
node --experimental-strip-types tests/time-tracking-offline-queue.test.mjs
node --experimental-strip-types tests/time-tracking-actor-binding-runtime.test.mjs
node scripts/p0-workforce-browser-check.mjs
NODE_OPTIONS=--max-old-space-size=6144 npm run typecheck
# Mismos placeholders de CI; no son credenciales reales.
NEXT_PUBLIC_SUPABASE_URL=https://example.supabase.co NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_ci_placeholder SUPABASE_SECRET_KEY=sb_secret_ci_placeholder NODE_OPTIONS=--max-old-space-size=6144 npm run build --ignore-scripts
```

No hay métricas autenticadas nuevas de INP, LCP, TTFB, hidratación ni bundles en este bloque. No se declaran alcanzados los objetivos globales de rendimiento.

## Liberación, pendientes y rollback

1. Revisar primero #677 y este PR incremental; no fusionar ni desplegar sin aprobación expresa. El bloque 2 no necesita migración DB nueva. La migración de Harkat del bloque 1 sigue siendo una dependencia de aquel bloque.
2. Validar en QA con dos sesiones reales, empresas A/B, permisos efectivos y Android físico. Verificar lectura de estado y escritura de actor v2, exclusión Pocket y servidor, reintentos, rechazo y auditoría. Las pruebas locales no sustituyen esta validación.
3. Comprobar que API e interfaz v2 se publican conjuntamente; mantener soporte temporal al contrato anterior. Inventariar los clientes antiguos antes de endurecer el contrato sin versión. No cambiar derechos ni inferir propietarios para recuperar colas.
4. El rollback debe conservar las claves v2, el bloqueo de actor y la retención de la cola antigua. Ante una regresión, detener la sincronización automática del cliente y conservar ambos almacenes mientras se prepara una corrección; mantener el servidor validando identidad. Revertir únicamente UI/lotes si procede. Volver ciegamente a la cola por empresa reintroduce el riesgo identificado; no se debe fusionar v2 con la cola antigua ni reenviarla como el usuario actual. No hay SQL ni datos de servidor que revertir en este bloque.

## Avance real

Criterios propios del bloque: (1) claves por usuario/empresa, (2) rechazo de sesión v2 obsoleta, (3) retención de legado, (4) lotes acotados completos, (5) eliminación solo por acuse, (6) fallo de almacenamiento/reintento fiel, (7) compatibilidad del contrato anterior y (8) aceptación autenticada con dispositivos/roles reales. Los siete primeros tienen evidencia local: **7/8 = 87,5% del bloque**, con el octavo pendiente. Esto no equivale a disponibilidad en producción.

Los porcentajes integrales conservan el criterio de cierre del bloque 1: no se cierra un requisito amplio de las fases por una mejora parcial. Fase 1: 0/8 requisitos integrales cerrados; global: 0/30. Siguen en curso rendimiento global, seguridad autenticada y transición del legado; fases 3–5 sin cambios funcionales en este bloque.

## Cierre de validación — 11 noviembre 2026 UTC

Código final: `e7c78f3`. Typecheck **PASS (exit 0)** sobre la versión con feedback de sincronización. Compilación final de Next **PASS (exit 0)**, con placeholders de CI y `--ignore-scripts`: compilación, comprobación de tipos y generación de páginas completadas. No se reejecutó todo el prebuild ni una suite global `npm test` en este bloque; se ejecutaron las regresiones focalizadas indicadas. La compilación anterior también pasó, pero se repitió tras el último ajuste de feedback para comprobar el código final.

Resultados finales: helper **4/4**, rutas reales con auth simulada **5/5**, matriz de navegador **4/4**, incluidas visibilidad de progreso, bloqueo de captura durante envío y protocolo v2 en todas las peticiones; ocho archivos de regresiones **PASS**. `git diff --check`: PASS. No hay fallos locales pendientes en esos checks; siguen pendientes las validaciones reales de QA, Android físico y transición del legado. No se agregaron dependencias; no se presenta la auditoría de dependencias del bloque anterior como una nueva auditoría.

GitHub, SHA e7c78f3: consulta de workflows asociados a PR devolvió `workflow_runs: []` y consulta de commit statuses `statuses: []`. Es una consulta limitada del conector, no prueba de CI aprobada. No se esperó a Actions. PR #679 mantiene base en #677 y permanece borrador.

Lectura de QA `lfbviwinvgcydgcpfezp` durante este bloque: **0 cuentas CRM**, RPC `crm_account_page` ausente y sin versión de migración correspondiente. Se mantiene la dependencia de Harkat del bloque anterior; no se aplicó DDL ni se modificaron datos remotos.

El porcentaje de requisitos integrales cerrados corresponde a esta auditoría/encargo, no a la madurez del producto ni a afirmar que sus módulos existentes no están implementados. El bloque entrega código y pruebas verificables; la aceptación funcional global continúa pendiente.
