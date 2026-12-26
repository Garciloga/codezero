> Estado histórico del ciclo 8. La conciliación posterior se registra en [integración de Zona](../zona-20261024/CHECKPOINT.md); sus 44 conflictos ya están resueltos en el candidato. La aceptación de producción permanece pendiente.

# Ciclo 8 · interacción espacial, regresión y conciliación pendiente

24 de octubre de 2026. **Plan revisado a 11 ciclos; quedan 3 planificados (9–11).** La previsión inicial de ocho no cubría los pendientes funcionales, las herramientas nativas ni los 44 conflictos confirmados con Zona #76. Este incremento no certifica el proyecto ni la combinación con esa rama.

Commit de código local `508a6dea`. Documentación/evidencias en commit posterior; no hay candidato de integración certificado.

## Código implementado

- Hook compartido `useSpatialDrag` en Skills Universe y rutas existentes. Arrastre horizontal para giro/inclinación, con umbral de intención; un movimiento vertical cancela la órbita para permitir desplazarse por la página. Conserva pinch zoom nativo del navegador; el zoom de escena sigue en su control explícito. No se afirma implementar pan/zoom de escena con dos dedos.
- Flechas izquierda/derecha sobre el grupo enfocado; Inicio restablece su giro/inclinación. Teclas de botones y controles internos no se interceptan. Captura de puntero solo tras comenzar arrastre; fin, cancelación y pérdida de captura liberan el gesto. Arrastrar no selecciona un nodo; Enter y taps siguen disponibles.
- Instrucción compartida traducida a EN/PT/FR, registrada en el manifiesto de fuentes. No se modifican las pruebas para eludir su validación.
- Corrección móvil: a ≤400 px el zoom de Skills vuelve a multiplicar la escala adaptativa en lugar de quedar anulado por el selector CSS móvil.
- Alternativas 2D/lista, filtros, enlaces de contenido y cálculos reales conservados. Sin consultas nuevas, guardados de progreso, cambios de permisos/RLS, migraciones, Stripe, módulos nativos o dependencias. Paleta original y mejoras materiales conservadas.
- Inventario reproducible de integración: `scripts/qa/garciloga-integration-inventory.mjs`. Compara commits con merge-tree, sin cambiar ramas/índice/checkout. Véase [44 conflictos y puertas](INTEGRATION.md). No se aplican resoluciones automáticas sobre soporte, migraciones o facturación.

## Verificación

| Comprobación | Resultado | Alcance |
|---|---|---|
| Suite general | 1.207 PASS, 0 FAIL, 0 SKIP | Conserva pruebas críticas de auth, permisos, pagos y privacidad |
| TypeScript / Next build | PASS / PASS, 216 páginas | Build local con configuración fija del fixture |
| Interacción nueva | 6/6 PASS | 320/360/390/412/1280, touch CDP y ratón, teclado, zoom móvil, cancelación vertical, selección y cero POST al explorar |
| Soporte y Skills | 5/5 grupos PASS | Links, formulario/login, foco, modal, dock y búsqueda/2D/3D |
| Command | 8/8 PASS | Roles, jerarquías, filtros, error parcial y separación de dos organizaciones |
| Simuladores | 9/9 PASS | Recorridos, reintento idempotente, historial propio y entrada manipulada |
| Móvil compartido | 8/8 PASS | Geometría simulada de teclado, orientación, áreas seguras, dock y soporte |
| PostgreSQL de compañías | 20 grupos PASS | Capacidad/licencias, roles y restricciones locales |
| PostgreSQL de workspaces | 26 PASS | Alcances y autorización locales |

Primera suite: 3 fallos en traducciones por faltar la nueva entrada en `complete-source.json`. Corregido el manifiesto; sus seis pruebas focales y la repetición completa quedaron aprobadas. Se conservan logs del fallo inicial y del resultado final.

Navegador con Auth/REST sintéticos y PGlite local; touch CDP no equivale a Android/iOS físico. SQL local no certifica Supabase remoto. Tampoco se acredita Stripe Test real, CFDI, correo, Safari/VoiceOver/TalkBack, rendimiento/batería a escala, compilación nativa o un preview de la combinación final. No se ejecutaron migraciones remotas.

Build/localization anterior y revisión final semántica solo difieren en permitir el nombre accesible del grupo también en 2D; se repitieron TypeScript, build y los seis checks de interacción sobre esa revisión. Los catálogos generados respetan sus presupuestos. Sin bucle de animación, WebGL ni listeners globales nuevos.

## Avance por entregables

Porcentajes de las matrices locales anteriores, no porcentaje global del producto. El gesto horizontal mejora un criterio aún incompleto (gestos completos, relaciones respaldadas, QA asistiva/rendimiento): no se incrementan porcentajes por esa mejora parcial. Glass conserva aceptación visual pendiente tras recuperar los colores originales.

| Bloque | Avance real | Restante | Estado | Bloqueos / pendiente |
|---|---|---|---|---|
| Glass Enterprise | N/D | N/D | Paleta original, mejoras conservadas | Aceptación visual y revisión por módulos |
| Dashboard 360° | 80% (8/10) | 20% | Implementado localmente | Escala, conciliación y QA externa |
| Skills Universe 3D | 60% (6/10) | 40% | Gestos horizontales añadidos | Gestos completos, metadatos/relaciones autorizados y QA |
| Rutas inmersivas | 70% (7/10) | 30% | Gestos y zoom móvil corregidos | Hitos/certificaciones y QA |
| Command 3D | 80% (8/10) | 20% | Regresión local aprobada | Escala y QA externa |
| Simuladores | 70% (7/10) | 30% | Regresión local aprobada | Más escenarios/rúbricas y QA |
| Android | 60% (6/10) | 40% | Web compartida verificada | Wrapper/SDK, compilación y teléfono |
| iOS | 50% (5/10) | 50% | Preparación compartida | macOS/Xcode, compilación e iPhone |
| Soporte flotante | 80% (8/10) | 20% | Regresión local aprobada | QA asistiva y física |
| Integración y QA | N/D | N/D | Validación local; conciliación pendiente | 44 conflictos Zona #76 y aceptación externa |

## Entrega y continuación

PR #220 fusionado; main #231 incorporado. Fetch de main sin cambios adicionales pendientes. Zona #76 OPEN/DRAFT, HEAD `c88bb9ea`, intacta. Rama local `work/garciloga-360-support-20261024`. Sin push, PR duplicado, merge remoto o despliegue. No se anuncia una integración final inexistente. GitHub Actions opcional no bloquea este trabajo.

Siguientes ciclos: 9 conexiones académicas/hitos con datos reales; 10 cobertura adicional de simuladores; 11 conciliación y compuertas externas. Previsión revisable; no hay tarea autónoma futura programada. Reversión del incremento de código recupera controles anteriores sin afectar datos.

Reproducir: fixture `PM4_COMMAND_QA=1 PM5_IMMERSIVE_QA=1 node scripts/qa/academy-browser-fixture.mjs` (esperar Ready) y scripts `garciloga-360-cycle8-browser.mjs`, `garciloga-360-browser-check.mjs`, `garciloga-360-cycle4-browser.mjs`, `garciloga-360-cycle5-browser.mjs`, `garciloga-360-cycle6-browser.mjs`. Ejecutar secuencialmente las suites que simulan averías o mutan datos. No publicar el fixture.
