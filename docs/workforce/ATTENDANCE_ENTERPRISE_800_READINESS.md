# Asistencia Enterprise — cierre de requisitos comerciales (800+)
Estado: desarrollo parcial en rama, NO certificado. No producción, no SQL remoto, no compras.
## Inventario de base
- main: app/asistencia/checada.tsx captura fecha UTC, zona y GPS si está disponible; Presence Shield #688 y revisión offline #690.
- Historial individual #693: CSV y autorización por empleado/empresa.
- Expediente MX: app/api/v1/attendance-compliance/route.ts, hasta 20,000 filas / 8 MB / 93 días, CSV original y PDF resumen con SHA-256. No exponer GPS/IP/biometría en expediente general. No confundir protección append-only con copia de seguridad.
- Horas extra #687, turnos por sucursal; revisar estado efectivo de rotaciones #779 sin asumir que esté desplegado.
## Entregado en esta rama
- lib/time-tracking/enterprise-export.mjs: generadores puros XLSX OOXML, PDF detalle paginado, digest SHA-256, límites explícitos. Sin dependencia nueva.
- tests/attendance-enterprise-export.test.mjs: estructura ZIP/XML, cadenas no ejecutables, IDs, PDF sin truncamiento, límites.
- scripts/attendance-enterprise-export-benchmark.mjs: 800/1000/2000 empleados sintéticos, 30 días, cuatro fichajes diarios, lotes de 10,000.
- PDF usa WinAnsi; caracteres fuera de repertorio se sustituyen por '?' (no es evidencia exacta Unicode; el XLSX conserva el texto). Antes de oferta multilingüe, incorporar fuente Unicode con licencia y validar.
## Próximos cambios de integración
1. Leer node_modules/next/dist/docs/ según AGENTS.md antes de tocar rutas/UI. Mantener CSV y expediente de inspección originales sin cambiar contratos ni digests históricos.
2. Reutilizar autorización ttActor y loadAttendanceHistory de la ruta individual. Añadir formatos xlsx/pdf a la misma ruta, con MIME, no-store, attachment, nosniff; errores de tamaño explícitos; mostrar botones con las mismas condiciones de acceso. No crear endpoint sin tenant/rol.
3. Reporte por sucursal/empresa: confirmar columnas y relaciones del esquema real, filtros de periodo, sucursal, persona, estado; guardar el ID de sucursal al fichar, no atribuir ubicación pasada por asignación actual. Distinguir ubicación confirmada/provisional/no disponible, hora capturada y recibida. No exportar coordenadas exactas por defecto; permiso específico, minimización, aviso y revisión legal.
4. Para reportes extensos usar lotes por fecha y alcance, manifiesto de partes con total/sha256, snapshot consistente o cursor estable y orden único. No cambiar MAX global ni paginar registros mutables sin estrategia de consistencia. No presentar reporte parcial como completo. Mantener autorización en creación y descarga, expiración y revocación. Validar 30 días por empresa con datos sintéticos.
5. UI responsive, mensajes de error explícitos, indicadores de generación y descarga. Actualizar guía Nara existente del historial/cumplimiento según AGENTS.md, manifiesto de rutas y preguntas; ejecutar tests Nara.
## Conservación y recuperación
- Auditar política efectiva de backup del proyecto QA y producción solo lectura; confirmar frecuencia, retención, RPO/RTO, responsable, cifrado, acceso y coste. No inventar disponibilidad ni contratar PITR.
- Definir retención contractual/legal tras revisión laboral y de privacidad; mantener marcas originales y correcciones auditadas, sin borrados automáticos arbitrarios.
- Ensayar restauración de respaldo en entorno aislado autorizado, nunca sobre producción. Comparar recuentos por tenant, fechas, IDs, hash de exportaciones y restricciones RLS. Registrar inicio/fin, RPO/RTO observados, resultado y evidencias; destruir solo datos de prueba autorizados.
- Validar que una copia de seguridad recupera datos, no solo que existe. Verificar permisos de extracción y custodia.
## QA de carga y campo (sin tráfico a producción)
- node --test tests/attendance-enterprise-export.test.mjs
- node scripts/attendance-enterprise-export-benchmark.mjs
- Verificar archivos reales con lector XLSX independiente y PDF; probar acentos, nombres largos, valores maliciosos, paginación, conteo y formatos.
- En QA con fixtures sintéticas: 800, 1000 y 2000 usuarios; oleadas de 100/200/400 entradas y salidas concurrentes, pausas y reanudaciones; 30 días de histórico, 20 sucursales y turnos nocturnos. Usar sesiones independientes, no service-role en cliente. No crear tráfico sin presupuesto y autorización de entorno.
- Medir p50/p95/p99, errores, duplicados, pérdidas, CPU, memoria, conexiones DB y throttling. Propuesta inicial p95 < 2 s en fichaje con red estable, cero pérdidas y cruces de tenant, cero duplicados. Ajustar SLO con capacidad real.
- Campo: móvil Android/web, GPS concedido/denegado/impreciso, fuera de geocerca, QR expirado o reutilizado, pérdida de red, reintento, reloj alterado, cambio de zona, revisión de registro provisional. Marcas no verificadas jamás deben mostrarse como ubicación confirmada.
- Verificar rol empleado/líder/admin/externo y dos tenants, exportación 30 días completa, correcciones con historial, turnos y extra. Evidencia PASS/FAIL/NOT RUN por caso.
- No declarar cumplimiento STPS: verificar reglas vigentes y revisión jurídica por separado.
## Estado
Generadores, tests y benchmark escritos; ejecución, integración de interfaz/API, backup/restore y QA de carga real pendientes. No se ha aplicado migración, desplegado ni modificado main.