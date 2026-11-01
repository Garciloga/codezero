# Árbol panorámico de Prisma — contraste y verificación

Fecha: 1 de noviembre de 2026. Base revisada: `710ee5587ff2a364e36e8a33c6b6bd6473d7944a`.

## Boceto frente al motor

| Elemento | Evidencia y alcance |
| --- | --- |
| Decisiones y bifurcaciones | `lib/detroid/engine.ts`: escenarios DAG, elecciones elegibles y reconstrucción determinista desde comandos. |
| Efectos diferidos | `Choice.later`, cola de efectos y `Event.triggered`: la consecuencia se aplica al entrar en el destino declarado. |
| Conexiones entre capítulos | Compilador narrativo, flags, relaciones, hooks y reglas condicionales; el estado se transporta al terminar cada capítulo. |
| Recuperación | Nodos de recuperación, lecciones y alternativas de corrección. No equivale a aprobación académica. |
| Año narrativo | 36 capítulos en 12 meses lógicos; 158 nodos y 289 alternativas declaradas en el contenido autoral revisado. Son totales del catálogo narrativo, no un único intento ni una promesa de disponibilidad para todos los planes. |
| Cambio de puesto | Exploración y evidencias de desarrollo. No hay promoción automática ni predicción garantizada de empleabilidad. |
| Mapa completo del boceto | Era una propuesta visual, no una captura de producción. Sus 24/72/8 no eran cantidades del producto. |

## Implementación

- La portada incorpora un mapa panorámico interactivo inmediatamente después del hero.
- El caso de demostración es público, ficticio y separado de los intentos académicos. Reutiliza el motor puro de Prisma; no guarda progreso, no usa cuentas y no emite certificados.
- Sus cantidades se calculan del escenario: 9 situaciones, 16 alternativas y 2 cierres. Tiene rutas guiadas y decisiones manuales, indicadores reconstruidos, restricciones por confianza, efectos diferidos y recuperación.
- La vista privada conserva permisos y política de no revelar futuros. Permite mostrar todo el recorrido registrado, ajustar el mapa e inspeccionar conexiones observadas.
- La proyección causal corrige dos huecos: incorpora efectos diferidos efectivamente activados y descarta referencias de condiciones no satisfechas o reglas de transición no seleccionadas. Las condiciones usan el contexto real de compilación. El carry se atribuye después de completar el capítulo, de acuerdo con el motor.
- Las relaciones acumuladas y flags/hooks resueltos participan en la atribución; los enlaces indican dependencias del caso simulado, no causalidad sobre la vida laboral.
- No se alteran reglas de escenarios publicados, versiones académicas, puntuación, permisos ni activaciones de planes.

## Verificación realizada

1. **PASS — motor público:** enumeración de todos los caminos elegibles de la demo; ambos cierres alcanzables, sin callejones sin salida. Las rutas de promesa y recuperación producen resultados distintos y un efecto diferido observado.
2. **PASS — motor anual:** 27 recorridos completos (3 perfiles × 3 bandas de experiencia × 3 políticas de selección), hasta terminar los 36 capítulos. Esto es muestreo sistemático, no enumeración de todas las combinaciones posibles del año.
3. **PASS — regresión de integración:** las 11 pruebas existentes F4 pasan; reconstrucción determinista, propietario, límites de grafo, no spoilers y puente de analíticas.
4. **PASS — regresiones nuevas:** una rama OR no satisfecha no fabrica aristas; un efecto diferido aparece únicamente tras su activación en el motor.
5. **PASS — Supabase QA real (`lfbviwinvgcydgcpfezp`):** 36 capítulos, 77 decisiones y 78 revisiones guardadas usando el RPC real, con lectura final exactamente igual al intento reconstruido. Lectura de otro propietario y revisión obsoleta rechazadas; RPC inaccesible a anon/authenticated. Transacción revertida y ausencia posterior del registro sintético confirmada. No se alteró producción.
6. **Preparado — navegador:** `scripts/prisma-panorama-browser-check.mjs`, integrado en la matriz Chromium/Firefox/WebKit. Comprueba hidratación, rutas calculadas, decisiones manuales hasta cierre, efecto diferido, teclado, zoom y overflow a 360/390/1365 px en ambos esquemas de color. Usa exclusivamente un servidor y una base sintética locales, sin credenciales reales.

## Límites de la evidencia

La prueba QA valida el servicio de persistencia y los comandos completos. No demuestra una sesión real de usuario de extremo a extremo por HTTP. La comprobación de navegador y el estado de despliegue deben informarse a partir de sus resultados, sin inferirlos del código ni del estado READY. La demo pública jamás se presenta como el expediente de una persona real. La vista personal sigue dependiendo de su activación, sesión y permisos existentes.
