# Zona de abordaje activa — Garciloga 360°

Corte: 2026-10-24 · Repositorio: Garciloga/codezero · PR de integración: #234

## Estado vigente

**2 candidatos de cambios de producto en Zona (#232 y #233); 0 candidatos certificados para despliegue.** El PR #234 permanece en **borrador, sin autorización de fusionar a `main` ni desplegar producción**.

El PR histórico #76 y las entregas #229, #230 y #231 ya están fusionados/publicados y **no se reincorporan**. La zona nueva partió de `main` y solo recibe cambios nuevos explícitamente seleccionados.

## 1. Ajustes visuales de escritorio y legibilidad — fuente PR #232

**Ingreso autorizado por el propietario el 24/oct/2026.** PR #232 fusionado **solo a la rama de Zona** `release/zona-de-abordaje-20261024-limpia` (merge commit `3dc329dccd0d06f0b3a6333b0eb6de9497a3e15c`). No se fusionó a producción.

- Escritorio: mayor aprovechamiento del viewport en el shell autenticado y ancho completo para `/inicio` y vistas `gx-page`.
- Modo claro: texto legible en las tarjetas de continuación de ruta y práctica, preservando los tokens personalizados.
- Menú lateral compacto: ancho de 76 px, isotipo real, navegación centrada y búsqueda sin etiquetas recortadas.
- Archivos admitidos (4): `app/desktop-readability-fix-20261024.css`, `app/layout.tsx`, `app/components/vivo-shell.tsx`, `tests/desktop-readability-20261024.test.mjs`.
- Alcance técnico: frontend autenticado; sin migraciones, pagos, cambios en Supabase, correo o binarios móviles.
- **QA pendiente**: typecheck, test Node de regresiones, visual PC 1280/1440/1920 px, móvil 390 px, contraste WCAG AA claro/oscuro, teclado, y ausencia de desbordamiento horizontal.
- **CI**: en PR fuente hubo fallos sin trazas utilizables (`steps: []`, logs no disponibles). No equivalen a validación del código.
- **Plan de reversión**: revertir el merge de #232 en la rama de Zona antes del release, o revertir el commit del lote si llegara a desplegarse con aprobación.

## Puerta de salida

El ingreso a Zona **no certifica ni autoriza el despliegue**. Exigir QA y build de la **SHA exacta del paquete integrado**, revisión de seguridad y accesibilidad, contraste, comprobación de no regresiones, y autorización expresa del propietario para publicar el lote. Vercel tiene `git.deploymentEnabled=false`; no solicitar deploy automático.

## Fuera de Zona

El resto de desarrollos no admitidos permanece fuera de Zona en el PR #235 («Sala de espera»). El PR #233 ya ingresó como candidato según el registro siguiente, sin certificar ni desplegar. Evitar duplicados y código ya publicado.

## Archivo histórico

- Historial de release anterior: PR #76 y `docs/qa/garciloga-360-redesign/production-20261024/CHECKPOINT.md`.
- Regla histórica: `docs/operations/drafts/ZONA_DE_ABORDAJE_20261013.md` (registro de época, no estado vigente).

## Admisión solicitada · 24 oct 2026 · PR #233

**Origen:** [#233](https://github.com/Garciloga/codezero/pull/233) · `fix/recorrido-mobile-assets-20261024` · commit `64e98abbe9f3f407d7e7d1057b7bbdaaf07ed7b2`.

**Cambio integrado como candidato, NO como release certificado:** rutas absolutas de `/recorrido/styles.css` y `/recorrido/app.mjs` para corregir carga de diseño y JavaScript con URLs limpias; navegación táctil y jerarquía móvil de los seis módulos; test para URLs con y sin barra final. Exclusivamente: `public/recorrido/index.html`, `public/recorrido/styles.css`, `tests/recorrido.test.mjs`.

**Coexistencia:** la Zona ya contiene un candidato UI #232. No se duplican archivos ni se incluyen otros PR.

**Puertas pendientes para #233 y el lote combinado:** `npm run test:visual`, `npm test`, `npm run typecheck`, `npm run build`, inspección de assets HTTP reales en /recorrido y /recorrido/, QA visual Android (pantallas 320/360/390/412px), escritorio, enlaces, modo claro/oscuro, seguridad del laboratorio sin backend, validación de cambios integrados en SHA final y plan de reversión. Queda en **DRAFT / NO MERGE / NO DEPLOY**; el permiso para meterlo en Zona no es aprobación de publicar.

**Rollback:** revertir el commit de incorporación de #233 antes de fusionar o excluir los tres archivos del candidato; no se requieren migraciones ni activaciones de Stripe, correos o proveedores.
