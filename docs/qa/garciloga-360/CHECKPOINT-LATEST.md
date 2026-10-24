# Garciloga 360° · checkpoint reanudable · 23 octubre 2026 CDMX

## Despliegue posterior autorizado por el propietario

Staging **READY**, commit `ea0bee6479bd68006f4ddc5bd507e4c6d6674b2a`, deployment `dpl_8BJ37JYZvZgoCyZ8g2aPggVeyHMA`: https://codezero-hqrogvbeb-codezerov1.vercel.app . Cuatro rutas HTTP 200, incluido health con database=true. Registro completo: deployment-20261024.json.

La autorización «Despliega todo» está registrada; no falta otra confirmación. No se promovió producción: siguen abiertos los gates e incrementos de código descritos abajo y la integración en Zona #76. No cambiaron flags, Stripe Live, migraciones productivas, envíos ni publicación APK. Disponibilidad de staging no significa diez módulos terminados/activados; porcentajes N/D y cero módulos completos certificados siguen vigentes. Notion actualizado y releído.

Rama `work/garciloga-360-validation-20261023`. Base main revalidada: `5d32b5ff7db984462839063bf32b60b30e4a2384`. Código final funcional `19721080e0b6e3de5aa495cfbc78bbd19ae9b77e`; pruebas ampliadas `a41f012ca7e150d1d6fec056f678413956943517`; espera de foco habilitado y runner alternativo `cf841fa1946689aa1514303109ddec91a4f22faa`. El commit de este documento contiene solo evidencia y herramientas QA adicionales. Autodeploy de la rama deshabilitado.

## Resultado y límites

No se declaran las diez implementaciones terminadas. Código implementado, pruebas aprobadas, preparación para despliegue, despliegue y activación se mantienen separados. **Ningún módulo completo está certificado LISTO PARA DESPLIEGUE** en este corte. No se modificaron producción, Stripe Live ni proveedores de envío real.

Se resolvió la primera presentación del recorrido guiado y su persistencia por cuenta. Se concilió #144 con las bajas programadas y reservas actuales: historial con motivos, restricciones de roles, cupos, reasignaciones, revocación de permisos heredados y reactivación que recupera acceso académico sin borrar bajas históricas. Se bloqueó la reactivación por el formulario antiguo de rol. Se añadieron pantallas de bajas e historial con paginación estable y traducciones ES/EN/PT/FR. SkillProof deja de contar trabajo asistido o fechas futuras como evidencia independiente. Se conserva la mesa de soporte, SLA, buscador e importación de los ciclos anteriores.

## Evidencia por alcance

- Recorrido: commit `ffea7359`, 15/15 navegador con Auth/PostgREST sintéticos, dos cuentas y cuatro idiomas. Regresión integrada anterior: 216/216 en ese commit; no sumar sus pruebas a las posteriores.
- Empleados: código `f4b9e89b`, ampliación de pruebas `a41f012c`; 47 pruebas puras, 8 HTTP con dependencias simuladas, 26 PostgreSQL local y 6 navegador sintético. Sucesión, ciclos, invitación antigua elevada, reservas, capacidad, aislamiento, recuperación y rollback/reaplicación comprobados.
- Empleados QA real: 12/12 controles, migración `20261024014723`, únicamente proyecto `lfbviwinvgcydgcpfezp`. Excepción intencional QA_LIFECYCLE_RESULT revierte todos los datos; limpieza: 0 usuarios sintéticos. Ver lifecycle-qa-20261024.json.
- Roles/RLS QA real: 35/35 controles repetidos tras esa migración; excepción E2E_RESULT revierte los datos. No se denominan sesiones reales GoTrue.
- Soporte conservado: 18 QA reales, 16 PostgreSQL local y 21 navegador sintético del ciclo2, con sus SHA originales. No son pruebas nuevas del último commit.
- SkillProof: 13/13 pruebas de dominio en `19721080`. No acredita implementación completa de revocación.
- `npm run test:database`: diez scripts aprobados. Evidencia cycle4-database.txt; el arnés de empleados se amplió después de 24 a 26 controles, ejecutados y aprobados por separado.
- TypeScript: aprobado en el código `19721080`. Build de sandbox sintético: aprobado como prerrequisito del navegador; no build con secretos productivos.
- Android: compilar debug/release y lint aprobado, 95 tareas, 0 errores y 16 advertencias. Debug firmado solo QA; release sin firmar. Hashes, tamaños, firma y manifiesto: android-verification-20261023.json. Ningún APK publicado ni instalado en dispositivo físico.
- Accesibilidad del buscador: 12 escaneos axe/0 violaciones/0 overflow del ciclo1; contraste manual, lector de pantalla y baseline visual siguen pendientes.
- Suite Node final: **1228 PASS, 0 FAIL, 0 SKIP**, 227 archivos ejecutados cada uno mediante Node directo; salida estructurada cycle5-direct-unit.json. La primera corrida detectó traducciones faltantes, corregidas y reprobadas. Una ejecución sin permiso de red rechazó listen local; se reejecutó con red habilitada y aprobó. No se contabiliza ese rechazo del sandbox como defecto del producto.
- Regresión final de navegador: **215 aprobadas / 1 fallida** en el primer intento. El test de teclado hacía focus sobre el botón SSR aún deshabilitado; se corrigió esperando enabled y comprobando el foco, sin cambiar la interfaz. Se conserva la primera falla; la suite de recorrido repetida dos veces en tres perfiles terminó **30/30 aprobadas, 0 fallidas**. Ver evidence-latest.json. No sumar pruebas solapadas ni declarar una nueva corrida integral 216/216. Canonicalización de migración y rollback, sin SQL duplicado: `7aa13d9a`; 26 controles aprobados después.

