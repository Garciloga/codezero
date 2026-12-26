# PR 666 · Publicación en producción · 23 octubre 2026

El propietario pidió «Despliega todo» después de la entrega de diseño y traducciones. Se integró `main` (8c6bc6e, PR móvil #220) conservando estilos, límites de proveedores, trabajos de push/retención y recordatorios de talleres. Los catálogos de traducción conservan las entradas de ambas ramas; se añadieron 22 traducciones EN/PT/FR para textos nuevos de marketing, capacidades móviles y descargas. La dependencia de pruebas `fake-indexeddb` faltaba en main y se agregó con versión fija 6.2.6. También se explicitó la extensión `.ts` de un import de la cola móvil para ejecutar sus cinco pruebas directamente en Node, sin cambiar su lógica.

## Base de datos

Destino comprobado: proyecto Supabase de producción `codezero`, `kwfzhpapvpdatdfwhouf`. Las migraciones editoriales y de bloques 3–5 ya estaban instaladas; no se repitieron los paquetes exclusivos de QA.

Se aplicaron los cinco archivos fuente `20261025100000` a `20261025140000` en una transacción registrada como **20261023202210 · pr666_courses_playbooks_league_production**: recordatorios de talleres, lectura de cursos publicados, asignaciones de cursos, playbooks y liga semanal.

Verificación posterior: cinco tablas nuevas con RLS, sin lectura anónima ni insert/update autenticado; nueve funciones invoker con ejecución exclusiva del servidor; horario de recordatorios cada 60 minutos con offset de 5 minutos. Pruebas de rechazo ejecutadas en producción: lectura inválida y asignación/activación de liga sin autorización rechazadas. No se generaron cursos, lecturas, asignaciones, correos ni otras filas de negocio de prueba.

## Configuración

Proyecto Vercel `codezero`, `prj_98HENNhh3gpkmSIHoultulZIz2Hq`, equipo `team_PKeGpyEciQp8ytan7ib1AMtJ`. Se habilitaron en producción `GARCILOGA_PUBLISHED_COURSES`, `GARCILOGA_COURSE_ASSIGNMENTS`, `GARCILOGA_PLAYBOOKS` y `GARCILOGA_WEEKLY_LEAGUE`. Se conserva la configuración existente de talleres y editor; la liga sigue requiriendo opt-in de cada organización y las escrituras mantienen sus controles de autorización. Los borradores de contenido conservan su estado editorial.

La publicación previa a la corrección final es `dpl_CqhekLarwDmmf2AHK3qfmVrbeiYV` (main ce53f37, incluye academia y descargas). En caso de regresión, volver a esa publicación y desactivar las cuatro banderas nuevas; conservar las tablas y el historial, sin ejecutar borrados como rollback.

## Validación

`npm test`: **1132/1132 PASS** tras instalación limpia desde lockfile. `npm run build`: **PASS**, incluido TypeScript.

La auditoría de localización revisa 9806 apariciones, con cero faltantes y cero advertencias. Los presupuestos por sección pasan. Las suites locales de base de datos pasan, incluidos siete controles de cursos/playbooks/liga y cinco controles móviles. El login autenticado y los flujos de clientes se siguen validando mediante tickets, según la decisión vigente del propietario.
