# Garciloga Visual 2.0 — Auditoría inicial y plan de evolución

Fecha: 2026-11-04 · Repositorio: Garciloga/codezero · PR de Fase 1: #566.

## Propósito
Elevar la percepción de calidad empresarial, especialmente en PC, **sin cambiar la lógica ni la identidad de Garciloga**. La propuesta F del logo, el verde configurable, el contraste de marca, los modos claro/oscuro y los roles actuales son invariantes.

## Hallazgos inspeccionados en main
1. `app/globals.css` aún define primitivas iniciales (`.btn`, `.card`, `.pill`) con colores y radios genéricos. Capas posteriores las reinterpretan según Vivo y preferencias.
2. `app/layout.tsx` importa sucesivas generaciones de pulido visual y optimización móvil. Una pantalla puede heredar distintos niveles de borde, sombra y jerarquía según dónde se haya añadido su CSS.
3. Los tokens de `app/user-appearance.css` (`--user-accent`, `--user-surface`, `--user-text`, `--user-muted`) ya permiten coherencia con light/dark y colores personales. Conviene reutilizarlos en lugar de inventar nuevos colores fijos.
4. El sistema tipográfico ya incluye Inter y Outfit: no hace falta agregar tipografías ni descargas. El problema percibido es sobre todo de composición, contraste, espaciado, densidad y consistencia de componentes.
5. Hay paneles semánticos, árboles de decisión, mapas de calor y vistas empresariales complejas. Una regla global de fondo, `overflow:hidden`, colores de celdas o transformaciones grandes puede dañar información funcional.

## Fase 1 — Fundación premium desktop
Archivo: `app/premium-foundation-desktop-20261104.css`.

- Refinar tacto y geometría de tarjetas comunes, sin sobrescribir KPI semánticos ni fondos oscuros de marca.
- Unificar jerarquía tipográfica en paneles y aumentar claridad de tablas sin ocultar columnas.
- Botones con estados de foco, hover discreto y disabled intacto.
- Inputs con foco consistente y errores claramente visibles.
- Distribución de pantalla ancha a partir de 1050 px, sin modificar las dimensiones móviles establecidas.
- Respeto obligatorio de `prefers-reduced-motion`, `forced-colors`, apariencias y colores personalizados.
- Prueba estática: `tests/premium-visual-foundation-20261104.test.mjs`; ejecutada antes del build.

## Fases siguientes (se implementan como PR independientes)
**Fase 2 — Shell y navegación:** jerarquía de la barra lateral, cabecera, separación de contenido, métricas y menús. Revisar sidebar expandida/compacta, teclado, Android y modo oscuro.

**Fase 3 — Inicio y Ajustes:** widgets, encabezados, CTA, estados vacíos, filtros y formularios sin tocar los endpoints ni estados de usuario.

**Fase 4 — Consolas empresariales:** Harkat, Talent, Finanzas, Operaciones, Time Tracking y reportes. Revisar cada superficie de datos, densidad de tablas, contraste y navegación horizontal, conservando permisos y fórmulas.

**Fase 5 — Certificación visual:** screenshots y comparaciones manuales en PC (1440 y 1920 px), portátil (1280 px), tableta y Android (390 px); pruebas en modo claro/oscuro y con acentos configurados. Verificar flujos de formularios, popovers, responsive, teclado, estados vacíos y errores.

## Contrato de seguridad visual
- No modificar migraciones, consultas, contratos, Stripe, RLS, estado del negocio, rutas ni algoritmos.
- No insertar `!important` masivo, `overflow-x:hidden` global, `zoom` ni tamaños fijos que recorten datos.
- No sustituir el logotipo ni los iconos oficiales por imágenes genéricas.
- No confundir build `READY` con prueba visual autenticada y validación real de todos los módulos.
- Si aparece una regresión, revertir solamente la capa de CSS de la fase correspondiente.

## Aceptación de la Fase 1
1. Build Vercel `READY` y pruebas prebuild PASS.
2. Confirmar botones, tarjetas, inputs, tabla y textos en al menos una pantalla autenticada de PC en ambos temas.
3. Confirmar que Inicio, Ajustes, Time Tracking, Harkat y Finanzas mantienen interacciones.
4. Confirmar que la navegación Android no se recorta, que no hay scroll horizontal de página y que las tablas conservan su propio scroll.
5. Revisar con el propietario antes de fusionar/desplegar el cambio visual a producción.

## Entrega consolidada — alcance de los cinco frentes

- [x] **1. Fundación visual:** `premium-foundation-desktop-20261104.css`; botones, tipografía, superficies, formularios, tablas y tokens de Apariencia.
- [x] **2. Shell y navegación:** `premium-workspace-shell-20261104.css`; sidebar, jerarquía de secciones, estado activo y cabecera en escritorio.
- [x] **3. Inicio y Ajustes:** `premium-home-settings-20261104.css`; héroes, widgets, tarjetas y preferencias sin cambiar sus formularios o estado.
- [x] **4. Operación empresarial:** `premium-enterprise-20261104.css`; Harkat, Talent, Finanzas, equipos y analíticas sin recolorear celdas de evaluación o riesgo.
- [x] **5. Asistencia y pulido de interfaz:** `asistencia.module.css`; checadas, cronómetros, pausas, reportes y estados con fondo/contraste del tema existente.

Los archivos se importan desde `app/layout.tsx` después de las capas de lanzamiento. El conjunto tiene pruebas de contrato en `tests/premium-visual-foundation-20261104.test.mjs` y `tests/premium-visual-all-fronts-20261104.test.mjs`, ejecutadas tanto en prebuild como en la suite visual. Solo cambia CSS y la configuración de pruebas. No hay migración SQL.

### Límites de certificación
La compilación de Vercel y las pruebas de contrato detectan errores de sintaxis, imports y regresiones estáticas, **no certifican por sí solas el aspecto real de todas las páginas y resoluciones**. La revisión de screenshots con sesión autenticada en PC/Android, temas personalizados y todas las rutas empresariales se reporta por separado; no se inventan capturas ni un PASS E2E.