## Medición

Matriz original: 148 requisitos, peso total 341, en requirements-20261023.json. Pesos 2 para integración/funcionalidad/pruebas y 3 para seguridad/datos/proveedores. Fórmula: `100 × suma de pesos completados Y verificados / suma de todos los pesos`; restante = `100 − avance`. La matriz requirements-latest.json conserva el denominador y añade resultados y siguientes acciones.

Los porcentajes de desarrollo/QA/preparación/restante y el general son **N/D**: aún falta cerrar la aceptación trazable de cada requisito al SHA integrado final, separar pruebas sintéticas de escenarios remotos y completar criterios externos. N/D no es 0%; no equivale a afirmar código inexistente. No convertir el número de tests, líneas o commits en porcentaje. Actividades completas y pendientes integrales por módulo: N/D hasta cerrar esa aceptación; se conserva el total verificable por módulo abajo. Pruebas no ejecutadas integrales: N/D, porque falta terminar su inventario; se detallan las obligatorias pendientes sin inventar un contador.

|#|Implementación|Desarrollo|QA|Listo para despliegue|Restante|Requisitos|Estado|
|---|---|---|---|---|---|---|---|
|01|Recorrido guiado|N/D|N/D|N/D|N/D|12|Incompleta: ver punto exacto siguiente|
|02|Buscador avanzado|N/D|N/D|N/D|N/D|12|Incompleta: ver punto exacto siguiente|
|03|APK Android|N/D|N/D|N/D|N/D|12|Incompleta: ver punto exacto siguiente|
|04|Centro móvil|N/D|N/D|N/D|N/D|19|Incompleta: ver punto exacto siguiente|
|05|Centro de operaciones|N/D|N/D|N/D|N/D|12|Incompleta: ver punto exacto siguiente|
|06|Gestión empleados|N/D|N/D|N/D|N/D|14|Incompleta: ver punto exacto siguiente|
|07|Soporte avisos y BI|N/D|N/D|N/D|N/D|23|Incompleta: ver punto exacto siguiente|
|08|Pagos USD|N/D|N/D|N/D|N/D|13|Incompleta: ver punto exacto siguiente|
|09|SkillProof y Career GPS|N/D|N/D|N/D|N/D|17|Incompleta: ver punto exacto siguiente|
|10|Importación masiva|N/D|N/D|N/D|N/D|14|Incompleta: ver punto exacto siguiente|

## Punto exacto por implementación

### 01 · Recorrido guiado

Último punto completado: Primera visita corregida; omitir, finalizar, reabrir, cuatro idiomas y preferencias de dos cuentas: 15 navegadores sintéticos aprobados.

Último commit: `ffea7359`. Referencia PR #198. Rama de trabajo arriba; no crear PR duplicado. Desarrollo/QA/preparación/restante: N/D.

Qué falta y siguiente acción exacta: Validar los mismos flujos con dos sesiones GoTrue de QA, sin cambiar producción.

Bloqueos: FFEA: primer arranque nunca abría la guía; corregido. Navegación autenticada sintética, no identidad remota.

Condición para 100%: ejecutar y archivar esa validación, completar requisitos aún no aceptados, aprobar permisos/migraciones/rollback y E2E críticos sobre el SHA final integrado, sin bloqueos obligatorios.

### 02 · Buscador avanzado

Último punto completado: Buscador recuperado y catálogo actual conservado, enlaces a 15 niveles; 24 pruebas de navegador y 12 escaneos axe del lote anterior.

Último commit: `69b8e9d`. Referencia PR #141. Rama de trabajo arriba; no crear PR duplicado. Desarrollo/QA/preparación/restante: N/D.

Qué falta y siguiente acción exacta: Completar lector de pantalla, contraste manual y referencia visual aprobada en el SHA final.

Bloqueos: No hay referencia visual humana aprobada. Axe no sustituye lector de pantalla.

