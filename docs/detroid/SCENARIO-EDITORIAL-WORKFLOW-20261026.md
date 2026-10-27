# Detroid · Flujo editorial corporativo aislado · Bloque C

Fecha: 26 octubre de 2026. Candidato del laboratorio corporativo G17/E5. Extiende el PR auxiliar #268, dirigido a `detroid` (#262) y ambos en DRAFT. **No fusionado ni desplegado.**

## Frontera de esta entrega

- `lib/detroid/scenario-editorial-workflow.ts`: planificador puro de transiciones.
- `tests/detroid-scenario-editorial-workflow.test.mjs`: diez pruebas para permisos suministrados por servidor, revisión, versiones y estados.
- `docs/detroid/SCENARIO-EDITORIAL-WORKFLOW-20261026.md`: este contrato.

No se cambia el motor existente, interfaz, API, esquema SQL, CI, Supabase remoto, Stripe, APK ni producción. El código consume los dos auditores del mismo PR auxiliar y evita reconstruir otro motor de árboles.

## Máquina de estados

`draft` → `validated` → `in_review` → `published` → `archived`.

- `createEditorialDraft` crea **solo** una proyección de un borrador. El servicio real debe persistirla y garantizar unicidad por organización, escenario y versión.
- `edit` registra el siguiente `contentRevision` de un borrador después de la escritura confiable en la transacción. No edita ni persiste contenido.
- `validate` ejecuta los auditores de publicación y, para versiones posteriores a la primera, el auditor comparativo contra la versión publicada anterior. Bloquea efectos diferidos imposibles, cambios sin nueva versión y cualquier cambio solicitado sin nueva revisión de contenido. Advertencias requieren aceptación explícita.
- `submit_review` pasa un borrador validado a revisión, sin publicar.
- `approve` exige permiso de revisión y un revisor diferente de todos los contribuidores editoriales de esa versión. Un autor/colaborador no puede revisar su propio trabajo. La revisión queda asociada a `contentRevision`.
- `request_changes` devuelve el caso al borrador y exige incremento de `contentRevision` antes de volver a validar.
- `reopen` regresa un caso validado/en revisión al borrador e invalida cualquier revisión previa.
- `publish` exige autoridad específica y aprobación humana vigente. Un escenario publicado no admite `edit`, `reopen` o cambios de datos dentro de esta máquina.
- `archive` solo permite archivar una versión publicada sin borrar su referencia histórica.

La devolución incluye `expectedRevision`, un siguiente `snapshot` y diagnósticos opcionales sin narrativas del escenario. El cálculo es puro y no ejecuta acciones; tampoco concede competencias o certificados.

## Seguridad, atomicidad y responsabilidad de Codex

**Este módulo NO es un límite de acceso ni habilita publicación en producto.** En cada llamada, el servidor debe recuperar el estado y la definición inmutable actual, resolver identidad y membresía organizativa activa, derivar permisos confiables, comprobar que el escenario pertenece a la misma organización y ejecutar el resultado mediante compare-and-swap (`WHERE revision=expectedRevision`) en la **misma transacción** que actualiza contenido/estado y escribe un registro de auditoría. Una comparación en memoria no previene carreras entre conexiones, ni la identidad que llega de un cliente es autorización. Para publicación hacen falta además checks editoriales/rúbricas definitivos, aprobación humana y almacenamiento inmutable del snapshot publicado. Los IDs de contribuidores/revisor son información privada de auditoría y no deben mostrarse indiscriminadamente. Las transiciones duplicadas deben manejarse con idempotencia durable en el servidor; la política pura informa conflicto de revisión obsoleta.

El uso de `contentRevision` presupone un incremento estrictamente controlado por el almacén en cada cambio real de contenido. Codex debe hacer una misma transacción para asociar ese contador al contenido validado, impedir cambios posteriores bajo esa revisión y evitar confiar en el `previousPublished` recibido del cliente. No conceder permisos corporativos a partir de las banderas de prueba.

## Validación ejecutada

En un entorno Node v22.16.0 con copias de los módulos `engine`, `campaign` y auditores leídos de GitHub:

```bash
node --experimental-strip-types --test tests/detroid-scenario-*.test.mjs
# 25/25 PASS: 10 del nuevo flujo + 15 anteriores.

tsc --noEmit --allowImportingTsExtensions --module nodenext --moduleResolution nodenext --target ES2022 --lib ES2022 lib/detroid/engine.ts lib/detroid/campaign.ts lib/detroid/scenario-publication-audit.ts lib/detroid/scenario-revision-audit.ts lib/detroid/scenario-editorial-workflow.ts
# PASS sin errores.
```

**Pendiente** CI, `npm run typecheck`, build global, pruebas HTTP/servicio/SQL real, Auth/JWT/RLS de Supabase remoto, pruebas de concurrencia y navegador. No usar estas pruebas aisladas como certificación del entorno integrado.

Para Codex: mantener los tres archivos de este bloque dentro del PR #268 y compararlo contra el HEAD actualizado de `detroid` antes de integrarlo. Ejecutar pruebas y validación transversal antes de incorporar servicio, API o UI. PR #262 debe permanecer en borrador y producción intacta. **El avance original D1–D14 sigue estimado en 27%; el ampliado aún no tiene denominador validado.**