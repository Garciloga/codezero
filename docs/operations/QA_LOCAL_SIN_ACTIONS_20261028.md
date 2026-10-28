# Zona · comprobación local sin GitHub Actions

Instrucción del propietario: ejecutar lo posible sin depender de GitHub Actions y no desplegar. No se modifican protecciones, facturación o estados de checks de GitHub. Los resultados locales no convierten un job remoto bloqueado en PASS.

## Comandos reproducibles

- `npm run qa:zona:local`: suite raíz y experiencia Prisma, auditoría de traducción, control de interfaz académica, lint/TypeScript, build Next, SQL Prisma y Academia, dump/restore PostgreSQL local y dos navegadores Prisma.
- `npm run qa:zona:ci-local`: controles SQL y estáticos del CI, Semgrep, fixtures de seguridad, detección de secretos y npm audit de todas las severidades. Requiere las versiones de `.security/requirements.txt`; `GARCILOGA_SECURITY_BIN` selecciona el directorio bin del entorno Python instalado.

Ambos conservan logs e informe JSON por SHA en el directorio temporal. Requieren un checkout limpio. Los ensayos son secuenciales; PostgreSQL y navegador usan datos ficticios. El segundo comando registra hashes de los workflows que reproduce y no ejecuta instrucciones dinámicas del YAML. El escáner de secretos recibe una exportación limpia de la SHA, sin cachés generadas ni archivos de entorno. No imprime valores.

PostgreSQL: Docker local, imagen postgres:17 ya instalada; sin red ni puertos en el ensayo de restauración. Herramientas de seguridad instaladas en un entorno temporal, sin cambios a dependencias de la aplicación.

## Correcciones del control de traducción

El auditor trataba archivos TypeScript con genéricos como JSX y exigía traducciones centrales a diccionarios inline ya traducidos. Ahora reconoce sólo bundles literales con EN/PT/FR completos, mismas claves, valores no vacíos y placeholders conservados. Las referencias calculadas conservan el análisis ordinario; no se exceptúan automáticamente.

Los capítulos 2–24 sin uso desde la aplicación quedan en un inventario de autoría inédita. Un grafo de imports/reexports/dynamic imports detecta cuándo alguno entra en el runtime: entonces vuelve al control bloqueante. Los imports calculados no acotables fallan de forma conservadora. No hay una excepción global por directorio ni por bandera.

La narrativa del capítulo 1 se valida contra sus 17 títulos/opciones y los tres idiomas del presentador servidor. Su texto no se copia a catálogos cliente ni se publica. Nueve pruebas del auditor cubren casos negativos, dependencias transitivas, imports calculados y cobertura del caso real.

Se completaron 44 fuentes / 132 valores de interfaz y se reconciliaron 53 entradas faltantes del manifiesto (incluyen nueve fuentes públicas Android del bloque anterior). Los textos de capítulos inéditos continúan pendientes; no se presentan como traducciones terminadas. El control no certifica revisión lingüística nativa.

## Seguridad local

La regla de ejecución de shell confundía RegExp.exec con comandos. Se vinculan las llamadas exec a imports/requires de child_process, incluidos alias. Se conservan los controles de execSync, spawn con shell, eval, HTML crudo, TLS, claves públicas y JWT sin verificar. Las seis reglas tienen fixtures seguros e inseguros aprobados; no se añaden comentarios nosemgrep al producto.

Las 777 alertas históricas revisadas quedan como excepciones exactas por archivo, tipo y hash. 591 identificadores se verificaron como objetos Git locales y 71 como SHA-256 de archivos; el resto son campos explícitos de evidencia, IDs públicos de despliegues, guardas de tipos y fixtures sintéticas revisadas. No se exceptúan secretos de proveedor nuevos ni directorios completos. Resumen: `SECURITY_FINDING_REVIEW_20261028.json`. El escaneo completo debe repetirse sobre el corte final.

## Recuperación y alcance pendiente

El dump/restore local recuperó 19 versiones, 351 unidades y 351 claves privadas, conservando ACL y tres tablas con RLS. Authenticated no pudo leer claves ni ejecutar RPC privilegiadas ni ver filas inéditas. Esto es un ensayo reproducible de un fixture, no una copia del proyecto real.

Inventario QA remoto obtenido sólo con agregados SELECT: PostgreSQL 17.11; 184 tablas públicas, las 184 con RLS; nueve usuarios Auth; cinco buckets; cero objetos Storage. No se leyeron contraseñas, tokens, perfiles ni archivos privados. La recuperación completa sigue requiriendo acceso al respaldo y destino aislado configurados; no se creó infraestructura de pago ni se restauró un proyecto remoto.

Persisten EN/PT/FR de 12 cursos / 246 unidades, recuperación real DB/Auth/Storage, aceptación física/firma comercial Android y cualquier autorización posterior de publicación. Las E2E autenticadas son pendientes no obligatorias para fusión por decisión del propietario. Validación local técnica y preparación de liberación se registran por separado. El 27% histórico no se recalcula por ejecutar herramientas.

## Registro inicial y cierre

El primer corte eba21a99 tuvo 3228/3231 pruebas PASS: los tres fallos eran el manifiesto de fuentes sin las 53 adiciones; sus seis regresiones se corrigieron sin cambiar ni relajar las aserciones. Tipos, build, SQL, dump/restore y dos pruebas de navegador pasaron. No se relabela ese barrido como PASS. El cierre requiere nueva evidencia del corte corregido.

No se despliega, no se modifica main/detroid, no se aplican migraciones remotas, no se activa una función pública y no se modifica Stripe. El PR de Zona y el PR principal conservan DRAFT.

## Cierre técnico local

Corte 0acf9b95: 3231/3231 pruebas PASS, sin skips; los diez controles de qa:zona:local PASS, con checkout limpio al inicio y al final. El recorrido CI local tuvo 31/32 controles PASS y detectó el inventario histórico de doce cursos.

Corrección 8344868b: el checker ahora valida explícitamente los 19 programas, 117 etapas, 351 unidades y 1755 prácticas, conservando el subconjunto original 12/246/1230 y los requisitos de revisión/publicación inactiva. Se corrigió también un Link de Descargas sin prefetch=false. El checker, once regresiones focales, build Next y seguridad de los archivos cambiados pasaron. No se repitieron controles de datos no afectados ni se alteró el resultado original fallido.

Resultado reconciliado: 42 controles técnicos locales aprobados. No todos se ejecutaron en una única SHA: la procedencia de cada uno y las dos rutas modificadas están registradas en LOCAL_VALIDATION_FINAL_20261028.json. Los datos, APIs, pruebas, reglas de seguridad y dependencias del corte base no cambiaron en la corrección, salvo la página y checker indicados. Semgrep global: seis reglas y 1080 objetivos, cero hallazgos; secretos: cero alertas pendientes; npm audit: cero vulnerabilidades en todas las severidades.

Auditoría activa: cero faltantes; 7092 hallazgos narrativos de capítulos aún no alcanzables conservados como pendientes, sin certificar su traducción. Las 1179 traducciones del inventario de interfaz académica conservan PASS técnico. Los dos navegadores usan identidad simulada. El dump/restore es local y conserva ACL/RLS; no certifica una recuperación real de Supabase Auth/Storage.

Siguen pendientes las traducciones EN/PT/FR de doce cursos/246 unidades y la recuperación integral del proyecto real. La firma comercial/aceptación física Android y la autorización de publicación son independientes. No hubo despliegue, migración remota, cambios Stripe, ni cambios a main/detroid.
