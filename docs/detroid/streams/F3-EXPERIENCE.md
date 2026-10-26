# Frente 3 · Experiencia web y Android Detroid

Fecha: 2026-10-26. Rama exclusiva: `work/detroid-262-experience`.
PR principal: [#262 — detroid](https://github.com/Garciloga/codezero/pull/262), OPEN/DRAFT.
Punto de partida verificado tanto por GitHub como por `git rev-parse HEAD`:
`fd8be3ca651be71040e143ce688a525cc404cf45`. Sin fusiones, despliegue o APK.

## Inventario y decisiones

Se revisaron `/detroid`, `/decisions`, los componentes `detroid-*`, el cliente,
las cinco fuentes de localización previas, los dos scripts de navegador,
README, PROGRESS, roadmap y documentación de validación. La experiencia ya
incluía creación, reanudación e índice de intentos, decisiones, justificación,
ayuda, confianza declarada, recorrido, análisis, alternativa temporal,
prácticas sugeridas, entrega académica y consulta de revisión. Se amplían estos
componentes; no se reemplazan ni se crea otro motor, servicio o cálculo.

`mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt` utiliza
WebView y controles nativos del shell. Se mejora la web compartida, sin tocar
manifest, navegación, configuración o componentes nativos. No hay un módulo
Detroid nativo independiente que justifique duplicar reglas.

## Bloque 1 · Navegación del recorrido y acceso rápido

Código visual: `dea7825`. QA: `58e6d41`.

- Visor existente con minimapa secuencial de los puntos autorizados, selección,
  centrado contenido y retorno al punto actual. No representa etapas futuras.
- Flechas izquierda/derecha, Home y End entre nodos; los enlaces causales también
  trasladan el foco al nodo de origen. Alternativa textual conservada.
- Detalle lateral desde 960 px; paneles apilados en móvil. Navegador numérico
  compacto hasta 600 px con nombres accesibles completos. Texto de escritorio
  truncado visualmente en el minimapa, disponible completo al seleccionar.
- Widgets reutilizables de campaña activa y siguiente decisión/estado de cierre.
  Accesos rápidos a intentos, recorrido y decisión o cierre mediante anclas.
- Indicador explícito de red disponible/desconectada. `navigator.onLine` solo
  informa de la red del navegador: nunca garantiza acceso al servidor ni guardado.
  No hay escrituras automáticas al recuperar conexión ni almacenamiento offline.
- Nuevas etiquetas completas ES/EN/PT/FR; recorrido reutiliza las ya existentes.
  Temas, objetivos táctiles de 44 px y movimiento reducido conservados.

Los widgets consumen `AttemptJourney`, su nodo actual y su estado `finished`.
No producen porcentajes, competencias, niveles, brechas, revisión aprobada ni
recomendaciones. El cierre de capítulo sigue separado de la certificación.

### Conexión y fixtures

En producto se utiliza exclusivamente la API personal existente `/api/detroid`,
con lectura autorizada, readback, reintentos idénticos y control de revisión.
No se añadió ningún endpoint. La ruta sigue sometida a su flag y autorización
existentes; no se ha activado ni instalado SQL en un entorno remoto.

Los fixtures se limitan a QA aislada. Los widgets muestran explícitamente
`DEVELOPMENT FIXTURE` en sus capturas; el visor usa datos simulados identificados.
El player de integración usa handlers y servicio reales con PostgreSQL PGlite
desechable, identidad y límite de peticiones simulados. No equivale a Auth/RLS
remoto ni a una sesión de usuario real.

### Escritorio y Android

Mismo contrato y acciones. Escritorio muestra minimapa con títulos abreviados y
panel lateral; móvil utiliza índices táctiles, anclas y paneles apilados. Solo el
árbol tiene desplazamiento horizontal contenido; no se captura el gesto vertical
de la página. El zoom conserva texto legible. No se cambió el shell Android.

Anchos CSS automatizados: 320, 360, 390, 412, 480, 960 y 1440 px. 480 px es una
comprobación adicional, no una prueba física de Galaxy S25 Ultra. WebView,
TalkBack, teclado físico Android y Galaxy S25 Ultra siguen pendientes de prueba.

## QA del bloque

Los resultados pertenecen al código de esta rama, no a cifras históricas del PR.

| Comando | Resultado | Alcance |
| --- | --- | --- |
| `npm run typecheck` | PASS | Proyecto completo, repetido tras añadir widgets. |
| `node --test --test-isolation=none tests/detroid-*.test.mjs` | 132/132 PASS | Motor, cliente, contratos, handlers y PGlite; no identidad remota. |
| `node scripts/detroid-journey-browser-qa.mjs` | 172 comprobaciones PASS | Chromium real, siete anchos, dos temas, teclado, selección, causalidad y ausencia de nodos futuros. |
| `node scripts/detroid-experience-browser-qa.mjs` | 227 comprobaciones PASS | Chromium real, cuatro idiomas, siete anchos, dos temas, objetivos táctiles, foco y eventos de conexión. |
| `node scripts/detroid-player-browser-qa.mjs` | 209 comprobaciones PASS | Chromium → handlers → servicio → PGlite, identidad simulada; incluye retirada de widgets al revocar acceso. |
| `git diff --check` | PASS | Sin errores de espacios. |
| Build completo | NOT RUN | No se atribuye el build histórico a este bloque. |

Inicialmente ambos scripts de navegador fallaron al arrancar Chromium por
`setsockopt: Operation not permitted`. Se ejecutaron de nuevo con permiso de red
adicional del sandbox, sin cambiar políticas ni desactivar verificaciones TLS.
Hubo una desconexión transitoria del ejecutor; se recuperó el workspace.

La primera ejecución integral llegó a una entrega concurrente y recibió HTTP 503
`DETROID_UNAVAILABLE`. Se localizó el defecto en el propio adaptador PGlite del
script: devolvía solo `error.code`, descartando `error.message`, necesario para
reconocer `DETROID_ALREADY_SUBMITTED`. Se corrigió el adaptador para conservar
ambos campos, como hacen las pruebas de servicio existentes. No se cambió API,
SQL, motor ni se sustituyó el conflicto por una respuesta prefabricada. El script
conserva respuestas de fixtures en el directorio temporal si vuelve a fallar.

No se afirma auditoría completa de contraste ni prueba humana de lector de
pantalla. Se comprobaron foco, semántica, tamaños y overflow automatizados;
NVDA/VoiceOver/TalkBack y contraste con todas las personalizaciones requieren
una sesión manual. La organización no está soportada por la ruta personal:
no se simula un selector ni se atribuye aislamiento corporativo a esta QA.

### Cobertura y límites de los estados

- Inicio sin intento, carga de análisis/revisión y errores de transporte: ejercitados
  por el player; lista vacía y contratos inválidos también tienen pruebas Node.
- Guardado concurrente, borrador retenido, reintento tras respuesta perdida y
  revocación de sesión: player con dos pestañas/identidad simulada.
- Respuesta tardía tras desmontaje/cambio de contexto: requiere un escenario de
  navegador específico; no se confunde con perder una confirmación.
- Forbidden corporativo, cambio real de organización y revocación de membresía:
  pendientes de contrato e integración autorizados. La ruta es personal.
- Lectores de pantalla reales y comprobación completa de contraste: pendientes.

### Evidencia visual

Capturas de componentes aislados con fixtures, no de producción:

- [Recorrido escritorio](evidence/f3-block-01/journey-desktop.png)
- [Recorrido móvil](evidence/f3-block-01/journey-mobile.png)
- [Widgets escritorio](evidence/f3-block-01/widgets-desktop.png)
- [Widgets móvil](evidence/f3-block-01/widgets-mobile.png)
- [Player integrado con PGlite](evidence/f3-block-01/player-mobile.png)

Logs reales en `evidence/f3-block-01/`. No contienen credenciales ni datos reales.

## Dependencias de contrato · solicitud para Frente 2/4

Esta tabla es una propuesta documentada; no implica que se haya enviado un
mensaje a otros equipos ni que exista un contrato aprobado.

| Elemento pendiente | Extensión o integración necesaria | Comportamiento hasta entonces |
| --- | --- | --- |
| Información consultada en cada decisión | Proyección autorizada de información disponible/consultada y referencias, con versión | No inventar consultas ni exponer narrativa futura. |
| Progreso por etapa/campaña | Identificador y nombre de etapa, posición y total autorizado del servicio | Mostrar solo puntos conocidos y estado actual, sin porcentaje local. |
| Panel profesional, brechas y evidencias | Contrato publicado del Frente 2 con procedencia canónica del Frente 4, permisos, revisión y datos insuficientes | Reutilizar entrega/revisión existente; no leer de nuevo ni recalcular competencias. |
| Recorrido profesional | Referencias y permisos de itinerarios, objetivos y evidencias del servicio | Componente visual pendiente; no modificar páginas corporativas. |
| Comparación de intentos guardados | Endpoint validado con autorización personal de ambos intentos y versionado | Candidato puro del HEAD no conectado; exploración temporal existente se conserva. |
| Plan de práctica persistente | Contrato de plan/acciones, fechas, estado y autorización | Reutilizar recomendaciones del análisis, sin crear asignaciones o planes locales. |
| Organización | Contrato de sesión/contexto e invalidación por organización acordado con integrador | Ruta personal existente, sin cambiar shell ni acceso corporativo. |

## Avance y siguiente entrega

Frente 3: **10% estimado del alcance solicitado**, estimación de planificación,
no métrica del producto. Primer bloque visual implementado y probado en parte;
el panel profesional, etapas completas, comparación guardada, plan persistente,
integración corporativa y validación Android física siguen pendientes. No se
modifica la estimación global previa del PR (27% del alcance base).

Siguiente entrega: completar revisión manual de
accesibilidad/WebView con integrador y conectar paneles de evidencias/etapas
cuando los Frentes 2/4 publiquen contratos. Mientras tanto, se pueden desarrollar
componentes desacoplados con fixtures explícitos, sin presentarlos como funciones
conectadas. No se solicita una API alternativa ni un segundo lector canónico.
