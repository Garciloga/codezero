# Garciloga Talent · Nuevas modalidades On Demand (2026-11-04)

## Tres modalidades bajo la marca Talent
1. **HeadHunting On Demand:** servicio dirigido por Garciloga. Una o dos vacantes por cuenta, honorarios de éxito expresos en la cotización. Presentación objetivo de 3–5 candidatos con consentimiento por vacante en 30 días naturales **desde el inicio operativo confirmado por Garciloga**, después de aprobar viabilidad y aceptar condiciones. No se promete contratación.
2. **Talent On Demand:** herramientas de evaluación y entrevistas por proyecto/vacante, sin suscripción. Cotización previa, sin acceso a un directorio de candidatos ni bolsa de trabajo.
3. **Talent Empresarial:** suscripciones y equipos existentes sin alterar sus permisos ni precios.

## Alcance implementado en esta rama
- Landing pública Talent con 3 propuestas y CTA a cuenta autónoma; acceso con Auth existente, sin necesidad de comprar módulos de la suite.
- Cuenta empresarial independiente con responsable, datos fiscales e identidad verificable por correo confirmado.
- Briefing exhaustivo de vacantes (área, salario, confidencialidad, competencias, actividades, objetivos, entrevistas, cultura, disponibilidad, etc.).
- Hasta dos solicitudes activas por cuenta, idempotencia de solicitudes, base de datos con RLS denegada a acceso SQL directo, datos filtrados por dueño autenticado.
- Bandeja Harkat exclusiva del propietario, cotización expresa por modalidad, aceptación auditable, inicio de búsqueda controlado, fecha objetivo.
- Preferencias privadas de entrevista por expediente aprobado: disponibilidad, entrevistadores, zona horaria y enlace empresarial validado (Google Meet, Microsoft Teams, Zoom u otro HTTPS). Vista de propietario en Harkat; no genera citas ni invitaciones automáticas.
- Flags seguras: `TALENT_ENABLED=1` y `TALENT_ON_DEMAND_ENABLED=1`.
- Sin publicación de candidatos, sin cobros automáticos, sin plan Enterprise adjudicado por esta modalidad.

## Trabajo pendiente obligatorio antes de activar comercialmente
- Aplicar `supabase/manual/20261104_talent_on_demand_v1.sql` a QA y validar esquemas, RLS, idempotencia, roles y controles multiempresa.
- Integrar el flujo de consentimiento específico al cliente, scorecards, entrevistas, selección, contratación verificada y cumplimiento del compromiso real de presentación de candidatos.
- Vincular con Harkat y Stripe Test/Tax: facturación de éxito tras contratación, facturas CFDI, webhooks e idempotencia; activar Live únicamente con aprobación y controles.
- Textos finales de términos y de privacidad revisados jurídicamente antes de ofrecer garantía comercial.
- Verificar `npm run typecheck`, `npm run build`, pruebas de seguridad y browser/E2E; reportar PASS solo con evidencias.
- En caso de migración ya aplicada en QA, comparar el estado real: no sustituir columnas destructivamente. Crear una migración incremental para `started_at`.

## Calidad
E2E es recomendado y no bloquea por sí solo según `QA_E2E_POLICY.md`; migraciones o seguridad con fallas sí bloquean la aplicación. Esta rama no habilita cobros reales ni implica producción desplegada.
