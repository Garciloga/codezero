# Garciloga · Detroid · Frente 5 · Experiencia profesional y widgets

**Fecha:** 26 de octubre de 2026. **Repositorio:** `Garciloga/codezero`.
**Integración maestra:** PR #262, rama `detroid`, DRAFT; no se ha escrito en ella.
**Rama exclusiva:** `feat/detroid-chat-05-experiencia`.
**SHA inicial registrado:** `fd8be3ca651be71040e143ce688a525cc404cf45`, HEAD verificado de `detroid` al crear la rama.
**Progreso Detroid D1–D14:** 27% conservado. Alcance ampliado: N/D. Ningún incremento del progreso general sin integración, QA y recálculo del denominador.

## Restricciones respetadas

Solo se crearon archivos bajo `app/components/detroid/experience/` y se actualizó este documento.
No se editaron `app/detroid/page.tsx`, `app/components/detroid-player.tsx`, `app/components/detroid-journey.tsx`, API, autenticación, temas globales, soporte, `main`, `detroid`, Supabase, Stripe o producción. No se desplegó ni se construyó APK.
Los componentes NO realizan fetch, no crean sesiones, no verifican permisos por sí mismos y no asignan certificados.

## Bloque 1 · Centro de experiencia y seis widgets

Archivos incorporados:

- `contracts.ts`: contrato discriminado de estados; fuente explícita para campaña, práctica, entrega y objetivos. Sin denominador autorizado el progreso muestra estado desconocido; nunca calcula un porcentaje de capítulo usando nodos vistos.
- `professional-widgets.tsx`: trayectoria, decisión pendiente, avance de etapa, revisión humana, práctica siguiente y objetivos de aprendizaje.
- `experience-center.tsx`: panel visual y estados auténticos de carga/vacío/error/acceso denegado.
- `copy.ts`: traducciones ES/EN/PT/FR, sin alterar `lib/localization/`.
- `experience.module.css`: estilos CSS-module responsive con tokens `--user-*` existentes y verde Garciloga.
- `contracts.test.mjs`: cinco pruebas de contratos en Node.

## Bloque 2 · Árbol de decisiones (código candidato aislado)

Archivos incorporados:

- `tree-projection.ts`: proyección pura desde `Journey` **ya autorizado**. Dibuja a lo sumo 7 nodos del camino recorrido por ventana, con límite duro de 12 aunque se inyecte un tamaño diferente. Solo crea enlaces de recorrido respaldados por `journey.edges`; los enlaces causales exigen un `effect.observedSequence` real y una `causeSequence` visible. No enumera ni adivina escenas/efectos futuros.
- `tree-projection.test.mjs`: nueve pruebas, incluida una entrada sintética de 10 000 nodos y casos de enlaces ausentes, cambios de ventana, efectos observados y secuencias no contiguas.
- `tree-copy.ts`: etiquetas ES/EN/PT/FR del árbol; accesibilidad y aclaración sobre ramas ocultas.
- `decision-tree.tsx`: visor cliente puramente visual; selección, zoom 75–150%, scroll nativo táctil/trackpad, navegación con flechas/Inicio/Fin, anterior/siguiente/punto actual, conexiones SVG, panel de causa con enlace al evento histórico, alternativa textual paginada y anuncio de selección.
- `decision-tree.module.css`: aislamiento de ancho, tarjetas de alto contraste, conexiones sólidas vs. causales discontinuas, temas existentes de Garciloga, tamaños táctiles ≥44px, preferencia de movimiento reducido.

**Semántica precisa:** `Journey` expone únicamente la ruta visitada y las elecciones del nodo actual. Por tanto el visor representa un **árbol parcial del recorrido conocido**, con consecuencias observadas; NO muestra el árbol completo con alternativas ocultas y NO simula ramas inexistentes. La exploración hipotética debe permanecer en el servicio existente y en el frente 1, sin replicarse aquí.

## Contrato de integración (trabajo exclusivo del integrador)

