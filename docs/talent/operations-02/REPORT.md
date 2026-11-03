# Talent 02 — CRM, vacantes y pipeline: implementación y QA local

Refs #441, #444, #455, #463, #466. Rama `feature/talent-02-crm-pipeline`.
Base compartida: integration/garciloga-talent `1486e48c7488d2c30d6e91c8365e1b3e5d4125bf`.
Esta continuación extiende el primer commit `78dabad948c0b1aa1937bc7532fc3010aa317e85`; no crea otro CRM.

**Implementación local entregada. Integración/certificación alojada: BLOCKED. Producción: BLOCKED.**
La extensión SQL sigue siendo una propuesta ejecutable para 01/12, no una migración adoptada.

## Comportamiento implementado

- Cuenta/contacto del CRM existente → cliente Talent, con referencias explícitas, FK compuesta
  contacto/cuenta, ámbito empresarial aprobado e idempotencia al vincular.
- Seguimientos y actividades sobre crm_accounts/crm_activities existentes. El pipeline comercial
  permanece independiente. La recepción de leads #461 conserva exclusivamente cuenta/contacto/actividad;
  cliente y vacante requieren acciones posteriores autorizadas. No se crean candidatos, consentimiento o cobros.
- Vacante y Architect persistidos: requisitos, competencias, responsabilidades, criterios observables,
  programa de referencia opcional del catálogo publicado y responsable derivado de sesión.
- Borrador → revisión registrada → autorización empresarial explícita → publicación → cierre.
  Edición posterior a publicación exige retirarla a borrador y repetir revisión/autorización con el MISMO ID.
  Cambiar contenido invalida la aprobación anterior; publicación directa SQL sin aprobación también se rechaza.
- Autorizador con capacidad por cuenta, rol/membresía/perfil activos y referencia de autorización.
  Al publicar se comprueba nuevamente su permiso vigente. Historial de briefs/autorizaciones inmutable,
  auditoría append-only y snapshots con contenido/versiones para verificación posterior.
- Vincular candidato existente asignado explícitamente al cliente y vacante abierta; no crea identidades.
  Movimientos exclusivamente por moveApplication/talent_move_application_v1, con versión y request_id originales.
- RLS por organización y cuenta/cliente, incluyendo restricciones aditivas en entidades consumidoras.
  El personal platform owner/admin no obtiene Talent owner: el provisionamiento exige aprobación empresarial
  y rol Talent preexistente. No crea ni modifica roles compartidos.
- API de sesión, límites de bytes, origen exacto, rate limit, errores estables y no-store.
  Panel responsive ES/EN/PT/FR con navegación, formularios, recuperación de borrador ante errores,
  reintentos con el mismo request_id y conservación de edición ante conflictos.
- Catálogo exclusivo: lib/position-curricula/published.json. Ninguna posición Prisma QA se publica o activa.

## Rutas y gates

- /talent/operaciones: organizaciones accesibles; /talent/operaciones/[organizationId]: panel.
- /api/talent/operations/[organizationId]: GET/POST.
- Enlace desde /admin/crm cuando el gate está habilitado; no cambia sus permisos.
- TALENT_ENABLED=1 + flags de organización talent.core y talent.pipeline + kill switch compartido.
- Gate adicional de adopción TALENT_OPERATIONS_SCHEMA_APPROVED=proposal-v1, **ausente por defecto**.
  No establecerlo antes de revisión/adopción 01/12, baseline real y validación de los consumidores.
- La extensión no inserta flags, membresías o permisos. Solo los fixtures locales habilitan datos sintéticos.
  El kill switch de entorno se aplica en servidor; para denegar SQL directo se apagan también flags de organización.

## Evidencia ejecutada

| Prueba | Resultado | Qué acredita |
| --- | --- | --- |
| npm ci --ignore-scripts --cache /tmp/talent-npm-cache | PASS | Checkout íntegro y dependencias del lockfile; sin cambiar versiones. |
| npm run test:talent:02 | PASS: 8 dominio/servicio + 7 HTTP | Validación, alcance, identidad, errores, retry y delegación al RPC compartido. |
| node --experimental-strip-types tests/talent-core-contract.test.mjs | PASS: 9 | Contrato compartido sin cambios. |
| npm run test:talent:db | PASS: 13 bloques | Fundación en PGlite y baseline stub, separada de la extensión. |
| npm run test:talent:02:db | PASS: 15 bloques | Handler/dispatcher reales + SQL, con sesión/transporte sustituidos; RLS, CRM, publicación, historia, revocación, rollback. |
| npm run test:talent:02:concurrency | PASS | PostgreSQL 17.11 real, dos sesiones psql; un ganador, un conflicto y replay correcto. Contenedor sin puertos ni red. |
| npm run test:talent:02:browser | PASS: ES/EN/PT/FR | Componente React real con API de fixtures: save/retry/conflicto/revisión/publicación/postulación/etapa; 360/390/768/1440 px; labels y teclado/foco; sin errores JS. |
| npm run typecheck | PASS | Proyecto íntegro, SDK y rutas. |
| Next compilado, GET/POST con global OFF | PASS | 404 TALENT_DISABLED real, sin sesión ni consulta de datos; disabled-http.json. |
| npm run build | PASS | Prebuild completo y build Next. Ver además build-final.txt para compilación final posterior a ajustes. |

