# Zona de abordaje · continuación del 26 de octubre de 2026

Ingreso autorizado por el propietario: «Pasalo a zona de abordaje por favor». Se trasladan los tres frentes acordados desde Sala de espera #235. Fecha de corte en Ciudad de México: 26/oct/2026.

## Estado del lote
**En preparación: 4 frentes admitidos; Prisma con aceptación manual del propietario. 0 certificados para un nuevo despliegue del lote combinado.** El ingreso inicial conservó dependencias y estados. La reconciliación del 28/oct integra el código disponible y queda registrada al final; no inicia publicaciones, migraciones, restauraciones, contrataciones o pagos. La admisión actual está autorizada aunque las validaciones de salida sigan pendientes.

Base inicial documental de esta zona: main `f180d12e5f82db9bd58bc4ab7e40c28c6e1ca0a2`. Las zonas históricas #76 y #234 permanecen archivadas.

| ID | Frente trasladado | Estado de entrada | Dependencias y salida esperada |
| --- | --- | --- | --- |
| ZA-01 | EN/PT/FR de 12 cursos / 246 unidades | Pendiente de completar | Partir de los contenidos publicados y sus hashes; completar las tres traducciones conservando IDs, prácticas y mínimos; revisar terminología y contenido editorial; auditar cobertura y calidad antes de incorporar nuevas versiones. La aprobación del contenido existente no cubre textos aún no escritos. |
| ZA-02 | Android: reconciliación, dispositivo, firma y distribución | Candidato fuente #258; aceptación física y publicación pendientes | Revisar diff de #258 frente al main vigente, compilar el candidato resultante, comprobar continuidad por cuenta y descarga; probar dispositivo Android real; disponer de firma y canal de distribución autorizados. No reemplazar el APK aprobado ni publicar una tienda por este traslado. |
| ZA-03 | Recuperación integral DB/Auth/Storage | Ensayos parciales disponibles; recuperación completa pendiente | Inventariar y respaldar datos, configuración y objetos binarios; disponer de acceso de respaldo y un destino aislado autorizado; ensayar restauración con cuentas sintéticas y verificar integridad, permisos, sesiones y archivos. No restaurar sobre producción ni crear infraestructura de pago para preparar el ensayo. |
| ZA-04 | Garciloga · Prisma (Detroid) | Admitido por el propietario el 28/oct/2026; piloto manual aprobado | Fuente #279, rama feat/detroid-chat-06-integracion; no duplicar #262. E2E autenticadas pendientes y expresamente no obligatorias para fusionar. Reconciliar el código seleccionado con el lote final y comprobar compilación, tipos, pruebas integradas y permisos. Sin autorización de publicación. |

Fuente Android fijada al traslado: #258, rama `workstream/android-engagement`, SHA `8d87a526e4e688583254a2294e65270eab974ed0`. Cualquier cambio posterior requiere reconciliar otra vez el candidato y sus pruebas. Compilar debug o emular Android no equivale a aceptación física ni firma comercial.


## Orden de trabajo
1. ZA-01: inventario exacto de textos faltantes, traducción y revisión.
2. ZA-02: reconciliación del candidato y compilación; dispositivo/firma/distribución conservan sus dependencias externas.
3. ZA-03: plan de recuperación e inventario; ejecución solo cuando exista respaldo y destino aislado autorizado.

Pueden adelantarse las preparaciones independientes. Cada frente debe conservar su propia evidencia, revisión de permisos cuando corresponda y criterio de salida. Moverlo de columna no acredita que sus dependencias estén resueltas.

## Ya completado: queda fuera del nuevo lote
- Código, migraciones y aprobaciones reconciliados en #261, #263 y #264.
- Corrección Pulse #265 y aceptación productiva #266.
- 19 cursos / 351 unidades publicados; 9 comprobaciones reales de sesión y 16 grupos de Academia aprobados en el alcance documentado.
- Rutas académicas habilitadas; activación y asignación sujetas a empresa, plan y rol.
- Referencia: [aceptación productiva](../qa/academy-360/PRODUCTION_ACCEPTANCE_20261026.md).

## Fuera de esta zona
Finanzas, correo e iOS siguen excluidos. El bloqueo de GitHub Actions por facturación, los motores futuros #202/#200, retomar QA y la purga física opcional de las cinco identidades Auth retiradas permanecen documentados en Sala #235. No se reabre QA, que el propietario indicó omitir.

