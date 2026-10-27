# Garciloga · Detroid · Frente 5 · experiencia profesional

Fecha: 2026-10-26. Repositorio: `Garciloga/codezero`.
PR integrador: **#262 DRAFT**, sin alterarlo.
Rama exclusiva: `feat/detroid-chat-05-experiencia`.
Base congelada al arrancar: `fd8be3ca651be71040e143ce688a525cc404cf45` (HEAD de `detroid` comprobado antes de crear la rama).
**Avance Detroid D1–D14 conservado: 27%. Alcance ampliado: N/D.** Este bloque no suma avance global sin integración y validación.

## Bloque 1 · código publicado (sin conectar a producto)

Todos los cambios de este frente se limitan a esta documentación y a archivos nuevos bajo `app/components/detroid/experience/`:

- `contracts.ts`: unión discriminada loading/empty/error/denied/ready; snapshots explícitos de campaña, entrega, práctica y plan; proyección de decisiones recorridas sin escenas futuras; porcentaje únicamente con numerador/denominador de campaña autorizado y válido.
- `experience-center.tsx`: Centro de experiencia presentacional de React con empresa simulada, ID de escenario, etapa opcional y estado de intento, sin lógica de acceso ni navegación duplicada.
- `professional-widgets.tsx`: seis widgets reutilizables: trayectoria, decisión actual/opciones conocidas, avance opcional de etapa, estado de entrega/revisión humana, práctica sugerida y objetivos de aprendizaje.
- `copy.ts`: ES/EN/PT/FR locales al frente sin tocar el sistema de localización compartido.
- `experience.module.css`: diseño responsive de 3/2/1 columnas, tipografía y contraste con tokens `--user-*` existentes, marca verde, modo claro/oscuro del controlador de Garciloga, movimiento reducido.
- `contracts.test.mjs`: cinco pruebas unitarias de proyección/denominadores/ausencia de escenas ocultas. No es una suite de navegador ni una certificación visual.

Sin efectos laterales: no se instaló paquete, no se escribió API/SQL, no se modificaron `app/detroid/page.tsx`, `app/components/detroid-player.tsx`, `app/components/detroid-journey.tsx`, archivos ajenos ni producción. No hay APK ni funcionalidad expuesta a usuarios.

## Conexión para el integrador (hacer en PR de integración, nunca aquí)

1. Dentro del controlador de sesión existente, reutilizar `personalDetroidSession()` y la proyección autorizada `AttemptJourney` que ya recibe el reproductor. Pasar `{kind:'ready',journey:attempt}` a `DetroidExperienceCenter`, junto con `locale`. Un estado de carga/error/sin acceso se construye en el **controlador**, no lo supone el componente.
2. Si el usuario pierde acceso, retirar todo `journey` del árbol de React y usar `{kind:'denied'}`; no reutilizar la vista anterior, no cachear entre identidades ni leer datos del navegador para reconstruir la sesión.
3. Etapa: obtener solamente un `StageSnapshot` del servicio corporativo/campaña autorizado, con numerador y total verificados; si no hay fuente, omitir `stage`. **No usar 24 capítulos como denominador** ni mostrar porcentaje del caso basándose en nodos recorridos.
4. Entrega: conectar el estado proveniente de `readSubmission` y su recibo, solo después de comprobar el intento/revisión autorizados. `reviewed` significa devolución humana, **no** certificado o nivel.
5. Práctica: pasar recomendación originada en debrief autorizado (`readDebrief`), con título, objetivo y criterio; si no fue consultada, omitir. Objetivos: usar únicamente planes autorizados; sin plan persistido, `goals` debe ser ausente.
6. No conectar este frente a páginas públicas, empresa agregada, comparador ni API hasta que cada servicio compruebe alcance, sesión, versiones y autorización. Las vistas corporativas precisan su propio contrato y permisos.
7. Montar el componente dentro de la composición existente, conservando barra de navegación, botón de soporte y controlador horario de tema (claro 08:00–19:00 / oscuro fuera de ese horario). **No crear otro scheduler de tema.**
8. Las pruebas focales requieren `node --test app/components/detroid/experience/contracts.test.mjs` en Node 24 del repositorio. Correr `npm run typecheck`, `npm run build`, validaciones de accesibilidad y ancho 320/360/390/768/1280/1920 en ambos temas; prueba de sesión revocada y de red lenta.

## Resultados y gates

| Gate | Resultado | Alcance |
| --- | --- | --- |
| Rama creada desde SHA `fd8be3c` | PASS | GitHub, aislamiento |
| Prueba pura de contratos | **PASS 5/5** | Ejecutada en entorno aislado Node 22.16 con `--experimental-strip-types`, antes de publicar; la lógica publicada es equivalente |
| Lectura de archivos de base | PASS | `detroid-player`, `detroid-journey`, `Journey`, `saved-comparison`, CSS/theme actuales |
| Integración de componentes con UI de ejecución | NOT RUN | Deliberadamente no conectada |
| React SSR / componente en navegador | NOT RUN | No hay checkout/dependencias del repositorio en el ejecutor |
| `npm run typecheck` y `npm run build` | NOT RUN | No hay checkout/dependencias completas del repositorio |
| Android web responsive/Chromium | NOT RUN | CSS preparado; no es evidencia de QA |
| Android APK | NOT RUN | No es objetivo de este frente |

No extrapolar los 5 PASS a un build ni a QA visual. Este bloque deja código real en GitHub, pero **no demuestra aún componentes integrados o desplegados**.

## Siguiente bloque cuando se solicite CONTINÚA

Árbol visual de decisiones en nueva carpeta del mismo frente, consumiendo exclusivamente `Journey` y sus `edges` recorridos: selección por teclado y puntero, zoom/scroll acotado, foco visible, alternativa textual y render progresivo de nodos, sin revelar rutas futuras. Revisar contrato y pruebas sin editar `detroid-journey.tsx` directamente. Posteriormente comparador visual con autorización de dos intentos, panel de competencias canónicas y vistas corporativas agregadas con políticas reales.
