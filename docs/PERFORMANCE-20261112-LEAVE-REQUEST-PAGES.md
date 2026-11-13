# Time Off: navegación acotada por solicitudes anteriores

Continuación de controles de integración: [FINGERPRINT-REVIEW](PERFORMANCE-20261112-FINGERPRINT-REVIEW.md).

Continúa [LEAVE-CYCLE-PAGINATION](PERFORMANCE-20261112-LEAVE-CYCLE-PAGINATION.md). Base funcional `afecb08`; main revisado `689c74a`. Sin migraciones, paquetes, servicios nuevos o cambios de reglas laborales.

## Archivos y comportamiento

`app/api/v1/leave/requests/route.ts`: el GET antes devolvía solo las 100 solicitudes más recientes, sin continuación. Conserva el máximo de 100, sus columnas y filtros, y añade orden por id para desempatar created_at, un cursor opcional y nextCursor en la respuesta. No se toca el POST.

`lib/leave/request-page.ts`: cursor versionado con fecha/ID, base64url y longitud máxima de 512. Valida forma, UUID y timestamp antes de interpolar el filtro PostgREST; rechaza entradas inválidas con 400 después de autenticar y comprobar empleado. Conserva microsegundos de PostgreSQL sin convertir a Date.toISOString(). El cursor expresa posición, no autorización: organización, empleado, rol y fecha de ingreso se verifican de nuevo en cada GET. Los administradores conservan su consulta histórica permitida y el rate limit leave-list/120 permanece.

La paginación usa created_at menor o misma fecha e id menor, sin offsets crecientes. El conteo exact de las filas restantes permite continuar incluso si el servidor entrega menos de 100 por respuesta. Conteo ausente/inconsistente o error de base produce LEAVE_READ_FAILED/503. No se presume que una respuesta corta sea el final sin verificarlo.

`app/asistencia/ausencias/workspace.tsx`: añade controles de solicitudes anteriores/más recientes con las clases existentes; reemplaza la página de solicitudes en vez de acumular todas las filas. Mantiene como máximo 100 solicitudes de historia en memoria/render y una pila de cursores para volver. No descarga páginas automáticamente. Cada navegación usa solo el GET de solicitudes, sin recargar políticas, saldos o intenciones futuras.

La paginación comparte la exclusión síncrona existente de acciones: un doble toque no duplica la lectura y no se inicia una cancelación mientras se carga una página. Busy/aria-busy proporcionan feedback. Error HTTP o respuesta incompleta/con forma inesperada conserva la página, cursor y navegación anteriores para reintentar. Una mutación exitosa conserva el refresh existente y reinicia la historia en las solicitudes más recientes. Read-only puede leer páginas sin obtener controles de mutación. Aprobaciones mantiene su carga dedicada y no solicita historia personal.

`app/asistencia/ausencias/page.tsx`, `app/asistencia/ausencias/aprobaciones/page.tsx`: claves por organización/usuario/vista reinician la instancia del workspace al cambiar ese contexto y evitan reutilizar el estado privado de otra cuenta/empresa. No se añade almacenamiento persistente, caché global o compartida.

Se mantienen colores, CSS, animaciones, campos, estados y acciones existentes. Los controles de paginación son funcionalidad nueva con estilos actuales; no se afirma que el HTML sea idéntico. Se etiqueta la sección de historia para accesibilidad. No se cambian saldos, cálculos, permisos, RLS, aprobaciones, cancelaciones, contratos, planes o precios.

## Medición y reproducción

`tests/helpers/leave-request-page-fixture.mjs` ejecuta el GET real con el SDK Supabase instalado y HTTP simulado, incluidas proyección, filtros, conteos y cursor. No es una validación de PostgreSQL/PostgREST remoto ni RLS real. `tests/leave-request-pagination.test.mjs` cubre páginas, timestamp empatado, precisión, límites del servidor, cursores inválidos/inyección, separación de tenant/empleado, fecha de ingreso, admin y errores.

`tests/leave-first-action.test.mjs` conserva sus doce casos anteriores y añade cuatro de navegación: máximo 100 artículos, doble activación, exclusión de mutaciones, vuelta a recientes, error HTTP/JSON con reintento, lectura readonly y separación de aprobaciones. Utiliza los manejadores reales con hooks/HTTP simulados, sin navegador.

