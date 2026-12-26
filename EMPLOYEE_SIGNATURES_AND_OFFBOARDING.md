# Acuse y firma simple de documentos + checklist de salida — 2026-11-13

Dos piezas nuevas sobre el archivero. Código integrado (#696) y presente en producción `7505cbf4`. Inventario Supabase del 16/11 confirma `employee_document_signatures_20261113` y `offboarding_checklists_20261113` aplicadas el 14/11 (solo metadatos; sin SQL remoto). E2E nuevas: NOT RUN. Las pruebas históricas se conservan abajo.

## Qué NO se construyó, y por qué

**No hay checklist de onboarding nuevo.** Ya existe en Operaciones (`business_ops_onboarding_templates`, `business_ops_onboardings`, `business_ops_onboarding_tasks`: plantillas por puesto, tareas por área RR. HH./TI/líder/persona, evidencia, notificaciones y reporte) y el 30/60/90 de `people-development`. Duplicarlo habría creado dos fuentes de verdad. El checklist de **salida** sí faltaba: solo existe `company_departures` (baja programada del asiento y su sucesor, orientada a licencias y cobros).

## 1. Acuse y firma electrónica simple

Incluido en todos los planes. Se pide desde el archivero de la persona.

| Tipo | Qué registra |
|---|---|
| `ACKNOWLEDGE` | "Leí y acepto / recibí": persona, hora, texto mostrado, SHA-256 del documento |
| `SIGN` | Lo anterior + nombre escrito por la persona |

- **Quién pide:** team leader (solo su equipo directo) y admin; nunca sobre uno mismo. **Quién firma:** únicamente la propia persona desde su sesión (un admin firma lo suyo, jamás lo de otro). Gestión puede cancelar una solicitud pendiente; una resuelta es definitiva.
- **Rechazar:** la propia persona puede rechazar un acuse o una firma pendiente con un motivo de 5 a 500 caracteres (`emp_doc_decline_signature`, estado `DECLINED`, migración `20261226100000`). Es final, no crea evidencia de firma, detiene los recordatorios y avisa a quien la pidió sin incluir el motivo. Para insistir se crea una solicitud nueva.
- Al pedirla, el documento queda **visible para la persona y bloqueado**, y un documento con solicitud (pendiente o resuelta) **no se puede eliminar**, ni por gestión: es evidencia.
- Lo que se firma es la versión exacta (SHA-256 al pedir la firma). `emp_doc_complete_signature` es **una sola operación atómica**: bloquea la solicitud, comprueba que el documento sigue siendo la misma versión, guarda la evidencia, cierra la solicitud y escribe la bitácora.
- La evidencia (`emp_doc_signatures`) es append-only, incluso para `service_role`. Guarda IP y agente de usuario; **el comprobante no los muestra**.
- Pantallas: panel en `/documentos` y `/documentos/persona/[userId]`, resumen en `/documentos/firmas`, comprobante imprimible en `/documentos/comprobante/[id]`.

### Alcance legal (importante)

Es firma electrónica **simple**: acredita quién confirmó, cuándo y sobre qué versión. **No es e.firma ni constancia de conservación NOM-151**, y los textos y el comprobante lo dicen. Para contratos laborales o finiquitos conviene revisarlo con un especialista laboral antes de venderlo como firma con validez legal. `method` está acotado a `SESSION_CONFIRMATION` a propósito: un proveedor NOM-151 o un código por correo se suman ahí sin migrar datos.

## 2. Checklist de salida (offboarding)

- Tablas `hr_offboarding_runs`, `hr_offboarding_tasks`, `hr_offboarding_events` (bitácora append-only). Una sola salida abierta por persona.
- **Quién gestiona:** el mismo predicado que las bajas de asientos, `company_can_offboard` (owner/admin, o manager/supervisor con la concesión `can_offboard` sobre el equipo de la persona). Nadie gestiona su propia salida.
- **La persona** solo ve su checklist si gestión se lo comparte (`subject_visible`; por defecto no, para poder preparar la salida antes de comunicarla), solo las tareas que le tocan, y solo puede marcarlas como hechas.
- 15 tareas sugeridas en 4 áreas con fechas relativas al último día (nunca creadas ya vencidas); gestión puede agregar, omitir (con motivo obligatorio) y reabrir. **No se cierra con tareas obligatorias pendientes** (lo impone la API y también la BD).
- Pantallas: `/offboarding` y `/offboarding/[runId]`.
- No está atada al flujo de bajas de asientos (`/teams/{org}/licenses`): una tarea sugerida lo recuerda, pero no se programa sola.

## Archivos

| Capa | Archivo |
|---|---|
| SQL firmas | `supabase/migrations/20261113200000_employee_document_signatures.sql` |
| SQL salida | `supabase/migrations/20261113210000_offboarding_checklists.sql` |
| Política pura | `lib/employee-documents/signatures-policy.ts`, `lib/offboarding/policy.ts` |
| Servidor | `lib/employee-documents/signatures-server.ts`, `lib/offboarding/server.ts` (+ exports nuevos en `lib/employee-documents/server.ts`) |
| API | `app/api/v1/documents/signatures/**`, `app/api/v1/offboarding/**` |
| Pantallas | `app/documentos/{signatures-panel,firmas,comprobante}`, `app/offboarding/**` |
| Pruebas | `tests/employee-document-signatures.test.mjs`, `tests/offboarding-checklists.test.mjs` |

## Estado de verificación

| Qué | Resultado |
|---|---|
| `tsc --noEmit` | PASS |
| Pruebas nuevas + archivero (`npm run test:employee-documents`, `npm run test:offboarding`): 51 | PASS 51/51 |
| Pruebas de navegación | `navigation-search.test.mjs` 5 PASS, 2 FAIL; **las mismas 2 fallan sin estos cambios**. Resto PASS |
| Migraciones aplicadas a un Postgres 16 local desechable con tablas mínimas (auth.users, organization_memberships, storage.buckets) + comprobaciones de comportamiento (29 errores esperados y las comprobaciones de éxito): duplicados, firma atómica y sus 5 errores, evidencia inmutable (UPDATE/DELETE/TRUNCATE), solicitud definitiva, huella inmutable, cierre protegido, salida única abierta, omitir con motivo, sin acceso para `anon`/`authenticated`; reaplicación idempotente | PASS |
| Migraciones en QA (`garciloga-qa`) con datos reales | **NOT RUN** |
| Migraciones en producción | **NOT RUN** (no autorizada) |
| E2E en navegador (pedir, firmar, comprobante, checklist de salida) | **NOT RUN** |
| Prueba visual en móvil | **NOT RUN** |

## Pendientes (no simulados)

1. **Aplicar las migraciones** en QA y repetir las comprobaciones con datos reales; la prueba local usó un esquema mínimo, no el real.
2. **Recordatorios por correo/push**: los recordatorios ya existen pero solo por la bandeja de avisos de la app (ver "Recordatorios"). Correo o push serían un canal adicional.
3. **Firma a varias personas a la vez** (por ejemplo un reglamento para toda la empresa): hoy se pide persona por persona.
4. **Código por correo y proveedor NOM-151** para subir el valor probatorio.
5. **Plantillas editables de salida:** las 15 tareas sugeridas viven en `lib/offboarding/policy.ts`; gestión agrega tareas por salida pero no edita la plantilla.
6. **Textos en EN/PT/FR**, igual que el archivero.
7. Si Operaciones tiene un flag (`GARCILOGA_OPERATIONS_ENABLED`) para bajas de asientos, el checklist de salida **no** depende de él.


## Recordatorios

Canal: bandeja de avisos de la app (`notify_in_app`, categoría "Avisos operativos"), respetando las preferencias de aviso de cada persona. No se creó tabla ni canal nuevo; cada aviso es idempotente por clave, así que repetir o retomar el proceso no duplica nada.

| Cuándo | A quién | Frecuencia |
|---|---|---|
| Al pedir la firma o el acuse | Persona | una vez |
| Con fecha límite: de 2 días antes al día de vencimiento | Persona | una vez |
| Vencida | Persona | una vez por semana |
| Vencida | Quien la pidió | una vez |
| Sin fecha límite | Persona | a los 7, 14 y 21 días (máximo 3) |
| Al firmar | Quien la pidió | una vez |

Solo generan avisos las solicitudes pendientes y las personas con membresía activa. El aviso lleva solo el título de la solicitud.

- Reglas puras: `lib/employee-documents/signature-reminders.ts`. Envío: `signature-reminders-server.ts`.
- Proceso diario: `GET /api/cron/document-signature-reminders` (requiere `Authorization: Bearer $CRON_SECRET`), programado en `vercel.json` a las 15:25 UTC.
- Los avisos al pedir y al firmar son de mejor esfuerzo: si fallan, la operación sigue.
- Pruebas: `tests/employee-document-signature-reminders.test.mjs` (reglas y contrato). Ejecución real del proceso contra una base: NO EJECUTADO.
