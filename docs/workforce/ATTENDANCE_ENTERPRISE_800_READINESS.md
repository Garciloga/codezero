# Asistencia Enterprise 800+ | Estado y certificación

**26 de noviembre de 2026. Desarrollo parcial. Capacidad operativa Enterprise pendiente de certificación.** Rama `nara/attendance-enterprise-800`, [PR #781](https://github.com/Garciloga/codezero/pull/781). Base contrastada con `main` en `480e78aa582d26eb829458fc0c7308e84423ac3b`.

## Cobertura comercial

| Requisito | Evidencia y límite |
| --- | --- |
| Entrada y salida individual | Captura y máquina de estados existentes. Motor y restricciones base aprobados en local. Concurrencia API pendiente. |
| Fecha, hora y lugar | Marcas con UTC original, recepción y zona. Presence Shield registra evidencia de sucursal cuando aplica. Falta comprobar cobertura de centros temporales, itinerantes y reportes históricos. |
| Historial y correcciones | Historial individual y auditoría append-only existentes. Se comprobó la inmutabilidad base en PGlite. Reversas, expediente con valores anterior y posterior y roles completos pendientes de E2E. |
| Excel y PDF | Integración individual para el periodo seleccionado, CSV incluido. Validación de archivos con openpyxl y Poppler. Alcances organizacionales, Unicode PDF y recuperación de descargas individuales pendientes. |
| Respaldo y conservación | Restauración sintética local aprobada. Inventario efectivo, retención por cliente, RPO/RTO y restauración aislada desde copia cloud pendientes. |
| Turnos y horas extra | Motor, rotaciones y aprobaciones de hasta tres etapas en el repositorio. La tabla de rotaciones está en producción y ausente en QA. Flujos completos 24/7 y cambios masivos pendientes de verificación. |
| Diferentes lugares de trabajo | Sucursales con radio configurable y QR temporal según #688. Se conserva el estado provisional según #690. Falta comprobar políticas y autorizaciones por centro, grupo y trabajador. |

## Auditoría técnica

- **Base y reutilización.** #554 incorporó captura, motor y controles SQL. #648 agregó el expediente de inspección y el aviso y acuse. #652 es un borrador de integridad de evidencia. #687 incorporó aprobaciones escalonadas de extra. #688 y #690 cubren presencia de sucursal y revisión de marcas provisionales. #693 incorporó el historial individual y su CSV. #779 incorporó rotaciones. #781 añade los renderizadores y la descarga individual en la ruta del historial.
- **Permisos.** `ttActor` comprueba el contexto y la licencia del módulo. `loadAttendanceHistory` usa `canAccessEmployeeAttendance` para autorizar la propia persona, supervisión con relación directa activa y administración dentro de la organización. Los fallos de autorización y las personas inexistentes comparten 404. Los formatos nuevos heredan el mismo límite de peticiones y devuelven `private, no-store`, MIME explícito, `nosniff` y SHA-256 de los bytes.
- **Cobertura de seguridad.** Los roles efectivos deben mapearse a los permisos de módulo y organización antes de certificar Owner, Administración, RH, Manager, Supervisor, Team Leader, Empleado, Auditor y externo. La prueba SQL local cubre aislamiento base, licencia, escrituras no autorizadas, claves compuestas, idempotencia, sesión abierta única y periodo bloqueado. Faltan pruebas autenticadas del endpoint y pruebas de revocación en QA. Los nuevos Excel y PDF individuales no exportan GPS, IP ni biometría.
- **Listados y concurrencia.** El historial realiza consultas en paralelo por persona y fecha y cruza resultados en memoria. Replicarlo por empleado en un reporte grupal multiplicaría consultas. El expediente de inspección pagina por desplazamiento con orden secundario único y límites de 20 000 filas y 8 MB. Las lecturas por separado carecen de un snapshot transaccional común. Con cambios concurrentes pueden variar los conjuntos entre páginas. El historial ahora falla también al alcanzar el tope de 100 periodos. En los dos catálogos coincidieron los índices de marcas, tarjetas, correcciones y auditoría. El índice de marcas por empleado y fecha no cubre el recorrido por organización y fecha. Deben medirse los planes locales de consultas por organización y el coste de índices antes de añadirlos.
- **Ubicación de campo.** `app/asistencia/checada.tsx` captura fecha UTC, zona, desplazamiento, señales del reloj y GPS con precisión cuando se concede permiso. `tt_presence_shield_evidence` enlaza evidencia con sucursal. Un reporte histórico requiere conservar o resolver la evidencia del evento. Una asignación actual no sirve como prueba de lugar pasado. Mantener datos exactos restringidos y capturados en el acto de fichaje.
- **Operación offline.** #554 documenta idempotencia por identificador cliente. #690 mantiene revisión cuando una presencia provisional sigue pendiente o disputada. Los tests locales cubren cola móvil, cifrado y guardas. Cierre/reinicio real, pérdida de red, cambio de zona, GPS impreciso, reloj alterado y recuperación en Android, Pocket y Clásico requieren pruebas de dispositivo.
- **Catálogo remoto de solo lectura.** Ambos proyectos reportaron PostgreSQL 17.11.0.003 y RLS activo en las tablas de asistencia inspeccionadas. Se observaron triggers de inmutabilidad y protección contra TRUNCATE en `tt_time_punches_raw`, `tt_punch_audit_logs` y `tt_mx_inspection_exports` en ambos proyectos. `tt_rotation_plans` y `tt_shifts_rotation_idx` estaban presentes en producción y ausentes en QA. QA también tenía `tt_presence_challenges`, `tt_presence_checks`, `tt_presence_review_actions` y dos índices adicionales en `tt_presence_settings`. Las tablas `tt_presence_shield_*` y `tt_overtime_*` aparecieron en ambos. El catálogo de versiones consultado no incluía varias migraciones cuyos objetos existen. Comparar definiciones, permisos y dependencias antes de reconciliar ese historial. La presencia de una tabla o de RLS no confirma que una bandera esté activada ni que el flujo esté desplegado.
- **Migraciones.** Esta entrega individual no introduce cambios SQL. QA requiere investigar y reconciliar `20261124090000_tt_rotation_plans.sql` según el estado de definiciones y dependencias. El diseño de reportes masivos puede requerir una migración posterior, tras comprobar la infraestructura reutilizable.

## Diseño pendiente para el centro de reportes empresariales

1. Extender la autorización existente con alcances de empleado, equipo, departamento, sucursal y centro de trabajo. Dimensionar las consultas con fixtures por organización y orden compuesto único, por ejemplo `recorded_at_utc,id`. Definir procedencia y temporalidad de las dimensiones.
2. Para datos mutables, materializar una instantánea autorizada o proyectar versiones identificables desde una misma transacción. Un marcador temporal sobre las marcas crudas, por sí solo, no congela tarjetas, revisiones, turnos ni membresías. Registrar filtros canónicos, zona, versión de datos y recuento de filas esperado.
3. Evaluar trabajos persistentes en PostgreSQL con toma atómica, arrendamiento de duración limitada, renovaciones, deduplicación por trabajo y número de parte y reintentos acotados. La ejecución requiere un disparador independiente y verificado en el plan actual. El historial individual usa una petición síncrona y acotada.
4. Renderizar partes de tamaño probado y verificar recuento y SHA-256 antes de publicar. El manifiesto debe contener identificador, esquema, filtros, versión, filas totales y por parte, bytes, secuencia y SHA-256. Publicar el estado completo en una transición final atómica. Mantener partes privadas y validar el permiso actual en cada recuperación.
5. En la UI, mostrar vista previa acotada con su alcance, estado de generación, fecha, errores específicos y descarga o reintento seguro. Permitir navegación con teclado, contraste claro/oscuro y pantallas estrechas. Para el dashboard, calcular agregados con fuentes trazables y separar el estado del servidor de información que aún existe solo en el dispositivo.

## Manuales

### Administración y sucursales

En Ajustes → Time Tracking, confirma licencia y acceso del personal. En Presence Shield selecciona la sucursal, revisa su ubicación y el radio, y habilita el control deliberadamente para esa oficina. Usa la pantalla de QR de la sucursal y revisa excepciones desde la bandeja de presencia. En Asistencia → Rotaciones, si está disponible, revisa la cobertura y festivos antes de publicar. Verifica las reglas y aprobadores de horas extra antes de autorizar solicitudes.

### Empleados y operaciones de campo

Desde Asistencia, registra la entrada, inicia y finaliza pausas y registra la salida. Si tu empresa requiere QR o GPS, usa el QR vigente de la oficina y habilita ubicación para el fichaje. Si el dispositivo muestra una marca pendiente o provisional, consulta su estado al recuperar señal y espera la revisión correspondiente. Evita repetir el registro para resolver una demora de sincronización. Si falta o es incorrecto, usa «¿Olvidaste registrar?» y proporciona fecha, hora y motivo.

### Reportes

En Asistencia → Historial mensual elige un mes o un rango de hasta 62 días. Revisa la vista diaria y pulsa «Exportar CSV», «Exportar Excel» o «Exportar PDF». Los binarios individuales tienen un tope de respuesta de 4 MiB. Excel mantiene fechas nativas, minutos numéricos e identificadores textuales. El PDF presenta detalle diario, periodo, zona, empleado, fecha de generación, totales y páginas. Si hay un error de tamaño, reduce el periodo. Si el PDF contiene caracteres fuera de su repertorio, descarga Excel. Para un expediente autorizado de inspección usa Asistencia → Cumplimiento. Allí se conserva el mecanismo previo de recuperación por identificador y verificación de ambos hashes.

### Recuperación y conservación

Usar el [runbook existente](../../DISASTER_RECOVERY.md) y el inventario de los procesos `database-backup.yml` y `garciloga-offsite-backup.yml`. El primero se configura con una ejecución semanal y artefacto cifrado de 30 días. El segundo se programa diariamente y requiere habilitación, destino privado y secretos. Las cinco ejecuciones recientes del offsite consultadas (21–25 de noviembre) figuran como omitidas y la búsqueda de ejecuciones exitosas de ese workflow no devolvió resultados. Las tres últimas ejecuciones del respaldo semanal consultadas (9, 16 y 23 de noviembre) figuran como fallidas. [Último offsite omitido](https://github.com/Garciloga/codezero/actions/runs/45691025951) · [Último semanal fallido](https://github.com/Garciloga/codezero/actions/runs/45270082772). Esta auditoría no confirmó frecuencia efectiva, última copia válida, retención efectiva, responsable designado, RPO ni RTO de ninguno de los proyectos. Confirmarlos con la persona responsable de infraestructura y registrar fecha, alcance (PostgreSQL, Auth y objetos de Storage), hash, custodia, accesos y resultado. Asignar la aprobación de conservación a responsables de cumplimiento y privacidad. Registrar obligaciones legales y contractuales y suspensiones de eliminación antes de definir políticas por cliente.

Para un simulacro, ejecutar primero `node scripts/recovery-local-check.mjs`. En un destino aislado autorizado, inventariar y verificar la copia privada, restaurar base y objetos conforme al runbook, comparar recuentos por organización, integridad de originales, hashes, RLS y acceso a Storage, y medir el intervalo entre snapshot e incidente simulado y entre inicio y disponibilidad. Conservar el acta y registrar fallos sin copiar PII a Git. La prueba local aprobada restaura registros sintéticos en PGlite y verifica roles, RLS y denegación a anónimos. El restore cloud está pendiente.

## Validación local

| Colaboradores sintéticos | Filas generadas XLSX | Partes | Total pared ms | p50/p95/p99 por parte ms | CPU ms | RSS pico acumulado KiB |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 800 | 96 000 | 10 | 8972 | 499 / 2951 / 2951 | 2003 | 166212 |
| 1000 | 120 000 | 12 | 5289 | 432 / 581 / 581 | 1863 | 265800 |
| 2000 | 240 000 | 24 | 10497 | 371 / 709 / 744 | 4010 | 267336 |
| 5000 | 600 000 | 60 | 17974 | 265 / 463 / 669 | 9011 | 287224 |
| 10 000 | 1 200 000 | 120 | 38344 | 271 / 667 / 713 | 21115 | 292872 |

Node 24.22.3. Una ejecución local compartió recursos con otras pruebas. Lotes de hasta 10 000 filas, cuatro marcas por día durante 30 días. Se contabilizaron entradas a los renderizadores y se calculó el hash de cada archivo. Una muestra se abrió con openpyxl 3.1.5 para verificar tipos y filtros. Poppler leyó un PDF sintético de nueve páginas y extrajo el registro final con acentos, raya y símbolo de euro. El ensayo de PDF en el benchmark genera una muestra individual de 30 filas en cada escenario. El rendimiento de fichaje, API, base concurrente y dispositivos permanece por medir. Capacidad operativa de plantilla comprobada: ninguna cifra certificable.

### Resultados por tipo de prueba

| Prueba | Resultado | Alcance |
| --- | --- | --- |
| Instalación y TypeScript | PASS | `npm ci` con caché escribible y `npm run typecheck`. |
| Time Tracking | PASS | Motor, configuración, navegación, rotaciones, cumplimiento e historial local. |
| SQL y RLS | PASS | `npm run test:time-tracking:db` en PGlite con dos empresas, licencias, roles, invariantes e inmutabilidad base. |
| Formatos y ruta | PASS | Cinco pruebas de exportación, dos pruebas de la ruta con actor y cargador simulados y lectura independiente de ambos formatos. |
| Offline y Presence Shield | PASS | 17 casos locales de guardas, cola, cifrado y sincronización simulada. |
| Recuperación y cifrado | PASS | Copia sintética restaurada en PGlite y prueba de cifrado aprobada. |
| Nara | FAIL | 14/17. La pregunta nueva se fundamenta en su guía. Los tres fallos globales ya existían en la base (duplicados y abstenciones de rotaciones y Time Off). |
| Build por npm | FAIL | `prebuild` se detiene en `tests/qa-prisma-cs-am-showcase.test.mjs`. El caso falla también en `main` bajo el entorno local. |
| API real, roles completos, dispositivos, carga concurrente, restauración cloud | NOT RUN | Requieren entorno funcional y fixtures autorizadas. |

## Marco mexicano

El decreto del 1 de mayo de 2026 incorpora el registro electrónico del inicio y fin de jornada en el artículo 132, fracción XXXIV. El valor probatorio indicado por la ley depende de acreditar el acuerdo laboral. La reducción ordinaria comienza en 2027 (46 horas), después 44, 42 y 40 en 2030. Las disposiciones generales de registro previstas por el decreto entran en vigor el 1 de enero de 2027. Antes de certificar, reconfirmar su publicación y alcance, la aplicación de descansos y extra por jurisdicción y el régimen de conservación del artículo 804. Revisar aviso, finalidades, minimización, seguridad y acceso para datos de geolocalización. [DOF](https://dof.gob.mx/nota_detalle_popup.php?codigo=5786537) · [STPS](https://www.gob.mx/stps/documentos/reduccion-de-la-jornada-laboral-a-40-horas-preguntas-frecuentes) · [LFT](https://www.diputados.gob.mx/LeyesBiblio/pdf/LFT.pdf) · [LFPDPPP](https://www.diputados.gob.mx/LeyesBiblio/pdf/LFPDPPP.pdf) · [Documentación MX](MX_LFT_2026_COMPLIANCE.md).

## Ficha técnica comercial de alcance comprobado en local

Historial individual por periodo con turnos, entradas, salidas, pausas registradas, minutos trabajados y previstos, horas extra calculadas, anomalías y correcciones según los datos disponibles. Descarga CSV y formatos nativos XLSX y PDF. El XLSX conserva ceros iniciales y texto literal. El PDF incluye totales y paginación. El ensayo sintético del generador produjo 120 partes XLSX para 1 200 000 filas. Los flujos integrados en QA, la capacidad operativa y el dictamen jurídico permanecen pendientes.

## Certificación y despliegue posterior

1. En el checkout de la rama del PR ejecutar `npm ci`, `npm run typecheck`, `npm run test:time-tracking`, `npm run test:time-tracking:db`, `node --test tests/attendance-enterprise-export.test.mjs`, `node scripts/attendance-enterprise-export-benchmark.mjs`, `node scripts/recovery-local-check.mjs`, `node --test tests/nara-usage-guides.test.mjs tests/nara-usage-guides-questions.test.mjs tests/nara-guide-coverage.test.mjs` y `npm run build`. Registrar SHA, versiones y salida de cada prueba.
2. Para Preview, vincular las variables de entorno de Preview con el proyecto QA `lfbviwinvgcydgcpfezp` y verificar origen y secretos en servidor. La prueba individual no requiere migración nueva. Antes de cualquier aplicación de una migración existente, comparar catálogo, historial y prueba SQL en una base desechable y obtener autorización explícita.
3. Probar dos organizaciones sintéticas y todos los roles. Cubrir descargas del propio historial, subordinado, exempleado, externo, empresa ajena, licencia revocada, fechas inválidas, MIME, SHA, descargas vacías, límites, caracteres incompatibles y conservación de expedientes anteriores. Probar captura, revisión y exportación en PC, navegador móvil Android, Pocket y Clásico.
4. En entorno local, instrumentar fichajes simultáneos con 100, 200 y 400 clientes, luego ampliar con datos sintéticos de 800 a 10 000 empleados según presupuesto. Confirmar p95 inferior a 2 s en conexión estable, cero pérdidas, duplicidades persistentes, fugas, escrituras no autorizadas y truncamientos. Registrar p50/p95/p99, errores, CPU, RSS, conexiones, bloqueos e idempotencia. En QA, ejecutar únicamente el volumen autorizado. Repetir sobre el centro de reportes cuando esté integrado.
5. Validar la restauración aislada, procedimientos operativos y revisión jurídica. Publicar el acta con los resultados de cada bloque y el máximo nivel que pasó las pruebas integradas. Tras autorización posterior, usar Preview del SHA aprobado, seguir el [procedimiento existente](../../DEPLOY_VERCEL_SUPABASE.md), promover únicamente la revisión aprobada y ejecutar comprobaciones funcionales de baja intensidad. Mantener disponible el despliegue anterior para rollback. No realizar carga contra producción.
