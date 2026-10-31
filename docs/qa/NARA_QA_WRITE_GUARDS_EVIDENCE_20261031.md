# Nara QA — Denegación de escrituras y limpieza (31 de octubre de 2026)

## Ejecución real, aislada

- **Supabase QA:** `lfbviwinvgcydgcpfezp`; producción no utilizada.
- **Preview:** `dpl_A6abtNC7dR1SfBwU6M8xbHesgSVC`, commit exacto **`53bfbf9651acd703f2606a954ac58ec376b78eef`**.
- Rama: `feat/nara-qa-master-modular-certification-20261031`, PR #385 **DRAFT**.
- Browser E2E: **SKIPPED** (no accesos Playwright autenticados ni autorización temporal de fixtures desde fuera de la Preview).
- Compilación QA: `prebuild` y pruebas reales de Supabase Auth/RLS y soporte han reportado **PASS**. El estado final de la Preview se valida por separado.

### Resultados observados

```text
NARA_QA_NEGATIVE_RLS PASS · role_escalation=DENIED · cross_company_write=DENIED · profile_read=DENIED
NARA_QA_PROFILE_WRITE_GUARD PASS · owner_escalation=DENIED · paid_plan_change=DENIED · foreign_profile_write=DENIED
NARA_QA_SUPPORT_SMOKE PASS · TICKET_CREATED_READ_ISOLATED_AND_MESSAGE_PERSISTED · cleanup=PASS
NARA_QA_AUTH_SMOKE PASS · FOUR_REAL_AUTH_USERS_TWO_ORGS_RLS_AND_LOGOUT · cleanup=PASS
```

Comprobaciones efectivas: cuatro usuarios y dos empresas temporales, autenticación real, RLS de empresas y perfiles, denegación de cambio de rol/plan, intentos de modificación de tickets ajenos y de inserción de mensajes falsos. Cada prueba crítica de escritura denegada verifica con el cliente administrativo de QA que el dato persistido no fue modificado.

**Pruebas de contrato offline:** `node --test tests/qa-master-support-journey.test.mjs` ejecutó **6 PASS / 0 FAIL** en Sandbox aislado sin red. `node --check scripts/qa-master-auth-smoke.mjs` también pasó; Sandbox detenido.

### Independiente: cero residuos

Consulta agregada después de las pruebas en Supabase QA: **0** usuarios de autenticación, **0** perfiles, **0** organizaciones, **0** membresías, **0** tickets con asunto Nara QA y **0** mensajes temporales con el marcador de la suite. Esto es una verificación por los marcadores de prueba, no una certificación global de borrado de datos de la plataforma.

### Pendientes y límites

- **BLOCKED — Playwright autenticado:** falta ejecutor con navegador y autorización privada. Vercel Build carece de librerías nativas de Chromium; GitHub Actions registra trabajos sin runner asignado; el Sandbox remoto no recibe por defecto los secretos de la Preview.
- **No certificación total:** ni UI autenticada, ni Android físico, ni Stripe Test, ni correo de soporte de extremo a extremo.
- **Seguridad adicional por revisar:** Supabase Advisors del proyecto QA devuelve 11 advertencias de funciones `SECURITY DEFINER` ejecutables por el rol `authenticated` y una advertencia de protección de contraseñas filtradas. Se requiere confirmar las validaciones internas de cada función antes de decidir cambios. La existencia de una advertencia **no demuestra explotación**. [Guía oficial del linter](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable). También hay avisos informativos de RLS sin políticas, que pueden ser deliberados cuando las tablas se consumen por servidor.
- Flags `GARCILOGA_QA_BROWSER_E2E` y `GARCILOGA_QA_AUTONOMOUS_FIXTURES`: **0**, restringidos a esta rama. No deben habilitarse por defecto.
- Sin merge, migración ni despliegue a producción.
