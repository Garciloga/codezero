> Decisión posterior: colores de esta referencia rechazados por el propietario. Se recupera la paleta original, conservando las mejoras de material, estructura y funcionalidad. Las capturas de esta carpeta son evidencia histórica de la revisión, no de la paleta vigente. Sin incremento de porcentajes.

# Corrección visual · ciclo 7 de 8 previstos

24 de octubre de 2026. Queda un ciclo planificado de integración/QA; la previsión es revisable. El propietario rechazó la fidelidad visual del primer ciclo 7. Su 80% histórico no significa aprobación y se sustituye por aceptación visual pendiente. No se declara terminado el proyecto.

## Implementación

Marco de escritorio flotante con bordes cian/violeta, fondo carbón, iluminación ambiental estática, reflejos interiores, biseles y sombras en capas. Tarjetas y navegación comparten tokens de material, radios y movimiento. Inicio pierde la ilustración de paisaje y conserva sus componentes funcionales. KPI reales antes de la analítica; gráficas empresariales abiertas inicialmente y primero entre widgets sin personalización guardada. Preferencias guardadas conservadas. Gráficas personales siguen sin montar hasta solicitarlas.

Modos claro/oscuro/horario local conservados, paletas personales exactas. Theme-color deriva del fondo calculado. Transiciones de color eliminadas para impedir contrastes intermedios incorrectos. Tablas críticas opacas; chrome con blur acotado y sin blur móvil, hardware limitado o alto contraste. No nuevas bibliotecas, imágenes decorativas descargadas, consultas, datos ficticios en producción, migraciones ni cambios de permisos, Stripe o nativos.

## Validación y evidencias

- Suite general: 1.207 PASS, 0 FAIL, 0 SKIP. Incluye autenticación, pagos y aislamiento; no se suprimieron pruebas.
- TypeScript PASS y build de producción PASS, 216 páginas.
- Navegador: 11/11 PASS. Regresión del dashboard: 10/10 PASS. Etiquetas de gráfica comprobadas contra el texto resuelto oscuro. Resultados exactos en evidencia JSON. Chromium local con Auth/organizaciones sintéticas y PGlite; no certificación remota, asistiva o física.
- Referencia visual: capturas reales del código con datos de prueba identificados como QA. No se agregan cifras para llenar gráficos.
- Correcciones detectadas: transparencia heredada en tabla crítica y texto de gráficas con color fijo; se corrigieron las reglas. Expectativa de theme-color ajustada a comparación hexadecimal sin distinción de mayúsculas.

## Estado por bloque

Los porcentajes conservados se refieren a matrices de diez entregables de los checkpoints anteriores, no al producto completo. N/D requiere aceptación; no significa cero.

| Bloque | Avance real | Restante | Estado | Bloqueos |
|---|---|---|---|---|
| Glass Enterprise | N/D | N/D | Revisión implementada | Aceptación visual y QA por módulos |
| Dashboard 360° | 80% (8/10) | 20% | Implementado localmente | Escala y QA externa |
| Skills Universe 3D | 60% (6/10) | 40% | Implementado parcialmente | Gestos/relaciones y QA |
| Rutas inmersivas | 70% (7/10) | 30% | Implementado parcialmente | Hitos/certificaciones y QA |
| Command 3D | 80% (8/10) | 20% | Implementado localmente | Escala y QA externa |
| Simuladores | 70% (7/10) | 30% | Implementado parcialmente | Más escenarios y QA |
| Android | 60% (6/10) | 40% | Web compartida | Wrapper/SDK y teléfono |
| iOS | 50% (5/10) | 50% | Preparación | macOS/Xcode e iPhone |
| Soporte flotante | 80% (8/10) | 20% | Integrado | QA asistiva/física |
| Integración y QA | N/D | N/D | Verificación local | Conciliación Zona #76 y aceptación final |

Rama `work/garciloga-360-support-20261024`; PR #220 fusionado según revisión anterior; main #231 incorporado. No se alteran Zona #76 ni ramas remotas. Sin push, merge remoto o despliegue. La aplicación publicada no cambia en este ciclo. Revertir el commit de esta corrección recupera el incremento anterior sin afectar datos. Evidencia anterior se conserva como historial rechazado visualmente.

Reproducción: `PM4_COMMAND_QA=1 PM5_IMMERSIVE_QA=1 node scripts/qa/academy-browser-fixture.mjs`; esperar Ready; luego `node scripts/qa/garciloga-glass-reference-browser.mjs` y `node scripts/qa/garciloga-360-cycle3-browser.mjs`. Fixture exclusivamente local y descartable.

## Seguimiento: paleta original recuperada

Por instrucción posterior del propietario se derogan los colores nuevos, conservando mejoras. TypeScript y build de producción PASS. Comprobación Chromium en claro/oscuro: fondo original #F6F5F0/#0B1512, sin nuevos radiales ambientales, sombra del panel conservada, sin scroll horizontal a 1280 px y soporte visible (2/2 PASS). El gradiente neutro original del producto permanece. No se repite ni se atribuye una nueva ejecución de la suite general a este ajuste CSS. Sin cambios funcionales ni de backend. Porcentajes previos sin incremento; aceptación visual pendiente.