No se redistribuyen ni se vuelven a desplegar cambios ya publicados. El PR comenzó como manifiesto documental; el cierre del 28/oct incorpora código de Prisma y Android como candidato, con pendientes de calidad explícitos. No autoriza un despliegue.

## ZA-04 · Admisión de Prisma · 28/oct/2026

Instrucción del propietario: «Agrega tambien a prisma ya a zona de abordaje». Se registra su aprobación del piloto manual y su decisión de que las E2E autenticadas no sean requisito obligatorio de fusión. No se marcan PASS las pruebas omitidas ni se certifica el alcance no probado.

- Fuente técnica: [PR #279](https://github.com/Garciloga/codezero/pull/279), rama `feat/detroid-chat-06-integracion`, documentación `829e9389`; PR de desarrollo #262 permanece DRAFT. El código se incorporó a la candidata de Zona en la reconciliación del 28/oct; no se ha fusionado a main ni desplegado.
- Alcance de entrada: capítulo 1, motor de decisiones, persistencia/reanudación, consecuencias observadas, panel profesional y comparación de intentos; conexión a competencias, prácticas y pasaporte; interfaz responsive y temas existentes. Capítulos 2–24 y laboratorio corporativo siguen sin activar.
- Evidencia ejecutada del corte `e06d2c6937411223061fb7659f3700cc38fde53e`: 1444/1444 pruebas, TypeScript y Next build PASS. Son pruebas de la fuente, no del futuro lote combinado. CI de GitHub bloqueado por facturación, sin sustituir su estado por PASS.
- Preview QA READY `dpl_2BP69hcLnco7v8CgwjCMtwiSNT3o`, código `f5a1d52f5770cb5efd4fe141fbad088095fa08db`: API anónima 401, login ficticio 401 INVALID_CREDENTIALS y experiencia dirigida a login, con TLS verificado. Piloto manual aprobado por el propietario. E2E de dos sesiones reales pendientes, no obligatorias para fusión por su decisión explícita.
- Seguridad y límites: mantener propiedad de intentos y aislamiento multiempresa; no exponer escenarios privados ni datos ajenos. La aceptación manual no demuestra todos los casos de aislamiento. No se recuperan secretos, activan funciones públicas, instalan migraciones remotas ni modifican Stripe. APK debug compilado con dominio reservado: no distribuible como acceso operativo al piloto.
- Salida: reconciliación explícita frente a main/lote vigente, verificación del SHA resultante, plan de reversión y autorización posterior de fusión/publicación cuando corresponda. No fusionar #262 o #279 por duplicado. La admisión no autoriza fusionar directamente a detroid/main ni desplegar producción.
- Evidencia fuente: `docs/detroid/RESOLUTION-20261028.md`, `CLIENT-PILOT-20261028.md` y `CLIENT-PILOT-EVIDENCE-20261028.json` en rama 06. El 27% sigue como referencia histórica, sin recalcular por esta admisión.

## Integración ejecutada · 28/oct/2026 · sin despliegue

Instrucción del propietario: fusionar e integrar lo pendiente de Zona y no desplegar hasta que lo pida. Se usa rama 06 como receptora de las reconciliaciones y la rama del PR #267 como publicación del lote de Zona. No se modifica main ni detroid, no se aplican migraciones remotas, no se activa una función pública ni se modifica Stripe.

| Rubro | Resultado real |
| --- | --- |
| ZA-01 Traducciones de cursos | PENDIENTE: faltan EN/PT/FR de 12 cursos / 246 unidades en los payloads actuales. No existe PR fuente con esos paquetes listo para integrar. Las 393 fuentes / 1179 traducciones de interfaz existentes sí pasan su auditoría técnica; no equivalen a esos cursos. |
| ZA-02 Android | CÓDIGO INTEGRADO: fuente #258 `8d87a526e4e688583254a2294e65270eab974ed0`; build, lint (0 errores / 27 advertencias), 10 pruebas JVM en 3 suites PASS. Firma comercial, continuidad con la instalación 1.2 y teléfono real siguen pendientes; no se distribuye el APK de prueba ni se reemplaza el publicado. |
| ZA-03 Recuperación integral | PENDIENTE: el ensayo local existente no respalda ni restaura el proyecto real DB/Auth/objetos Storage. No hay acceso de backup y destino aislado configurados en este entorno; no se inventa evidencia ni se restaura producción. |
| ZA-04 Prisma | CÓDIGO INTEGRADO: motor, capítulo 1 y experiencia de rama 06, aprobación manual previa conservada. Capítulos 2–24 y laboratorio permanecen sin activar. E2E autenticadas pendientes y no obligatorias para fusión por instrucción del propietario. |

### Trazabilidad y conflictos

- `895a9a35`: integra main `0f99ac02f44683f386f011ec92c0a5c0e815c876` en rama 06 sin conflictos; preserva las correcciones académicas/eco y la oficina ya existentes.
- `ade4770a`: integra Android #258. Único conflicto en next.config.ts: dos formas equivalentes de useTypeScriptCli=false/cpus; se conserva la configuración de 06 con comprobación de tipos activa.
- `8e917c1311089fa26845330eb2581dc29e292082`: integra el manifiesto #267, sin conflictos. Árbol combinado de fuentes probado.
- `2291abe8`: cuatro contratos históricos de pruebas actualizados a la marca F, widget F12 y descarga directa ya aprobados; 27 valores EN/PT/FR de avisos públicos Android añadidos. Error de auditoría acotado para evitar agotar memoria al comparar miles de textos.
- Se conservan los commits fuente; no se copian historiales indiscriminados ni se fusionan #258/#262/#279 por separado a main. No hay eliminación de archivos de main.

### Pruebas y límite de preparación

- TypeScript y build Next completos PASS en árbol combinado 8e917c13; build repetido sobre 2291abe8 tras añadir las traducciones públicas PASS (225/225 páginas). Evidencia: ZONA_INTEGRATION_20261028.json; archivos: ZONA_INTEGRATION_FILES_20261028.txt.
- Suite amplia inicial: 2920 tests, 2915 PASS / 5 FAIL. Cuatro fallos eran contratos obsoletos: las reejecuciones focales pasan 17 + 10 + 5 pruebas. No se convierte el barrido inicial en PASS.
- Experiencia Prisma adicional: 297/297 PASS.
- Auditoría de traducción general: FAIL explícito, 8931 hallazgos tras corregir los 27 públicos. Incluye textos narrativos editoriales y diccionarios inline multilingües de Prisma no reconocidos por el auditor central; requiere reconciliación de cobertura y clasificar faltantes reales. No se desactiva el control ni se afirma que todos los hallazgos sean traducciones reales ausentes.
- Android final: assembleDebug, lintDebug y testDebugUnitTest PASS, 56 tareas; APK local usa https://prisma-qa.example.test, sólo prueba y sin distribución. Un primer intento se interrumpió para aliviar presión de memoria y un segundo perdió el daemon durante OOM; no son pases. La ejecución final sí terminó satisfactoriamente.
- Riesgos pendientes: cobertura de traducción, aceptación física/firma Android, recuperación integral y CI por facturación. La aprobación manual de Prisma no demuestra todos los casos de aislamiento. Sin certificación de release del lote combinado.

**Estado: código disponible integrado en Zona; lote completo NO listo para liberación.** No desplegar. Reversión antes del lanzamiento: retirar el merge Android y/o volver al HEAD documental `b7b70b14b216085f18387dc3b8f3536f9e913b2d`, sin alterar main ni bases remotas. El 27% histórico no cambia.

## Cierre local posterior · sin Actions

Validación técnica local resuelta: 3231 pruebas PASS, cero fallos/skips; tipos, build, SQL aislado, respaldo/restauración local y dos navegadores PASS. Seguridad local PASS: seis reglas Semgrep, fixtures, escaneo de secretos y audit npm de todas las severidades. Se corrigieron las causas del control de localización y el inventario antiguo de cursos.

Matriz reconciliada de 42 controles PASS con procedencia por corte 0acf9b95 y corrección 8344868b; no se afirma ejecución uniforme en una única SHA ni se relabelan los barridos anteriores. Evidencia: LOCAL_VALIDATION_FINAL_20261028.json y QA_LOCAL_SIN_ACTIONS_20261028.md.

ZA-01 (12 cursos/246 unidades) y ZA-03 (recuperación real DB/Auth/Storage) siguen pendientes por contenido/acceso, no por GitHub Actions. Los capítulos inéditos continúan sin activar. El lote completo sigue sin certificación de publicación. NO DESPLEGAR hasta nueva instrucción del propietario.