1. Recuperar `AttemptJourney` mediante la sesión/servicio autorizados existentes, sin aceptar `Journey` reconstruido desde el navegador, JSON de usuario o escenarios completos. No hay nuevas consultas en los componentes.
2. En el contenedor ya existente y *solo después de autorización* montar, por ejemplo:

   ```tsx
   <DetroidExperienceCenter key={attempt.id + ':' + attempt.revision} view={{kind:'ready',journey:attempt}} locale={locale}/>
   <DetroidDecisionTree key={attempt.id + ':' + attempt.revision} journey={attempt} locale={locale}/>
   ```

   Importar desde `app/components/detroid/experience/experience-center` y `app/components/detroid/experience/decision-tree`. Cuando cambien id/revisión, remontar para no mantener una selección de un intento anterior.
3. Al recibir 401/403/404, revocación o cambio de identidad, retirar **inmediatamente** ambos componentes y borrar proyección/autorización en el controlador; nunca enseñar el recorrido anterior mientras se revalida. No reutilizar props tras revocación.
4. No insertar dentro del visor `DetroidJourney` actual ni recrear su lógica de escritura, navegación, soporte o autenticación. La decisión se toma y guarda exclusivamente en el reproductor actual.
5. Obtener `StageSnapshot` de la campaña legítima con cantidad terminada/total verificadas. Sin total, omitir el campo. No usar 24 capítulos como denominador inferido.
6. `delivery` proviene de `readSubmission` (con verificación de id/revisión). Estado reviewed significa revisión humana, no certificación. `nextPractice` solo de debrief autorizado; `goals` solo de plan autorizado, nunca fabricados.
7. Conservar el scheduler y control de tema ya existentes (claro 08:00–19:00, oscuro fuera), así como navegación y soporte de Garciloga. CSS local utiliza `--user-*` y no programa el reloj.
8. Pruebas del integrador: sesiones reales, revocación, acceso cruzado, lectores de pantalla, navegación únicamente con teclado, zoom del sistema 200%, 320/360/390/768/1280/1920px, temas claro/oscuro, scroll táctil Android en red lenta, prefetch/caché de rutas, y regresión del reproductor. QA web Android **no** equivale a compilación APK.

## Evidencia de pruebas y limitaciones

| Gate | Resultado | Nota |
| --- | --- | --- |
| Proyección de widgets (Node local) | PASS 5/5 | Código puro, sin UI |
| Proyección de árbol (Node local) | PASS 9/9 | Entrada sintética de 10 000 nodos incluida |
| Total focal ejecutado localmente | **PASS 14/14** | `node --experimental-strip-types --test app/components/detroid/experience/contracts.test.mjs app/components/detroid/experience/tree-projection.test.mjs`, Node 22.16 |
| Sintaxis de archivos candidatos TS/TSX | PASS (0 diagnósticos) | API `typescript.transpileModule` en copia local; no reemplaza tipado |
| GitHub (código publicado y aislamiento) | PASS | Lectura y comparación de rama |
| TypeScript del repositorio | **NOT RUN** | Sin checkout completo ni dependencias React/Next de ese repo |
| `npm run build` | **NOT RUN** | Sin checkout completo ni dependencias |
| React SSR/DOM y navegador | **NOT RUN** | Sin entorno de UI real |
| QA Android web y APK | **NOT RUN** | Sin evidencia de dispositivo ni compilación |

Para revalidar al integrar:
```bash
node --test app/components/detroid/experience/contracts.test.mjs app/components/detroid/experience/tree-projection.test.mjs
npm run typecheck
npm run build
```
Y posteriormente las pruebas de componente con React y E2E de permisos/visual. El comando Node local requirió `--experimental-strip-types` por usar Node 22.16. Los 14 PASS **no** certifican accesibilidad o disponibilidad en producto.

## Siguiente bloque cuando el usuario escriba CONTINÚA

Crear `saved-attempt-comparison` exclusivamente presentacional y tipado, consumiendo la proyección del servicio autorizador por desarrollar (del candidato puro `lib/detroid/saved-comparison.ts`). Vista responsive lado a lado/apilada con diferencias de decisiones, ayuda, razonamiento y métricas simuladas, nulos para nodos no visitados, estados vacíos/errores y mensaje de no evidencia independiente. No acceder a dos intentos directamente desde este frente; el integrador deberá conectar servicio/API seguros y revocación de ambos.
