# Desempeño 360° — E2E autenticada y liberación controlada

## Estado al 4 de noviembre de 2026

- El módulo se integró en `main` mediante PR #537. Seis migraciones aplicadas en QA y producción. La bandera productiva `GARCILOGA_PERFORMANCE_REVIEWS` permanece desactivada y el catálogo comercial `performance_reviews` está inactivo.
- Navegador de QA sin sesión: **20/20 rutas** aprobadas en desktop/móvil y modos claro/oscuro. Confirma protección del acceso, **NO** certifica evaluaciones auténticas.
- Se intentó provisionar cuentas sintéticas directamente desde esta sesión, pero el control de seguridad de la conexión lo bloqueó. No se omitió el control ni se usaron cuentas de clientes.
- Se crea la suite protegida `tests/e2e/performance-qa.spec.mjs`. Requiere identidades sintéticas de Supabase QA con permiso explícito. Su ejecución queda **BLOCKED** hasta que existan los datos y secretos, sin declarar certificación comercial.

## Ejecución

Workflow de GitHub Actions: `.github/workflows/performance-qa-auth-e2e.yml`, solo `workflow_dispatch` en `main`, entorno protegido `garciloga-qa`. No se ejecuta código de PR sin revisar con secretos. Requiere Node 22, Chromium y un target Vercel QA que apunte **exclusivamente** a Supabase QA con la función habilitada.

Las siguientes variables del entorno `garciloga-qa` son obligatorias:

- `GARCILOGA_PERF_QA_URL`
- `GARCILOGA_PERF_QA_ORG`
- `GARCILOGA_PERF_QA_FOREIGN_ORG`
- `GARCILOGA_PERF_QA_EMPLOYEE_ID`
- `GARCILOGA_PERF_QA_EMPLOYEE_NAME`
- `GARCILOGA_PERF_QA_ORG_NAME`
- `GARCILOGA_PERF_QA_DISPOSABLE`

Los secretos son `GARCILOGA_PERF_QA_BYPASS` y, para cada rol `OWNER`, `ADMIN`, `MANAGER`, `EMPLOYEE`, `PEER_A`, `PEER_B`, `OUTSIDER`, sus dos valores `GARCILOGA_PERF_QA_<ROL>_EMAIL` y `GARCILOGA_PERF_QA_<ROL>_PASSWORD`.

**Restricciones:** los correos deben terminar en `@example.invalid`, deben ser identidades QA sintéticas verificadas; `GARCILOGA_PERF_QA_DISPOSABLE=YES`; organizaciones distintas para la persona y el intruso, con `performance_reviews` habilitado solo en QA; seats explícitos; puesto con perfil de competencias publicado; dos pares del mismo equipo; líder con `reports_to` correcto. No usar credenciales de colaboradores, producción, tickets de clientes, datos de empleo reales ni pruebas simuladas con mocks.

El bypass SSO se inyecta únicamente para solicitudes al host Vercel QA. No se imprime, no se incluye en reportes y debe revocarse después del ciclo de pruebas. Para auditoría se conserva el resultado JSON (sin sesión ni cookies), no traces, HAR, videos ni capturas de datos privados.

## Criterios antes de habilitar comercialmente

1. Flujo autenticado real en desktop: owner abre ciclo, admin lo consulta, empleado y líder envían, dos pares evalúan, usuario de otra empresa es rechazado, Skills Gap entrega resultado 360° anónimo y el plan OKR se guarda.
2. Vista móvil de colaborador en modo claro y oscuro sin desbordamiento ni errores.
3. Ejecución GitHub Actions **PASS** en SHA exacto de la versión de QA; evidencias archivadas y RLS contrastado con roles efectivos.
4. Revisión humana del contrato de módulo, precios y seats; catálogo comercial sigue inactivo hasta autorización explícita de alta de planes/precios.
5. Solo entonces activar `GARCILOGA_PERFORMANCE_REVIEWS=1` en producción con licencias de empresa permitidas; desplegar de nuevo; repetir smoke y monitorizar errores.

**Ningún skip por credenciales ausentes equivale a un PASS.** La suite falla inmediatamente si falta configuración, el destino no es QA o las identidades no son sintéticas.

**Destino obligatorio:** `qa.garciloga.com` o el alias de la rama `codezero-git-feat-performance-reviews-career-…vercel.app`. Se rechazan las URLs únicas de despliegues productivos. La empresa y el empleado deben incluir `QA`, `E2E` o `TEST` en el nombre antes de permitir escrituras.
