# B2 parcial · entregable académico y revisión humana · 26 octubre 2026

Base de implementación: detroid `9c555787290e3dcac7ff0dbf66b7b0061c380f22`. Continuación autorizada de desarrollo, QA, formación y contenido. No se aplica SQL remoto ni se publica una release.

## Comportamiento implementado

El propietario de un intento personal terminado puede enviar un entregable desde `POST /api/detroid`, acción `submit_evidence`, con revisión esperada, UUID estable, texto y ayuda declarada. El servidor resuelve identidad, vuelve a comprobar acceso y reproduce los comandos guardados. No acepta sujeto, organización, puntajes, métricas ni estado de finalización del cliente. Se mantienen origen, límite de cuerpo, rate limit, sesión y respuestas private/no-store existentes.

La escritura exige tanto el flag sandbox de Detroid como la activación de formación por puesto. Sin escritor académico configurado falla cerrado. El adaptador valida el recibo antes de confirmar el guardado.

El SQL candidato `supabase/local_qa_drafts/detroid_academic_evidence.DRAFT.sql` añade una actividad de entregable y **un vínculo privado de procedencia**, no otro sistema de calificación. Bajo bloqueo de perfil e intento verifica actor activo, propiedad, revisión, escenario/versión, transición terminal persistida y catálogo activo compatible. El servidor sigue siendo responsable del replay completo; el SQL no implementa un segundo motor de escenarios.

La misma transacción llama a `submit_training_practice` y conserva snapshot de comandos, intento/revisión, versión del escenario y correspondencia editorial. Reutiliza learning_practice_submissions, learning_evidence_history, sus FK, RLS y triggers. Un intento admite un entregable; reintentar el mismo UUID/cuerpo devuelve el recibo; cambiar contenido o enviar otro UUID entra en conflicto. Un fallo al escribir el vínculo revierte también entrega y evidencia provisional.

La actividad `detroid-cs-am-renewal-adoption` evalúa **diagnóstico, planeación y comunicación** dentro del límite académico de tres competencias. Su content_key es estable para que repetir la misma familia no fabrique diversidad. Las demás correspondencias de observaciones del caso permanecen pendientes de adaptación; no se presentan ocho competencias como acreditadas.

## Revisión, fecha y recálculo

La pantalla existente `/role-training/review` reconoce esta actividad y muestra su rúbrica. Reutiliza la API/RPC actual de revisión: impide autorrevisión, exige rol/alcance del revisor, utiliza revisión esperada y añade correcciones sin borrar historia. En este primer contexto personal revisa Administración; no se habilitan equipos corporativos de Detroid.

El envío genera solo el registro provisional exigido por el flujo académico. La matriz ahora lo excluye del cálculo hasta revisión humana, igual que ya hace con el entregable complejo CS. No baja ni eleva niveles o medias validados. Una revisión entra en el mismo historial que leen trainingPerson, la vista canónica y el pasaporte existentes; un caso aislado sigue siendo evidencia insuficiente para conceder un nivel.

`submittedAt` es la fecha real de la entrega creada por PostgreSQL, no una fecha inventada para las decisiones originales. Los candidatos de observación conservan observedAt=null. El recibo consulta el historial para distinguir pendiente de ya revisado, sin equiparar revisado a aprobado.

## Seguridad y límites

- RPC SECURITY INVOKER y execute solo para service_role; tabla privada con RLS y sin grants de cliente, sin UPDATE/DELETE del vínculo para el servicio. Índices por submission, intento y propietario.
- Sesión verificada en aplicación y perfil/propiedad/revisión revalidados en la transacción; no se usa user_metadata como autoridad.
- Sin correo nuevo, asignación automática, certificado, competencia concedida por simulación o exportación pública.
- SQL candidato probado localmente, no una migración de release ni una instalación remota. No se toca main, producción, Stripe, flags o APK.
- Falta formulario de envío dentro del player, lectura de estado de envío en su interfaz, instalación QA remota, login real y pruebas con conexiones PostgreSQL independientes. No presentar la ejecución serializada de PGlite como concurrencia de conexiones reales.

## Verificación

Este bloque recuperó el checkout completo y las dependencias bloqueadas del repositorio mediante red autorizada. Se consultaron las guías de Next instaladas de Route Handlers y Server/Client Components, documentación/changelog de Supabase y sus reglas de índices/permisos. No se cambian package.json ni lockfile ni se añade una dependencia nueva al proyecto.

La fixture instala **la migración académica completa existente, sin modificarla**, sobre tablas mínimas de plataforma, más los dos SQL candidatos de Detroid. El nuevo archivo de pruebas cubre servicio → PostgreSQL → entrega → revisión → recálculo y HTTP → handler → servicio → PostgreSQL. Auth/rate limit son simulados en HTTP; los filtros, FK, triggers, funciones y pruebas de roles SQL sí se ejecutan en PostgreSQL embebido.

Las nueve pruebas nuevas cubren validación de entrada, ausencia de nivel provisional, paridad del perfil previamente establecido, reintento tras respuesta perdida, conflictos de cuerpo/revisión, bloqueo de autorrevisión, corrección con historial, aislamiento/roles, desactivación, catálogo inválido, rollback atómico, reapertura desde disco y contrato HTTP.

Resultados ejecutados:

| Comprobación | Resultado |
| --- | --- |
| `npm run typecheck` | PASS, checkout completo |
| `npm run build` | PASS, prebuild + Turbopack + TypeScript + generación de rutas |
| `node --test --test-concurrency=2 tests/detroid-*.test.mjs` | 14/14 archivos PASS |
| Archivo académico ejecutado directamente tras la revisión final del SQL | 9/9 escenarios PASS |
| Suite base, mismo Node/dependencias/concurrencia, worktree 9c55578 | 321 PASS / 9 FAIL de 330 archivos |
| Suite actual | 322 PASS / 9 FAIL de 331 archivos; mismos nueve archivos fallidos, cero nuevos |
| `git diff --check` | PASS |

Los fallos anteriores son: brand-polish, desktop-readability-20261024, internal-browser-contract, internal-expanded-a11y-contract, internal-qa-session-target-contract, localization-quality, notification-email-qa-rollback, public-editorial-refresh y rv4-release-quality (todos bajo tests/, extensión .test.mjs). No se afirma suite global verde ni se corrigen aquí esos frentes ajenos. Las salidas del runner general cuentan archivos; los nueve escenarios nuevos se contaron ejecutando su archivo directamente. No trasladar resultados locales a una afirmación de producción.

## Avance

Estimación conservadora del **alcance base D1–D14: 22%** (antes 20%), por el enlace persistente entre caso, entregable, revisión y lectura académica. Es una estimación de alcance, no un porcentaje de tests, líneas ni disponibilidad. Alcance ampliado G3/G2/G6/G13/G17: N/D hasta completar su denominador. Ningún epic ni D completo; B2 todavía requiere interfaz del participante e integración/QA remota.

Siguiente bloque: formulario y estado de entrega en el análisis del player, con reintentos y borrador preservado; después instalación aislada de QA, sesiones reales y revisión integral antes de release.
