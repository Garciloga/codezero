# Política de certificación E2E obligatoria · 3 de noviembre de 2026

**Decisión del propietario (3/nov/2026): las pruebas E2E vuelven a ser OBLIGATORIAS antes de declarar lista, integrar en main o desplegar a producción una funcionalidad.** Esta decisión sustituye la excepción del 21/oct/2026 que hacía los E2E advisory.

## Comp puerta de salida (sin excepciones tácitas)
1. Congelar el SHA del candidato y registrar ramas/PR, dependencias y migraciones.
2. PASS en pruebas unitarias, integración, tipado, build, regresión y revisión de seguridad. No cuentan como E2E por sí solas.
3. **PASS E2E auténtico** contra entorno aislado de QA o preview conectado a Supabase QA: recorridos completos de usuario individual, owner, administrador empresarial y otro tenant/usuario sin permiso según alcance; escritorio y Android emulado; permisos/RBAC y aislamiento RLS; persistencia, errores y rutas de recuperación.
4. Para funciones de pago, PASS en **Stripe Test Mode real**, incluyendo webhook, impuestos, reembolso, asiento/entitlement, reintentos e idempotencia según alcance. Nunca usar cobros reales como pruebas.
5. Para cambios con SQL, aplicar/verificar primero la migración en QA con lecturas posteriores y comprobar rollback. Ninguna migración en producción sin certificación y aprobación específica cuando afecte datos, facturación, permisos o funcionamiento.
6. Evidencia reproducible por SHA: fecha UTC, URL de ambiente (sin credenciales), roles sintéticos, matriz de escenarios, pasos, capturas/trazas con datos sintéticos, resultados PASS/FAIL/BLOCKED, versión de esquema y hash de código. La certificación debe corresponder al mismo SHA que se fusionará.
7. Si cualquier requisito obligatorio es FAIL, BLOCKED o NOT RUN, **no fusionar ni desplegar** el cambio funcional. Un preview READY, tests de navegador anónimos o E2E con Auth/PostgREST simulado **no equivalen** a E2E autenticados con QA real.
8. Repetir smoke crítico tras desplegar; no activar flags ni APIs de producción sin ese control y la aprobación que corresponda.

## Estado operacional al 3/nov/2026
- GitHub Actions reporta trabajos fallidos antes de ejecutar pasos en PR recientes. No se registra CI/E2E como PASS mientras siga así.
- El laboratorio Nara QA E2E puede evolucionar por separado; no se exige depender de él. El maestro local de PowerShell y Playwright o cualquier infraestructura independiente pueden generar evidencia, siempre que prueben el sistema real, no solo fixtures.
- Los PR #482 (Suite), #483 (Stripe Tax), #487 (Talent empresarial) requieren completar matrices y correcciones antes de merge.
- Los PR #484, #485, #486, #488, #489, #490, #491 y #492 ya se fusionaron antes de esta actualización; **su fusión previa no los certifica** y deben entrar a la matriz E2E retrospectiva antes de considerar completos sus flujos o activar funciones pendientes.
- #482 no puede sustituir automáticamente cambios ya integrados en #484/#485/#486/#488/#491/#492; resolver superposiciones y migraciones con revisión específica.
- Cambios puramente documentales de política, sin alteración de runtime, pueden integrarse sin E2E, pero no validan ni desbloquean PR funcionales.

## Resultado y responsabilidades
Se mantiene un registro por PR con dueño técnico, SHA, suites, evidencia, migraciones, riesgos y decisión final. No editar pruebas para ocultar fallos, marcar PASS por declaración o confundir merge con despliegue. Ante bloqueo de runners o credenciales, conservar estado BLOCKED y ejecutar alternativa verificable.
