# Archivero de documentos por persona — 2026-11-13

Cada miembro de la empresa tiene un archivero con carpetas y documentos. Código integrado (#695) y presente en producción `7505cbf4`. Inventario Supabase del 16/11 confirma `employee_documents_20261113` aplicada el 14/11 (solo metadatos; sin SQL remoto). E2E nuevas: NOT RUN. Los resultados de abajo conservan su fecha histórica.

## Alcance y reglas (decididas por el propietario)

- **Incluido en todos los planes.** No es un módulo comercial: no hay fila en `commercial_modules`, ni precio, ni activación por contrato. Basta una membresía activa.
- **Persona:** ve lo que ella subió y lo que gestión publicó (`EMPLOYEE_VISIBLE`). Puede subir (tope 10 MB) y borrar solo lo suyo si no está bloqueado. No crea carpetas. No existe "solo yo".
- **Team leader** (`manager`/`supervisor`): ve y gestiona **solo a su equipo directo** (`organization_memberships.reports_to = su user_id`), sin jerarquía hacia abajo. Ve todo el archivero de la persona, crea carpetas, sube (tope 50 MB), elige visibilidad, bloquea y borra.
- **Admin** (`owner`/`admin`): lo mismo sobre cualquier persona de su empresa, además de la bitácora.
- Lo que sube la persona nace visible para ella; lo que sube gestión nace `MANAGEMENT_ONLY` salvo que se publique al subir.
- **Contratos de RR. HH.** aparecen en la raíz del archivero como carpeta "Contratos (RR. HH.)", **solo lectura**, sin duplicar archivos. Los ve la propia persona y la administración (owner/admin), el mismo criterio de `/api/hr/employee-contracts/document`; el team leader no los ve. La descarga usa esa ruta existente. No se pueden mover, editar ni borrar desde el archivero.
- Retención: borrado lógico; el archivo físico se conserva hasta 1 año después de la baja de la cuenta de la empresa (ver pendientes).

## Archivos

| Capa | Archivo |
|---|---|
| SQL (4 tablas `emp_doc_*`, bucket privado, RLS, triggers) | `supabase/migrations/20261113190000_employee_documents.sql` |
| Política pura (permisos, límites, firma de bytes, saneado) | `lib/employee-documents/policy.ts` |
| Servidor (autorización, carpetas, subida en dos pasos, descarga, bitácora) | `lib/employee-documents/server.ts` |
| Empresa activa para páginas | `lib/employee-documents/page-context.ts` |
| API | `app/api/v1/documents/**` |
| Pantallas | `/documentos`, `/documentos/equipo`, `/documentos/persona/[userId]` |
| Enlace desde la ficha de persona | `app/teams/[organizationId]/person/[userId]/page.tsx` |
| Menú | `lib/navigation-workspaces.ts` ("Mis documentos", "Documentos del equipo"), `lib/suite-navigation.ts` |
| Pruebas | `tests/employee-documents.test.mjs` (`npm run test:employee-documents`) |

## API v1

Todas reciben `organizationId` y `userId` (dueño del archivero). Las mutaciones exigen `Origin` de confianza, sesión y límite de tasa. "No existe" y "sin acceso" responden igual (404).

| Endpoint | Qué hace |
|---|---|
| `POST /api/v1/documents/upload` `{action:"prepare"}` | Valida nombre, extensión, tamaño por rol y carpeta; devuelve URL firmada de subida (un uso) y registro pendiente de 30 min. |
| `POST /api/v1/documents/upload` `{action:"complete"}` | Descarga el objeto, verifica tamaño por rol, **firma de bytes**, extensión y calcula **SHA-256**; registra el documento. Si algo falla, borra el objeto. |
| `GET /api/v1/documents/{id}` | Redirige a URL firmada de 60 s y registra la descarga. |
| `PATCH /api/v1/documents/{id}` | Visibilidad, bloqueo, carpeta, nombre (misma extensión) o nota; cada campo exige su permiso. |
| `DELETE /api/v1/documents/{id}` | Borrado lógico. |
| `POST /api/v1/documents/batch` | Publica u oculta hasta 100 documentos de una persona (todo o nada). |
| `POST /api/v1/documents/folders`, `PATCH`/`DELETE …/folders/{id}` | Crear, renombrar, archivar (solo vacía). Profundidad máxima 3. |

El archivo nunca pasa por el cuerpo de la función (mismo patrón que `lib/mobile-evidence-server.ts`), así que los topes de 10/50 MB no chocan con el límite de cuerpo de las funciones.

## Seguridad

- RLS activado y `revoke all` a `anon`/`authenticated` en las 4 tablas; solo el servidor con service role, después de comprobar sesión, empresa, rol, equipo directo y visibilidad **en cada llamada**.
- FKs compuestas por empresa y por dueño (impiden mezclar empresas o personas). La bitácora `emp_doc_activity` es append-only, también para `service_role` (UPDATE/DELETE/TRUNCATE rechazados por trigger). La identidad de un documento (ruta, hash, tamaño, tipo, quién lo subió) es inmutable.
- Bucket `employee-documents` privado, sin políticas en `storage.objects`.
- Límites en BD además de en servidor: 50 MB absolutos y 10 MB si sube una persona.
- Tipos: PDF, DOCX, XLSX, JPG, PNG, HEIC. Ruta en storage = `{org}/{persona}/{uuid}` (nunca el nombre original).

## Estado de verificación

| Qué | Resultado |
|---|---|
| `tsc --noEmit` | PASS |
| `tests/employee-documents.test.mjs` (20: matriz de permisos, equipo directo sin jerarquía, límites 10/50 MB, firma de bytes, saneado, contrato estático de migración/API/menú) | PASS |
| Sintaxis de la migración (parser de Postgres, 34 sentencias) | PASS |
| Pruebas de navegación existentes | 40 PASS, 2 FAIL en `tests/navigation-search.test.mjs`; **las mismas 2 fallan sin estos cambios** |
| Migración aplicada en QA (`garciloga-qa`) + 31 pruebas SQL con datos reales, deshechas por transacción (carpetas 3 niveles/ciclos/duplicados, FKs por dueño y empresa, límites 10/50 MB al byte, tipos, identidad inmutable, bitácora append-only incl. TRUNCATE, sin privilegios para anon/authenticated, RLS, bucket privado sin políticas, retención) | **PASS 31/31**; sin datos residuales; avisos de seguridad: solo INFO «RLS sin políticas» (patrón del repo) |
| Migración en producción | **NOT RUN** (no autorizada) |
| E2E de subir, publicar y descargar en navegador | **NOT RUN** |
| Prueba visual en móvil | **NOT RUN** |

## Pendientes (no simulados)

1. **Aplicar la migración** en QA y correr pruebas SQL con datos; no se ejecutó SQL remoto.
2. **Proceso programado de retención.** `emp_doc_retention_due(org, closed_at)` solo *lista* objetos vencidos. Hoy `organizations` no guarda la fecha de baja de la cuenta; falta esa fuente y la autorización para borrar objetos. El plazo (1 año) conviene validarlo con un especialista laboral.
3. **Antivirus:** no existe; se verifica firma de bytes y tipo, no contenido malicioso.
4. **Capacidad:** el proyecto de producción está en plan gratuito de Supabase (1 GB de archivos según el plan). Con archivos de hasta 50 MB conviene plan Pro antes de lanzar.
5. Acuse y firma electrónica simple: ya existen, ver `EMPLOYEE_SIGNATURES_AND_OFFBOARDING.md` (e-firma avanzada y NOM-151 siguen pendientes). Fuera de la primera versión: solicitudes de documentos, plantillas, campos personalizados, vencimientos con alertas (la columna `expires_on` ya existe pero ninguna pantalla la captura todavía), textos en EN/PT/FR.
6. Los cajones iniciales sugeridos (`SUGGESTED_FOLDERS` en `policy.ts`) existen como constante pero **no se crean automáticamente**: hoy team leader o admin crean las carpetas que necesiten.
