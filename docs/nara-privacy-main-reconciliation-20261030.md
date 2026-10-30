# Nara — Reconciliación de privacidad sobre main (30/oct/2026)

Base: 9e98c470ba1cddf220abe5fe0508f10527075e2c. Rama: feat/nara-privacy-main-reconcile-20261030. NO fusionar ni desplegar automáticamente.

## Motivo
PR #328 divergió de main (186 commits por detrás en la revisión del 30/oct). main contiene Garciloga Evolution y un nuevo modo Nara Desarrollo Profesional. Se portan solo las correcciones de traspaso y clasificación, sin reemplazar las mejoras paralelas.

## Correcciones
- Handoff explícito con fragmento no sensible #nara-draft. Visitas normales descartan drafts sin leerlos.
- Draft de otra cuenta, caducado, manipulado o storage bloqueado: formulario manual con aviso neutro.
- Categoría sin valor predeterminado y obligatoria; módulo obligatorio; hints solo desde catálogo validado.
- Componente de formulario aislado por key de usuario autenticado.
- Casos unitarios de intención, consumo de un uso y clasificación sumados a test:nara.
- Modo de desarrollo profesional de Nara conservado en app/components/nara-assistant.tsx.

## Puerta de salida
- [ ] npm ci, npm run test:nara, npm run typecheck, npm run build en SHA exacto.
- [ ] E2E autenticado PC y Android, incluyendo dos cuentas QA de empresas distintas.
- [ ] Conciliar últimos cambios de PR #328 y decidir estrategia de cierre.
- [ ] Review de FAQs vigentes y seguridad de endpoints.

Estado: desarrollo sin certificación, sin producción y sin cambios de Stripe o SQL.
