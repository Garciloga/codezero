# Orbit X · Frente 1 — Design System

- Fecha: 2026-10-28
- Repositorio: `Garciloga/codezero`
- Rama: `feat/orbit-x-f1-design-system`
- Punto de partida verificado: `22ba9176203ed9fb70023a228a993e559875f3e1` (HEAD del PR maestro #284 al iniciar).
- Destino de PR: `feat/orbit-x-integral-20261028` (DRAFT).

## Auditoría inicial (muestra verificable)

- `app/layout.tsx` importa 44 hojas CSS directamente y `app/globals.css` importa otras 24; son referencias, no necesariamente 68 archivos únicos.
- La tarjeta `.card` tiene reglas en `globals.css`, `vivo.css`, `design-system-20261022.css`, `executive-design-20261022.css` y `garciloga-unified-experience-20261024.css`. Existen cambios de borde, radio y elevación por orden de cascada.
- `garciloga-unified-experience-20261024.css` ya crea `--g26-card-*` y `--g26-shadow`, pero conserva valores antiguos fijos; `executive-design-20261022.css` mantiene otra elevación para `.card` y `.gx-panel`.
- `garciloga-animation-contrast-hotfix-20261024.css` usa reglas `!important` para corregir legibilidad. No se eliminan sin comprobar cada pantalla, variante de tema y selector afectado.
- Tipografías Inter (cuerpo) y Outfit (títulos) ya están autohospedadas por `next/font/local` en `app/layout.tsx`; los alias actuales viven en `lib/vivo-design.ts`. No es necesario duplicar cargas ni cambiar el logotipo.

## Primer cambio integrado

- `app/orbit-x-design-system.css`: capa semántica acotada a `.vivo-content` y `data-design=vivo`, con tokens de texto, tipografía, borde, superficie, elevaciones y movimiento.
- Migración progresiva sin borrar reglas históricas: las tarjetas actuales reciben alias `--g26-*` de tokens `--ox-*`. Conserva sus fondos particulares y las preferencias de color de cada cuenta.
- Ajuste no destructivo para claro/oscuro, texto secundario, estados `prefers-reduced-motion`, puntero hover y `forced-colors`.
- `app/layout.tsx`: carga la capa después de las hojas visuales históricas; los módulos de otros frentes y el branding quedan sin cambios.
- `tests/orbit-x-design-system.test.mjs`: cinco contratos de integración estática, alcance, tipografía, tema, movimiento y contraste forzado.

## Verificación y limitaciones

- Auditoría de archivos del SHA base: realizada con contenido real de GitHub.
- La validación del commit y los contratos se deben informar por separado según la ejecución real; no confundir inspección estática con `node --test`, build Next ni pruebas visuales.
- Pendiente: identificar selector por selector las sobrescrituras `!important` antes de retirar hojas antiguas. Validar casos de modo programado, paleta personalizada, componentes de rol y Android WebView.
- No se modificaron Analytics, Prisma, Detroid, navegación móvil, Android, Stripe, Supabase ni archivos del PR maestro.
- Sin merge ni despliegue; cambios exclusivamente en rama de Frente 1.

## Progreso de este frente

- Primera entrega: **20 %**, variación **+20 puntos porcentuales** desde una línea base operativa de 0 % para el Frente 1. Estimación de tareas, no certificación ni porcentaje global de Orbit X.
- Siguen pendientes: consolidación selectiva de overrides, QA visual de contrastes con navegador y revisión de estilos globales remanentes.
