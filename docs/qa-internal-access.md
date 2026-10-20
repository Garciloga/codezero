# F6 · Verificación real de accesos internos (solo QA)

**Rama:** `draft/f6-experience-operations-20261019`. **No usar producción, Stripe Live ni Supabase productivo.** El runner es de solo lectura y rechaza solicitudes HTTP diferentes de GET/HEAD, dominios diferentes al origen QA, credenciales en la URL y destinos fuera de un host `.vercel.app` confirmado. Ningún formulario POST será enviado.

## Requisitos verificables

1. Confirmar que el despliegue Vercel **Preview** utilizado corresponde al **SHA exacto** que se pretende certificar (comprobar `get_deployment`); no reutilizar resultados de una SHA anterior.
2. Preparar **cuatro sesiones reales de prueba separadas**, con permisos aplicados realmente en **Supabase QA**, no solo en cookies ficticias: **owner** (propietario de plataforma), **finance** (finanzas, no owner), **staff** (colaborador interno sin permisos de propietario), **outsider** (usuario sin pertenencia al equipo interno). La sesión del outsider debe ser ajena a la plantilla interna.
3. Guardar las sesiones como archivos Playwright `storageState` en un **directorio temporal externo al repositorio**; nunca subir JSON, cookies, tokens o capturas de sesiones a GitHub, Notion ni registros. Usar rutas absolutas. El runner no crea sesiones ni permite contraseñas en CLI.
4. Instalar dependencias y Chromium dentro del checkout verificado de QA: `npm ci --prefix sandbox-runtime --ignore-scripts`, `npm run test:visual:browser:setup`. Ejecutar el preflight `node --test tests/internal-browser-contract.test.mjs`.
5. Configurar solamente en el entorno privado del ejecutor: `GARCILOGA_INTERNAL_QA_URL=https://<preview-host>.vercel.app/`, `GARCILOGA_INTERNAL_QA_HOST=<preview-host>.vercel.app`, `GARCILOGA_INTERNAL_OWNER_STATE`, `GARCILOGA_INTERNAL_FINANCE_STATE`, `GARCILOGA_INTERNAL_STAFF_STATE`, `GARCILOGA_INTERNAL_OUTSIDER_STATE`. Si hay Vercel Authentication, usar temporalmente `VERCEL_OIDC_TOKEN` únicamente en el runner autorizado (no publicar el valor).
6. Ejecutar: `node scripts/internal-browser-qa.mjs`, registrar exit code y resultados PASS/FAIL, host y SHA **sin datos de usuarios ni credenciales**. Si falta cualquier sesión o autorización SSO, reportar **BLOCKED**: no equivale a FAIL del producto ni a PASS E2E.

## Cobertura del runner

- El owner puede abrir `/internal/team` y encontrar formularios controlados; si faltan tablas/perfiles o el feature flag está deshabilitado, prueba falla con diagnóstico.
- Finance y staff no pueden usar los formularios de propietario de `/internal/team`. Finance ve `/internal/finance`; staff no puede navegar a la pantalla owner desde el centro.
- Outsider es redirigido fuera de `/internal`. No debe disponer de privilegios internos.
- Para owner: 320, 360, 390 y 412 px sin overflow documental, etiquetas accesibles en formularios y axe WCAG 2/2.1 A/AA sin violaciones. Se cuentan excepciones del navegador.
- No se ejercitan mutaciones `invite`, `revoke`, permisos ni facturación en este runner.

## Pendiente por separado

La matriz cross-tenant (organización A vs B), invitación/revocación real con rollback, navegación Android física, pruebas de Stripe QA, accesibilidad manual y certificación integral de Supabase QA requieren datos/entornos autorizados y sus propias pruebas. Los resultados de esta matriz **no sustituyen** esas validaciones. Separar `IMPLEMENTED`, `UNIT PASS`, `BUILD PASS`, `E2E PASS` y `BLOCKED` en cada corte.

## Conciliación PR #141 + PR #142

Los PR comparten base `deploy/garciloga-visual-preview-20261016` y **no modifican los mismos paths**, tras comparar sus diffs en 19/oct/2026. Esto es únicamente ausencia de **conflicto por archivo**; no demuestra ausencia de conflictos de comportamiento, integración o compilación de ambos cambios juntos. Mantener independientes hasta un candidato de QA integrado en rama nueva, con suite completa, regresión de catálogo y multirol, sin tocar PR #76.
