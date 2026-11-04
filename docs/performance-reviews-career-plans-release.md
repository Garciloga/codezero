# Evaluación de Desempeño y Planes de Carrera — liberación aislada
Origen: Fábrica de Willy PR #423. PR de extracción: #533.
Dependencias: migración 20261104090000_perf_reviews_career_plans.sql; tablas de membresías, perfiles de puesto y equipos.
Permisos: SQL RLS por organización, actor y rol; las funciones de escritura vuelven a verificar identidad. Las evaluaciones individuales de pares no se exponen al evaluado.
Activación: GARCILOGA_PERFORMANCE_REVIEWS=1 después de aplicar y verificar migración en cada entorno. Por defecto desactivado.
QA: migración aplicada en garciloga-qa el 4 nov 2026; cinco tablas, cinco funciones y políticas RLS presentes. Prueba transaccional de owner/learner/manager/tenant externo completada con ROLLBACK. Deben quedar verificadas las pruebas reales con usuarios de distintos roles, el recorrido de navegador y la revisión visual en claro/oscuro/móvil.
Pendientes para un despliegue seguro: evidencia E2E autenticada y de aislamiento multiempresa, idiomas secundarios, conciliación con los planes previos.
No fusionar PR #423 ni incluir código de Nara QA.
