# Corrección de portada y finanzas en móvil

Se corrigieron los fallos reportados en las capturas del propietario: navegación pública partida, margen lateral desequilibrado en la portada, controles desproporcionados y movimientos financieros con fechas e importes partidos.

El encabezado tiene una cuadrícula explícita para marca, idioma, acceso y menú. La clase de componente `public-header-layout` evita que las reglas históricas con `:is`/`:has` vuelvan a imponer áreas de cuadrícula incompatibles. Se eliminó la regla de cuatro filas añadida en la entrega anterior. Los controles conservan al menos 44 px de altura.

La navegación financiera usa pestañas compactas con desplazamiento horizontal. El libro utiliza la misma navegación que el resto de finanzas. En móvil, cada movimiento se presenta como una ficha con etiquetas del idioma activo; se conservan las siete columnas, cifras, fechas y encabezados accesibles. Las otras tablas financieras se desplazan dentro de su contenedor y no parten palabras ni importes.

Verificación: 24 comprobaciones en Chromium a 320, 360, 390, 412, 768 y 1440 px. Se comprobó el encabezado público real y se usaron estados de cuenta, portada y datos financieros sintéticos para la revisión de presentación. Esto no representa un inicio de sesión autenticado ni una prueba de escritura financiera. Las capturas y métricas están en `docs/design/review/mobile-layout/`; el script reproducible es `scripts/mobile-layout-review.mjs` (requiere servidor local en puerto 3010).

Sin cambios en permisos, cálculos, APIs ni envíos de formularios.

Validación del código: `npm test` 1132/1132 PASS; `npm run build` PASS, incluido TypeScript.
