> **HISTÓRICO — SUSTITUIDO EL 11/OCT/2026.** El propietario aprobó posteriormente **incluir pagos** en el borrador del lanzamiento único. La exclusión descrita abajo **ya no está vigente**. Consultar el [candidato actualizado CON PAGOS (pendientes de QA)](RELEASE_CANDIDATE_WITH_PAYMENTS_GATED_20261011.md). **No se han autorizado cargos reales ni un despliegue inmediato.**

---

# Garciloga · candidato en borrador, sin cambios de pagos · 11 octubre 2026

**Instrucción expresa del propietario:** «Pon en borrador listo para despliegue excepto pagos». Interpreta *listo para despliegue* como **paquete candidato preparado para las comprobaciones finales**, no como release ejecutado ni como autorización para saltar los bloqueos pendientes. Mantener la PR [#49](https://github.com/Garciloga/codezero/pull/49) en estado **DRAFT** y hacer un **solo despliegue** cuando el alcance seguro esté certificado.

## Alcance preparado para el próximo lote

| Área | Preparación y estado |
| --- | --- |
| Seguridad y estabilidad | Corrección de espera Firefox y limpieza de tipos temporales Next en CI. En el SHA de referencia `bd0fe26e01f8b8cf5bb7e5dd3922554b02991837`, [CI](https://github.com/Garciloga/codezero/actions/runs/38182898563) y [Security](https://github.com/Garciloga/codezero/actions/runs/38182898565) fueron **SUCCESS**, incluidos Chromium, Firefox y WebKit. Tras editar este documento se deberá repetir la verificación del **SHA final**. |
| Roles/permisos | Código de control, pruebas de denegación, revocación, aislamiento y tratamiento de invitación HTTP 429 incluidos en PR #49. **No activar** el centro interno: no existen todavía sus tablas productivas ni QA con dos organizaciones reales. |
| Finanzas México | Corrección de presentación que oculta ISR corporativo del 30 % para el perfil fiscal provisional de persona física, manteniendo todo el centro desactivado. **No presentar** cálculo tributario como dictamen; falta contador. |
| Evaluaciones y formaciones | Doce programas en borrador/Coming soon, 246 unidades y 1,230 prácticas inventariados en documentación académica. Los nueve casos finales A1–A9 obtuvieron conformidad **editorial**, no certificación técnico-académica, traducción nativa ni conexión real al progreso. Mantener la activación prohibida. |
| Documentación y ayuda | Guía empresarial, FAQ, fichas, textos de lanzamiento y novedades conservados en borrador. Materiales ya fusionados a `main` no se volverán a contar ni a integrar por duplicado. Publicar sólo afirmaciones verificadas de funciones activas. |
| Android | APK debug 1.0.2 compilado en [Actions](https://github.com/Garciloga/codezero/actions/runs/38163520802). Mantener beta/Coming soon, sin distribuirlo como APK firmado de producción o Google Play hasta QA físico. |
| Web pública | [Health](https://codezero-nine.vercel.app/api/health), catálogo y guía empresarial respondieron HTTP 200. Rutas internas aún 404 e inspector académico requiere login; esta comprobación no sustituye QA en cuentas reales. |

## EXCLUSIÓN OBLIGATORIA: PAGOS

- **Fuera del alcance de este candidato:** cambios a Stripe, checkout, Customer Portal, webhooks, suscripciones, planes/anualidades, precios, facturación automática, pago de asientos y reembolsos; no se ejecutará ningún cobro (ni de prueba ni real) ni se modificará configuración o secretos de Stripe.
- **Sin efecto retroactivo:** **no desactivar ni alterar las funciones de pago que ya existan en producción**. El objetivo es dejar *fuera del nuevo despliegue* cualquier modificación de pagos.
- Inventario de diff de la PR #49 antes de este documento: `.github/workflows/ci.yml`, `app/api/internal/staff/route.ts`, `app/internal/finance/page.tsx`, docs de RLS/release, `scripts/role-training-browser-check.mjs` y tests de roles/RLS; **no incluye archivos de checkout, Stripe, webhooks ni planes**. Verificar de nuevo el diff al cierre.

## Correo y autenticación

Aunque los pagos son la única exclusión nueva expresamente indicada, **SMTP sigue no certificado**: dominios Resend no verificados y límite Supabase Auth 429 observado. Conservar FreeDNS+Resend como borrador; no enviar correos de prueba ni anunciar invitaciones fiables hasta configuración y validación del remitente. El manejo de errores HTTP 429 sí puede permanecer como corrección de código detrás de sus controles.

## Pruebas que NO están certificadas y no deben activar funciones

- [ ] Dos organizaciones reales con perfiles owner/manager/learner/archivado y verificación efectiva de rutas, RLS, API, revocaciones y auditorías.
- [ ] Progreso académico real, escalación de dificultad, revisión de entrega y rúbricas de los nueve capstones, decisión de liberar las doce formaciones y traducciones EN/PT/FR.
- [ ] Migración/rollback seguro en base aislada para finanzas internas y consolidación de políticas RLS; no insertar SQL de `supabase/drafts` en `supabase/migrations` sin evidencia.
- [ ] Dictamen profesional sobre régimen SAT de persona física, CFDI, IVA, ISR y retenciones. No calcular ni exhibir retenciones fiscales definitivas.
- [ ] QA Android en teléfono, accesibilidad/TalkBack, login, preferencias, idiomas, múltiples organizaciones, firma y distribución release.
- [ ] Restauración integral de respaldo (Supabase Auth, Storage y datos), rollback y revisión de variables de Vercel.
- [ ] Correo SMTP y pagos: **excluidos del alcance de validación solicitado**, por lo que no se marcan PASS ni FAIL.
- [ ] CI + Security + Chromium + Firefox + WebKit del **SHA final** después de preparar el candidato, revisión del diff sin pagos, smoke productivo y acta final de despliegue.

## Reglas del lote único

1. Mantener el estado **«Borrador · candidato empaquetado, pendiente de puertas finales»**; evitar la etiqueta «producción lista» para funciones incompletas.
2. No cambiar flags: `GARCILOGA_INTERNAL_CENTER_ENABLED` permanece apagado; asignación de cursos sandbox-only; nuevas rutas Coming soon no habilitadas. No aplicar nuevas migraciones.
3. Mantener separados los contenidos de marketing, anuncios, APK y correos no certificados.
4. Cuando y sólo cuando la candidata **sin pagos** cumpla sus puertas obligatorias, hacer revisión final de SHA/PR y liberar un único despliegue seguro. Si alguna función no pasa, mantenerla desactivada y anunciar exclusivamente las mejoras validadas.
5. Actualizar documentación oficial de producto, misión/visión, cambios, ayuda y marketing con *lo efectivamente desplegado*.

**Referencia de control:** [issue #50](https://github.com/Garciloga/codezero/issues/50), [matriz de validación](https://app.notion.com/p/3f652732bf94812ca277ece44ef62475), [operación y control](https://app.notion.com/p/3f152732bf9481fab66ad7ab575c6b3b). **No deploy, merge, compra ni escritura de DB autorizados por este documento.**
