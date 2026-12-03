# Garciloga 360° — corte de preparación de Evaluaciones externas y Screening

**Fecha del corte:** 2026-11-21 (MX). **Estado: PRELIBERACIÓN PARCIAL; no certifica acceso comercial ni autoriza despliegue.**

## Evidencia revisada de QA y producción

- Ejecutado en **garciloga-qa** el SQL reversible `docs/certification/qa/02-pruebas-funcionales-autorreversibles.sql` de esta rama: el servidor devolvió intencionalmente `ERROR P0001: CERT_RESULT pass=41 fail=0 | todo OK; cambios revertidos`. El error final es el mecanismo de rollback del ensayo, no un FAIL.
- Comprobado después: no quedaron organizaciones `CERT Org A` ni `CERT Org B` en QA.
- Inspección de seis tablas sensibles en QA (`perf_360_purchased_cycle_credits`, `perf_external_invitations`, `perf_external_submissions`, `screening_cases`, `screening_checks`, `screening_evidence_files`): **6/6 con RLS activado**, lectura de `anon` prohibida en todas e inserción directa de `authenticated` prohibida en todas. Las puntuaciones individuales externas tampoco conceden `SELECT` directo a `authenticated`.
- Inspección independiente mediante `md5(pg_get_functiondef(...))` confirmó **7/7 coincidencias de definición QA ↔ producción** en las funciones: `codezero_private.perf_360_roster_count`, `codezero_private.screening_is_admin`, `public.commercial_plan_test_order_create`, `public.perf_external_invite_create`, `public.perf_external_submit`, `public.screening_case_create` y `public.screening_check_update`. No supone que todas las migraciones hayan sido instaladas formalmente en el historial ni que producción esté certificada.

## Implementación adicional preparada en esta rama

- En `app/screening/[caseId]/page.tsx`, con consentimiento concedido y expediente no suprimido: enlaces externos a CURP, semanas cotizadas IMSS, cédula profesional SEP y Google Maps para consulta manual sin prellenar direcciones.
- Enlaces con `target="_blank"`, `rel="noopener noreferrer"` y `referrerPolicy="no-referrer"`, sin enviar datos del candidato por parámetros URL.
- Avisos explícitos de que Garciloga no consulta autoridades automáticamente, que el domicilio declarado no acredita residencia y que antecedentes penales solo proceden bajo supuestos legales específicos.
- Copia traducida en ES, EN, PT y FR; guía `verificacion-de-antecedentes` de Nara ampliada y una nueva pregunta de cobertura.
- Prueba de contrato en `tests/screening-official-resources.test.mjs` creada; **Node suite NOT RUN** por falta de runner/contenedor con la versión y árbol completo del proyecto.

## Estado de integración GitHub

- PR #742 y PR #747: fusionados previamente.
- PR #745 (navegación por plan), #746 (ciclos 360° + Screening) y #748 (guías + hardening): **sincronizados cada uno contra el mismo main actual** con commits de reconciliación; GitHub reconoce los tres como individualmente fusionables.
- Los tres PRs comparten archivos (`app/layout.tsx`, `app/components/vivo-shell.tsx`, corpus y modelo de Nara, guías, textos y algunas acciones de 360°). **La compatibilidad individual con main no demuestra que los tres cambios funcionen juntos.** Requieren reconciliación cruzada y pruebas de integración.
- En PR #745 se reforzó después la navegación para utilizar el permiso `screening` consultado por servidor, además de la bandera; se añadió prueba de regresión. No hay merge a main en este corte.

## Bloqueos pendientes para liberación comercial

1. Composición del paquete único de las tres ramas, resolviendo divergencias en la reclamación de ciclos 360°, navegación, Nara y uso correcto del roster licenciado; ejecutar **TypeScript, build y pruebas de contrato** sobre esa composición (todavía NOT RUN).
2. Prueba manual real por rol con usuarios de QA (admin con licencia / admin sin licencia / manager / empleado / invitado externo / persona candidata), comprobando aislamiento multiempresa, revocación y privacidad.
3. Evaluación de seguridad de archivos, consentimiento y tratamiento legal mexicano; la información del enlace oficial no representa una verificación automática.
4. Aprobación comercial y prueba de pago de punta a punta en **Stripe Test**: webhook firmado, asignación de seats, créditos, cancelación e idempotencia.
5. Guías de Nara publicables y banderas revisadas solo tras aprobación de salida. **No activar Flags ni Stripe Live automáticamente.**
6. GitHub Actions actualmente no proporciona evidencia ejecutada confiable por problemas de runners; no confundir `READY` de Vercel con la certificación integral.

**Operación en este corte:** ninguna escritura SQL en producción; no cambios de Stripe, no activación de banderas, no merge a main ni despliegue.
