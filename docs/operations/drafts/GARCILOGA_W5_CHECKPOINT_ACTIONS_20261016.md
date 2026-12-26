# Garciloga · Frente 5 · checkpoint de continuación · 2026-10-16

Rama única: `workstream/support-operations`. No merge, PR original modificado, despliegue, SMTP, QA compartido ni producción. No afecta Elijacis ni contexto personal.

## Trabajo recuperado, sin repetirlo
La rama contenía la integración de los candidatos de soporte de los PR #75 (operadores/SLA/auditoría) y #91 (módulo y captura privada), además del reporte de SLA incorporado en el ciclo anterior. Los resultados anteriores de PGlite, tests y build constan en `GARCILOGA_W5_SUPPORT_INTEGRATION_QA_20261015.md` y `GARCILOGA_W5_CHECKPOINT_20261016.md`. No atribuirlos a este nuevo HEAD.

## Trabajo nuevo: solicitudes de mensajes idempotentes
- SQL **DRAFT** en `garciloga-support-action-idempotency.DRAFT.sql`: tabla `support_action_receipts` con clave `(actor_id,request_id)`, RLS sin acceso cliente, comprobación de actor activo, propiedad de ticket para usuario y rol del operador. El SQL reserva la clave antes de invocar el RPC de conversación original, todo en una misma transacción. Repetición idéntica retorna el ticket sin duplicar y reutilización de clave con distinta acción/ticket/contenido devuelve `REQUEST_CONFLICT`.
- Se usa huella SHA-256 del contenido normalizado, sin guardar cuerpo duplicado en el comprobante; no es mecanismo de autenticación.
- Rutas de respuesta cliente y acciones de agente adaptadas. Se usa la nueva función **solo** si `CODEZERO_ENVIRONMENT=sandbox` y `GARCILOGA_SUPPORT_ACTION_IDEMPOTENCY=1`. Fuera de esa combinación continúan sus RPC existentes; el operador ya requiere su bandera independiente de sandbox.
- Formularios de conversación añaden UUID aleatorio por envío (cliente, respuesta de operador, nota privada); validación en `lib/support-action-idempotency.mjs` y contrato de tipos propio.
- Se comprobaron los casos de campos JSON omitidos: el SQL ahora falla cerrado con `IS DISTINCT FROM`.

## Evidencia nueva
- `node --test tests/support-action-idempotency.test.mjs`: **8/8 PASS** en Node 22.16.0 sobre copia local comprobada contra los SHA de blob de GitHub.
- Revisión de seis invariantes estáticos directamente sobre los archivos remotos de la rama: **6/6 cumplen**. El test persistido `tests/support-action-idempotency-contracts.test.mjs` queda incluido para su ejecución en la batería futura.
- `tests/support-action-idempotency-postgres.test.mjs` contiene fixtures aislados para duplicados, conflicto, permisos, notas privadas, auditoría, rollback de fallo y datos ausentes, pero **NO se ejecutó** aquí porque el entorno local no tiene PGlite ni un PostgreSQL disponible.
- **No certificadas en este HEAD:** PGlite, npm test global, typecheck, build Next, sesión autenticada remota, concurrencia real de múltiples conexiones, navegador, CI, infraestructura de QA.

## Puertas de seguridad y siguiente ciclo
1. Ejecutar `node --test tests/support-action-idempotency.test.mjs tests/support-action-idempotency-contracts.test.mjs tests/support-action-idempotency-postgres.test.mjs` sobre un checkout/worktree aislado con `npm ci`; después la suite completa, typecheck y build.
2. Verificar paralelismo con conexiones PostgreSQL independientes; revocación de usuario en sesión activa y tiempos de respuesta; probar enlaces y formularios en un navegador autenticado aislado.
3. La migración SQL es solo un borrador y la bandera permanece OFF hasta autorizar una instalación aislada. No ejecutar SQL en QA compartida ni producción.
4. Pendientes anteriores del alcance: reconciliador durable de evidencia, notificaciones/escalamiento persistente y controlado, permisos organizacionales, QA de adjuntos, visual/E2E y contratos entre frentes.

No declarar el Frente 5 terminado ni afirmar que la idempotencia está verificada extremo a extremo.