Condición para 100%: ejecutar y archivar esa validación, completar requisitos aún no aceptados, aprobar permisos/migraciones/rollback y E2E críticos sobre el SHA final integrado, sin bloqueos obligatorios.

### 03 · APK Android

Último punto completado: Android 1.2.0/versionCode9 compilado: debug firmado QA y release sin firmar; CRC, SHA256, aapt y lint comprobados.

Último commit: `c2ae2b3d (fuente nativa sin cambios respecto a main)`. Referencia PR #220. Rama de trabajo arriba; no crear PR duplicado. Desarrollo/QA/preparación/restante: N/D.

Qué falta y siguiente acción exacta: Firmar release con certificado autorizado compatible, instalar físicamente y verificar el instalador antes de habilitar descarga.

Bloqueos: Sin certificado comercial autorizado ni dispositivo físico. Release sin firma no distribuible; debug exclusivamente QA.

Condición para 100%: ejecutar y archivar esa validación, completar requisitos aún no aceptados, aprobar permisos/migraciones/rollback y E2E críticos sobre el SHA final integrado, sin bloqueos obligatorios.

### 04 · Centro móvil

Último punto completado: Código #220 ya integrado en main; cinco controles PostgreSQL móvil aprobados otra vez; no se duplicó el centro.

Último commit: `5d32b5ff (main; sin incremento nuevo)`. Referencia PR #220. Rama de trabajo arriba; no crear PR duplicado. Desarrollo/QA/preparación/restante: N/D.

Qué falta y siguiente acción exacta: Completar matriz nativa cámara/audio/video/QR/widgets/offline/biometría/permisos y notificaciones en dispositivo QA.

Bloqueos: Pruebas nativas y proveedores FCM/APNs por configurar/verificar. No certificar interfaces ni puentes sin prueba física.

Condición para 100%: ejecutar y archivar esa validación, completar requisitos aún no aceptados, aprobar permisos/migraciones/rollback y E2E críticos sobre el SHA final integrado, sin bloqueos obligatorios.

### 05 · Centro de operaciones

Último punto completado: Centro actual conservado; 35 controles QA reales de roles/RLS regresan sin fallos tras la migración de empleados.

Último commit: `5d32b5ff (main; sin incremento nuevo)`. Referencia PR #142. Rama de trabajo arriba; no crear PR duplicado. Desarrollo/QA/preparación/restante: N/D.

Qué falta y siguiente acción exacta: Conciliar incrementos específicos de #142 con centro actual y ejecutar altas/revocaciones por HTTP autenticado entre dos empresas.

Bloqueos: Conciliación funcional #142 incompleta. Matriz HTTP multiempresa y recuperación aún no cerrada.

Condición para 100%: ejecutar y archivar esa validación, completar requisitos aún no aceptados, aprobar permisos/migraciones/rollback y E2E críticos sobre el SHA final integrado, sin bloqueos obligatorios.

### 06 · Gestión empleados

Último punto completado: Ciclo administrativo conciliado con bajas programadas y reservas; 47 unitarias, 8 HTTP con mocks, 26 PostgreSQL local, 12 QA reales y 6 navegador sintético aprobados.

Último commit: `f4b9e89b + pruebas a41f012c`. Referencia PR #144. Rama de trabajo arriba; no crear PR duplicado. Desarrollo/QA/preparación/restante: N/D.

Qué falta y siguiente acción exacta: Ejecutar navegador → API → GoTrue/Postgres QA, con reasignación, reactivación, cupos y dos empresas; probar concurrencia con conexiones independientes.

Bloqueos: E2E remoto y concurrencia real pendientes. La migración está solo en QA; producción y flag permanecen sin modificar.

Condición para 100%: ejecutar y archivar esa validación, completar requisitos aún no aceptados, aprobar permisos/migraciones/rollback y E2E críticos sobre el SHA final integrado, sin bloqueos obligatorios.

### 07 · Soporte avisos y BI

Último punto completado: Mesa de soporte, notas privadas, SLA e historial recuperados; 18 controles QA reales y 21 navegador sintético del ciclo2; colas/notificaciones pasan regresión PostgreSQL local.

Último commit: `c2ae2b3d`. Referencia PR #76. Rama de trabajo arriba; no crear PR duplicado. Desarrollo/QA/preparación/restante: N/D.

Qué falta y siguiente acción exacta: Completar conciliación de BI y avisos con las versiones recientes de main; verificar panel y actualización de datos con sesiones QA.

Bloqueos: Conciliación integral BI/avisos no concluida. No hubo envío real ni activación de proveedores.

Condición para 100%: ejecutar y archivar esa validación, completar requisitos aún no aceptados, aprobar permisos/migraciones/rollback y E2E críticos sobre el SHA final integrado, sin bloqueos obligatorios.

### 08 · Pagos USD

