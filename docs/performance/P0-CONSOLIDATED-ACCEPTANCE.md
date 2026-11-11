> Actualización de validación y métricas: [P0-VALIDATION-20261111.md](P0-VALIDATION-20261111.md). Los resultados siguientes conservan la evidencia histórica de la consolidación.

# P0 · Entrega consolidada para revisión · PR #677

2026-11-11. Este informe sustituye como estado actual a los seis informes históricos de bloques. No se añadió un módulo ni se abrió otro PR.

## Resultado concreto

Los cambios de #679, #681, #682, #683 y #684 están integrados en la rama del **[#677](https://github.com/Garciloga/codezero/pull/677)**, junto con main `fe45a310f`. La integración local no tuvo conflictos textuales. Se conservan los commits originales y sus ramas; los borradores secundarios quedan como referencias históricas cerradas al publicar esta entrega. No se fusiona en main ni se despliega producción.

La entrega incluye paginación/consultas de Harkat, actividad correcta por cuenta y reintento efectivo, protección de acciones de Clock In/Time Off y colas offline separadas por usuario/empresa. El diff contra main conserva las mejoras de navegación/notificaciones de #678/#680. No activa campañas, automatizaciones comerciales, cobros, planes ni nómina.

## Verificación conjunta

| Puerta | Resultado | Alcance real |
| --- | --- | --- |
| Consolidación | PASS | Seis bloques en una rama actualizada con main; commits originales conservados |
| Prebuild completo | PASS | 2.082 ejecuciones de prueba en los grupos del prebuild; incluye casos repetidos entre grupos, no 2.082 casos únicos |
| Compilación/tipos/generación Next | PASS | Build completo tras prebuild, configuración local sintética; no credenciales productivas |
| Regresiones focalizadas | PASS | 24 archivos: 95 aprobadas, cero fallidas, cuatro omisiones opcionales (tres benchmarks y navegador ejecutado aparte) |
| Chromium con componentes de Workforce | PASS | Escritorio/Pixel 7 emulado × claro/oscuro: un clic, identidad A/B y empresas, lotes 50+1, error/acuse parcial, legado preservado y reintento |
| Harkat HTML + SQL real local | PASS | Cuatro combinaciones escritorio/móvil y claro/oscuro; paginación, contrato/Talent, cuenta archivada y recuperación con un clic |
| Next real + sesiones sintéticas | PASS | 37 aprobadas, cero fallidas, una omitida en Android porque prueba un control exclusivo de escritorio; login, sesión, autorización, logout y navegación de un toque |
| Base `garciloga-qa` | PASS de esquema/lectura | Cuatro migraciones aplicadas, RPC verificadas bajo service_role, grants comprobados; cero cuentas CRM y seis organizaciones existentes |
| Actions remoto | BLOQUEADO | GitHub no inicia el job por estado de pagos o límite de gasto; no es un fallo de TypeScript ejecutado |
| QA remota completa/Web Vitals | PENDIENTE | Aplicación QA apuntada a esa base, sesiones de prueba verificadas, actores multiempresa y condiciones INP/LCP |

Los resultados estructurados y los comandos están en [p0-consolidated-verification.json](p0-consolidated-verification.json). La prueba de navegación con Next real usa el servidor de fixtures ya existente, `CODEZERO_UI_REUSE_BUILD=1` y `playwright.review.config.mjs`: reutiliza el build local, sin otro build ni llamadas a un proyecto real. No equivale a QA remota, Android físico o aceptación integral de Harkat/Workforce.

## Fallos encontrados y resueltos al consolidar

1. Checkout limpio: faltaban las secciones de traducción generadas. Se ejecutó el generador existente `node scripts/localization-sections.mjs` antes de compilar; no se cambió el diseño ni el diccionario de traducciones. Los artefactos descargados por prebuild permanecen locales, sin publicar APK.
2. El prebuild completo detectó una regresión obsoleta en `tests/jornada-pulse-visual.test.mjs`: exigía `aria-busy={busy}` en ambos motores. El motor pagado ahora también anuncia sincronización offline (`busy||syncing`). Se verifica el contrato de cada motor explícitamente; la prueba de navegador ya comprueba su operación. Después pasó el prebuild entero.
3. Los cuatro archivos de migración se alinearon con los identificadores reales asignados por Supabase en QA. Solo cambian los nombres y las referencias de las pruebas; **el SQL conserva exactamente sus SHA-256**. Se repitieron las pruebas SQL/render que leen esos archivos.

