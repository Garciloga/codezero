# Garciloga · Ocho oportunidades conectadas · Zona de abordaje

> Actualización de contexto · 2 de noviembre de 2026: las ocho entradas descritas están presentes en main en el corte b4fe1e75. «Zona de abordaje» y las restricciones siguientes corresponden al registro original, no a una lectura actual de producción. Esta nota no declara aprobadas las E2E pendientes. Consultar [inventario actual](../platform/PLATFORM_OVERVIEW_20261102.md).
Corte: 2026-11-02. Rama de trabajo separada de `main`. **DRAFT / no fusionar ni desplegar a producción** antes de pruebas.

## Alcance real de esta entrega

| # | Oportunidad | Entregado en esta rama | Límite actual |
|---|---|---|---|
| 01 | Primeros 10 minutos | Selector de objetivo en `/experiencia` y recorrido contextual de cuenta en `/primeros-pasos` | No persiste una marca de finalización; añadir seguimiento opt-in tras autorizarlo |
| 02 | Diagnóstico profesional | Autoexploración accesible sin almacenamiento + `/mi-diagnostico` con competencias y evidencias de cuenta | No es diagnóstico psicométrico ni evaluación validada; reutilizar después el diagnóstico público existente `/diagnostico` bajo su flag |
| 03 | Demo empresarial | Empresa ficticia de cinco personas, tres vistas, indicadores y navegación | Datos 100% ficticios; nunca afirmar que los porcentajes provienen de empleados reales |
| 04 | Prisma | Inserta `PublicPrismaTree` con motor de decisiones existente | Demo ficticia; los casos privados y sus permisos no se alteran |
| 05 | Acciones para líderes | `/teams/[organizationId]/insights` con recomendaciones deterministas y procedencia, alimentadas por `loadMonthlyReport` | Solo lectura y agregados; incluye enlaces explícitos a asignaciones/planes de formación ya existentes, con validaciones de permisos; nunca asigna ni modifica objetivos automáticamente |
| 06 | Pasaporte | `/pasaporte/evidencias` muestra registros propios revisados humanamente | No publica evidencia ni concede certificados; conservar consentimiento independiente del portafolio |
| 07 | Informe de impacto | Reutiliza reporte PDF/CSV existente e incorpora enlace a acciones de desarrollo | No calcula ROI ni desempeño laboral; informe basado en evidencias de aprendizaje |
| 08 | Centro de confianza | `/confianza` y enlaces de navegación pública | Redacción orientativa; privacidad/condiciones oficiales en sus páginas existentes |

## Seguridad y principios

1. **Aislamiento**: las funciones de recomendación no reciben árboles privados ni perfiles individuales. El backend llama a `loadMonthlyReport`, que valida organización, rol y lectura bajo RLS; no se usa service role en rutas nuevas.
2. **No diagnósticos artificiales**: una autopercepción de 0–3 no es nivel certificado. No se almacena ni transmite desde el navegador.
3. **Sin inferencias laborales**: promedios de simulaciones y evidencia no miden productividad ni determinan promoción/despido. Recomendaciones explicables y bajo control humano.
4. **Privacidad**: historial de pasaporte propio, sin acceso público y sin compartir. El portafolio sigue siendo una decisión voluntaria independiente.
5. **Demo**: nombres y porcentajes completamente ficticios, siempre marcados como tales.
6. **Accesibilidad**: botones de 44px, `aria-pressed`, control por teclado, `fieldset`/`legend`, estados anunciados, adaptación 320px, sin animación obligatoria.
7. **Sin side effects**: no se toca producción, Stripe, usuarios QA ni migraciones; no se generan cargos.

## Pruebas y aceptación requerida antes de fusionar

- Unitarias: `node --experimental-strip-types --test tests/skills-intelligence-*.test.mjs`.
- Ejecución completa de `npm run typecheck` y `npm run prebuild` en SHA de rama; usar Preview aislada.
- Playwright: recorrido 320px/390px/desktop, claro/oscuro; selector, autoexploración con valores inválidos y reinicio, tres perspectivas, árbol y rutas.
- Usuario anónimo: experiencia y confianza accesibles; `/teams/[organizationId]/insights` sin acceso.
- Usuario de empresa A: rol learner no puede ver `insights`; manager de A ve solo miembros autorizados; manager de B no puede solicitar reportes de A.
- Supabase: fallar cerrado ante consultas incompletas/error y conservar «sin evidencia»; no representar `NULL` como 0.
- Validar CSV/PDF actual bajo los mismos permisos y cotejar sus cifras contra recomendaciones.
- Pasaporte: solo el propio usuario; ausencia de evidencias y error de DB se tratan de forma diferente.
- Revisar traducciones ES/EN/PT/FR de nuevas cadenas antes de exposición comercial.
- Validar términos de privacidad, visuales, contrastes y control editorial.
- CI/Security deben ejecutar sus **steps** y dar PASS. GitHub Actions estaba bloqueado en el corte; Vercel READY no lo sustituye.

## Siguientes fases para capacidades avanzadas, no incluidas todavía

- Persistencia opt-in de onboarding y diagnóstico con consentimiento y RLS; evaluación inicial basada en ejercicios reales, rúbricas revisadas y comparabilidad temporal.
- Recomendaciones de líder convertibles en propuestas de actividades asignables, con aprobación/registro/auditoría, nunca automáticas.
- Exportación del pasaporte autorizada por el titular, enlace revocable y límites de accesibilidad.
- Reportes de cohortes y comparativas temporales con trazabilidad y conteos mínimos de privacidad.
- Catálogo de casos Prisma por puesto con cobertura editorial, revisión de consecuencias y pruebas de motor.
- Auditoría del centro de confianza contra privacidad, términos y versión desplegada.

## Integración

No se incluyen nuevas migraciones ni secretos. Este PR puede revisarse sin afectar la facturación del 03/nov. La decisión de fusión queda condicionada a pruebas funcionales, de seguridad, de accesibilidad y validación de claims. 

## Navegador y QA aislado

Se añade `playwright.skills-intelligence.config.mjs` con pruebas del recorrido anónimo, autoexploración, vistas empresariales, motor Prisma y cierre de sesión en exportación privada. No se ejecuta contra producción.

```bash
GARCILOGA_SKILLS_QA_URL=https://<preview-aislada>-codezerov1.vercel.app npx playwright test --config=playwright.skills-intelligence.config.mjs
```

El target debe ser local o una Preview de Vercel con hostname de despliegue de `codezero`. Si la Preview está protegida, configurar acceso de pruebas autorizado antes de ejecutar. Los tests no implementan bypass ni se ejecutan sobre datos privados reales. Los resultados de E2E auténticas permanecen pendientes hasta que se ejecuten y documenten.

