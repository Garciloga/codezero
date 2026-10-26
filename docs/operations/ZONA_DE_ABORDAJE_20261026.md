# Zona de abordaje · continuación del 26 de octubre de 2026

Ingreso autorizado por el propietario: «Pasalo a zona de abordaje por favor». Se trasladan los tres frentes acordados desde Sala de espera #235. Fecha de corte en Ciudad de México: 26/oct/2026.

## Estado del lote
**En preparación: 3 frentes admitidos, 0 certificados para un nuevo despliegue.** Este traslado conserva dependencias y estados; no incorpora código de ramas antiguas ni inicia publicaciones, migraciones, restauraciones, contrataciones o pagos. La admisión actual está autorizada aunque las validaciones de salida sigan pendientes.

Base de esta zona: main `f180d12e5f82db9bd58bc4ab7e40c28c6e1ca0a2`. Las zonas históricas #76 y #234 permanecen archivadas.

| ID | Frente trasladado | Estado de entrada | Dependencias y salida esperada |
| --- | --- | --- | --- |
| ZA-01 | EN/PT/FR de 12 cursos / 246 unidades | Pendiente de completar | Partir de los contenidos publicados y sus hashes; completar las tres traducciones conservando IDs, prácticas y mínimos; revisar terminología y contenido editorial; auditar cobertura y calidad antes de incorporar nuevas versiones. La aprobación del contenido existente no cubre textos aún no escritos. |
| ZA-02 | Android: reconciliación, dispositivo, firma y distribución | Candidato fuente #258; aceptación física y publicación pendientes | Revisar diff de #258 frente al main vigente, compilar el candidato resultante, comprobar continuidad por cuenta y descarga; probar dispositivo Android real; disponer de firma y canal de distribución autorizados. No reemplazar el APK aprobado ni publicar una tienda por este traslado. |
| ZA-03 | Recuperación integral DB/Auth/Storage | Ensayos parciales disponibles; recuperación completa pendiente | Inventariar y respaldar datos, configuración y objetos binarios; disponer de acceso de respaldo y un destino aislado autorizado; ensayar restauración con cuentas sintéticas y verificar integridad, permisos, sesiones y archivos. No restaurar sobre producción ni crear infraestructura de pago para preparar el ensayo. |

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

No se redistribuyen ni se vuelven a desplegar cambios ya publicados. El único contenido nuevo de este PR es este manifiesto de continuación; no es un paquete de producto desplegable.
