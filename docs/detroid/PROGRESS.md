# Detroid · avance de implementación

**Corte vigente · 26 octubre 2026: estimación de desarrollo del alcance base D1–D14: 20%. Avance global del alcance ampliado: N/D.** El roadmap transversal G3/G2/G6/G13/G17 incorporado en paralelo se conserva íntegro, sin atribuirle implementación; B0 debe descomponer y reconciliar el denominador ampliado antes de calcular su porcentaje. Los porcentajes de esta tabla corresponden al alcance base y los inferiores son cortes históricos. Son aproximaciones, no mediciones de pruebas ni disponibilidad. Ningún D completo: hay componentes implementados de D1/D2/D3/D4/D7/D8/D11 y la mayoría de integraciones siguen pendientes. No se calcula por archivos o líneas.

| Bloque entregado | Estimación al cierre | Alcance y evidencia |
| --- | --- | --- |
| 3 · Recorrido y análisis | 7% | Proyección sin nodos futuros, consecuencias observadas con causa, debrief y exploración posterior separada; servicio vuelve a comprobar permisos. 28 pruebas Node al cierre. |
| 4 · Visor reutilizable | 8% | Zoom, desplazamiento contenido, selección, regreso al punto actual, enlace causal y alternativa textual. 32 pruebas incluyendo SSR; después, 73 comprobaciones Chromium en cinco anchos y dos temas. No conectado a una página de producto. |
| 5 · Persistencia personal candidata | 10% | Adaptador Supabase y RPC privada, INSERT único/CAS, historial sin reescritura, control de perfil activo y aislamiento. Cinco pruebas PostgreSQL PGlite, incluida reapertura desde disco. SQL DRAFT, no instalado remotamente. |
| 6 · API personal sandbox | 12% | Crear, guardar, reanudar, renombrar, recorrido, historial, análisis y exploración. Sesión existente, origen, límites, validación estricta y respuestas sin caché. Suite final 41/41 con recorrido HTTP → servicio → PostgreSQL bajo sesión simulada. |
| 7 · Página y formulario | 14% | /detroid conecta creación, decisiones, justificación, ayuda, confianza declarada, recorrido y renombrado con la API. Reanudación por enlace, carga autorizada en servidor, privacidad/no-store y entrada desde decisiones personales. Sin instalación remota. |
| 8 · Continuidad, idiomas y accesibilidad | 16% | Confirmación tras readback, reintento idéntico ante respuesta perdida, conflictos entre pestañas sin sobrescribir historial, borrador retenido y retirada de datos al perder acceso. Interfaz/escenas ES/EN/PT/FR; narrativa futura solo en servidor. 48/48 pruebas Detroid, 14/14 regresiones y 152 comprobaciones Chromium contra handlers/servicio/PGlite con identidad simulada. |
| 9 · Sala de análisis | 18% | Después del cierre: indicadores antes/después, efectos diferidos y decisión causal, ayudas utilizadas y revisión requerida. Debrief localizado en servidor; comprobación de revisión original antes de mostrar resultados. |
| 10 · Exploración y comparación | 20% | Seleccionar punto de partida, probar otra decisión, recorrer la alternativa y comparar finales simulados. Sin escrituras ni evidencia independiente; preview sin consecuencias futuras, reintento exacto, conflictos y retirada de datos al perder acceso. Suite final 52/52 y 186 comprobaciones Chromium. |
| 11 · Lectura canónica en servidor B1 parcial | 20% base conservado; ampliado N/D | trainingPerson entrega vista y resumen con contexto/perfil/fecha comunes; membresía/organización activas, deduplicación y errores sin falso cero. 21/21 pruebas focales con transporte simulado; no RLS/Auth remoto ni build/typecheck nuevos. B0 focal contrastado con main; reconciliación completa pendiente. Ver B1-SERVER-READER-20261026.md. |
| 12 · Candidatos de evidencia de decisiones B1 parcial | 20% base conservado; ampliado N/D | Servicio autorizado con revisión esperada y correspondencia versionada del caso CS→AM; procedencia estable, diversidad por familia, revisión pendiente y fechas desconocidas explícitas. Sin puntajes, escritura académica ni evidencia de exploraciones. 61/61 focales en siete archivos; build/Auth/RLS remotos NO RUN. Ver B1-DECISION-EVIDENCE-20261026.md. |

Integración concurrente preservada: lector canónico parcial B1 de 0a8b552, sin conexión a la sala de análisis ni implementación completa del epic. Tras incorporarlo, TypeScript PASS y suite conjunta **61/61 PASS** (52 anteriores + 9 del lector). El porcentaje ampliado sigue N/D hasta descomponer B0.

