# GARCILOGA — Frente 6: Portal web y experiencia visual
Fecha: 2026-10-16
Repositorio: `Garciloga/codezero`
Rama exclusiva: `workstream/public-experience`
Último commit de implementación antes de este checkpoint: `2d2069ccae6a4fb1740e938c1aadeaf7d9abccca`.

## Estado de partida y cambios concurrentes

- Al comenzar: `workstream/public-experience` = `e095609a71f130069552b814c21a340d1561734f`; `main` = `c3c1f8fb7f55daf794e589efd75ec00feeb9ae98`.
- Durante esta sesión apareció un commit adicional `10415305bd5c998729f6298524362303bc017db7` creado concurrentemente: mejora lenguaje de límites ilimitados de planes y conserva en la URL el módulo de demo seleccionado. Se detectó al fallar una operación de GitHub; se verificó su contenido y se preservó, evitando sobrescribir el trabajo.
- Los cambios nuevos de este ciclo se guardaron posteriormente sobre el HEAD actualizado. Comparación final previa a este checkpoint: rama 31 commits ahead, 0 behind de main, 23 archivos modificados exclusivamente en `app/(public)/garciloga/**` y `tests/public-experience.test.mjs`.

## Implementación conservada

- Landing `/garciloga`, catálogo `/garciloga/modulos`, cuatro páginas de módulo `/garciloga/modulos/[id]`, demo `/garciloga/demo`, recorrido `/garciloga/recorrido`, FAQ `/garciloga/preguntas`, planes comerciales aprobados `/garciloga/planes` y contacto `/garciloga/contacto`.
- Componentes y CSS propios, menús móvil/escritorio, soporte de alto contraste, anuncios accesibles, estados loading/error/404 y noindex por defecto. Sin checkout, formularios de datos reales ni enlaces a APIs de escritura.
- Los datos y decisiones de demo y storyboard son ficticios. La vista de planes consume el catálogo real mediante `getPublicPlans()` y no crea precios empresariales imaginarios.

## Nuevos commits de este ciclo

- `5d5da7a779c86dc3086b774677925640eac72021`: extensión opcional de `qa/browser-smoke.mjs` para auditoría automatizada axe WCAG 2.0/2.1 A/AA a 375 px en Chromium, diagnóstico de errores JavaScript no capturados y registro de fallas de lanzamiento de navegadores.
- `7d20802e20558216c8e94c17c1f7d96eee53cd01`: documentación operativa de axe en `QA_BROWSER.md`, sin dependencias nuevas compartidas.
- `92c042a2b547ffe527bfd47335868535927e0c49`: dos tests de regresión para auditoría de accesibilidad opcional y fallos de navegador.
- `2d2069ccae6a4fb1740e938c1aadeaf7d9abccca`: test ejecutable de las fuentes puras de escenarios mediante transpile TypeScript en contexto aislado, validando áreas, etapas, respuestas y enlaces.

## Validaciones realmente efectuadas

- 30 definiciones de tests en `tests/public-experience.test.mjs`; 26 casos estructurales síncronos comprobados contra fuentes recuperadas de GitHub en dos grupos, sin fallas. **Cuatro casos asíncronos**, incluido el de transpile TypeScript, requieren checkout real y **NO se ejecutaron**.
- Verificación aislada adicional de la lógica de datos de `content.ts` y `recorrido/content.ts`: 4 áreas únicas, 4 etapas, indices correctos 0/1/2/3, fallback a etapa 0 y cuatro opciones de decisión válidas (una respuesta correcta en rango por cada área).
- Sintaxis del script QA evaluada mediante parser JS aislado, satisfactoria. **Ni axe ni Playwright se han ejecutado**.
- Sin runs GitHub Actions ni commit statuses para la rama al consultar. Nada se fusionó ni desplegó.
- El entorno actual no permite clonar la fuente privada en un worktree local ni dispone de dependencias del repositorio.

## Bloqueos prioritarios, no declarar 100%

1. Obtener checkout/worktree independiente y ejecutar `node --test tests/public-experience.test.mjs`, `npm run typecheck`, `npm run build`; corregir los fallos reales.
2. Ejecutar `qa/browser-smoke.mjs` en localhost o una preview autorizada, con `GARCILOGA_RUN_AXE=1` y dependencias de QA temporales; revisar 11 rutas × 5 anchuras × 3 motores, los informes de JavaScript y auditoría axe.
3. Auditoría manual WCAG, NVDA/VoiceOver, teclado, zoom 200%/400%, contrastes forzados y movimiento reducido.
4. Lighthouse/Core Web Vitals: medir LCP, INP y CLS, sin resultados inventados.
5. Coordinación con propietario del `app/components/vivo-shell.tsx` global: usuarios autenticados pueden ver el shell interno en `/garciloga`; no modificar este archivo desde el frente público.
6. Validar textos de disponibilidad y planes empresariales con responsables antes de publicar, indexar o habilitar preview comercial.
7. No merges ni despliegues sin autorización explícita.

## Continuidad

En el próximo «Continúa», recuperar de nuevo el HEAD real de main y `workstream/public-experience`, porque otro proceso puede escribir en la misma rama. No repetir tareas ya completadas y usar comprobación optimista de HEAD o SHA del blob antes de escribir. Sólo editar `app/(public)/garciloga/**` y `tests/public-experience.test.mjs`.

**Estado: avance verificado en GitHub; compilación, navegador y auditoría integral pendientes. No terminado.**