Comparación con `scripts/compare-leave-request-pagination.mjs`, conjunto sintético de 205 solicitudes con la misma fecha y microsegundos:

| Propiedad | Antes | Después |
| --- | --- | --- |
| Solicitudes accesibles desde la respuesta/interfaz | Primeras 100, sin continuación | 205 en tres páginas |
| Máximo por respuesta/página | 100 | 100 |
| Lecturas para ese recorrido completo | No disponible | Tres GET |
| IDs distintos recuperados | 100 | 205 |

El cliente mantiene 100 artículos después de avanzar y volver, sin acumular 200. La carga inicial self conserva sus cuatro GET; cada cambio de página añade uno. No se afirma reducción de esa carga inicial o menor latencia. El conteo exact añade trabajo de base; no se midieron EXPLAIN, consumo de memoria, INP, LCP o CLS.

```sh
git show afecb08:app/api/v1/leave/requests/route.ts > /tmp/garciloga-leave-request-before.ts
node --experimental-strip-types scripts/compare-leave-request-pagination.mjs /tmp/garciloga-leave-request-before.ts
node --experimental-strip-types --test --test-isolation=none --test-reporter=spec tests/leave-request-pagination.test.mjs tests/leave-first-action.test.mjs tests/leave-approval-contract.test.mjs tests/leave-module-navigation-and-policy-console.test.mjs tests/leave-tenant-attendance-contract.test.mjs tests/time-off-independent-home.test.mjs tests/leave-input-validation.test.mjs tests/leave-schema-contract.test.mjs
```

## Validaciones y estado

- **48 casos PASS**, cero fallos, en ocho archivos; nueve casos nuevos y controles previos de mutaciones/aprobaciones/navegación conservados.
- Comparador anterior/nuevo PASS: 205 IDs distintos, tres páginas y máximo de 100.
- Next.js 16.4.3, TypeScript y generación de 315 páginas completados, salida **0**, después de añadir la comprobación de respuestas incompletas. Comando directo `npm exec --ignore-scripts -- next build`, dos workers, heap de 6 GiB y placeholders existentes de Supabase; sin prebuild agregado.
- Semgrep estricto final app/lib: **2.305 archivos, cero hallazgos y cero errores**, seis reglas existentes; se confirmó que incluye el helper de cursor. Escaneo focalizado de nueve archivos de código/pruebas: cero hallazgos no permitidos con detect-secrets y configuración/lista existentes; no resuelve el escaneo global pendiente.
- Revisión React: estado por instancia/contexto, referencias antes de await, dependencias de refresh, botones nativos, errores sin avance y módulo de Buffer exclusivo del servidor. No se añade memoización o una librería UI.
- Sin E2E, Playwright, navegador, cuentas adicionales, credenciales nuevas o SQL en producción. No se certifican interacciones Android/lector de pantalla o apariencia real de los controles mediante estas pruebas.

## Riesgos y avance

Las páginas son lecturas separadas: solicitudes creadas/cambiadas entre ellas pueden alterar lo observado. El cursor conserva el orden de avance por created_at/id, pero no crea una instantánea transaccional. La pila guarda cursores, no respuestas antiguas; volver realiza otra lectura autorizada. No se presenta un total global estable al usuario.

Sigue pendiente revisar todas las listas de Time Off, las intenciones futuras y el resto de integraciones. Aprobaciones ya agrupaba sus consultas y no se reimplementó. Esta entrega no cierra la auditoría general del módulo ni garantiza los objetivos web de campo.

Preparado en `perf/navigation-search-index`, PR #686 borrador; sin merge ni despliegue. Permanecen los controles globales de integración pendientes; E2E no es requisito. Rollback: revertir el commit, sin SQL o datos que restaurar; vuelve a mostrarse solo la primera página de 100.

Inventario anterior 32/44. Se añade y cierra la tarea 45, paginación navegable del historial personal con página acotada. Avance local **33/45 = 73,33%**; no equivale a porcentaje de despliegue o certificación de producción. No se agregan unidades por pruebas/diagnóstico ni se cuentan E2E.
