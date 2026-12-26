# Garciloga Prisma · Laboratorio corporativo · Activación técnica QA

Corte: 2026-10-28. Rama de trabajo: `planning/zona-de-abordaje-20261026` (#267, DRAFT).
**Estado:** base de datos QA instalada; configuración Vercel Preview preparada, pero **sin despliegue ni acceso funcional web** hasta sustituir una credencial QA y completar validación de escrituras.

## Qué sí se ejecutó

- Proyecto: `garciloga-qa` (`lfbviwinvgcydgcpfezp`). **Producción no se tocó.**
- Migración canónica `supabase/migrations/20261027220000_detroid_laboratory_rls.sql`, Git blob `7eff4c35090e84bdbf2c0ff1dd157a62989b4c30`.
- Preflight: claves compuestas existentes de organización, membresías y equipos compatibles.
- Dry run SQL dentro de `BEGIN; ... ROLLBACK;`: éxito y confirmación de que no quedaron tablas instaladas antes de la migración real.
- Migración aplicada en QA vía Supabase: `garciloga_prisma_laboratory_qa_20261028`, versión registrada `20261028115237`.
- Readback confirma `codezero_private.laboratory_grants`, `public.detroid_team_assignments`, `public.detroid_evaluation_journals`, `public.detroid_editorial_scenarios`, `public.detroid_company_library`, `public.detroid_laboratory_access_snapshot(uuid,uuid)`.
- El snapshot de autorización es `SECURITY INVOKER`: solo `service_role` tiene `EXECUTE`; `anon` y `authenticated` no.
- Test `anon`: cero asignaciones visibles y ejecución directa de snapshot denegada (error 42501).
- Prueba con identidad QA `authenticated` y JWT simulado con `set_config`: owner/admin de una organización obtiene `read=true` para su empresa y `read=false` para otra ajena. No se mostraron IDs ni registros reales.
- Supabase security advisors tras el cambio: detectan avisos `authenticated_security_definer_function_executable` (10 funciones en total) y RLS sin políticas en algunos objetos privados/intencionalmente no expuestos. Revisar especialmente los RPC de escritura; no confundir tests acotados con certificación multiempresa integral.
- Estado del laboratorio en QA al corte: cuatro organizaciones, seis membresías activas, ningún equipo, ninguna asignación, ningún grant explícito. No se alteraron filas de usuarios/equipos.

## Preview aislada (preparada, no desplegada)

En Vercel proyecto `codezero`, equipo `codezerov1`, se crearon nueve variables **solo** para Preview de la rama `planning/zona-de-abordaje-20261026`:

- `NEXT_PUBLIC_SUPABASE_URL`: host exacto de QA.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: clave pública activa de QA.
- `CODEZERO_ENVIRONMENT=sandbox`, `CODEZERO_SANDBOX_PROJECT_REF=lfbviwinvgcydgcpfezp`, `CODEZERO_WORKSPACE_SANDBOX=1`.
- `CODEZERO_DETROID=1`, `CODEZERO_DETROID_LABORATORY=1`.
- `CODEZERO_DETROID_LABORATORY_WRITE=0` (escrituras cerradas).
- `SUPABASE_SECRET_KEY` está **deliberadamente en valor marcador inválido**, para impedir heredar una credencial de producción. Hay que sustituirlo **directamente en Vercel**, nunca enviarlo por chat o guardarlo en repositorio.

La variable sensible de QA usada por otras ramas no puede copiarse mediante esta conexión: Vercel no revela su valor. No crear Preview operativa ni habilitar escrituras hasta completar la credencial.

## Para habilitar

1. Sustituir en Vercel Preview de esta rama el marcador `SUPABASE_SECRET_KEY` por la clave secreta **del proyecto QA** (`lfbviwinvgcydgcpfezp`).
2. Desplegar el SHA elegido de #267 exclusivamente a Preview; comprobar `VERCEL_ENV=preview`, URL y guardas de sandbox.
3. Probar lectura autenticada `/detroid/laboratorio?organization_id=<uuid>&month=2026-10` para usuarios autorizados y denegación para ajenos.
4. Revisar advertencias de `SECURITY DEFINER`, probar con JWT/RLS sesiones independientes y revocación, equipos y asignaciones reales de prueba. Solo entonces poner `CODEZERO_DETROID_LABORATORY_WRITE=1` en Preview, redesplegar y probar `/detroid/gestion` (CAS, auditoría e idempotencia).
5. Confirmar que no se activan capítulos 2–24 ni certificaciones automáticas.

## Rollback

- Inmediato (sin borrar datos): `CODEZERO_DETROID_LABORATORY=0`, `CODEZERO_DETROID_LABORATORY_WRITE=0` en Preview; redesplegar. Mantener guardas de sandbox.
- La migración QA fue aditiva y **no** tiene rollback destructivo automático. Antes de revertir tablas/funciones, revisar dependencias y respaldar QA.
- No modificar `main`, Production, Supabase producción ni Stripe Live por esta activación.

Fuente de código: PR #267 y PR #280. Las validaciones descritas son observaciones de QA, no aprobación de producción.
