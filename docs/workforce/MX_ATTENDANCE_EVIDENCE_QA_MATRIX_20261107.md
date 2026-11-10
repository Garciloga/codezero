# Garciloga — Preparación de registro electrónico MX · matriz de liberación (07/11/2026)

## Base legal verificada
- DOF, decreto publicado el **1 de mayo de 2026**: https://sidof.segob.gob.mx/notas/docFuente/5786537.
- LFT art. 132 fr. XXXIV: registro electrónico de inicio y término y entrega a la autoridad cuando se requiera. La fuerza probatoria plena exige acreditar el acuerdo trabajador-empleador.
- Transitorios: máximo ordinario semanal 48/46/44/42/40 horas (2026–2030); límite semanal de horas extra en tramo doble 9/9/10/11/12 (2026–2030).
- Las disposiciones generales de la STPS rigen desde el 01/01/2027; **no se presume su contenido** ni se inventan obligaciones de retención, método de firma, API o formato de exportación. Actualizar esta matriz al publicarse.

## Estado de producto
- Implementado en #648: captura y auditoría, motor por año/fecha local, aviso empresarial versionado y aceptación propia individual, expediente CSV/PDF con SHA-256, acceso admin y RLS/append-only.
- Esta rama añade análisis de **correspondencia entre sesiones y marcas crudas aceptadas**. No cuenta un cierre calculado o automático como salida original.
- El CSV incluye registros `ALERTA_INTEGRIDAD` con la sesión, empleado, fecha local y causa. También incluye `ALERTA_TURNO` para turnos programados vencidos sin sesión identificable, sin presumir incumplimiento cuando pudiera haber ausencia aprobada. El PDF expresa totales; el administrador recibe el número de alertas.
- Distinguir `NO_ACCEPTED_CLOCK_IN`, `NO_ACCEPTED_CLOCK_OUT`, `AUTO_CLOSED_ANOMALY`, `PENDING_HUMAN_REVIEW` e `INVALID_SESSION_TIMES`.
- La revisión **no comprueba** turnos programados sin sesión, ausencias protegidas, todas las reglas sectoriales, la firma jurídica del acuerdo ni recuperación ante desastre. No llamar al producto «certificado STPS».

## Matriz funcional para QA autenticada (sin bloquear otros despliegues)
| Caso | Acción y expectativa | Evidencia requerida |
| --- | --- | --- |
| Aislamiento empresa A/B | Admin A exporta A; empleado A intenta exportar y acceder al id de B: 403/404 sin datos | Peticiones sanitizadas, capturas de respuestas, pruebas RLS |
| Aviso/acuerdo | Admin publica v1; empleado acepta; admin publica v2; no se hereda v1; empleado ajeno no acepta | IDs, SHA-256, auditoría, verificación jurídica del texto |
| Jornada completa | Entrada, descanso, reanudación y salida; una sola pareja aceptada por sesión | CSV `MARCA`, tarjeta y sesión coherentes, cero alertas injustificadas |
| Turno sin fichaje | Programar turno pasado sin sesión, además de cancelado y futuro | `ALERTA_TURNO` sólo para vencido y activo; revisión de Time Off antes de determinar causa |
| Salida omitida | Entrada sin salida, periodo finalizado | `NO_ACCEPTED_CLOCK_OUT` en CSV; nunca «salida acreditada» |
| Autocierre | El backend cierra por política | `AUTO_CLOSED_ANOMALY` y ausencia de `CLOCK_OUT` original; revisión humana |
| Marca rechazada | Dispositivo envía `CLOCK_OUT` rechazada | Marca preservada en CSV y alerta `NO_ACCEPTED_CLOCK_OUT` |
| Corrección autorizada | Empleado solicita; supervisor aprueba sin sobrescribir original | Marcas `CORRECTION` y bitácora; verificar impacto histórico y posterior |
| Offline / reloj manipulado | Sin conexión y posterior sincronización | Horas grabadas/recibidas, veredicto, evidencia del mecanismo, sin filtrado de rechazos |
| Frontera año legal | 31/12/2026–01/01/2027 y 31/12/2029–01/01/2030 en zona local, incluyendo noche | Política histórica correcta por fecha, sin reescritura de jornadas |
| Exportación | Periodo 1–93 días; máximo 20 mil filas / 8 MB | PDF y CSV descargables, hashes idénticos tras recuperar, manejo explícito de límites |
| Recuperación histórica | Recuperar expediente por ID de propia empresa; alterar copia de prueba | Rechazo de hash inválido; exportación inmutable en DB |
| Datos sensibles | Exportar con GPS/IP/biometría en fichaje original | Ningún dato biométrico, coordenada ni IP en CSV/PDF |
| Ausencias y festivos | Turnos con Time Off aprobado y calendario de sucursal | Sin falsos incumplimientos por ausencia; integración funcional certificada |
| Escala/paginación | Muchas marcas durante exportación | Sin duplicaciones ni pérdidas; si excede límite, error sin truncado silencioso |
| Conservación/DR | Definir política aprobada, backups/restauración y plan de inspección | Evidencia de restauración íntegra, custodia, accesos y acuse de entrega |

## Procedimiento de aceptación
1. `npm run typecheck`; `npm run test:time-tracking`; build de Vercel Preview para SHA exacto; guardar resultados.
2. Ejecutar matriz anterior con cuentas reales *de QA*, al menos empleado, supervisor y administrador de dos empresas, sin datos laborales reales.
3. Aplicar migraciones **sólo donde falten**, previa revisión y respaldo; confirmar RLS, append-only, prohibición de TRUNCATE y cuotas. No usar usuarios productivos como fixtures.
4. Abogada/o laboral valida contenido del aviso, acuerdo, derechos de objeción y alcance de la STPS. Seguridad valida respaldos, retención, minimización, recuperación.
5. Cuando STPS publique reglas generales, añadir el requisito/versionado legal correspondiente con evidencia de fuentes; reiterar la matriz.
6. Sólo después, publicar «herramienta de registro electrónico con verificaciones funcionales y revisión jurídica»; **no atribuir certificación oficial** sin un procedimiento que realmente exista.

## Riesgos conocidos que no deben ocultarse
- Los turnos programados vencidos sin sesión identificable se señalan preventivamente, pero su causa (vacaciones, incapacidad, suspensión, movimiento de horario o incumplimiento) requiere revisión con Time Off y calendarios. La asociación por hora local puede necesitar conciliación humana.
- Marcas tardías/correcciones registradas fuera de la ventana de extracción requieren reconciliación en revisión histórica.
- Exportaciones se materializan por consultas paginadas, no transacciones con snapshot atómico: certificar consistencia concurrente en QA antes de uso probatorio.
- La semántica final de excepciones, formato y retención de la STPS no está confirmada.
- La versión Free utiliza un flujo de registro separado; validar por plan y módulo, sin confundirlo con `tt_*` empresarial.
