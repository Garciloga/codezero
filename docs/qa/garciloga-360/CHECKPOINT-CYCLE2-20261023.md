# Checkpoint de recuperación · ciclo 2 · 23 octubre 2026
## Trazabilidad
- Código guardado y confirmado en GitHub: `c2ae2b3dd7de9a15bebc49d2ef32f10c1164808a`.
- Rama: `work/garciloga-360-validation-20261023`; autodeploy OFF.
- Se conserva el checkpoint anterior `285204f2` y su matriz de 148 requisitos, peso total 341. No se sustituyen sus evidencias históricas.
- Este corte se guarda mediante el conector porque hubo reinicios y desconexión del ejecutor. Al recuperar el workspace, comprobar HEAD/estado y hacer fetch; no sobrescribir cambios locales.
## Desarrollo real de este ciclo
Se conciliaron desde Zona #76 veinte archivos antes ausentes, preservando los módulos recientes de main. La mesa de soporte ahora tiene bandeja paginada de 25 tickets con orden estable y filtros, detalle, asignación, prioridad, respuesta, notas privadas, resolución/cierre/reapertura, historial, objetivos internos de SLA y exportación CSV sin mensajes ni datos personales. Se recuperaron 129 traducciones previas, sin reemplazar catálogos enteros.
Se añadieron rechazo de formularios ambiguos/archivos en acciones escalares, fallo seguro del detalle cuando cualquier consulta falla, revocación de capacidad para perfiles eliminados, idempotencia y reversión no destructiva con conservación de historial. Las funciones siguen dormidas fuera del sandbox y sus flags están OFF por defecto. No equivale a activación productiva.
## Pruebas verificadas en c2ae2b3d
- npm test: **1,172 PASS, 0 FAIL, 0 SKIP**.
- TypeScript y Next build: PASS.
- Soporte: **21/21 Chromium** en escritorio, Android emulado y tablet; Auth/PostgREST sintéticos. Paginación, filtros, detalle, estados terminales, privacidad de presentación, denegación de roles/origen y CSV. No acredita GoTrue remoto.
- Acciones HTTP: **6/6** con dependencias simuladas.
- PostgreSQL local: **16/16** controles, incluidas idempotencia y rollback/reaplicación.
- PostgreSQL QA real: **18/18 ok=true** en garciloga-qa. El script `supabase/qa/support_operations.rollback-check.sql` termina con QA_SUPPORT_RESULT para revertir todo; después se confirmaron **0 usuarios y 0 notas sintéticas**.
- Migración aplicada únicamente a QA: versión **20261024005627**, `support_operator_lifecycle_integrated_20261023`. Archivos forward y rollback en `supabase/qa/migrations/` y `supabase/qa/rollback/`.
- La regresión 180/180 y el SQL 35/35 del ciclo anterior mantienen su SHA anterior; no se suman como nuevas pruebas de c2ae2b3d.
## Android 1.2.0 · compilación real
Se instalaron SDK 36, build-tools 35/36, Gradle 8.13 y JDK 17 en /workspace/garciloga-native-tools. Los archivos de herramientas se comprobaron contra sus checksums. El primer intento falló porque el Java 21 instalado era JRE sin compilador; quedó resuelto con JDK 17.
**assembleDebug + assembleRelease + lintDebug: BUILD SUCCESSFUL**, 95 tareas ejecutadas; lint **16 advertencias, 0 errores**.
- Debug: 2,569,108 bytes; SHA-256 `8aa421b52f56c4b982d8c4b2b8dc0345ac7e55fc7b2d19295aa19822b1f44b60`; CRC correcto; apksigner exit 0; metadatos aapt verificados. Firma Android Debug, **solo QA**.
- Release sin firmar: 1,988,778 bytes; SHA-256 `89c43ee1c2062468bdeaced83694847e640675a0651e0da501e800ad3cbe1de5`; CRC y metadatos correctos. apksigner exit 1 es esperado porque **no tiene firma comercial**. No es un instalador distribuible.
- Versión 1.2.0, versionCode 9. No hubo cambio nativo en este ciclo; el APK carga la web configurada existente, no publica el nuevo código web.
- Artefactos locales: /workspace/garciloga-evidence/android-1.2.0/; ver verification.json. No se subieron ni publicaron APK en GitHub ni en la web.
- Pendientes: firma release autorizada, comparación con certificado de instalación previa, instalación física y regresión en dispositivo. No afirmar actualización compatible sin comprobar firma anterior.
## Las diez implementaciones
| # | Implementación | Desarrollo | QA | Preparación | Restante | Estado |
|---|---|---|---|---|---|---|
|01|Recorrido guiado|N/D|N/D|N/D|N/D|Código existente; flujo autenticado completo pendiente|
|02|Buscador|N/D|N/D|N/D|N/D|Lote anterior probado; lectura de pantalla/aceptación visual pendientes|
|03|APK|N/D|N/D|N/D|N/D|Debug y release sin firmar compilados; falta firma y físico|
|04|Centro móvil|N/D|N/D|N/D|N/D|Proveedores y dispositivos pendientes|
|05|Operaciones|N/D|N/D|N/D|N/D|Conciliación #142 y E2E integral pendientes|
|06|Empleados|N/D|N/D|N/D|N/D|Conciliación #144, concurrencia y reactivación pendientes|
|07|Soporte/avisos/BI|N/D|N/D|N/D|N/D|Mesa/SLA recuperados y QA backend aprobada; avisos/BI e integración aún pendientes|
|08|USD|N/D|N/D|N/D|N/D|Solo Stripe Live conectado; Test y fiscalidad pendientes|
|09|SkillProof/GPS|N/D|N/D|N/D|N/D|Revisión de persistencia/revocación y E2E pendiente|
|10|Importación|N/D|N/D|N/D|N/D|Control de columnas probado; E2E real pendiente|
General completado/restante: **N/D**, no 0%. No se ha cerrado aceptación por requisito; no inferir porcentajes de cantidad de tests. **Ninguna de las diez implementaciones completas se certifica lista para desplegar** en este corte.
## Continuidad exacta
1. Recuperar ejecutor y leer este corte junto con /workspace/GARCILOGA-CHECKPOINT.json. Comprobar repo y fetch; este checkpoint remoto puede dejar la rama local un commit detrás.
2. Archivar resultados y binarios locales y verificar que el proceso native terminó. No repetir la compilación ya aprobada salvo cambios de fuente/entorno que lo justifiquen.
3. Conciliar los incrementos de #144 con main, en especial ciclo de vida e historial, sin reemplazar las bajas programadas y reservas de asientos nuevas. Revisar #142 por diferencias reales; no copiar ramas completas.
4. Completar recorrido guiado con pruebas de navegador, preferencias por usuario e idiomas. Reutilizar el motor existente.
5. Mantener pendientes las sesiones GoTrue QA reales, firma/físico Android, FCM/APNs y Stripe Test; no tocar Live ni producción.
No se modificaron producción, Stripe Live, secretos reales, envíos reales ni Zona #76. No se creó PR duplicado. No existe una tarea autónoma futura configurada; no asumir que procesos sobreviven una desconexión.
