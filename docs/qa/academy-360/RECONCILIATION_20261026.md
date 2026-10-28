# Reconciliación persistente de Academia y cursos · 26 octubre 2026

## Resultado
El propietario autorizó reconciliar y migrar los pendientes, conservando la exclusión de finanzas, correo e iOS. PR #261 fusionado en main: `65540705506a2a143b3fb2779e53dfcddd9c86fd`. Su árbol coincide con el código desplegado `1bc19364bc365067bd421cdf53a567e4f0a61d01`; no se cambió el runtime web en esta reconciliación.

Migraciones reales registradas mediante Supabase:
- QA `lfbviwinvgcydgcpfezp`: `20261026084733 academy_reconciliation_network_attendance_no_email`.
- Producción `kwfzhpapvpdatdfwhouf`: `20261026085005 draft_courses_practice_flow_reviewed_no_activation` y `20261026085019 academy_ecosystem_reviewed_network_attendance_no_email`.

No se reparó artificialmente el historial ni se marcaron los archivos antiguos como ejecutados. Los nombres/versiones del servicio son los identificadores reales de los lotes aplicados, no los nombres de los archivos históricos de origen.

## Lotes y alcance
`node scripts/academy-reconciliation-plan.mjs` muestra archivos y hashes. Con `qa-incremental`, `production-courses` o `production-ecosystem` emite el SQL correspondiente; `--rehearsal` lo envuelve en BEGIN/ROLLBACK. El comando solo genera SQL: no se conecta ni ejecuta cambios. Revisar el esquema/historial antes de usarlo: estos lotes no son reejecutables sobre objetos existentes.

- QA ya tenía base, automatización, assets, credenciales e invitaciones de partners. Solo se añadió red pública, schedule deshabilitado, asistencia Live y revocación offline de partners.
- Producción recibió el esquema completo de cursos de práctica, la base eco, funciones de automatización, assets privados, credenciales, red pública y las dos mejoras anteriores.
- Se omitió la inserción original del schedule activo; el reemplazo registra `eco.daily` con `enabled=false`.
- Se excluyeron `20261026130000` (invitación de partners dependiente de correo) y `20261026150000` completo (mezcla Pulse/correo con otras mejoras). Las dos funciones sin correo se extrajeron a una migración separada. No se alteraron firmas de preferencias Pulse ni de daily.
- Los nuevos archivos se crearon con Supabase CLI 2.81.3 (binario oficial con SHA-256 verificado). Sus versiones se ordenaron después del último archivo histórico: el repositorio ya tenía archivos fechados más tarde que el reloj de esta sesión.
- No usar `supabase db push` indiscriminadamente: el directorio contiene migraciones históricas, variantes de QA y trabajo excluido. La reconciliación explícita y sus versiones reales están registradas aquí.

## Datos y permisos comprobados
- Importados los 19 payloads originales / 351 unidades en ambos entornos mediante `import_draft_course_version`. Los 19 hashes y recuentos coinciden con los archivos del candidato.
- Las nuevas versiones permanecen `published=false`, revisión académica pendiente. No se invocó approve ni publish.
- QA conserva su fixture previa `qbr_executive / qa-smoke-20261024`, publicada anteriormente, de 2 unidades: totales QA 20 versiones / 353 unidades / 353 claves. Producción: 19 versiones / 351 unidades / 351 claves.
- Reimportar el primer payload en QA devolvió `unchanged`; no se sobrescribieron versiones diferentes.
- 18 tablas eco compartidas: igualdad de columnas, tipos, defaults, constraints y RLS. Las funciones eco compartidas tienen cuerpos equivalentes al normalizar comentarios/espacios, mismas firmas, search_path, definer/invoker y ACL.
- Diferencia intencional: QA conserva `eco_portal_invites` y sus dos RPC preexistentes. No se trasladaron a producción por la exclusión de correo.
- Cero módulos eco habilitados y cero elementos eco; schedule apagado en ambos entornos.
- RPC públicas eco solo ejecutables por service_role; las escrituras vuelven a validar al actor. Claves de respuesta sin SELECT para anon/authenticated; importación y publicación sin EXECUTE para authenticated.
- Comprobación real como authenticated con una identidad sin asignaciones: cero contenido eco y cero versiones/unidades visibles. Bucket eco-assets privado, límite 4 MiB.
- Usuarios QA 7→7; producción 4→4. Objetos Storage QA 0→0; producción 2→2. No se copiaron usuarios, contraseñas, sesiones ni archivos.
- Ensayos DDL con rollback, límites de bloqueo/tiempo y aserciones antes de la instalación; comprobaciones independientes después. El checker local del ecosistema pasó 21 grupos.

## Seguridad, recuperación y límites
Advisors antes/después: sin nuevas advertencias WARN. Persisten la [protección de contraseñas filtradas desactivada](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection) y, en producción, la advertencia previa sobre [record_practice_review con SECURITY DEFINER](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable). Los INFO de tablas con RLS sin políticas incluyen tablas deliberadamente reservadas al servidor; no se abrieron permisos para silenciarlos.

Se conservaron snapshots locales de definiciones/ACL previas, no un respaldo integral de datos. Los ensayos transaccionales y el restore PostgreSQL local de la entrega anterior no acreditan recuperar Supabase completo con Auth/Storage. No se borró ni restauró ningún entorno. Ante un problema, mantener módulos/schedule apagados y preparar una reversión sobre el estado exacto; no ejecutar DROP genéricos ni restaurar datos sin comprobar escrituras posteriores.

Continúan pendientes: activación y E2E integral real de Academia, credencial administrativa válida del preview QA, revisión editorial y traducciones de 12 cursos / 246 unidades, Android físico/firma/publicación, restauración integral y GitHub Actions bloqueado por facturación. No se ha certificado el conjunto como funcionalmente liberado.
