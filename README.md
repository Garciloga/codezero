# Garciloga

**Workforce Development & Skills Intelligence Suite.** Plataforma de desarrollo profesional que conecta formación por puesto, práctica de decisiones, evidencias y acompañamiento de equipos.

Sirve a personas que buscan desarrollar habilidades, líderes que acompañan equipos y organizaciones que necesitan orientar su formación. Programación, datos e integraciones son una especialización complementaria; no son un requisito para comenzar.

## Capacidades y referencias

| Área | Función | Entradas |
| --- | --- | --- |
| Formación por puesto | Temarios, lecciones, evaluaciones, proyectos y práctica contextual | /programas, /positions, /role-training |
| Prisma | Decisiones, consecuencias simuladas, reflexión y trayectorias | /detroid, /detroid/temporadas |
| Competencias y evidencias | Competencias revisadas, entregables, portafolio y logros | /competencies, /portfolio, /pasaporte |
| Desarrollo continuo | Plan de 90 días, Radar profesional y evolución | /plan-90, /radar-profesional, /mi-evolucion |
| Suite de desarrollo | Diez entradas a planificación, academia, conversaciones, mentoría, incorporación, 1:1, impacto, proyectos, campañas y movilidad | /suite-desarrollo |
| Empresas | Jerarquía, personas, formación propia, asignaciones, planes, competencias y reportes | /teams, /inicio?vista=empresa |
| Inteligencia empresarial | Mapa de talento, fortalezas observadas y recomendaciones de formación | /teams/{id}/organization, /teams/{id}/insights |
| Operación de Garciloga | CRM, clientes, finanzas, conciliación, soporte, uso y respaldos | /admin, /admin/direccion, /internal |
| Experiencia y acceso | Web adaptable, instalación desde navegador Android e idiomas ES/EN/PT/FR | /descargas, app/inicio/, lib/localization/ |

Estas referencias describen implementación. Cada ruta conserva sus controles de sesión, cuenta, plan, organización, rol y activación. La presencia de código no demuestra acceso universal ni una E2E aprobada en producción.

## Puestos del catálogo público

La fuente es [published.json](lib/position-curricula/published.json). El corte editorial del 2 de noviembre de 2026 contiene nueve programas:

- Customer Success
- Onboarding Specialist
- Account Manager
- Customer Support
- Tech Support
- Key Account Manager
- Product Specialist
- Project Manager
- Managers y Team Leads

Los conteos de niveles, lecciones y proyectos se derivan con `positionProgramTotals`. La ampliación de Prisma a 16 posiciones es un catálogo diferente que sigue en QA privada; véase el [complemento por puesto](docs/prisma-evolution/COMPLEMENTO-72-POR-PUESTO-20261102.md).

## Dashboards

- **Personal:** ruta, siguientes actividades, competencias, evidencias, cursos, avisos y analítica propia.
- **Team Leader:** progreso y asignaciones dentro de su alcance; acompañamiento y estructura de equipo.
- **Empresa:** mapa de talento, desarrollo por equipos, competencias y reportes autorizados.
- **Plataforma:** clientes, uso y operación, con autorización independiente de los datos de aprendizaje.

La guía desplegable por vista utiliza `lib/platform-value.ts`. La presentación pública no enlaza herramientas internas, QA ni capítulos futuros.

## Valor comercial

Garciloga une responsabilidades del puesto, práctica contextual y evidencias revisadas. Una persona puede explicar sus aprendizajes y orientar próximos pasos; una organización puede estructurar su formación y preparar conversaciones de desarrollo.

Los beneficios son objetivos de uso, no garantías de ingresos, empleo, retención, productividad o retorno financiero. Los resultados simulados se distinguen de los datos observados; completar actividades y obtener certificados mantienen requisitos diferentes. Precios y límites se consultan en /pricing y en el contrato vigente.

## Desarrollo

Stack: Next.js, React, TypeScript, Supabase y Stripe; despliegue conectado con Vercel. Usa Node compatible con las dependencias de `package-lock.json`.

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Configura las variables de `.env.example` con los servicios autorizados para tu entorno. Revisa la secuencia completa de `supabase/migrations/` y los procedimientos de despliegue; la migración inicial por sí sola no representa el esquema actual.

Nunca expongas claves secret/service role, credenciales de pago o tokens en el navegador, documentación o registros. La autorización de datos y consumo se conserva en servidor y base de datos.

## Validación

```bash
npm run typecheck
node --experimental-strip-types --test tests/platform-value.test.mjs
npm run test:portal
npm run test:growth-suite
npm run test:prisma-positions
npm run build
```

El build ejecuta las comprobaciones de `prebuild`. Para recorridos autenticados, pagos y privacidad multiempresa, usa los workflows y configuraciones Playwright correspondientes con evidencia del SHA exacto.

## Documentación

- [Inventario funcional y comercial](docs/platform/PLATFORM_OVERVIEW_20261102.md)
- [Entradas de la aplicación revisadas](docs/platform/ROUTE_INVENTORY_20261102.md)
- [Uso de la plataforma](docs/PLATFORM_USAGE.md)
- [Currículo por posición](docs/POSITION_CURRICULUM.md)
- [Inteligencia empresarial](docs/enterprise-intelligence-v1.md)
- [Oportunidades de lanzamiento](docs/launch-opportunities/README.md)

Los documentos históricos conservan el contexto de su entrega. El estado actual requiere contrastar código, configuración y evidencia de la versión desplegada.

