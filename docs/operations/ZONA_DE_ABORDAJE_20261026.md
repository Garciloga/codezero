# Zona de abordaje · continuación del 26 de octubre de 2026

Ingreso autorizado por el propietario: «Pasalo a zona de abordaje por favor». Se trasladan los tres frentes acordados desde Sala de espera #235. Fecha de corte en Ciudad de México: 26/oct/2026.

## Estado del lote
**En preparación: 4 frentes admitidos; Prisma con aceptación manual del propietario. 0 certificados para un nuevo despliegue del lote combinado.** Este traslado conserva dependencias y estados; no incorpora código de ramas antiguas ni inicia publicaciones, migraciones, restauraciones, contrataciones o pagos. La admisión actual está autorizada aunque las validaciones de salida sigan pendientes.

Base de esta zona: main `f180d12e5f82db9bd58bc4ab7e40c28c6e1ca0a2`. Las zonas históricas #76 y #234 permanecen archivadas.

| ID | Frente trasladado | Estado de entrada | Dependencias y salida esperada |
| --- | --- | --- | --- |
| ZA-01 | EN/PT/FR de 12 cursos / 246 unidades | Pendiente de completar | Partir de los contenidos publicados y sus hashes; completar las tres traducciones conservando IDs, prácticas y mínimos; revisar terminología y contenido editorial; auditar cobertura y calidad antes de incorporar nuevas versiones. La aprobación del contenido existente no cubre textos aún no escritos. |
| ZA-02 | Android: reconciliación, dispositivo, firma y distribución | Candidato fuente #258; aceptación física y publicación pendientes | Revisar diff de #258 frente al main vigente, compilar el candidato resultante, comprobar continuidad por cuenta y descarga; probar dispositivo Android real; disponer de firma y canal de distribución autorizados. No reemplazar el APK aprobado ni publicar una tienda por este traslado. |
| ZA-03 | Recuperación integral DB/Auth/Storage | Ensayos parciales disponibles; recuperación completa pendiente | Inventariar y respaldar datos, configuración y objetos binarios; disponer de acceso de respaldo y un destino aislado autorizado; ensayar restauración con cuentas sintéticas y verificar integridad, permisos, sesiones y archivos. No restaurar sobre producción ni crear infraestructura de pago para preparar el ensayo. |

Fuente Android fijada al traslado: #258, rama `workstream/android-engagement`, SHA `8d87a526e4e688583254a2294e65270eab974ed0`. Cualquier cambio posterior requiere reconciliar otra vez el candidato y sus pruebas. Compilar debug o emular Android no equivale a aceptación física ni firma comercial.

| ZA-04 | Garciloga · Prisma (Detroid) | Admitido por el propietario el 28/oct/2026; piloto manual aprobado | Fuente #279, rama feat/detroid-chat-06-integracion; no duplicar #262. E2E autenticadas pendientes y expresamente no obligatorias para fusionar. Reconciliar el código seleccionado con el lote final y comprobar compilación, tipos, pruebas integradas y permisos. Sin autorización de publicación. |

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

No se redistribuyen ni se vuelven a desplegar cambios ya publicados. El único contenido nuevo de este PR es este manifiesto de continuación; no es un paquete de producto desplegable.

## ZA-04 · Admisión de Prisma · 28/oct/2026

Instrucción del propietario: «Agrega tambien a prisma ya a zona de abordaje». Se registra su aprobación del piloto manual y su decisión de que las E2E autenticadas no sean requisito obligatorio de fusión. No se marcan PASS las pruebas omitidas ni se certifica el alcance no probado.

- Fuente técnica: [PR #279](https://github.com/Garciloga/codezero/pull/279), rama `feat/detroid-chat-06-integracion`, documentación `829e9389`; PR de desarrollo #262 permanece DRAFT. El manifiesto admite el frente; el código aún no está incorporado a esta rama documental.
- Alcance de entrada: capítulo 1, motor de decisiones, persistencia/reanudación, consecuencias observadas, panel profesional y comparación de intentos; conexión a competencias, prácticas y pasaporte; interfaz responsive y temas existentes. Capítulos 2–24 y laboratorio corporativo siguen sin activar.
- Evidencia ejecutada del corte `e06d2c6937411223061fb7659f3700cc38fde53e`: 1444/1444 pruebas, TypeScript y Next build PASS. Son pruebas de la fuente, no del futuro lote combinado. CI de GitHub bloqueado por facturación, sin sustituir su estado por PASS.
- Preview QA READY `dpl_2BP69hcLnco7v8CgwjCMtwiSNT3o`, código `f5a1d52f5770cb5efd4fe141fbad088095fa08db`: API anónima 401, login ficticio 401 INVALID_CREDENTIALS y experiencia dirigida a login, con TLS verificado. Piloto manual aprobado por el propietario. E2E de dos sesiones reales pendientes, no obligatorias para fusión por su decisión explícita.
- Seguridad y límites: mantener propiedad de intentos y aislamiento multiempresa; no exponer escenarios privados ni datos ajenos. La aceptación manual no demuestra todos los casos de aislamiento. No se recuperan secretos, activan funciones públicas, instalan migraciones remotas ni modifican Stripe. APK debug compilado con dominio reservado: no distribuible como acceso operativo al piloto.
- Salida: reconciliación explícita frente a main/lote vigente, verificación del SHA resultante, plan de reversión y autorización posterior de fusión/publicación cuando corresponda. No fusionar #262 o #279 por duplicado. La admisión no autoriza fusionar directamente a detroid/main ni desplegar producción.
- Evidencia fuente: `docs/detroid/RESOLUTION-20261028.md`, `CLIENT-PILOT-20261028.md` y `CLIENT-PILOT-EVIDENCE-20261028.json` en rama 06. El 27% sigue como referencia histórica, sin recalcular por esta admisión.
