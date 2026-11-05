# Garciloga 360° — Arquitectura modular unificada (propuesta)
**Fecha:** 2026-11-04 · **Estado:** Diseño funcional y comercial; no implementado ni desplegado.

## Objetivo
Reagrupar toda la suite según **capacidades reales**, no según rutas ni pantallas actuales. Facilitar navegación por tarea y rol y preparar contratación de **funciones** (no menús) por plan, add-on, módulo empresarial o servicio independiente.

Fuentes revisadas: `lib/navigation-workspaces.ts`, `lib/orbit-navigation.ts`, `app/modules/page.tsx`, `lib/commercial-catalog.ts`, `lib/settings-catalog.ts`, `docs/platform/PLATFORM_OVERVIEW_20261102.md`, `docs/growth-suite-ten-modules-v1.md`, `TIME_TRACKING_MODULE.md`, `COMMERCIAL_MODULES_V1.md`, `docs/SUITE_EDITORIAL_20261104.md`. **Presencia en main ≠ prueba de activación o certificación en producción.** La fecha de algunos documentos de roadmap es posterior a este corte; no atribuirles despliegue.

## Jerarquía única
```
Producto Garciloga
  ├─ Suite (agrupación de valor; no obligatoriamente SKU)
  │    ├─ Módulo (responsable único de sus funciones/datos)
  │    │    └─ Funcionalidad atómica (feature_id; protegible y medible)
  │    └─ Accesos cruzados (shortcuts; nunca duplicar el propietario funcional)
  ├─ Capacidades transversales (Nara, notificaciones, ayuda, cuenta, seguridad)
  ├─ Servicios independientes (Talent On-Demand, headhunting, etc.)
  └─ Consola interna del operador (no vendible a clientes)
```
**Separar cuatro cosas**: ubicación UI / propiedad funcional / autorización / facturación. Una suite no concede derechos, y ver una tarjeta o un enlace no concede permisos.

## Suites propuestas (propietario funcional canónico)

| ID | Suite | Módulos canónicos / funciones | Dónde viven hoy (ejemplos) |
|---|---|---|---|
| S01 | **Academy** | Programas y rutas por puesto; cursos; prácticas y talleres; academia corporativa; asignación de cursos; playbooks de aprendizaje; campañas de formación; tutor de aprendizaje | `/courses`, `/positions`, `/role-training`, `/practicar`, `/teams/[id]/academy`, `/teams/[id]/training-campaigns` |
| S02 | **Prisma** | Árbol de decisiones; escenarios/capítulos; Conversation Lab; simulación de consecuencias; historial y debriefing; evidencias de decisiones | `/detroid`, `/detroid/experiencia`, `/detroid/conversaciones` |
| S03 | **Skills Intelligence** | Diagnóstico y matriz de competencias; brechas con evidencia suficiente; evaluaciones; SkillProof; revisión de evidencias/proyectos (ProjectProof); pasaporte y portafolio; certificados/diplomas/verificación | `/competencies`, `/role-skills`, `/skillproof`, `/project-proof`, `/pasaporte`, `/certificates` |
| S04 | **Growth & Career** | GrowthPlan/90 días; radar profesional; planes y check-ins; movilidad y Career GPS; MentorMatch y mentorías; evolución de carrera | `/plan-90`, `/radar-profesional`, `/growth/mobility`, `/mentoring`, `/mi-evolucion` |
| S05 | **People & Teams** | Organización, organigrama y personas; roles y jerarquía; tareas; desempeño/revisiones; onboarding 30/60/90; reuniones One-on-One y acuerdos; comunidad y comunicación; equipos | `/teams/[id]/organization`, `/teams/[id]/people`, `/desempeno`, `/one-on-one`, `/teams/[id]/onboarding` |
| S06 | **Workforce** | Clock In; Time Tracking; horarios/turnos; descansos y Time Off; incidencias; aprobaciones; documentos laborales; registros y exportación pre-nómina | `/asistencia`, `/asistencia/equipo`, `/asistencia/configuracion`; Time Off/Documentos: verificar implementaciones y activación antes de anunciar |
| S07 | **Business Intelligence** | Panel ejecutivo; métricas y reportes; mapas de calor y radar empresarial; Learning ROI; preparación y sucesión; tendencias; analítica de equipo y Prisma con procedencia clara | `/analytics`, `/bi/[id]`, `/teams/[id]/impact`, `/teams/[id]/radar`, `/teams/[id]/succession` |
| S08 | **Talent** | Briefing empresarial de vacante; orden de búsqueda; catálogo interno de perfiles autorizados; sourcing; consentimiento; evaluación; shortlist; entrevistas; contratos y seguimiento; contratación **On-Demand** y paquetes Talent | `/talent`, `/talent/operaciones`, `/talent/on-demand`, `/talent/inteligencia`, `/talent/empresa` |

