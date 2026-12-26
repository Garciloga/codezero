# Política de pruebas E2E · corrección del propietario (3 de noviembre de 2026)

**Decisión explícita del propietario: las pruebas E2E NO son obligatorias para integrar, fusionar ni desplegar.** Se revierte la interpretación incorrecta incorporada en el PR #493. Vuelve el criterio de E2E *advisory* del 21 de octubre de 2026.

## Puertas de calidad obligatorias
1. Congelar el SHA de la entrega y registrar el alcance, las migraciones y los riesgos.
2. Verificar pruebas unitarias, integración y contratos relevantes, typecheck, build de producción y revisiones de seguridad aplicables. Los fallos reales se corrigen; los bloqueos de infraestructura se documentan sin declarar PASS.
3. Para migraciones, verificar dependencias, ejecutar en QA cuando sea posible y comprobar invariantes de datos, RLS/permisos y operaciones antes de aplicarlas a producción. Un rechazo de una migración o riesgo confirmado de pérdida de datos sí impide aplicar **esa migración**, independientemente de E2E.
4. Para cambios financieros, no habilitar cargos Stripe Live ni nuevos precios mediante una migración; comprobar integridad de webhooks, idempotencia y controles de Test Mode aplicables. Las habilitaciones económicas siguen requiriendo la autorización pertinente.
5. Desplegar con flags seguros, smoke posterior y reversión disponible.

## E2E recomendados, NO bloqueantes
- Ejecutar E2E de navegador, Auth/RBAC/RLS, multiempresa y móvil cuando la infraestructura esté disponible.
- Un E2E FAIL/NOT RUN/BLOCKED se registra como ticket con evidencia y prioridad, **pero por sí solo no bloquea el merge, la migración ni el despliegue**.
- E2E simulado o navegación anónima no deben presentarse como certificación auténtica.
- El laboratorio Nara QA E2E y el master local pueden seguir desarrollándose sin convertirse en dependencia.
- Nunca borrar/deshabilitar pruebas solo para ocultar fallos.

## Aclaración de estado
- Los PR #484, #485, #486, #488, #489, #490, #491 y #492 ya estaban fusionados antes de esta corrección.
- Los PR #482 (Suite modular alternativa), #483 (Stripe Tax) y #487 (Talent empresarial) conservan sus propios conflictos y dependencias técnicos; **E2E no es requisito para desbloquearlos**.
- Distinguir siempre código fusionado, migración aplicada, flags activas y producción desplegada.

Decisión vigente del propietario, 3/nov/2026. Esta política sustituye el texto contrario del PR #493.
