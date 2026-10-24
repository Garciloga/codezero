# Sala de espera — Garciloga 360°

**Registro de trabajo pendiente · corte del 24 de octubre de 2026.**

Este PR es un **borrador de planificación**. No es un candidato desplegable, no reúne cambios de código para publicar y no debe fusionarse en producción. Conserva los pendientes que se retiraron de Zona de abordaje #234.

## Pendientes trasladados desde Zona de abordaje

- [x] 1. **Corrección base del recorrido publicada en producción mediante #234 (fuente #233)**: rutas absolutas CSS/JS y navegación móvil. **Ampliación visual y pasos del recorrido #236 sigue en borrador**; QA física por cerrar.
- [ ] 2. Ajustar el aprovechamiento del ancho y la escala en escritorio. **La base #232 ya se fusionó a main**, recorrido aislado #236 actualizado; **QA visual autenticada y aceptación pendiente**.
- [ ] 3. Corregir contraste y legibilidad en modo claro. **Base #232 ya en main; refuerzo focalizado en [#237](https://github.com/Garciloga/codezero/pull/237)**. QA de contraste AA y validación visual pendientes.
- [ ] 4. Mejorar densidad, orden y tipografía del menú. **Recorrido #236; menú autenticado móvil/rail accesible [#237](https://github.com/Garciloga/codezero/pull/237)**. QA multi-ancho/teclado/lector pendientes.
- [ ] 5. Certificar Android en dispositivo físico y publicar APK firmado con versión y SHA-256 verificados.
- [ ] 6. Completar compilación, pruebas y futura distribución de iOS; aún no hay IPA publicada.
- [ ] 7. Activar los 19 cursos de práctica (PR #231): migración de producción, importación, banderas y QA autenticado. El código del PR #231 **ya está desplegado**, pero la funcionalidad permanece desactivada.
- [ ] 8. Completar aceptación E2E autenticada por rol, aislamiento y pruebas en navegador/Android.
- [ ] 9. Validar externamente Stripe Test, CFDI/PAC y correo sin modificar Stripe Live sin autorización.
- [ ] 10. Resolver el HTTP 503 del health de preview QA de la Zona histórica #76.
- [ ] 11. Revisar y activar, con aprobación, las banderas de módulos que siguen apagados.
- [ ] 12. Corregir/validar advertencias de seguridad preexistentes: protección de contraseñas filtradas y permisos de RPC señalados en el checkpoint.

- [ ] 13. **Academia 360° (Prompt 1) · E2E autenticado y QA final:** aplicar en `garciloga-qa` `docs/garciloga30/qa/apply-pending-qa-2.sql` (migraciones `20261026140000` y `20261026150000`), agregar `SUPABASE_SECRET_KEY` de QA a la preview de la rama y correr el flujo con sesión real de los 10 módulos (320–412 px, claro/oscuro, roles y aislamiento). Dar de alta `eco.daily` en `ops_schedules` cuando exista un ejecutor con el código. Código en la Zona de abordaje [#245](https://github.com/Garciloga/codezero/pull/245).
- [ ] 14. **Academia 360° · Language Pro, pronunciación:** elegir y autorizar un proveedor de voz (con costo) y habilitar el micrófono en `Permissions-Policy` (`next.config.ts`). Hoy solo existe lectura en voz alta con la voz del dispositivo.
- [ ] 15. **Academia 360° · fusión a producción:** el PR de Zona [#245](https://github.com/Garciloga/codezero/pull/245) queda en borrador; fusionar, aplicar migraciones en producción y activar `GARCILOGA_ECOSYSTEM` solo con aprobación explícita del propietario.

## Zona de abordaje histórica

- **Zona #234 fusionada y desplegada**, Vercel READY `dpl_5fyV21u74GB5GhDBsQY8E5mcWvHD`, SHA `32b0b18e`. No usarla como nueva zona de futuros despliegues; debe crearse un próximo PR limpio solo con código certificado.
- QA visual autenticada en móvil real y WCAG del release histórico siguen siendo seguimiento, no motivo para repetir el mismo merge.

## Desarrollo en curso

- **PR [#236 · Recorrido de seis módulos](https://github.com/Garciloga/codezero/pull/236)** — implementado en rama; validación lógica del módulo en V8 con DOM simulado PASS, recorrido 1/6–6/6 y retorno. Suite Node/TypeScript/Next y navegación real en dispositivos aún no ejecutadas; permanece DRAFT. No reintroducir la versión anterior ni copiar automáticamente a un release nuevo; #236 fue conciliado con las rutas absolutas ya publicadas de #233.
- **PR [#237 · Menú y contraste complementario](https://github.com/Garciloga/codezero/pull/237)** — CSS nuevo, 4/4 contratos en V8 con archivos de rama y reemplazo de Node; aún faltan Node, build y QA visual. Complementa #232 ya incorporado a main. Se conserva en borrador.
- **Siguiente paquete sugerido:** validar en navegador real con sesión/roles: escritorio 1280/1440/1920 (expanded/compact), Android 320/360/390/412, contraste claro/oscuro y teclado; luego corregir incidencias verificadas sin duplicar despliegues.
- Los demás pendientes 5–12 siguen **sin cierre** y no se deben contar como desplegables.

## Evidencia de desarrollo — ciclo adicional, 24/oct/2026

- **PR #236 — bug de accesibilidad corregido:** el enlace `#content` ya no devuelve el recorrido a Inicio. Un test unitario y el smoke Chromium contemplan esta regresión. Revisión directa en V8 del JS de la rama: PASS; la suite Node y el navegador real siguen sin ejecutar.
- **PR #236 — rutas productivas preservadas:** conciliación sobre el código de `main` para no perder las rutas absolutas `/recorrido/styles.css` y `/recorrido/app.mjs` del release #234.
- **PR #237 — smoke Chromium añadido:** `node scripts/sala-espera-menu-browser-check.mjs` valida CSS real de la app con fixture sin autenticación: 320, 360, 390, 412, 1280, 1440 y 1920 px. Pendiente de ejecución; no equivale a E2E autenticada.
- **CI bloqueada para #237:** CodeZero CI, Security y Evidence finalizaron en failure sin pasos ejecutados (0 por job). No usar estos fallos como evidencia de pruebas de producto ni repetir workflows sin recuperar runners.
- **Cambio de base:** #236 y #237 divergen del `main` posterior al release #234. Integrar únicamente sus diferencias nuevas en la próxima Zona después de QA, nunca fusionar automáticamente el árbol previo.
- **Estado:** #236 y #237 en **Sala de espera, NO-GO**. No cambia producción.

## Flujo obligatorio

**Sala de espera → desarrollo/QA → validación de alcance y seguridad → PR nuevo de Zona de abordaje → aprobación explícita → producción.**

1. Cada pendiente conserva su código y evidencias en la rama o PR fuente. Esta lista **no mueve código de producto** ni borra implementaciones existentes.
2. Antes de trasladar una solución a Zona, confirmar que no está ya en `main` ni en el despliegue de producción, y que no se duplica trabajo.
3. Para entrar a Zona, requerir pruebas de la combinación exacta, dependencias y migraciones revisadas, accesibilidad/funcionamiento según corresponda, control de riesgo/rollback y aprobación de ingreso.
4. **Solo Zona de abordaje** agrupa cambios que se publicarán en el próximo despliegue. Si ninguno está listo, permanecerá vacía.

## Referencias de producción

- Histórico #76 — release web fusionado y publicado el 24/oct/2026; no se vuelve a incluir.
- #230 — transparencias integradas y desplegadas en código; no se vuelve a incluir.
- #231 — 19 cursos integrados en código con activación pendiente; no duplicar código.
- Checkpoint `docs/qa/garciloga-360-redesign/production-20261024/CHECKPOINT.md`.
