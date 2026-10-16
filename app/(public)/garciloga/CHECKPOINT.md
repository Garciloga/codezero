# Garciloga — Frente 6: Portal público y experiencia visual
Fecha: 2026-10-16 · Rama exclusiva: `workstream/public-experience`
Repositorio: `Garciloga/codezero`

## Último estado verificado

- `main` observado: `c3c1f8fb7f55daf794e589efd75ec00feeb9ae98`.
- Último commit de código/pruebas antes de actualizar este checkpoint: `08932362698f25423eedda082588b6b220264c31`.
- La rama está 13 commits por delante y 0 por detrás de `main`; 20 archivos cambiados, **todos** dentro de `app/(public)/garciloga/**` y `tests/public-experience.test.mjs`.
- No hay merges, PR ni despliegues autorizados o ejecutados.

## Funcionalidades desarrolladas

Conservar lo documentado en el checkpoint previo: landing `/garciloga`, módulos `/garciloga/modulos`, fichas individuales `/garciloga/modulos/[id]`, demostración `/garciloga/demo`, planes aprobados `/garciloga/planes`, contacto `/garciloga/contacto`, CSS propio, pantallas de carga/error/404 y metadatos con **noindex por defecto**.

### Ciclo nuevo (continuación)

1. `8fc0ea67b84e1406718332840471931497b1f26f`: nueva ruta `/garciloga/recorrido` con escenario narrativo completamente ficticio y cuatro etapas (RR. HH., CRM, formación, soporte), selector “Situación / Próximo paso”, progreso nativo y navegación mediante botones accesibles. La portada y menú local enlazan al recorrido; las tarjetas de módulos enlazan a sus fichas; la demo muestra el recuento filtrado mediante un estado accesible.
2. `13898ce7482f8adc288cb7f738def54d3f16e08f`: pruebas estructurales del recorrido, metadatos noindex, responsive y escenarios.
3. `2540c68549bddb7184c5211e42d7d7e4eb03a490`: navegación contextual desde cada etapa hacia la ficha correspondiente y la demo, con enlaces inversos desde fichas al paso narrativo.
4. `1db7d690921efa7d15d353c55d79ba28afb10587`: prueba de navegación de ida y vuelta.
5. `c35d4fc4aa0e1d28d5621148f2826f7e7cf0cebf`: corrección de contraste de texto pequeño en la hoja de estilos exclusiva.
6. `08932362698f25423eedda082588b6b220264c31`: prueba automatizable de contraste WCAG AA para cuatro pares de texto/fondo.

### Verificación efectuada

- Los 12 casos estructurales existentes pasaron sobre el código real recuperado de GitHub, ejecutando sus aserciones JavaScript por grupos; se completó la cobertura sin fallos.
- El decimotercer caso de contraste WCAG AA pasó contra el CSS actualizado.
- Modelo narrativo comprobado al ejecutar una adaptación JS de su contenido TypeScript: 4 etapas, 4 áreas únicas, enlaces de entrada válidos, fallback a la primera etapa y todas las propiedades completas.
- Confirmada por API de GitHub la exclusividad de archivos del frente, sin modificaciones compartidas.
- No equivalen a `node --test` ni a una ejecución de la aplicación completa; pruebas estructurales y semánticas de código solamente.
- GitHub Actions no reporta ejecuciones para la rama; tampoco statuses de CI.

## Bloqueos y próximos pasos

1. **Build local no ejecutado**: el entorno aislado tiene Node v22 y TypeScript global, pero no hay una copia autenticada del repositorio ni `node_modules`. La conexión GitHub por terminal falló al resolver DNS; el conector GitHub sí permite leer/guardar código, pero no crear un `git worktree` local. No presentar pruebas de build como aprobadas.
2. Ejecutar, cuando se disponga del checkout independiente: `node --test tests/public-experience.test.mjs`, `npm run typecheck`, `npm run build`.
3. Verificar en navegador real (Chromium, Firefox, WebKit) la navegación, anchuras 320/375/768/1024/1440, zoom 200%, teclado, estados de error y movimiento reducido. Hacer auditoría axe/WCAG y Lighthouse/Core Web Vitals.
4. Bloqueo entre frentes: el componente global `app/components/vivo-shell.tsx` todavía no clasifica `/garciloga` como ruta pública al navegar autenticado. **No modificar desde Frente 6**; solicitar coordinación con el responsable del shell, sin bloquear avances locales independientes.
5. Revisar los mensajes de disponibilidad comercial frente a los módulos productivos antes de una publicación comercial; no prometer integraciones reales de los escenarios ficticios.
6. Preparar preview de Vercel solo cuando el usuario autorice expresamente desplegar. No fusionar ni modificar producción.

## Regla al recibir “Continúa”

Comparar HEAD real de `main` y `workstream/public-experience`; releer código y evitar trabajos duplicados. Sólo desarrollar en `app/(public)/garciloga/**` y `tests/public-experience.test.mjs`. Guardar nuevos commits y actualizar este checkpoint. Sin checkout, no afirmar pruebas de compilación/navegador. La respuesta “terminado” se reserva al 100% implementado y comprobado.

Estado: **avance real en GitHub; pendientes integración visual y QA de ejecución. No terminado.**
