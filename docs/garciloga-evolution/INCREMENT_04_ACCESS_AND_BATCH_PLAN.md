# Garciloga Evolution · Corte 4 — acceso a prácticas, importación y contratos

Rama: feat/garciloga-evolution-master · PR DRAFT #293 · sin merge / sin despliegue.

## Career GPS F2-03 — Implementado en código

- Nuevo filtro lib/future-modules/career-gps-access.ts construido exclusivamente desde sesión del usuario, entitlement real de hasCustomerSuccessCourse y política de positionLockEnabled.
- Contenido común: el lector histórico permite acceso básico aun sin suscripción de curso. Las unidades no comunes se omiten si no hay derecho de formación.
- Si el bloqueo por puesto está habilitado, NO se proponen enlaces al lector legado /role-training; dicha ruta puede redirigir al módulo /positions.
- Rutas desconocidas o no publicadas se omiten, incluso si la competencia es una coincidencia.
- Se genera un enlace interno por actividad y ruta; URLSearchParams codifica los parámetros y la página final vuelve a comprobar la sesión, organización y permisos.
- lib/future-modules/career-gps-service.ts acepta las rutas filtradas, y la pantalla Orbit X solo muestra enlaces que devolvió el servicio.
- tests/career-gps-access.test.mjs cubre acceso sin plan, con plan, bloqueo por puesto y entradas maliciosas; se añadió el contrato href a tests/career-gps-service.test.mjs.

Límite: el código y la navegación están implementados, NO se ha ejecutado test con plan comercial o Android real. Las restricciones del destino prevalecen. La UI sigue en sandbox y desactivada por defecto.

## Importación F4-02 — Parcial (dominio, NO persistencia)

- Nuevo lib/future-modules/bulk-import-plan.ts: fingerprint SHA-256 de filas normalizadas, plan de hasta 24 horas, validación fail-closed del lote completo, rechazo de duplicados y fórmulas, aprobación administrativa explícita, revisiones e idempotencia de acciones.
- Un hash de datos NO autoriza a nadie. ImportAdminScope solo se construirá mediante sesión y membresía viva verificada.
- Los planes aprobados siguen devolviendo writeEnabled:false y needsDurableAuthorization:true.
- stillMatchesApprovedImport exige el mismo tenant, contenido, caducidad y conteo. Un orden de filas distinto invalida la aprobación.
- tests/bulk-import-plan.test.mjs añadió seis casos extensivos.
- Pendiente: almacenaje durable del plan e historial de decisiones, CAS y escritor transaccional con auditoría en Postgres descartable, API de administración autenticada y reversión. Sin usuarios creados ni invitaciones enviadas.

## Bases F5-02 y F5-03 — Parciales

- Nuevo lib/roadmap-foundations/evolution-registry.ts define la propiedad y reutilización de contratos principales por frente F1–F6; Prisma permanece reservado.
- La vista de registro NO activa capacidades ni proveedores de pago. No sustituye la revisión exhaustiva de conflictos ni conecta todavía las banderas a todos los servicios.
- tests/evolution-registry.test.mjs valida unicidad, límites de seguridad y banderas sin activación.

## SkillProof F1 — Bloqueo sustentado

- Revisadas las migraciones ya existentes detroid_academic_evidence.sql, detroid_chapter_rubrics.sql y lib/role-training-reader.ts.
- learning_evidence_history ofrece review_source y evidencias para la matriz; NO demuestra por sí sola un VerifiedEvidenceFact con reviewerUserId, verifiedAt, status de revocación y revision inmutable necesarios para SkillProof.
- Los intentos simulados de Prisma no deben sustituir una fuente independiente verificada.
- Las RPC propuestas siguen sin instalarse. No crear migración ni habilitar una función con privilegios elevados hasta reconciliar fuente y política de autorización.
- Se conserva un contrato de implementación en SKILLPROOF_SQL_HANDOFF.md.

## Evidencia de este corte

- 26/26 pruebas focales locales PASS: 6 SkillProof aplicación, 4 adaptador RPC, 6 Career GPS servicio, 4 acceso a rutas y 6 planes de importación.
- Son copias locales de contratos y dobles de módulos, no todo el repositorio ni una prueba integrada.
- TypeScript estricto focal pasó previamente para Career GPS servicio y módulo de acceso; el check completo y tipos de Node para importaciones todavía faltan.
- Tests escritos en la rama: career-gps-access.test.mjs, bulk-import-plan.test.mjs y evolution-registry.test.mjs. El último NO se ejecutó en el checkout completo.
- NO ejecutados: npm test, build de Next, Supabase Auth/RLS real, migraciones SQL, Android ni E2E. No GitHub Actions de pago.

No modificar main, producción, Stripe o Supabase remoto sin orden de liberación.
