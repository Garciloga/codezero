# Garciloga 360° · ciclo de rediseño · 24 octubre 2026

Estado: incremento implementado y validado localmente; aceptación integral pendiente. No es aceptación integral de los bloques A–H. No merge, push ni despliegue. Sin cambios de Stripe, facturación, tablas, RLS, datos remotos o proveedores.

## Base y colaboración

- Repositorio real: Garciloga/codezero. Base local `6ed09ed0` (#230, transparencias sutiles); árbol inicialmente limpio. Rama de trabajo `work/garciloga-360-support-20261024`.
- GitHub actual confirma #220 fusionado el 23 de octubre de 2026, merge `8c6bc6e2`; su descripción aún contiene estados Draft históricos. #223 también fusionado, merge `9f3f0fff`. Se usa el estado estructurado actual, no las descripciones históricas.
- Zona de abordaje #76: abierta, Draft, mergeable=false, HEAD `c88bb9ea`, rama `release/zona-de-abordaje-20261013`. Se mantiene como PR único de integración. No se modifica ni se crea un PR duplicado. Requiere conciliación con main y nueva validación del árbol integrado.
- Existen ramas Claude/Codex y `work/garciloga-360-validation-20261023`. No se importan sus árboles enteros ni se da por validada evidencia de SHAs anteriores.
- Referencia aprobada documentada: `docs/design/GARCILOGA_EXECUTIVE_MOBILE_20261022.md`, opción Executive, más la mejora de cristal #230. Se conserva su sistema claro/oscuro y paleta del usuario; no se fuerza oscuro global.

## Inventario reutilizado

| Bloque | Código observado | Brecha respecto al prompt |
|---|---|---|
| Glass Enterprise | `lib/vivo-design.ts`, `app/design-system-20261022.css`, `app/subtle-glass.css`, `mobile/shared/executive-tokens.json` | Falta aceptación visual de todas las pantallas y modos en dispositivos reales |
| Dashboard | `app/inicio`, personalizadores individual/empresa, siguiente acción y notificaciones | No se certifica cobertura integral de indicadores, widgets y permisos con este ciclo |
| Skills | `lib/competency-matrix.ts`, panel/matriz de evidencia, `trainingPerson` | Catálogo sin relaciones explícitas entre habilidades; no dibujar conexiones inventadas |
| Rutas | `app/role-training/career-map`, `lib/career-ladder.ts`, mapa académico actual | Falta mapa inmersivo con prerrequisitos reales y aceptación por ruta |
| Command | organigrama, mapa de competencias empresarial, `/internal/command-center` | No existe certificación nueva de organigrama 3D ni analítica completa multiempresa |
| Simuladores | `/simulator`, `situation-simulator`, `simulation-attempts` | El simulador guiado declara que no guarda respuestas; no convertir su preview en evidencia evaluada |
| Android | proyecto nativo e integración de #220, safe-area/IME | Falta prueba física del incremento; no se recompila ni publica APK en este ciclo |
| iOS | proyecto SwiftUI/WKWebView y pruebas de políticas de origen | Sin macOS/Xcode/iPhone disponibles; no se afirma compilación |

## Implementación de este ciclo

### Soporte global

`app/components/support-launcher.tsx` se monta una vez desde el layout, fuera de PageMotion y del shell privado. Portal al body o al elemento en pantalla completa. Diálogo nativo con cierre explícito, Escape, foco contenido y retorno al botón. El launcher se oculta cuando se edita un campo o hay otro modal visible. Su altura inferior sigue al dock real mediante ResizeObserver y safe-area, sin polling.

Comparte tokens Executive y glass reducido/contraste alto. Objetivo de 52 px. Reserva espacio desplazable al final de la página. Limpia listeners, observadores y requestAnimationFrame al desmontar. Textos ES/EN/PT/FR. No envía solicitudes ni crea tickets al abrir o seleccionar una opción.

- Tickets: enlaza al formulario privado existente, con categoría, captura opcional y request_id generado en servidor. Se conserva la API y su autorización/idempotencia. Para visitantes, login con retorno fijo a `/help/tickets`; otros valores `next` mantienen `/inicio`, evitando redirecciones arbitrarias.
- WhatsApp Business confirmado por el propietario en esta conversación: +52 55 3388 1002, enlace https://wa.me/525533881002.
- Correo confirmado: codesceroofficial@gmail.com. Se corrige el valor anterior de Contacto, que tenía otra escritura.
- Fuente compartida `lib/support-contact.mjs`: permite overrides `GARCILOGA_SUPPORT_EMAIL` y `GARCILOGA_SUPPORT_WHATSAPP`. Valores vacíos o inválidos deshabilitan el canal honestamente; sin URLs arbitrarias ni datos de cuenta en los enlaces.
- No se ha enviado correo ni mensaje WhatsApp para verificar entrega: se verifica el destino configurado.

### Skills Universe, incremento parcial

`app/components/skills-universe.tsx` se importa dinámicamente en `/competencies`, únicamente cuando el módulo de formación devuelve datos autorizados. Usa `training.summary` de `trainingPerson` y `suggestedUnits`; no añade consultas, modifica cálculos ni marca progreso. El cliente recibe una proyección mínima del resumen propio: no IDs de otros usuarios, feedback privado ni el historial completo. Máximo cinco referencias por competencia; el panel existente conserva el historial completo.

Vista 2D predeterminada, búsqueda normalizada, filtros de evidencia/brecha, selección, nivel/objetivo/brecha, últimas referencias y actividades reales. Los datos insuficientes se distinguen del cero y no se presentan como incapacidad. Vista espacial CSS con perspectiva, giro/zoom accesibles, esferas por nivel y prioridad real del perfil. Numeración y leyenda seleccionable evitan que textos largos bloqueen nodos. Coordenadas puramente visuales declaradas; sin aristas, relaciones, categorías o descripciones inventadas.

No incorpora WebGL, geometrías ni animación continua: no hay contexto que perder, render loop, descarga de Three.js ni consumo en segundo plano. No sustituye a un motor WebGL completo. Pendientes: arrastre/orbitación/pan táctil, descripción y relaciones explícitas del catálogo cuando existan, integración con cursos/certificaciones y rutas más allá de las unidades reales, revisión asistiva y validación remota multirol.

## Integración y rollback

Sin librerías nuevas, cambios de esquema ni migraciones. Revertir el commit local restaura los componentes anteriores y el correo previo; no hay datos que revertir. Antes de incorporar a #76, aplicar el incremento sobre su árbol conciliado con main, comprobar cambios concurrentes de layout/contact/login/competencies/localización y repetir build/QA. No heredar certificación de este árbol a uno fusionado distinto.

## Medición

No se inventa un porcentaje global: no hay todavía un denominador aprobado de aceptación para los diez bloques de este prompt. Para bloques preexistentes, avance/restante **N/D** hasta cerrar el inventario por requisito. Código existente no equivale a aceptación.

Se mide este incremento por diez entregables explícitos de soporte: montaje global, canal tickets/retorno Auth, WhatsApp, correo, anchos solicitados/dock, teclado/foco, formularios/modales, pantalla completa, modos/preferencias accesibles, dispositivos físicos Android/iOS. Solo se cuentan los verificados; los últimos dos requieren aceptación adicional.

Skills se mide por diez entregables: datos de matriz sin recalcular, búsqueda/filtros, selección/evidencia, unidades reales, alternativa 2D, navegación espacial básica, controles directos táctiles completos, relaciones/descripciones respaldadas, integración completa con cursos/rutas, aceptación remota/accesibilidad/dispositivos. Los seis primeros son el alcance implementado, pendiente evidencia final de navegador; el resto no está aceptado.

Los estados Planeado, En desarrollo, Implementado, Validado, Listo para despliegue y Desplegado se mantienen distintos. Ningún bloque completo se declara listo para despliegue.

## Resultado de validación local

- `npm test` con permiso de red para sockets locales de los fixtures: **1154 PASS / 0 FAIL / 0 SKIP**, 223 archivos. Incluye controles existentes de autenticación, permisos, pagos, evidencia, RLS/PostgreSQL local e integridad de traducciones. No implica prueba de Stripe remoto ni Supabase remoto.
- Build final de `scripts/release-fixture-server.mjs`: **PASS**, compilación, TypeScript y 214 páginas; backend sintético local con variables allowlist, sin credenciales productivas. `npm run lint` es un alias de typecheck en este repositorio; no existe un ESLint independiente.
- Chromium funcional: **5/5 recorridos PASS**, anchos 320/360/390/412/1280. Enlaces de contacto exactos, ticket con retorno de login sintético, Escape/foco, ocultación en edición y otros modales, dock móvil, búsqueda sin resultados/restauración, selección y detalle de nodos, cambio 2D/3D, sin overflow de página. Pantalla completa verificada en 1280. Cero errores JS y cero POST de soporte al abrir panel o explorar habilidades.
- Referencias: `evidence/node-tests.txt`, `evidence/build-and-fixture.txt`, `evidence/browser.json`; capturas revisadas `evidence/support-390.png` y `evidence/skills-3d-390.png`. Script reproducible: `scripts/qa/garciloga-360-browser-check.mjs` contra el fixture existente en 3295.
- La primera ejecución restringida de build no pudo interpretar stdout de TypeScript; con red autorizada para el fixture, build completo PASS. Primera suite detectó contacto, retorno de login y catálogo fuente desactualizados; corregidos sin omitir pruebas. Navegador detectó solapamiento de etiquetas y el plano CSS que interceptaba nodos; corregidos antes del pase final. No se certificó el fallo como éxito ni se forzaron clicks.
- No se ejecutaron pruebas físicas Android/iPhone, Xcode, WebKit, lector de pantalla, entrega de WhatsApp/correo ni E2E remotas multiempresa. No se creó un ticket remoto ni se modificó progreso real.

## Tabla de cierre del ciclo

Los porcentajes de soporte y Skills son fracciones de los diez entregables enumerados arriba, con el mismo peso. Miden aceptación local del incremento, no una certificación productiva. N/D no significa 0%: falta una matriz de aceptación integral de esos bloques y no se reemplaza con una estimación.

| Bloque | Avance real | Restante | Estado | Bloqueos o trabajo pendiente |
|---|---|---|---|---|
| Glass Enterprise | N/D | N/D | Implementado previamente; aceptación parcial | Todas las pantallas, modos y revisión asistiva |
| Dashboard 360° | N/D | N/D | Implementación existente conservada | Inventario/aceptación integral por rol y datos |
| Skills Universe 3D | 60% (6/10) | 40% | Implementado y validado localmente, parcial | Gestos completos, metadatos/relaciones, cursos/rutas y QA remota/física |
| Rutas inmersivas | N/D | N/D | Mapa actual conservado | Mapa 3D/prerrequisitos y aceptación por ruta |
| Command 3D | N/D | N/D | Organigrama/matriz 2D existentes | Jerarquía 3D y QA multiempresa |
| Simuladores | N/D | N/D | Implementación existente conservada | Rúbricas persistentes/evidencia y aceptación de escenarios |
| Android | N/D | N/D | Web móvil validada localmente | Teléfono físico, teclado/sistema, APK firmado |
| iOS | N/D | N/D | Código fuente existente | macOS, Xcode, firma e iPhone |
| Soporte flotante | 80% (8/10) | 20% | Implementado y validado localmente, parcial | Aceptación nueva en todos los modos/preferencias y dispositivos físicos |
| Integración y QA | N/D | N/D | Validación local del incremento | Conciliación con Zona #76, E2E remotas y aceptación completa |

## Siguiente trabajo concreto

1. Conciliar este incremento con la Zona #76 sobre main reciente, sin importar versiones antiguas de shell/soporte. Repetir controles sobre el árbol final antes de declararlo listo.
2. Cerrar modos, navegación asistiva y dispositivos de soporte; el acceso de tickets mantiene la API actual y sus políticas.
3. Completar Skills con un modelo autorizado de relaciones/descripciones (no inferir aristas), gestos y vínculos de cursos/rutas. Conectar rutas inmersivas sobre prerrequisitos existentes, sin acreditar clics.
4. Extender organigrama y simulaciones usando autorizaciones y persistencia actuales; conservar flags y estado honesto de los pilotos.

Los puntos 2–4 incluyen trabajo técnico pendiente, no se atribuyen al propietario. Este checkpoint no configura ejecución futura autónoma.
