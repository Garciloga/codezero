# Garciloga · Orbit X · Frente 2: Prisma Experience

Fecha: 2026-10-28 · Rama exclusiva: `feat/orbit-x-f2-prisma-experience`  
PR maestro: #284 (sin modificaciones directas). Base inicial fija: `22ba9176203ed9fb70023a228a993e559875f3e1`.

## Auditoría del árbol e inspector existentes

- Árbol: la proyección `projectTreeWindow` limita a siete nodos visibles y solo conecta rutas y consecuencias observadas. Ya hay vista por etapas para móvil, selección Home/End, zoom/ajuste, opciones conocidas plegables y alternativa textual.
- Inspector: estados antes/después observados, tabla accesible, confianza autodeclarada, consecuencias diferidas, riesgo narrativo y competencias sin asignación por decisión.
- Falta detectada en esta fase: el minimapa SVG muestra el rectángulo visible y botones de pasos, pero no permite dirigir el desplazamiento con el cursor ni con el teclado.

## Primera entrega: cámara navegable del minimapa

- `minimap-viewport.ts`: matemáticas puras de porcentajes del minimapa, límites y desplazamiento mediante flechas/Home/End; maneja zoom, tamaños cero, valores no finitos y mapas más pequeños que el viewport.
- `decision-tree.tsx`: convierte la miniatura en control interactivo. Click/tap desplaza al punto correspondiente de la **ventana autorizada**. Flechas mueven el viewport sin seleccionar una nueva decisión; Home/End alcanzan extremos; Enter/Espacio centran la decisión elegida. La selección e inspector siguen invariantes.
- `decision-tree.module.css`: control con foco visible, hover y estados de nodos dentro del CSS Module, sin estilos globales.
- `tree-copy.ts`: instrucciones accesibles en es/en/pt/fr.
- `minimap-viewport.test.mjs`: nueve escenarios de límites, accesibilidad operativa y estabilidad numérica.

No se introducen rutas futuras, decisiones disponibles no autorizadas, motores nuevos, escritura académica ni promoción automática a competencias. Los datos son simulados cuando proceden del recorrido; el vínculo con competencias revisadas permanece **sin fuente autorizada** y el inspector mantiene explícitamente su ausencia.

## Validación y limitaciones

- Ejecutado localmente: `node --experimental-strip-types --test minimap-viewport.test.mjs` en Node v22.16.0, con copia exacta de la nueva utilidad y el test: **9 PASS, 0 FAIL**.
- Pendiente: ejecutar la suite completa sobre checkout GitHub, TypeScript semántico, compilación Next.js, render de React y prueba de dispositivo. Ninguno se declara aprobado.
- Los permisos y proyecciones anteriores se reutilizan tal cual. No se modifica `main`, #262, la rama maestra #284, producción, Supabase, Stripe, Android ni Analytics.

## Progreso exclusivo del Frente 2

Estimación propia por ocho objetivos funcionales, no relacionada con el avance maestro: **18% (+18 puntos porcentuales desde el inicio de este frente)**. Se atribuye solo a la auditoría y entrega parcial de navegación espacial; no certifica producción. Pendientes: pruebas integradas del minimapa, zoom centrado en cursor, vistas plegables ampliadas, detalles de riesgo y experiencia móvil real.
