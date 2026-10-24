# Checkpoint · QA del PR #228

Fecha: 23 octubre 2026 (America/Mexico_City). Rama feat/maestro2-academy-validation; fuente funcional c61ed4b7336465ef7cda811fea1f660556e1d0c5; head recibido 149e13f44f44e2719bcbd7db199283979f57d971. PR continúa DRAFT.

QA solicitado y ejecutado. Ver REPORT.md y evidence/. Migración 20261025150001 del repositorio aplicada solo en Supabase garciloga-qa, registrada allí como 20261024004640 / pm2_academic_lesson_prerequisites_qa. No repetir la migración individual: ya existen función y constraint. Producción codezero no fue modificada.

19 controles de scripts/qa/pm2-academy-acceptance.sql PASS en base remota; datos revertidos. Seis llamadas simultáneas idempotentes con una fila final; fixture eliminado. Verificación final: cero cursos pm2-qa/pm2-concurrency, cero usuarios Auth nuevos de este QA, siete perfiles activos. Asesor de seguridad antes/después conserva 70 INFO y 1 WARN previo.

Arnés reproducible nuevo: scripts/qa/academy-browser-fixture.mjs, solo loopback, env por allowlist sin credenciales remotas. Usa Auth sintético del fixture existente y tres migraciones reales en PGlite. Construye y sirve Next. scripts/qa/academy-browser-check.mjs ejecuta nueve escenarios vía formularios reales, comprueba cuerpos ausentes en HTML bloqueado y envíos manipulados, pérdida de progreso, separación de personas/versiones y 320/360/390/412/768/1440 px. Todos PASS en Chromium. Capturas contienen solo personas sintéticas.

Reproducir: PLAYWRIGHT_BROWSERS_PATH=<directorio autorizado> node scripts/qa/academy-browser-fixture.mjs; cuando esté listo, ejecutar con el mismo navegador node scripts/qa/academy-browser-check.mjs. El navegador debe usar http://localhost:3295 para coincidir con redirecciones locales de Next; fixture Auth/PGlite escucha en 127.0.0.1:5495. Los procesos deben tener acceso a sockets locales. Apagar el arnés elimina su base efímera. No reutilizar el build sintético para producción.

Bloqueado: login remoto Auth y Preview exacta. No hay Preview registrada de esta rama y no hay clave de servicio QA exportable válida disponible para preparar identidades descartables. Se verificó la URL QA antes de consultar sus variables; el marcador inválido no se utilizó para otras operaciones. Ninguna clave, contraseña o cookie real se guardó en el repositorio. WebKit instalado pero faltan bibliotecas del host; no certificado. No se ejecutaron traducciones visuales en otros idiomas ni dispositivos físicos.

Siguiente acción exacta: disponer de Preview aislada del SHA candidato con la configuración QA ya autorizada y de identidades de prueba habilitadas por un canal seguro; repetir allí los nueve escenarios con login Supabase real y comprobar origen de redirección/CSP. No cambiar contraseñas de usuarios existentes. Aplicar a producción o fusionar requiere las puertas de publicación vigentes; este QA no autoriza activación.

La tabla de 42 áreas conserva denominadores y N/D: esta aceptación parcial no completa programas, materiales privados, prerrequisitos entre cursos, historial íntegro ni certificación global. El trabajo independiente de materiales privados puede continuar desde ciclo 03 tras contraste con este checkpoint.
