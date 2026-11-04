# Evaluación de Desempeño y Planes de Carrera — liberación aislada
Origen: Fábrica de Willy PR #423. PR de extracción: #533.
Dependencias: migración 20261104090000_perf_reviews_career_plans.sql; tablas de membresías, perfiles de puesto y equipos.
Permisos: SQL RLS por organización, actor y rol; las funciones de escritura vuelven a verificar identidad. Las evaluaciones individuales de pares no se exponen al evaluado.
Activación: GARCILOGA_PERFORMANCE_REVIEWS=1 después de aplicar y verificar migración en cada entorno. Por defecto desactivado.
QA: migración aplicada en garciloga-qa el 4 nov 2026; cinco tablas, cinco funciones y políticas RLS presentes. Prueba transaccional de owner/learner/manager/tenant externo completada con ROLLBACK. Deben quedar verificadas las pruebas reales con usuarios de distintos roles, el recorrido de navegador y la revisión visual en claro/oscuro/móvil.
Pendientes para un despliegue seguro: evidencia E2E autenticada y de aislamiento multiempresa, idiomas secundarios, conciliación con los planes previos.
No fusionar PR #423 ni incluir código de Nara QA.

## Hallazgo de QA 360° y corrección
El 4 nov 2026 la prueba transaccional confirmó que las políticas RLS originales impiden leer el directorio de pares desde organization_team_members. Se añadió la migración aditiva 20261104092000_perf_reviews_peer_candidates.sql con una RPC de solo lectura, limitada a personas activas que comparten equipo y organización. Debe probarse nuevamente en QA, con ROLLBACK, antes de activarla.

## Seguridad de membresías desactivadas
La función global de salida programada no equivale a verificar membership.active. El SQL de hardening agrega una restricción por tabla y valida actor/evaluado en funciones SECURITY DEFINER. Migración 20261104094000_perf_reviews_active_member_guard.sql. Debe comprobarse con un usuario desactivado en QA antes de release.

## Salidas empresariales programadas
La migración 20261104095000_perf_reviews_departure_cutoff.sql añade control de salida efectiva también a las funciones privilegiadas de administración, gestión y descubrimiento de pares. La autorización final depende de membresía activa **y** del corte de salida de empresa.

## Licencia comercial y privacidad 360°
La migración 20261104101000_perf_reviews_entitlement_privacy.sql utiliza el contrato existente `organization_module_entitlements` + `organization_module_seats` mediante `codezero_private.org_module_access`. Requiere entitlement `performance_reviews` vigente y asiento por empleado, además del flag global. El catálogo comercial queda INACTIVO hasta definir precios/aceptación; no se genera cobro. RLS y RPC impiden accesos sin licencia; los líderes no pueden consultar comentarios individuales de pares ni evaluaciones ascendentes de terceros.

## Hardening adicional del directorio de pares
La migración aditiva `20261104103000_perf_reviews_peer_entitlement.sql` limita además la lista de candidatos a quienes tienen un seat `performance_reviews`, con verificación del actor en `perf_active_member`. No modifica expedientes ni crea cargos. Pendiente QA de navegador autenticada.

## Validación de preparación productiva · 04/11/2026
- Seis migraciones aplicadas a QA y producción; cinco tablas RLS y denegación de escrituras directas verificados.
- La previsualización `dpl_AaUnvUDentwnVEbTFFfFm23CyPT9` del SHA `8b56923ad192fc8124262126588b279b1055e37d` finalizó READY con pruebas automáticas, Next y TypeScript.
- **No existe certificado de navegador E2E autenticado por roles**; no habilitar `GARCILOGA_PERFORMANCE_REVIEWS` ni ventas mientras falte esa evidencia. Cero planes/evaluaciones productivos creados por este rollout.

## Liberación a clientes sin bloquear por E2E · 4/11/2026
- Por instrucción del propietario, E2E autenticado no bloquea la implementación y el despliegue; sigue como trabajo pendiente explícito, sin afirmación de certificación.
- El módulo se habilita con `GARCILOGA_PERFORMANCE_REVIEWS=1` en Vercel **producción**, conservando protección por sesión, organización, perfil, retiro de membresía y reglas RLS de valoraciones privadas.
- Acceso empresarial incluido sin nuevos cobros: la migración `20261104112000_performance_launch_all_orgs.sql` habilita el catálogo técnico y concede `performance_reviews` a las organizaciones actuales y futuras con `seat_limit=0` y fuente auditable `launch_included_unbilled_20261104`. No crea pedidos ni Stripe Prices o facturas.
- `ON CONFLICT DO NOTHING` mantiene entitlements previamente configurados, incluso bloqueos explícitos, asientos y expiraciones contractuales.
- La activación no asegura que existan empresas, ciclos ni datos de desempeño. Los ciclos deben crearlos owners/admins autorizados; nunca se crean evaluaciones sintéticas en producción.
- El sistema de cuotas/planes se podrá comercializar después de aprobación de precio y términos; cualquier reversión de acceso incluido requiere transición comercial explícita, no se presupone cobro retroactivo.