TypeScript completo PASS tras corregir seis diagnósticos anteriores de estrechamiento en engine.ts. Next compila con Turbopack pero el build completo FAIL al capturar la salida de TypeScript --showConfig; no se deshabilitaron verificaciones. Detalle de comandos, límites, script visual y siguientes gates en [VALIDATION-20261026.md](./VALIDATION-20261026.md).

**Pendientes principales:** migración definitiva tras reconciliación/advisors, instalación QA dedicada, autenticación HTTP real y transacciones concurrentes en conexiones independientes; permisos corporativos/líder/configuración; planes de acción y revisión humana en la sala de análisis; persistencia/versionado de escenarios y registro auditable de renombrados; estado entre capítulos y los 23 capítulos restantes; competencias canónicas/mapas/revisión; avisos, portafolio, colaboración/editor, integración transversal, widgets y Android. Las alternativas son temporales y no sobreviven a una recarga. No confundir la reapertura de PGlite o dos pestañas de QA con sincronización multidispositivo real ni el visor de ruta con el árbol completo/minimapa. No hay cambios productivos ni disponibilidad nueva para usuarios.

## Bloque de arranque · motor y contratos de avance
Código implementado: motor determinista de decisiones con replay, validación de escenarios, consecuencias diferidas con causa, idempotencia, proyección del nodo actual sin revelar ramas futuras y validación del nombre de empresa simulada. Incluye primer capítulo ejecutable por el motor y estructura editorial de ocho etapas/24 capítulos; los otros 23 capítulos no son jugables todavía.

Contratos de avance de campaña, exploración y plan separados. Señales preliminares basadas en casos revisados distintos; no sustituyen competency-matrix ni niveles validados. No incluye recomendaciones de promoción o aptitud laboral.

Validación local: Node v24.22.1, comando node --test tests/detroid-engine.test.mjs tests/detroid-progress.test.mjs: 13/13 pruebas aprobadas. Se recorren todas las rutas del primer capítulo. No se ha ejecutado typecheck/build del repositorio completo ni QA con base de datos o navegador.

Estado D1 parcial, D2 parcial, D4 parcial; D3 y D5–D14 pendientes. Ningún bloque D completo. Estimación inicial de desarrollo global: **3%**, aproximación de alcance, no certificación ni porcentaje de pruebas. Se actualizará al completar entregables verificables; no se calcula por cantidad de archivos o líneas.

Pendiente inmediato: repositorio local completo para compilación, persistencia transaccional y autorización del servidor; después interfaz de árbol y continuidad web/app. Las funciones puras no son un límite de seguridad: el adaptador de servidor debe comprobar contexto y permisos, cargar la versión de escenario confiable y persistir comandos con restricciones transaccionales.

No se ha desplegado ni modificado la experiencia de producción. La aprobación de contenido/QA por el propietario permite implementar; no representa pruebas técnicas ejecutadas.

## Bloque 2 · servicio de intentos y concurrencia
Implementado attempt-service.ts: crear intento con versión confiable de escenario, reanudar por replay, guardar comandos mediante contrato de actualización atómica por revisión, reintentos idempotentes, cambiar nombre sin reiniciar y leer solo eventos recorridos. Proyecta opciones actuales sin publicar consecuencias futuras.

Permisos delegados a un proveedor de acceso vivo, obligatorio por operación: actor activo, lectura, decisión y configuración separadas. La prueba demuestra lectura de líder sin decisión/configuración y revocación. El proveedor real de membresías/RLS aún debe implementarse; estas pruebas no certifican autorización de producción.

Persistencia: contrato AttemptRepository con INSERT IF ABSENT y compareAndSwap; probado con repositorio en memoria de aislamiento por clonación y concurrencia. NO es persistencia durable, no hay tablas nuevas ni conexión Supabase. El adaptador debe implementar atomicidad real, versiones inmutables y revalidación de alcance en la transacción. No usar un repositorio en memoria en producción.

Verificación: node --test tests/detroid-*.test.mjs, **19/19 PASS** (13 anteriores y seis nuevas). Incluye reanudación desde nueva instancia de servicio sobre el mismo repositorio, carrera entre dos decisiones, idempotencia, revocación, acceso cruzado y renombrado. No se ejecutó build/typecheck completo, SQL ni navegador. Instalación de dependencia para pruebas PostgreSQL local bloqueada por HTTP 403 del registro npm.

**Estimación global actual: 5% (+2 puntos frente a 3%)**. D2 avanzó parcialmente; ningún bloque D1–D14 completo. El 3% anterior es histórico. Pendiente: adaptadores de persistencia/identidad, transacciones y pruebas reales SQL, endpoints y árbol visual. Sin despliegue.

