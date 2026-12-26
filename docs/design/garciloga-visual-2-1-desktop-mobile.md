# Garciloga Visual 2.1 · Corrección de ancho y acabado premium responsive

**Fecha:** 4 de noviembre de 2026  
**Rama:** `feat/garciloga-visual-2-1-wide-mobile-20261104`  
**Tipo:** CSS y validación estática; ninguna migración ni modificación de backend.

## Hallazgo verificado en el código
En la captura del propietario, la configuración de asistencia quedaba encajonada pese a usar el navegador al 100 %. La causa principal era la regla `.page { max-width:1120px; margin-inline:auto }` en `app/asistencia/asistencia.module.css`. Otras vistas aún limitaban su anchura: `.inicio` a **1240 px**, `.settings-hub` a **1220 px**, CRM propietario a **1680 px**. Un zoom del 100 % no elimina estas restricciones CSS.

## Frente A · Espacio de escritorio
- `asistencia.module.css`: página de asistencia de ancho completo dentro del área autenticada, usando gutters proporcionales; ahora Geocercas, Festivos, empleados y políticas pueden distribuirse de manera natural en pantallas grandes.
- `visual-2-1-fluid-quality-20261104.css`: elimina topes de Inicio, Ajustes, Finanzas y Harkat dentro del shell privado, sin modificar el sitio comercial.
- Tres niveles prácticos: contenido de lectura limitado por sus bloques de texto; módulos con múltiples tarjetas usando un ancho fluido; tablas trabajando en su contenedor con scroll propio.

## Frente B · Componentes
- Paneles: borde de bajo contraste, sombras equilibradas, jerarquía tipográfica y mayor separación entre título y formulario.
- Campos: radios menos redondos (13 px), altura de 46–48 px, foco visible, validaciones preservadas.
- Acciones de formularios: fila final claramente separada en Time Tracking; confirmaciones de guardado siguen utilizando el estado existente de `ActionForm`.
- Entradas y botones siguen utilizando los colores de Apariencia y se conserva el logo aprobado. No se introducen imágenes, fuentes ni animaciones externas.

## Frente C · Vistas clave
- **Asistencia:** ajustes de compañía, empleados, geocercas, festivos, políticas y turnos; diseño de PC y móvil.
- **Inicio:** dashboard y widgets fluidos.
- **Ajustes:** tarjetas adaptables a dos/tres columnas en escritorio y una en móvil.
- **Harkat y Finanzas:** las superficies y campos mejoran sin cambiar datos, cálculos ni diagramas.

## Frente D · Móvil / Android
- Móviles y tablets con espacios horizontales contenidos y formularios fluidos.
- Botones >= 44–48 px y campos de 16 px en pantallas pequeñas para evitar zoom automático.
- Rejillas de una columna hasta 900 px en Asistencia; sin scroll horizontal en la página.
- Tablas con desplazamiento horizontal propio, `-webkit-overflow-scrolling:touch` y `overscroll-behavior-inline:contain`.
- Soporte de `env(safe-area-inset-bottom)` para móviles con navegación inferior, `prefers-reduced-motion` y `forced-colors`.

## Controles de seguridad
- Sin cambios en Time Tracking, Clock In/Out, calculadora de tiempos, políticas, Stripe, roles, RLS o navegación.
- Solo se editan estilos CSS, import en `app/layout.tsx`, pruebas y esta documentación.
- `tests/garciloga-visual-2-1-responsive.test.mjs` comprueba el verdadero arreglo de ancho, alcance autenticado, reducción de movimiento, accesibilidad móvil y ausencia de reglas que oculten contenido.
- Verificación de build de Vercel por SHA exacto antes de integrar.
- La compilación o los tests de CSS **no constituyen** una certificación E2E autenticada ni una inspección pixel-perfect en Android; reportar explícitamente esa limitación.

## Pruebas manuales al recibir preview
1. PC al 100 %: 1366, 1440, 1920 px. Revisar que Asistencia use la zona de trabajo junto al menú lateral, sin banda vacía grande a la derecha.
2. Móvil: 360, 390, 430 px; verificar formularios, checkbox LFT, botón Crear calendario, Dar de alta, menús y safe-area.
3. Modo oscuro/claro y color personalizado: legibilidad de títulos, inputs, botones, tablas.
4. Revisar Inicio, Ajustes, Harkat, Finanzas, y pruebas reales de Clock In/Out (sin crear marcas ficticias).
5. Si aparece una regresión visual, revertir únicamente los dos archivos CSS y el import de esta fase.