Artefactos: executed/, evidence.json y capabilities.json. Las capturas tienen datos sintéticos.
Las pruebas de navegador NO usan el adaptador Supabase real; las SQL NO usan Auth/PostgREST alojados.
No trasladar estos PASS a certificación contra el baseline real ni a accesibilidad exhaustiva.

## Investigación y acceso al entorno

Se leyeron épica #441, issue #444, fundación #455 e informe #463; se buscaron ramas, commits,
issues y PR y se inspeccionaron los consumidores 03/04/05/09/11. No se localizó entrega 02 recuperable
antes de iniciar #466. 07 seguía sin entrega identificable en ese inventario.

El primer intento de clonación falló dentro del sandbox sin acceso de red. En esta continuación,
el permiso de red del entorno permitió clonar el repositorio completo e instalar dependencias
usando caché en /tmp. **El proxy ya no es un bloqueo vigente.** Se leyeron AGENTS.md, las guías Next
instaladas, changelog/docs Supabase y las guías de PostgreSQL, React y verificación aplicables.

## Pendiente para 01/12

1. Revisar/adoptar scripts/talent-02/schema.sql y rollback.sql con migración y contrato versionado.
   La fundación 1.0.0 y sus archivos propietarios permanecen intactos. El preflight rechaza vacantes
   existentes no-draft; reconciliar/backfillear de forma revisada, nunca por inferencia de nombres/correos.
2. Provisionar scopes reales con aprobación empresarial verificable. El RPC de administración es server-only;
   su llamador debe resolver p_staff desde sesión verificada y validar el registro de aprobación.
   No hay endpoint público de provisionamiento ni ascenso automático de operadores.
3. La inspección READ ONLY del proyecto garciloga-qa (lfbviwinvgcydgcpfezp) confirmó CRM presente, PK de membresías compatible y foundation/extensión ausentes. No se aplicó DDL. Adoptar primero #455 y la extensión; validar baseline real, advisors Supabase y sesiones Auth/PostgREST. Probar revocación y carreras alojadas,
   E2E autenticadas con dos organizaciones y dos clientes; verificar rutas, shell y localización reales.
4. Integrar con 03 el puente de identidad/consentimiento y el registro de candidate_assignments.
   No transformar talent_network_* en nuevos candidatos por coincidencia aproximada.
5. Reconciliar la proyección talent_candidate_vacancies del 04: su publicación debe derivarse
   de la autorización de este frente, sin segundo control independiente. Ese PR no está incorporado aquí.
6. Ejecutar contratos conjuntos con 05/07/09/11. Sus módulos no se reimplementan ni se importan
   silenciosamente. Revisión del flag intelligence y del contexto authz en el entorno alojado.
7. Revisar el RPC compartido ante expected_version NULL y acceso DML directo de etapas, sin modificar
   sus archivos desde este frente. La API 02 rechaza NULL y usa siempre el RPC; ver CONTRACT-PROPOSAL.md.

## Límites y riesgos

- Alta/provisionamiento empresarial y assignments de candidatos exigen un flujo administrativo aprobado;
  no se pueden autoconceder desde la UI.
- Panel acotado a 100 registros por sección, con aviso de truncación; hasta 1000 contactos por organización.
  No incluye búsqueda/paginación avanzada ni envío automático de mensajes.
- Cierre actual usa estado base cancelled; no registra una contratación ficticia ni sustituye Offer Desk.
- Responsable inicial: actor verificado; no hay reasignación arbitraria a terceros desde la interfaz.
- Idempotencia de vacantes y etapas conserva el último request por entidad; seguimiento CRM guarda
  request_id único por actor/cuenta. No se promete replay histórico ilimitado en el contrato compartido.
- Revocación se prueba para la siguiente petición y antes de publicar; no se afirma cancelación
  retroactiva de transacciones ya confirmadas.
- Accesibilidad verificada por labels, teclado, foco y viewport; auditoría exhaustiva y lector de pantalla pendientes.
- Usuarios previamente autorizados pueden haber leído datos: revocar permisos no borra copias previas.
- No hay deploy ni resultado remoto CI certificado. La aprobación jurídica/comercial sigue fuera de este frente.

## Reversión

Mantener gates OFF o revertir los archivos de aplicación de este PR. No hay cambios remotos que revertir.
Rollback SQL solo en QA desechable: elimina la extensión y sus grants/columnas, conserva CRM, candidatos,
postulaciones y pipeline de la fundación; está probado con reaplicación tras reconciliación explícita.
Al quitar las políticas aditivas se restaura el alcance más amplio de la fundación: NO usar ese rollback
como mecanismo de seguridad en producción ni con consumidores habilitados. No ejecutar foundation.down.
Producción requiere otro plan revisado y autorizado; aquí no se aplica ninguna migración.

Sin merge a main, despliegues, Stripe live, cobros, migraciones remotas ni habilitaciones de usuarios reales.