### Reglas de propiedad y accesos cruzados
- **ProjectProof** pertenece a Skills Intelligence como evidencia/revisión; Growth & Career puede mostrar un atajo a sus resultados y People & Teams un atajo a su revisión por responsable.
- **One-on-One y Onboarding** pertenecen a People & Teams; Growth & Career incluye atajos desde planes personales, sin crear copias.
- **Prisma** calcula decisiones/simulaciones; **Skills** consume evidencias válidas derivadas, sin confundir simulación con desempeño real. Business Intelligence presenta indicadores con sus límites.
- **Certificados** no son un producto separado para omitir requisitos. Se obtienen por las reglas académicas vigentes.
- **Talent no es una bolsa pública de empleo**: la empresa solicita servicios y Garciloga opera el headhunting; perfiles/candidaturas se muestran solo conforme a consentimiento y permisos. Talent puede contratarse sin una suscripción a toda la suite.
- **Time Off y Documentos laborales** son capacidades planificadas/por confirmar; no convertir nombres o archivos en módulos comerciales activos hasta validar rutas, permisos y datos.
- **Harkat (CRM propio), finanzas propias, operación de Stripe, Marketing/Nara Copilot, QA E2E, laboratorios, soporte owner** son **consola interna**, no SaaS incluido ni ofertable automáticamente a clientes.
- Nara de ayuda, notificaciones, ajustes, integración, perfil, preferencias y soporte son **servicios transversales**; no multiplicar entradas por suite.

## Navegación propuesta
**Inicio** y **Mis actividades** siempre destacan la siguiente acción relevante. Mostrar en menú lateral únicamente suites para las que el usuario posee al menos un destino utilizable; dentro de cada suite organizar por 3 niveles (suite > módulo > acción). En móvil usar exactamente la misma jerarquía con agrupación/colapso adaptativos, sin menú duplicado.

| Contexto | Primera capa visible |
|---|---|
| Persona individual | Inicio, Academy, Prisma (si autorizado), Skills Intelligence, Growth & Career, Mi plan, Ayuda |
| Empleado de empresa | Inicio/Mis tareas, Academy, Prisma (si autorizado), Skills, Growth & Career, Workforce (si activado), Ayuda |
| Team Leader | Inicio de equipo, People & Teams, Academy, Skills, Growth, Workforce (si activado), Business Intelligence (si autorizado) |
| Admin/Owner de empresa | Panel ejecutivo, People & Teams, Academy, Skills, Workforce, Business Intelligence, Talent (si corresponde), Plan y facturación, Ajustes |
| Operador Garciloga | Consola interna separada: Harkat, Finanzas, Talent operación, Soporte, Nara Copilot/Marketing, QA/Laboratorio, Administración. No mezclar en menú de cliente. |

Reglas UI:
1. Un destino de navegación **tiene un solo propietario**; shortcuts pueden aparecer en dashboards, pero no duplicados en la barra lateral.
2. Rutas históricas continúan operativas; mover menú no implica cambiar URLs ni datos, evitar redireccionamientos innecesarios.
3. No mostrar «Próximamente» como tarea operativa. Las capacidades futuras se describen claramente en **Explorar módulos** (descubrimiento), separadas de funciones compradas/activas.
4. El menú reacciona a **contexto, roles, flags y entitlements devueltos por servidor**, nunca decide acceso por sí mismo.
5. Incluir breadcrumbs consistentes, buscador de funciones por nombre/alias y descripción de valor en cada suite.

## Error estructural confirmado
`lib/orbit-navigation.ts` usa clasificación por cadenas URL. Una ruta no reconocida termina por defecto en `ACADEMIA`; `/teams/*` cae en `EQUIPOS` incluso cuando contiene `academy`, `impact` o `onboarding`. Ejemplos a mapear explícitamente: `/asistencia` -> S06, `/plan-90` -> S04, `/one-on-one` -> S05, `/talent/operaciones` -> S08, `/teams/:id/academy` -> S01, `/teams/:id/impact` -> S07, `/detroid/*` -> S02. Sustituir heurística por un registro declarativo de rutas con parámetros y prioridades comprobados por tests.

## Contratación por capacidades, no por pestaña
Modelo de registro objetivo:
```
suite_id
module_id
feature_id             # estable, p.ej. workforce.clock_in.record
display_name, description, icon, route, aliases
scope                  # personal | team | organization | operator
roles_allowed          # autorización por función
dependencies           # feature IDs previos y/o permisos/datos
rollout_status          # live_verified | qa | code_only | planned | disabled
feature_flag
entitlement_key         # si requiere módulo comercial
plan_inclusions         # fuentes aprobadas, sin inventar precios
billing_owner           # base | commercial | talent | opportunity | contract | none
metering_key            # consumo si corresponde
required_data_access    # tenant, user, reporting scope
translations            # es/en/pt/fr
```
El sistema resuelve **suscripción/contrato vigente + derechos + asiento aplicable + rol + alcance multiempresa + flags + estado de publicación** en backend/RLS; luego la UI presenta solo destinos realmente disponibles. Una suite puede contener funciones de Free, Starter, Pro, Enterprise o add-ons sin duplicarse. Un cliente puede adquirir **módulos completos** o paquetes de funciones previamente definidos cuando su modelo comercial esté aprobado. No cobrar por certificados de emisión reglada ni por capacidades incluidas en el plan.