Último punto completado: MXN/USD existentes conservados; pruebas locales de Checkout/webhooks y regresión financiera aprobadas, sin operar Stripe Live.

Último commit: `5d32b5ff (main; sin Stripe Live)`. Referencia PR #214. Rama de trabajo arriba; no crear PR duplicado. Desarrollo/QA/preparación/restante: N/D.

Qué falta y siguiente acción exacta: Conectar exclusivamente Stripe Test y verificar Price IDs, checkout, eventos firmados, cancelación/devolución, impuestos y CFDI sandbox.

Bloqueos: Solo está conectada la cuenta Live; Test no disponible. Aceptación fiscal/CFDI y conciliación externa pendientes.

Condición para 100%: ejecutar y archivar esa validación, completar requisitos aún no aceptados, aprobar permisos/migraciones/rollback y E2E críticos sobre el SHA final integrado, sin bloqueos obligatorios.

### 09 · SkillProof y Career GPS

Último punto completado: SkillProof corregido: no cuenta trabajo guiado ni observaciones futuras como evidencia independiente; 13 controles de dominio aprobados. Motor GPS existente conservado.

Último commit: `19721080`. Referencia PR #202. Rama de trabajo arriba; no crear PR duplicado. Desarrollo/QA/preparación/restante: N/D.

Qué falta y siguiente acción exacta: Implementar/verificar revocación persistente de evidencias, revisión humana y auditoría sin duplicar historial actual; integrar GPS y comprobar aislamiento por HTTP.

Bloqueos: Revocación persistente e integración completa aún sin cerrar. No se presentan certificados simulados ni decisiones laborales automáticas.

Condición para 100%: ejecutar y archivar esa validación, completar requisitos aún no aceptados, aprobar permisos/migraciones/rollback y E2E críticos sobre el SHA final integrado, sin bloqueos obligatorios.

### 10 · Importación masiva

Último punto completado: Columnas duplicadas rechazadas; staging, roles, aislamiento, transacción, cupos y reintentos pasan PostgreSQL local con flujo actual de main.

Último commit: `4a004451 + pruebas a41f012c`. Referencia PR #202. Rama de trabajo arriba; no crear PR duplicado. Desarrollo/QA/preparación/restante: N/D.

Qué falta y siguiente acción exacta: Ejecutar carga CSV/XLSX por navegador y API reales en QA con duplicados/fórmulas, dos empresas, errores, replay y auditoría.

Bloqueos: E2E remoto de archivos y concurrencia de importación pendientes. No se envió ninguna invitación real.

Condición para 100%: ejecutar y archivar esa validación, completar requisitos aún no aceptados, aprobar permisos/migraciones/rollback y E2E críticos sobre el SHA final integrado, sin bloqueos obligatorios.

## Zona de abordaje y recuperación

Zona #76 continúa DRAFT, HEAD `c88bb9eae10de97f305686fafb8069895510ca9a`; revalidado contra GitHub. Main conserva 400 commits exclusivos y Zona 494 respecto al análisis previo. No integrar todo el árbol antiguo. La rama validada contiene los incrementos conciliados; **todavía no están incorporados a #76**. No hubo merge ni PR duplicado. Antes de preparar el paquete único, revisar las diferencias específicas de #142 y BI, integrar únicamente incrementos faltantes y revalidar la combinación.

Intervención del propietario necesaria para los bloques externos: acceso exclusivamente QA para sesiones GoTrue; conexión Stripe Test y aceptación fiscal/CFDI sandbox; certificado comercial Android compatible y dispositivo físico; configuración de proveedores push cuando corresponda. No pedir ni publicar secretos en texto. El código de revocación de evidencias y la conciliación pendiente son trabajo técnico, no bloqueos atribuibles al propietario.

Al recibir «Continúa Garciloga»: leer este archivo, evidence-latest.json y requirements-latest.json; ejecutar git status y fetch, comprobar main y Zona; preservar cualquier cambio ajeno. Siguiente lote técnico: conciliar #142 con el centro actual y cerrar su escritura/revocación por HTTP QA; después revocación persistente de evidencias y conciliación BI/avisos. No repetir Android ni pruebas con evidencia aún aplicable sin cambios de código o nuevas dudas. Reanudar los E2E remotos cuando exista acceso QA adecuado.

No hay tarea futura autónoma configurada. Los servidores temporales se detienen al finalizar sus pruebas; no se promete trabajo después del cierre del turno.

## Registros existentes actualizados

[Dashboard Notion](https://www.notion.so/3fb52732bf94812faf1fd04637322e64) y [Roadmap Notion](https://www.notion.so/3fe52732bf9481468352cd21ba63410e) actualizados y releídos para verificar el corte de ciclos 2–5, SHA ca171613 y 1228 pruebas Node. Se conservaron el historial y las barras previas; no se dibujó avance integral sin evidencia.
