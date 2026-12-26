# W5 · Integración aislada de soporte · 15 octubre 2026

Estado: CANDIDATO DE DESARROLLO VALIDADO LOCALMENTE, NO CERTIFICADO NI AUTORIZADO PARA RELEASE.

## Fuentes y conservación

- Repositorio Garciloga/codezero. Rama remota independiente `draft/w5-support-integration-qa-20261015`, creada desde HEAD comprobado `a7ce7bcb4577ee6e9dde032501f34961b2b4606c` de `draft/support-evidence-sql-repair-20261015`.
- PR #91: `5e7b876b311609e9c69dbf9bbcbae85ad7815b7d`; la rama base W5 contiene su reparación SQL posterior.
- PR #75: `22df91c9d129950e0efaf6d687fb3638890a66dd`. Se recuperaron sus fuentes exactas de UI, RPC, borradores SQL, diccionario, endpoint y pruebas. No se fusionó ninguna rama.
- Git por terminal devolvió 403 / autenticación indisponible. Se recuperó el árbol completo por el conector GitHub y se cotejaron los blobs Git. Ninguno de los 974 archivos de la fuente queda ausente. Las dependencias provienen de un checkout local existente; no se copiaron archivos .env ni secretos.
- El SHA final del candidato es el commit que contiene este informe y queda registrado de forma explícita en Notion. `w5-evidence/source-provenance.json` documenta el cotejo con la base; `w5-evidence/changed-files.json` enumera el delta remoto exacto.

## Defectos reproducidos y corregidos

1. La RPC antigua `mutate_support_ticket(...,'update',...)` podía cerrar tickets sin la resolución exigida por `support_operator_action`. Se rechaza con `SUPPORT_OPERATOR_REQUIRED` cuando la RPC avanzada está instalada; el contrato antiguo conserva su comportamiento si no está presente. La bandeja y endpoint antiguos se bloquean también al activar las banderas sandbox avanzadas.
2. Reabrir por respuesta del cliente o por cierre/reapertura dejaba `resolution_summary` obsoleto. El trigger común limpia ese campo y conserva el contador de reaperturas. Los RPC de cliente fijan el actor transaccional para atribuir sus eventos.
3. Fallos de transporte del RPC y fallos de borrado de Storage escapaban sin control. La ruta ahora reconcilia el resultado antes de compensar: conserva evidencia si la transacción es incierta, recupera el ticket ya guardado y devuelve 503 si no puede establecer un estado seguro. Solo un error PostgreSQL de las clases explícitamente autorizadas permite compensación inmediata cuando no hay referencia guardada. No se borra una captura potencialmente comprometida por una transacción aún en curso.
4. Repetir una creación duplicaba tickets y mensajes. El formulario incorpora UUID de solicitud; la RPC reutiliza el ticket con clave única por usuario, huella SHA-256 del contenido normalizado y bloqueo transaccional de la clave. Una huella distinta con la misma clave produce conflicto. El otro usuario puede usar la misma clave sin acceder al ticket anterior. Reintentar una carga puede producir un archivo redundante: la ruta elimina solo el archivo nuevo que no quedó referenciado por el ticket original. Los clientes antiguos sin clave siguen siendo compatibles y NO tienen esta garantía.
5. Faltaban 32 textos de descargas, módulo y captura en EN/PT/FR. Se añadieron traducciones y se incorporaron únicamente las claves ausentes de PR #75, conservando los catálogos actuales. Auditoría de texto activo: 0 ausencias; 1164 advertencias heredadas en módulos desactivados permanecen fuera de este alcance.

El primer fixture WebP animado no generaba múltiples cuadros; se corrigió el fixture para construir dos cuadros distintos y comprobar `pages=2` antes de probar el rechazo. Se conserva ese fallo de fixture, separado de defectos de producto.

## Conciliación #75 + #91

- Una sola tabla de tickets, conversación y flujo RPC existente: no se creó un CRUD ni un sistema de permisos paralelo.
- Se conservaron módulos/capturas de #91 en el detalle del usuario, en administración y en la mesa avanzada de #75.
- Historial público sin identidad del personal y notas privadas con permisos revocados al cliente.
- Orden `91 → 67 → 75` y orden `67 → 75 → 91` comprobados en bases PGlite independientes. El estado de cada fixture se destruye al cerrar el motor.
- SLA, asignación, prioridades, resolución, cierre/reapertura, mensajes y rollback de auditoría coexisten. El endpoint avanzado y las páginas requieren sandbox + `GARCILOGA_SUPPORT_OPERATOR_DESK=1`; las acciones del cliente conservan además su bandera existente.
- Los archivos `.DRAFT.sql` siguen siendo propuestas, NO migraciones remotas aplicadas. La migración de evidencia sigue sin instalarse en Supabase QA o producción. Instalar el ciclo avanzado implica retirar la escritura antigua: no instalar solo el SQL avanzado dejando la UI vieja como única operación disponible.

## Validación y evidencia

