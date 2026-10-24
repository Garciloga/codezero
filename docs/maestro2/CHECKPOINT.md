# Prompt Maestro 2 · checkpoint ciclo 01

Fecha: 2026-10-23. Repositorio: Garciloga/codezero.

- Base main inspeccionada: `5d32b5ff7db984462839063bf32b60b30e4a2384`.
- Último commit funcional: `0fe104d0d9c1ad24b7f1e0217caac30a4ed8a510`.
- Rama: `feat/maestro2-ios-release-guards`.
- PR creado: [#227](https://github.com/Garciloga/codezero/pull/227), DRAFT. Sin merge ni despliegue solicitado por este ciclo.
- Producción registrada READY para la base: `dpl_BuD96qaridcqCDU2tA6X3iahECfo`; comprobación de metadatos, no E2E.

## Inventario inicial contrastado

78 PR abiertos ANTES de crear #227. Fuente completa con ramas y SHA en `evidence/github-open-prs.json`. Diez PR cerrados recientes en `evidence/github-closed-prs.json`; no se afirma auditoría de todo el historial. #223–#226 fusionados y presentes en main. #76 sigue abierto como Zona; no se integra su rama antigua de manera automática. #202 y #200 conservan trabajo futuro; #214 checkout USD pertenece a la conciliación con PM1. No se modificó ningún PR anterior.

Se localizaron rutas funcionales, migraciones, tests y documentos de academia, laboratorios, mentorías, competencias, movilidad, CRM, finanzas e iOS. Documentos anteriores se refieren a ramas y fechas distintas; no reutilizar su estado como aceptación del main actual. Falta el texto completo de PM1 para delimitar todo el trabajo compartido; sí están registradas sus exclusiones expresas en el encargo.

## Implementación funcional

M2-03: acciones nativas exigen clic del frame principal de /mobile y origen oficial. Captura exige frame principal, URL /mobile y puerto HTTPS normal. Se añadió XCTest de la política de acciones; NO ejecutado aquí.

M2-03/M2-40: script iOS conserva fallos de build/test/device, captura stderr y logs por fase, usa UDID para evitar nombres ambiguos, prioriza simulador iniciado y evita aprovisionamiento automático. Siete escenarios ejecutables con herramientas simuladas prueban éxito, fallos de cada fase aun con marcadores falsos de éxito, ausencia de simulador, override y argumentos inválidos.

## Verificación y límites

| Control | Resultado | Evidencia |
|---|---|---|
| npm ci --ignore-scripts --cache /tmp/garciloga-npm-cache | PASS | Instalación reproducible con lockfile intacto |
| npm test, red restringida | FAIL: 218 archivos pasan, 1 falla | evidence/cycle-01-tests-restricted.txt |
| npm test, red habilitada para servidor local de fixture | PASS: 1139/1139 | evidence/cycle-01-tests-network-enabled.txt |
| node tests/ios-build-release.test.mjs | PASS: 7/7 | evidence/cycle-01-ios-script.txt |
| npm run typecheck | PASS | evidence/cycle-01-typecheck.txt |
| npm run build | PASS | evidence/cycle-01-next-build.txt |
| bash -n mobile/ios/build-ios.sh; git diff --check | PASS | Ejecutados antes del commit funcional |
| Swift/XCTest/Xcode/WebKit físico | BLOQUEADO | Linux sin Swift/Xcode; requiere Mac |
| E2E autenticado, RLS remoto, carga 2000 usuarios, Stripe/PAC sandbox | NO EJECUTADO | Fuera del incremento de este ciclo |

El fallo inicial aparece en `rv4-release-quality.test.mjs`, con fixture HTTP local. La repetición con red habilitada pasó. No se modificó el test ni se atribuye aprobación a la ejecución restringida. No se ejecutaron las suites dedicadas `npm run test:database` en este ciclo.

## Medición y registros

`requirements.json`: 42 implementaciones, 361 requisitos de producto con peso 1 y 126 gates (3 por módulo). Cada requisito tiene criterio previo. Desarrollo y QA usan el mismo denominador por separado; preparación suma desarrollo, QA e integración/seguridad/publicación. Desconocido permanece N/D. El denominador se revisará si se detectan dependencias PM1 duplicadas, dejando historial de cambios antes de medir.

Tabla completa, resumen y dependencias: `REPORT.md`. Los 42 registros con el formato de trabajo incompleto: `INCOMPLETE.md`. No hay área integral al 100% certificada por este ciclo. El registro documental no aumenta el avance funcional.

## Siguiente acción exacta

1. Al reanudar, leer este checkpoint, ejecutar `git fetch origin`, comparar base/main y head de #227; no repetir pruebas sin cambios o fallos pendientes.
2. Continuación independiente de Mac: evaluar M2-05 Academy Builder en `lib/course-editorial.ts`, `lib/course-editorial-access.ts`, `app/api/internal/academic/courses/route.ts` y `app/internal/academic/courses/[id]/page.tsx`, cotejar publicación y migraciones integradas por #223/#225. Asignar evidencia por requisito y completar primero el flujo que falle. Examinar prerequisitos, adjuntos e historial sin crear tablas duplicadas.
3. En paralelo humano, cuando haya Mac autorizada: ejecutar `mobile/ios/build-ios.sh` sobre el SHA de #227, adjuntar logs de build/XCTest y probar clic desde iframe rechazado y frame principal permitido. Revisar cámara/micrófono y denegaciones. Mantener #227 DRAFT hasta esa evidencia; integrar por el flujo de Zona vigente.

## Intervención del propietario

Mac/Xcode y dispositivo; equipo de firma Apple, perfiles/APNs/App Group si se decide distribución; proveedor PAC/sandbox; configuración de fuentes de vacantes y precios; presupuestos, contratos y contacto institucional. No se contrataron servicios ni se activaron cobros, IA, timbrado, push o módulos opcionales. No hay automatización de continuación en segundo plano.
