# Garciloga 360° · Matriz de roles QA — 22 noviembre 2026

**Proyecto:** Supabase `garciloga-qa` (`lfbviwinvgcydgcpfezp`).
**PR:** #758, `integration/garciloga-360-20261122`.
**Resultado:** **92 PASS / 0 FAIL** en SQL/RPC/RLS, con rollback integral. **No es una certificación de login/UI de extremo a extremo.**

## Evidencia ejecutada
- Script fuente: `docs/certification/qa/03-role-matrix-transactional-20261122.sql`.
- Resultado exacto del servidor: `ERROR P0001: QA_ROLE_MATRIX_RESULT baseline_pass=41 extra_pass=51 total_pass=92 fail=0 | todo OK; datos revertidos`.
- La excepción final es **intencional**, aborta y revierte los datos ficticios; los 41 checks iniciales son el ensayo ya existente y los 51 adicionales cubren la matriz ampliada.
- Tres identidades adicionales de prueba `@roles.example.invalid` representaron `admin`, `manager` y usuario externo sin membresía; el resto se basa en las organizaciones, usuarios, roles y ciclos ficticios de la prueba original. Los RPC se invocaron con `set_config('request.jwt.claim.sub', ...)` y `SET LOCAL ROLE authenticated/anon`, no por contraseña.
- Inspección **separada** en tres membresías QA existentes (`owner`, `manager`, `learner`): las tres mostraron `screening_access=DENIED`, resultado esperado porque QA no tiene entitlements activos de Screening. Esto **no** comprueba que esas personas hayan iniciado sesión por Auth.
- Verificación posterior al rollback: **16 auth.users, 6 organizaciones, 12 membresías activas, 0 Screening cases, 0 external invitations, 0 entitlements Screening activos, 0 cuentas `@roles.example.invalid`/`@cert.invalid`, 0 organizaciones `CERT Org A/B`**.

## Cobertura de permisos y operaciones

| Perfil o escenario | Resultado comprobado en QA |
| --- | --- |
| Propietario empresa A con derecho activo | Puede administrar Screening y ver su expediente |
| Administrador empresa A con derecho activo | Puede crear expediente, leerlo, verificar tras consentimiento y redactar tras retiro |
| Gerente empresa A | Denegados expediente, escritura y control administrativo de 360° |
| Empleado `learner` | Denegados expediente, escritura y emisión de invitaciones externas |
| Usuario autenticado sin membresía | Denegadas operaciones y lecturas de Screening |
| Propietario de empresa B | No puede gestionar ni leer casos/ciclos de A |
| Invitado anónimo | Solo abre la vista mínima con token válido y responde una vez al cuestionario 360° |
| Persona candidata anónima | Puede previsualizar el consentimiento y concederlo o retirarlo con token válido |
| Consentimiento pendiente | Prohíbe verificar |
| Consentimiento retirado | Prohíbe verificar; permite supresión al operador autorizado |
| Licencia Screening limitada por seat | Administrador con seat: permitido; propietario sin seat: denegado; tras revocación: denegado |
| Evaluación 360° de grupo | Administrador crea ciclo y abre un grupo real de 12, sin contador libre |
| Invitación a proveedor externo | Administrador la crea; gerente, empleado, outsider y otra empresa no |
| Datos individuales del evaluador | No se pueden leer directamente como administrador |
| Controles 360° ya existentes | 41/41 PASS, incluidos mínimos, tokens, privacidad y compras TEST sin operaciones Live |

**Nota de privacidad:** no se utilizó información personal real de candidatos ni se consultaron CURP/IMSS/SEP. Los enlaces a sitios oficiales están en el código, pero una consulta real requeriría base legítima, consentimiento y documentación suficiente.

## Alcance y bloqueos

1. **PASS:** aplicación de permisos reales PostgreSQL, RPC y RLS en el Supabase QA remoto. No son mocks de políticas; son operaciones transaccionales contra las funciones y tablas instaladas.
2. **NOT RUN:** autenticación por contraseña, cookies, interfaz web con cada usuario, invitación por correo, subida/descarga real de archivos Storage, verificaciones externas de autoridades y recorridos con navegador autenticado. No había sesión de navegador conectada para operar la preview, ni un administrador QA con licencia de Screening preparado para login.
3. **NOT RUN:** pago real de prueba del nuevo catálogo por Stripe Test con webhook y asignación de licencias desde UI.
4. **NOT RUN:** revisión jurídica independiente de datos sensibles en México. La aprobación del propietario de Screening está registrada en #758 y permite avanzar a QA, pero no sustituye dictamen legal.
5. La última preview con compilación **READY** fue `https://codezero-di5hxifzq-codezerov1.vercel.app` con commit `7d35166deeb468ddf0df99bb8bfe2f95aa863b44`. La rama recibió después únicamente un nuevo script SQL QA y correcciones a su fixture; el estado READY **no** es evidencia de la versión más reciente del archivo de certificación.
6. Los jobs GitHub Actions de #758 no alcanzaron a ejecutar pasos por falta de runner (`runner_id=0`, `steps=0`); no asignar su FAIL al código sin comprobarlo.

**Decisión:** matriz de seguridad SQL de roles aprobada (92/92); **certificación funcional con sesiones reales en navegador pendiente**. Mantener PR #758 en borrador, flags comerciales apagados, y sin merge, SQL ni Stripe Live en producción.