| Control | Resultado y límite |
| --- | --- |
| `npm ci` | FALLÓ por 403 de registry.npmjs.org; no se declara instalación limpia. Se usaron dependencias locales y se registraron versiones. |
| `npm test` | 442/442 PASS, 0 fallidas y 0 omitidas. Conteo de node:test incluye padres y subpruebas; no son 442 flujos E2E. |
| Suite PostgreSQL solicitada | 6/6 grupos PASS; node:test registra además el padre (7 entradas). PostgreSQL embebido PGlite 0.5.8 real, fixtures de Supabase sintéticos. |
| Integración PostgreSQL | 9 grupos por cada uno de dos órdenes (18), más dos padres. Incluye IDOR, RLS de tickets/mensajes/historial, notas privadas, revocación de perfil, identidad ausente, reintentos de creación y cierre, y fallo transaccional. |
| Ensayo original operador #75 | 13/13 PASS en PGlite. No se suma al conteo npm como certificación. |
| Ensayo workspace existente | 26/26 PASS en PGlite, incluido aislamiento organizacional. Es evidencia separada: no prueba soporte delegado por organización. |
| Pruebas runtime de evidencia | 12/12 PASS dentro de npm: Sharp real (PNG/JPEG/WebP, metadatos, SVG/PDF/ejecutable disfrazados, archivo truncado, tamaño, píxeles y animación) y handlers TypeScript reales ejecutados con dobles de Auth/RPC/Storage. |
| TypeScript | `npm run typecheck` PASS. |
| Next.js | `npm run build` PASS, Next 16.3.8. Banderas OFF durante compilación. |
| HTTP local | 9/9 PASS contra Next servido; página de descargas 200, APK 404 sin publicar, evidencia inválida 404 y sin sesión 401, redirecciones de páginas y mutaciones sin sesión, bypass antiguo 409 con mesa sandbox activa. Credenciales ficticias; backend remoto no contactado. |
| Chromium, Firefox, WebKit | NO EJECUTADOS: los tres ejecutables están ausentes. Instalación de Chromium bloqueada por 403 en cdn.playwright.dev; no se insistió ni se alteró la red. |
| Responsive / accesibilidad visual / sesión autenticada E2E | NO EJECUTADOS en navegador. No se presenta DOM simulado o HTTP como equivalente. |

Los logs `integration-before.log`, `runtime-before.log`, `uncertain-before.log` e `idempotency-before.log` conservan fallos anteriores. Los logs finales son `npm-test-final.log`, `build-final.log`, `typecheck-final.log`, `operator-after.log`, `workspace-postgres.log` y `http-local.log`. `npm-test-final.log` incluye la versión final de las pruebas de idempotencia y runtime; logs parciales anteriores se mantienen como historia, no como resultados adicionales.

## Riesgos y puertas pendientes

- No se probó GoTrue, JWT caducado firmado, revocación real de sesiones, Storage remoto, bucket/object policies o PostgREST remoto. Los handlers consultan `auth.getUser`; la ausencia de sesión está probada localmente. Las revocaciones SQL se comprobaron por estado del perfil, NO por permisos G4 completos.
- La fuente avanzada usa autorización heredada de `profiles` owner/admin. Debe conciliarse con G4 y la revocación central antes de liberar; no se inventó autorización organizacional para soporte. Los tickets actuales son privados por usuario y no tienen alcance delegado de organización.
- Si Storage o la consulta de conciliación no están disponibles, se preserva el archivo y se responde 503. Falta un recolector durable/reconciliador para residuos después de caída de proceso, carga confirmada sin respuesta o indisponibilidad de borrado. No se declara limpieza garantizada de todos los huérfanos.
- Creación idempotente para formularios nuevos y cierre idempotente sí están probados; las respuestas/notas repetidas siguen sin clave de solicitud y pueden duplicarse. Requieren extender el contrato de los formularios/RPC de #75 con la coordinación de ese frente.
- La serialización usa advisory locks y un índice único real; PGlite serializa las consultas de una conexión. Falta concurrencia multiconexión en PostgreSQL/Supabase de QA.
- Falta ejecutar instalación limpia por lockfile, CI sobre el SHA final y navegadores 320/360/390/412, claro/oscuro, teclado y accesibilidad. Los ensayos locales no son una certificación comercial.
- El APK sigue deshabilitado hasta artefacto firmado, SHA-256 y autorización de distribución. No se modificó su bandera de publicación.

Estas puertas requieren dependencias/red, backend integrado o reconciliación de contratos de otros frentes. Se detiene esa línea sin instalar componentes remotos o cambiar permisos compartidos.

## Reproducción y reversión

En una copia nueva de la rama: `npm ci`, `npm test`, `npm run typecheck`, `npm run build`, `node scripts/support-operator-db-check.mjs` y `node scripts/workspace-db-check.mjs`. Para la primera tarea puntual: `node --test tests/support-evidence-postgres.test.mjs`. La prueba HTTP exige `next start` local y las banderas sandbox indicadas; `scripts/support-w5-http-check.mjs` rechaza hosts remotos.

No aplicar DRAFT SQL directamente a proyectos remotos. Para repetir las pruebas de base se crean instancias PGlite nuevas y se destruyen al finalizar. Para revertir este candidato, abandonar la rama W5 o revertir su commit exclusivo; su base original es `a7ce7bcb4577ee6e9dde032501f34961b2b4606c`. No existe migración remota que revertir. No ejecutar DROP de tablas, bucket ni borrar evidencia de usuarios.

Candidato para revisión futura de Zona de abordaje: reparación SQL, conciliación UI/RPC #75/#91, idempotencia de creación y protección de evidencia, SOLO después de resolver las puertas pendientes y autorización de release. No se modificó #76, no se creó/actualizó otro PR, no hubo merge, despliegue, producción, Stripe, cuentas reales ni datos financieros. No hay protección de rama verificada; es una rama aislada, no una garantía de reglas de GitHub.
