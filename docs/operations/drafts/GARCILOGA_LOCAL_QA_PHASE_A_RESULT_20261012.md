# Garciloga · Windows local QA Fase A · evidencia del 12/oct/2026

**Entorno:** Lenovo Windows, PowerShell, checkout `garciloga-qa-local` en rama `draft/garciloga-local-qa-windows-20261012`. Supabase CLI en Docker Desktop configurado para publicar puertos solamente en loopback. **Fuente de evidencia:** captura de pantalla compartida por la persona propietaria; no se almacenan imágenes, tokens ni datos de usuarios en el repositorio.

## Resultados observados (prueba ejecutada realmente en Lenovo)

Comando `node --test tests/garciloga-local-phase-a.test.mjs`: **5 PASS, 0 FAIL, 0 skipped** (estas son pruebas unitarias de los controles).

Comando `node scripts/garciloga-local-phase-a.mjs --run`, salida sanitizada:

| Campo | Valor |
|---|---|
| `kind` | `GARCILOGA_LOCAL_PHASE_A_TRANSPORT_ONLY` |
| `local_port_bindings_safe` | `true` |
| `inspected_containers` | `12` |
| `published_bindings` | `14` |
| `AUTH_HEALTH` | `status=200, pass=true` |
| `MAIL_LOCAL` | `status=200, pass=true` |
| `STUDIO_LOCAL` | `status=200, pass=true` |
| `phase_a_transport_pass` | `true` |

**Dictamen: FASE A — APROBADO SOLAMENTE PARA TRANSPORTE LOCAL.** No es aprobación de autenticación funcional, de correo externo, seguridad de datos o producción.

## Bloqueos restantes (explícitos en el mismo JSON)

- `LOCAL_MVP_SCHEMA_MISSING_15_CHECKS`: diagnóstico previo de Supabase **local** mostró 14 objetos de datos y un trigger ausentes. No probar aún registro completo, perfiles, exámenes, organizaciones ni tickets.
- `VECTOR_HEALTH_UNVERIFIED`: la estabilidad del contenedor Vector sigue sin certificarse; su función de logging no se confunde con salud de Auth.
- `account_flows_certified=false`, `e2e_certified=false`, `production_approved=false` permanecen explícitos.

## Próxima secuencia controlada

1. Inspección sin escrituras de las fuentes históricas de `profiles`, `usage_monthly`, trigger, permisos por columna y rutas de onboarding actuales. **No reutilizar a ciegas** `001_initial.sql` como baseline.
2. Preparar propuesta de baseline local reproducible y descartable con RLS y migraciones auditadas; establecer rollback antes de dar permiso de aplicación.
3. Solo después, crear usuarios **completamente sintéticos** y probar ACC-01..05, ACA-01..02 y SUP-01 con evidencia completa y autorización separada para cambios estrictamente locales.

No hay evidencia de cambios en Supabase alojado, Vercel, Stripe, cuentas de clientes ni main. PR #68 permanece borrador; **piloto 0/8 E2E, comercial 0/17 E2E**.
