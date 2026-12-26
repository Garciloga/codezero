# Garciloga · Inteligencia empresarial V1

> Actualización de contexto · 2 de noviembre de 2026: los componentes y rutas descritos ya forman parte de main en el corte b4fe1e75. Las siguientes secciones conservan el estado y los requisitos de la entrega original; no son prueba del despliegue ni de QA actual. Consultar [inventario actual](platform/PLATFORM_OVERVIEW_20261102.md).

## Estado
Implementación de primera fase en rama independiente. No fusionar ni desplegar a producción sin evidencia de pruebas, revisión RLS y QA visual móvil/escritorio.

## Alcance funcional
- Visible en Mapa de talento (`/teams/{organizationId}/organization`) y enlazada desde la vista Empresa.
- Acceso para responsables, administradores y líderes dentro de un alcance permitido por `organizationView`.
- Lectura de la proyección autorizada `loadOrganizationCommand` sin ampliar permisos o consultas con service role.
- Una fortaleza observada por persona cuando la competencia tiene al menos tres evidencias válidas y nivel 3/4 o 4/4.
- Una oportunidad de acompañamiento por persona cuando una competencia tiene al menos tres evidencias, un nivel observado válido (1–4) y un objetivo de competencia vigente mayor.
- Personas sin evidencia suficiente; este estado no significa bajo rendimiento.
- Orden alfabético: no hay clasificación ni puntuación general de empleados.
- Idiomas ES/EN/PT/FR y diseño responsivo, con colores de tema y accesibilidad.
- No hay base de datos nueva, recolección de datos personales nueva, precio o integración IA externa.

## Evidencia y limitaciones
Los niveles proceden de `homeInsights` y `competencyProfile` y, para nivel avanzado, requieren verificación conforme al motor existente. El perfil de formación debe estar asignado para que haya comparaciones contra el nivel esperado. Los hallazgos no prueban aptitud para ascensos, ni deben emplearse en decisiones laborales automatizadas.

Si la historia de evidencias, el perfil o los miembros fallan, el panel no muestra resultados parciales. Las rutas a personas siguen el campo `href` permitido por `organizationCommandData` y no generan enlaces externos a su alcance.

## Validaciones antes de integrar
- Ejecutar `node --test tests/enterprise-intelligence.test.mjs` y `npm run typecheck`.
- Revisar CI del PR y ejecutar regresión `tests/organization-command.test.mjs` y `tests/organization-talent-map.test.mjs`.
- QA multiempresa: propietario A no puede consultar datos de B; manager ve solo miembros del alcance.
- Probar lider, admin, learner, organización sin personas, fuentes de evidencia no disponibles, sin perfil asignado, datos incompletos.
- QA visual: Android 1.3.2/web, modo claro/oscuro, anchos 320–1440 px, navegación por teclado y lectores de pantalla.
- Confirmar 4 idiomas, consistencia de términos, y contenido sin conclusiones laborales automáticas.
- Sin despliegue a producción hasta certificación y aprobación final.