No se modificó código funcional adicional durante esta consolidación. Los cambios funcionales siguen siendo los bloques ya entregados; esta pasada los integra y comprueba juntos.

## Migraciones realmente aplicadas en QA

Proyecto confirmado: `garciloga-qa`, `lfbviwinvgcydgcpfezp`. Producción: `codezero`, `kwfzhpapvpdatdfwhouf`, solo consultada para confirmar que ninguna de estas migraciones figura aplicada. No se escribieron datos de cuentas/organizaciones en QA ni se alteraron políticas existentes.

| Archivo histórico | Archivo vigente y versión de QA |
| --- | --- |
| 20261110225126_harkat_account_page.sql | 20261111101237_harkat_account_page.sql |
| 20261111025405_harkat_workspace_overview.sql | 20261111101245_harkat_workspace_overview.sql |
| 20261111033436_harkat_company_deals.sql | 20261111101252_harkat_company_deals.sql |
| 20261111034928_harkat_company_page.sql | 20261111101301_harkat_company_page.sql |

Verificación remota bajo `service_role`: lista de cuentas total 0/filas 0; resumen tareas 0; pipeline tarjetas 0; empresas total 6/filas 6; oportunidades vinculadas 0. Las cuatro funciones son SECURITY INVOKER; `anon` y `authenticated` no tienen EXECUTE y `service_role` sí. Esto prueba instalación/lectura/permisos, no el flujo autenticado completo con cartera real.

La revisión automática rechazó una actualización directa del historial interno de migraciones por riesgo de corrupción. La actualización no se ejecutó. Se eligió la alternativa segura: conservar el historial remoto y renombrar los archivos locales conforme a él; no se intentó reescribirlo por otra vía.

Advisors de seguridad de QA sin aumento antes/después: 274 avisos INFO [RLS sin políticas](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy); un WARN [search_path mutable](https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable); 35 WARN [funciones definer ejecutables](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable); un WARN de [protección de contraseñas filtradas](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). Son hallazgos preexistentes, no una certificación global de seguridad ni cambios ajenos incluidos en esta entrega.

## Causa comprobada de Actions

Anotación de GitHub para run [42958902450](https://github.com/Garciloga/codezero/actions/runs/42958902450), job `130320486078`:

> The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings

La anotación se obtuvo por la API de check-runs, ya que el conector devuelve los jobs sin pasos y sus logs 404. Se conserva en la evidencia estructurada. No se tocaron facturación/límites, no se contrataron servicios y no se relanzaron jobs. Los checks se ejecutaron localmente; no se desactivó ninguna puerta CI para ocultar el bloqueo.

## Qué falta para aceptar el producto

La consolidación de código es **6/6 bloques (100%)**. Esa cifra no significa que Fase 1 ni el programa estén terminados. Se retira el 87,5% por bloque como indicador de avance visible del producto: era una cuenta de comprobaciones locales, no de funciones aceptadas en uso real.

Faltan dos puertas de aceptación del producto: (1) aplicación QA con sesiones reales de prueba, flujo multirol/multiempresa y Pocket obligatorio; (2) medición inicial/final de TTFB/LCP/INP/CLS y navegación bajo condiciones definidas. Los datos sintéticos históricos no acreditan INP ≤ 200 ms ni LCP ≤ 2,5 s. Tampoco se acepta el riesgo de clientes offline antiguos solo por estas pruebas.

La base QA ya está preparada. El siguiente trabajo es validar esa aplicación QA y sus sesiones, sin ampliar módulos. La aprobación expresa para fusionar en main/desplegar producción sigue siendo necesaria; este informe no la presume.

## Reversión

Antes de integrar en main: el #677 sigue como borrador y las ramas secundarias permanecen recuperables. Cerrar/reabrir sus PR no borra código.

QA: no hace falta retirar las RPC para volver al código anterior; son adiciones privadas de lectura. Si se decide retirarlas, revertir primero cualquier aplicación QA que las consuma y luego eliminar las cuatro funciones, el helper `crm_search_fold` si no tiene consumidores y sus índices añadidos. Conservar el historial de migraciones y registrar una migración de reversión nueva; no editar registros históricos. Los cambios no requieren restaurar datos, políticas, contratos ni saldos.

Producción: no hay cambios aplicados que revertir en esta sesión.
