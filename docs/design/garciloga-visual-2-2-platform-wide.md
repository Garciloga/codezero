# Garciloga Visual 2.2 — Cobertura transversal PC, web pública y Android

Fecha: 4 de noviembre de 2026  
Rama: `feat/visual-2-2-platform-wide-20261104`

## Problema observado
Visual 2.0 y 2.1 mejoraron componentes compartidos y profundizaron especialmente en Time Tracking, pero hay múltiples módulos con CSS propio. Si solo retocamos `.card` y `.btn`, no se ve un acabado consistente en páginas de contenido/operación específicas. El objetivo es dar calidad visual a **todo el ecosistema** sin cambiar su arquitectura ni las reglas de negocio.

## Frentes de esta entrega
1. **Shell privado y todas las pantallas que usan el diseño común:** `app/visual-2-2-enterprise-wide.css` — tarjetas `card`, paneles `gx-panel`, widgets, academia, formularios, navegación, filtros, tablas y tablas de datos empresariales. Utiliza variables de Apariencia configuradas por el usuario. No recolorea los mapas de calor ni estados de riesgo.
2. **Web pública y comercial:** `app/visual-2-2-public-experience.css` — home, soluciones, precios, Talent comercial, formularios de contacto e inicio de sesión. Jerarquía editorial, tarjetas y botones; respetan fondo, logo, hero oscuro y contraste de marca.
3. **Android, PWA, tabletas y móvil web:** `app/visual-2-2-mobile-parity.css` — anchura útil, espaciado, controles táctiles, formularios a 16px, safe-area y tablas con scroll interno. No modifica la navegación flotante.
4. **Módulos que no heredan bien los estilos comunes:** ajustes locales solo CSS en:
   - `enterprise-suite-360.module.css` (Suite 360°),
   - `talent/operaciones/panel.module.css` (Talent),
   - `bi-dashboard.module.css` (Inteligencia Empresarial),
   - `ops.module.css` (Operación empresarial),
   - `experience-surface.module.css` (Experiencia/PRISMA),
   - `headhunting.css` (Harkat Headhunting).

## Invariantes
- Logo propuesta F y colores Garciloga intactos.
- Apariencia claro/oscuro y color personalizado intactos.
- Sin cambios a TypeScript de negocio, rutas, autenticación, permisos, Stripe, cálculos, contratos, evaluaciones, checadas ni datos SQL.
- Sin nuevas dependencias, tipografías remotas, recursos externos ni imágenes de marca.
- Sin `overflow-x:hidden` global, sin `!important` masivo, sin `scale` y sin animación forzada.
- Se conservan los colores semánticos de desempeño y alertas.
- Los estilos móviles usan `min-height` táctil, `prefers-reduced-motion` y `forced-colors`.

## Verificación
`tests/garciloga-visual-2-2-platform-wide.test.mjs` se integra en `prebuild` y `test:visual`. Valida importación ordenada, CSS balanceado, cobertura por dominios y salvaguardas de móvil/accesibilidad.
El build Vercel `READY` confirma compilación y pruebas que ejecuta el build; **no demuestra validación ocular pixel-perfect ni pruebas autenticadas en cada página**.

## Checklist de aceptación manual
- Desktop 1280, 1440 y 1920px, zoom 100 %: Inicio, Suite 360°, administración, Harkat, Talent, BI, Finanzas, Ajustes, Asistencia y página pública.
- Android móvil 360/390/430px y tablet: menús, botones, tarjeta Clock In, calendarios, formularios, tablas desplazables dentro del módulo.
- Apariencia clara, oscura y personalizada: texto, botones, estados de error, tarjetas, SVG/heatmaps y foco de teclado.
- Verificar que login, invitaciones, pagos y cálculos no están afectados (la capa no cambia estas funciones).
- Si surge un defecto específico, revertir la regla pertinente sin modificar el motor funcional.

## Alcance y límites
Esta entrega tiene cobertura **transversal** de superficies compartidas y seis familias de módulos con estilo local. Algunos componentes altamente especializados (gráficos, mapas, simulaciones y canvas con CSS Modules propios) conservan deliberadamente su geometría/colores. No afirmar que cada pixel de cada ruta privada fue inspeccionado si no se hizo una prueba autenticada real.
