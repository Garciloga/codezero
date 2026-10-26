# Continuación sin costo · Sala de espera

Fecha: 25 octubre 2026. Fuentes consultadas: PR #235, PR #254 y sus documentos de control. Es un plan de ejecución; no acredita QA pendiente ni autoriza publicar.

## Incremento implementado

El certificador local podía guardar `localStatus=passed` tras la última prueba, antes de comprobar la revisión final del código. Una interrupción o error de Git durante esa comprobación dejaba un resultado provisional con apariencia de terminado.

Ahora cada guardado exige dos condiciones explícitas: ejecución finalizada y código final verificado. Si faltan, permanece bloqueado. El reporte usa schemaVersion 2, `sourceVerified` y `runStatus` (`incomplete`, `source-unverified`, `complete`). Los resultados individuales siguen disponibles para diagnóstico. Un cambio de código conserva el tratamiento `stale`; ningún resultado local concede permiso de despliegue.

Validación local: cuatro pruebas funcionales con `node tests/release-certification.test.mjs` y comprobación sintáctica de `scripts/certify-release.mjs`. No se ejecutó la certificación integral, compilación Next, PostgreSQL, navegador ni servicios externos en este checkout parcial. No atribuir a este cambio la evidencia de otra SHA de #254.

## Orden de trabajo para las diez dependencias de Sala

| Prioridad | Dependencia de #235 | Trabajo que puede avanzar sin pagos | Condición para cerrar |
| --- | --- | --- | --- |
| 1 | Operaciones y controles | Cierre seguro del certificador (este incremento); inventariar flags y evidencias por SHA | Suite integral sobre checkout completo y SHA final |
| 2 | Plan de producción Academia | Preparar runbook con precondiciones, backups, orden SQL y rollback; contrastarlo con migraciones de #254 | Restauración ensayada en QA y autorización específica para producción |
| 3 | Interfaz | Ejecutar Chromium local y matriz de tamaños/teclado/contraste/movimiento reducido cuando estén disponibles checkout y navegador | Evidencias por tamaño y tema; Android físico se registra por separado |
| 4 | Academia 360° | Preparar fixtures sintéticas por módulo y revisión SQL estática; no duplicar implementación de #245 | Supabase QA aislado con sesiones reales, historial y RLS comprobados |
| 5 | QA de empresa | Preparar casos entre dos organizaciones: invitaciones, bajas, equipos, aprobación y acceso cruzado denegado | E2E autenticado con identidades separadas en QA |
| 6 | 19 cursos | Auditar inventario existente y preparar manifiesto de importación reversible | Revisión académica, permisos y validación QA antes de activar |
| 7 | Language Pro | Revisar las 331 entradas ES/EN/PT/FR y documentar errores | Revisión editorial; voz requiere proveedor y permiso de micrófono |
| 8 | Android | Revisar versión/hash y plantilla de aceptación física existente | Firma segura y dispositivo real; emulación no acredita aceptación física |
| 9 | iOS | Revisar checklist de compilación, privacidad y distribución | Mac/Xcode, firma y dispositivo; no contratar infraestructura automáticamente |
| 10 | Finanzas | Preparar escenarios sintéticos de renovación, cancelación y webhook duplicado | Stripe Test aislado, revisión fiscal/PAC y correo autorizado; no usar Live |

## Integración y reversión

### Avance del 26 octubre

Ensayo solicitado después de preparar el runbook: `garciloga-qa` PostgreSQL 17.11, dos archivos pendientes aplicados y revertidos en transacciones; 11 aserciones DDL + 12 grupos de comportamiento aprobados. Identidades y organizaciones ficticias eliminadas por rollback, fingerprint de funciones restaurado. Evidencia y límites en `docs/qa/academy-360/QA_REHEARSAL_20261026.md`. La restauración de backup, reconciliación de historial y E2E Auth/web permanecen pendientes; no se instaló ni activó el lote.

Dependencia 2 preparada en `ACADEMY_MIGRATION_RUNBOOK_20261026.md`: inventario de siete migraciones de #254 fijado por SHA-256, checker local `scripts/academy-migration-preflight.mjs`, ensayo de aplicación/restauración y contención de automatizaciones. Siete pruebas funcionales nuevas aprobadas; cuatro de certificación siguen aprobadas. El CLI se verificó con bytes del candidato e historial sintético, sin conexión a Supabase. El ensayo remoto y E2E siguen pendientes; no marcar la dependencia como cerrada.

Este incremento modifica únicamente la certificación y su documentación; no añade una función de producto. Mantenerlo en rama Draft independiente para revisión, sin incorporar automáticamente a #254. #235 continúa como planificación; los incrementos #236/#237/#245/#252 no se reconstruyen ni duplican.

Para revertir este incremento, revertir su commit en la rama de desarrollo. No requiere migraciones ni modificación de flags. Producción, pagos, correo, firma y distribución no forman parte de esta entrega.