**Conservar contratos existentes.** No alterar cargos, Price IDs ni suscripciones Stripe Live; no vender módulos sin precio aprobado; no activar automáticamente funcionalidades incompletas. Mantener Talent y Oportunidades en sus flujos actuales hasta reconciliar la orquestación comercial. Los precios vigentes deben obtenerse de fuentes autorizadas, nunca de esta taxonomía.

### Paquetes comerciales futuros (sin precios ni inclusiones definitivas)
- Base personal: acceso a herramientas esenciales de aprendizaje/desarrollo según planes vigentes.
- Expansiones: Academy Corporate, Prisma Advanced, Skills Intelligence, Growth & Career, People & Teams, Workforce, Business Intelligence.
- Talent: modalidad por suscripción o **On-Demand**, independiente del plan suite.
- Enterprise: paquetes/asientos contratados, con alcance acordado y derechos por empresa.
- Operación interna: nunca se oferta como add-on automáticamente.

## Dependencias críticas
- Skills depende de un catálogo canónico de competencias y evidencias, no de un curso duplicado.
- BI agrega lecturas de Academy/Prisma/Skills/People/Workforce con umbrales, autorización de alcance y procedencia; no fabrica métricas.
- Workforce requiere organización, empleado, reglas y registros; su configuración no puede otorgar acceso a empleados ajenos.
- Talent requiere consentimiento y separación de datos de candidatos; compra por empresa/servicio y facturación aislada hasta unificar.
- Nara recibe solo capacidades y contextos concedidos; no debe elevar privilegios ni cruzar tenants.
- La comercialización de nuevas funciones requiere readiness técnico y aprobaciones comerciales, no solo su aparición en el menú.

## Plan de implementación sin romper producción
**Fase 0 — inventario operativo:** volcar `app/**/page.tsx`, menús y endpoints en registro canónico; marcar cada función (activo confirmado, QA, código, planeado), responsable, permisos, dependencia y plan actual. Resolver duplicados y colisiones de nombre.

**Fase 1 — navegación y experiencia:** introducir `suite-registry` y `route-to-feature`; reemplazar agrupación URL de `orbit-navigation`; usar ese origen para escritorio/móvil/buscador/breadcrumbs, conservando rutas y guards. Sin cobros ni modificaciones SQL.

**Fase 2 — catálogo de permisos:** mapear cada feature al entitlement y rol real; añadir pruebas contractuales, multiempresa y permisos; usar `commercial-catalog` como oferta, sin conceder acceso desde frontend. Migración/backfill idempotente si procede, con auditoría y rollback.

**Fase 3 — planes y marketplace:** vista «Mi plan»/«Explorar funciones», capacidades incluidas, límites, adicionales, seats y cambios confirmados; eliminar dobles cobros; mantener Talent On-Demand autónomo. Nuevos precios y cambios Live requieren decisión explícita.

**Fase 4 — QA y publicación gradual:** tipos, unitarios, rutas, regresiones, screenshots desktop/Android, contraste claro/oscuro, cuatro idiomas, pruebas de seguridad RLS/roles, Stripe Test, E2E autenticado. Reportar PASS/FAIL/NOT RUN sin atribuir certificación ficticia. Implementar en branch/PR separados con despliegue gradual, flags y reversión.

## Criterios de aceptación
- 100 % de destinos navegables asignados a una suite, transversal o consola interna, sin rutas huérfanas ni duplicados de navegación.
- 100 % de funciones vendibles con `feature_id`, responsable, contrato/plan, rol, entitlement, dependencia, disponibilidad verificada.
- Un usuario no ve herramientas de operación interna; acceder por URL a una herramienta no concedida devuelve denegación real.
- Los usuarios existentes conservan accesos ya pagados, datos, enlaces, contratos, certificados y precios pactados.
- El cliente sabe qué incluye su plan y qué puede agregar; no ve ventas ficticias ni funciones no operativas como disponibles.
- Web/Android utilizan la misma taxonomía lógica, con presentación optimizada por dispositivo.
- Los cambios de navegación, backend y cobros se entregan separados para rastrear regresiones.

**Alcance de este documento:** propuesta e inventario inicial, NO implementación del cambio de navegación, NO modificaciones de planes, NO migraciones ni despliegue.
