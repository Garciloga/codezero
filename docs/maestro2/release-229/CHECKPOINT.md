# Checkpoint · Release #229 · 2026-10-24

Solicitud vigente: «Despliega todo». Entrega autorizada del trabajo validado #227/#228; no aceptación ficticia del roadmap completo.

- PR integrado: https://github.com/Garciloga/codezero/pull/229.
- Rama: release/maestro2-20261023; candidato probado a1043118aed7deb13c37380391817983ee913f6c.
- Main: dc34473674b3bd04383d282ad4566d53bb8ab666. Árbol idéntico al candidato (`git diff a1043118 origin/main --stat` vacío).
- #227 y #228 aparecen fusionados por inclusión de sus commits. Zona histórica #76 preservada: trabajo divergente no certificado en esta entrega.
- 1.150/1.150 pruebas PASS; build Next.js/TypeScript PASS; test:database PASS; npm audit --omit=dev: cero vulnerabilidades. Logs en este directorio.
- Pruebas remotas previas y límites: ../qa-228/REMOTE_QA.md. Siete escenarios generales WebKit y octavo en continuación dirigida, sin afirmar una ejecución limpia 8/8.
- Producción Supabase kwfzhpapvpdatdfwhouf: migración pm2_academic_lesson_prerequisites, versión 20261024022034, aplicada con éxito. SHA256 del SQL: 9ea9092c1b6c51e860cff1b830e7443544131a1b3f587dc5d9a6c802fa90991e.
- CHECK course_prerequisites_valid validado. Ambas funciones INVOKER, search_path vacío, ejecución anon/authenticated denegada y service_role concedida.
- Preflight: cero cursos/versiones editoriales, tablas de Avisos presentes en producción. No se insertaron usuarios/cursos sintéticos en producción.
- Flags existentes conservados: editor y cursos publicados activos; móvil pausado. IA, vacantes opcionales y timbrado fiscal sin activación nueva.
- Advertencias preexistentes: record_practice_review ejecutable por authenticated y protección de contraseñas filtradas desactivada. No se declaran resueltas.
- Vercel inició automáticamente dpl_H7KDCokEa88ZqxLNyeaHguPrzpHf por merge; una creación manual duplicada dpl_F7FBu7cSsf8dvcDc1Q6mCjrMgs2V fue cancelada en cola para evitar build duplicado.

## Rollback

Despliegue previo: dpl_BuD96qaridcqCDU2tA6X3iahECfo, SHA 5d32b5ff7db984462839063bf32b60b30e4a2384. Conservar migración de seguridad al revertir aplicación. Si ya se publicaron cursos nuevos con prerrequisitos, archivarlos reversiblemente antes de exponer código anterior, guardando IDs/valores previos. No restaurar RPC sin controles ni borrar evidencias.

## Continuidad

Tabla integral de las 42 implementaciones: REPORT.md. Pesos/criterios: ../requirements.json. Avance integral y restante N/D: faltan evaluaciones de aceptación, no se usan porcentajes del incremento para representar módulos completos. Registros incompletos previos: ../qa-228/INCOMPLETE.md; siguen vigentes salvo el despliegue de este incremento que aquí se registra.

iOS: fuente integrada; build Swift/XCTest/firma/distribución no ejecutados por ausencia de Mac/Xcode y credenciales de firma. Siguiente acción: ejecutar pruebas nativas en Mac con perfil autorizado; evidencia de éxito necesaria antes de cualquier distribución. No existe publicación nativa acreditada.

Siguiente acción del roadmap: consultar este checkpoint y contrastar main/PR; continuar aceptación Academy Builder de programas, materiales privados e historial, sin repetir el QA de prerrequisitos ya acreditado. Conciliar tablas faltantes de Avisos únicamente en QA. Mantener decisiones de proveedores, gastos, PAC, firma Apple y activaciones comerciales bajo autorización específica.

## Resultado final del despliegue

- Estado Vercel READY, target production; deployment dpl_H7KDCokEa88ZqxLNyeaHguPrzpHf; SHA dc34473674b3bd04383d282ad4566d53bb8ab666.
- Dominio asignado confirmado por Vercel: https://codezero-nine.vercel.app. URL inmutable: https://codezero-77gcwrdwu-codezerov1.vercel.app.
- Smoke público 6/6 PASS: portada/login HTTP 200; cursos y editor redirigen sin sesión; POST lectura 401 y POST creación editorial 403. Véase smoke.json. No se certifica por estas solicitudes el recorrido autenticado de producción; ese flujo se validó en QA remoto.
- Entrega funcional publicada; sin distribución nativa iOS/Android nueva. Sin facturación fiscal ni servicios comerciales nuevos activados.
- Evidencia posterior guardada en rama release/maestro2-20261023; este checkpoint documental no modifica el artefacto productivo.
