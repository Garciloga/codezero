# Nara QA Master — Mutaciones denegadas, perfiles y mensajes (31/oct/2026)

## Resultado de esta ejecución
- **Rama aislada:** `feat/nara-qa-master-modular-certification-20261031`, PR #385 DRAFT.
- **Supabase:** `lfbviwinvgcydgcpfezp` (QA; no producción).
- **Fuente probada:** `70b125c87bb28b0cd758662092fbdeaf01a138d2`.
- **Vercel Preview:** `dpl_CJJZafzbRCVaieJHh2ykrPFhqg4G` (el estado READY debe verificarse por separado).
- Pruebas de backend en la etapa prebuild del Preview: **PASS**, con el navegador autenticado explícitamente **SKIPPED**.

Resultados sanitizados registrados en logs:
```text
NARA_QA_NEGATIVE_RLS PASS · role_escalation=DENIED · cross_company_write=DENIED · profile_read=DENIED
NARA_QA_AUTH_SMOKE PASS · FOUR_REAL_AUTH_USERS_TWO_ORGS_RLS_AND_LOGOUT · cleanup=PASS
NARA_QA_SUPPORT_SMOKE PASS · TICKET_CREATED_READ_ISOLATED_AND_MESSAGE_PERSISTED · cleanup=PASS
NARA_QA_BROWSER_E2E SKIPPED · explicit QA-only opt-in required
```

La prueba de RLS verificó **denegación de elevación de learner a owner**, **denegación de escritura sobre la organización de otro cliente** y **no visibilidad del perfil de otro usuario**. No se dio por válido un UPDATE sin filas retornadas hasta releer el rol persistido mediante el cliente admin de la base QA. La suite de tickets verifica además por separado el acceso a sus mensajes por el dueño y la denegación a usuarios ajenos.

Consulta posterior en QA para registros etiquetados con la ejecución: **0** `auth.users`, **0** perfiles, **0** organizaciones, **0** membresías, **0** tickets y **0** mensajes temporales.

## Bloqueo aislado del navegador autenticado

En una compilación QA anterior, `dpl_EqboDVFaqZ271dpjJdBDZ94h6yLU` (fuente `e05333217eb584c2649d0979cca07a182940373a`), se habilitó temporalmente `GARCILOGA_QA_BROWSER_E2E=1`. El runner rechazó ejecutarse al faltar librerías nativas de Chromium en el entorno de compilación de Vercel:

```text
NARA_QA_CHROMIUM_STAGE INITIAL_EXECUTABLE_MISSING
NARA_QA_CHROMIUM_STAGE AFTER_INSTALL_HOST_LIBRARIES_MISSING
NARA_QA_BROWSER_E2E BLOCKED · checks=chromium:BLOCKED · cleanup=NO_FIXTURE_CREATED
```

No hubo identidades creadas por el recorrido Playwright. Las pruebas previas de Supabase Auth y soporte siguieron pasando y limpiaron sus propios fixtures. El interruptor se restauró a **0**, limitado a la rama QA.

GitHub Actions `qa-master` previamente registró un job sin pasos ejecutados ni runner (`runner_id=0`); su causa no pudo verificarse. No se recomienda eliminar la protección de ambiente ni mover secretos al chat o a código para sortear el bloqueo. Una vía segura es revisar los prerrequisitos del ejecutor protegido y sus secrets/variables; alternativamente usar un Sandbox preparado específicamente y con credenciales proporcionadas por un canal seguro del proveedor. Es requisito validar **Playwright autenticado + atestación QA + teardown** antes de marcar este frente como certificado.

**Sin merge, sin Stripe Live, sin despliegue productivo y sin certificación global.**
