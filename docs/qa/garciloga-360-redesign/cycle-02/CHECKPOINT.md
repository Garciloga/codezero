# Garciloga 360° · ciclo 2 de 8 previstos

Después de este ciclo quedan **6 ciclos planificados** (3–8). Es una previsión revisable, no una garantía de aceptación global ni una fecha de producción. El plan y el alcance de cada ciclo están en [CYCLE-PLAN.md](../CYCLE-PLAN.md). El incremento anterior es el ciclo 1, commit `2532b12e`.

## Alcance implementado

Mapa reutilizable de aprendizaje en las nueve rutas profesionales existentes (`/positions`) y en el lector de cursos publicados (`/courses/[slug]`). Se conserva contenido, formularios, enlaces, planes y reglas de aprobación. No se crean pantallas independientes sin backend ni se sustituye Academia por un mockup.

- `lib/learning-route-map.ts`: adaptadores puros que proyectan únicamente IDs de catálogo, títulos, tipos, estados, aprobación histórica, requisitos, competencias y enlaces. No serializan respuestas correctas, borradores, historiales privados ni IDs de personas.
- `app/components/learning-route-map.tsx`: lista compacta predeterminada, mapa 2D y mapa espacial CSS 3D; selección, filtros de etapa/módulo y estado, requisitos navegables, competencias y apertura del contenido real. Máximo ocho nodos visibles por página. Zoom e inclinación bajo demanda, sin animación continua ni WebGL. No se afirma que exista un motor Three.js o un mapa de realidad virtual.
- `learning-route-map-disclosure.tsx`: el curso carga e inicializa su mapa al desplegarlo, sin arrancar la escena en cada visita al lector.
- `learning-route-map.css`: tokens Executive existentes, responsividad, foco visible, superficies legibles y alternativa sin transformaciones; sin librerías nuevas.

## Fuente de verdad y permisos

### Rutas profesionales

Se reutiliza `positionState(org)` y su sesión real: evidencia propia, organización validada, progreso calculado por servidor y catálogo canónico. Se conservan Customer Success, Onboarding, Account Management, Customer Support, Technical Support, Key Account Management, Product Specialist, Project Management y Manager/Team Lead. Nueve programas, quince niveles cada uno, en ES/EN/PT/FR.

El adaptador comparte con el formulario la función pura `positionItemAvailability`: un nivel requiere el examen anterior; un examen requiere sus lecciones y el proyecto aprobado cuando existe. El RPC `submit_position_practice` conserva la autorización definitiva. El mapa no ejecuta el RPC, no altera las políticas ni concede permisos.

Estados: disponible, bloqueado por prerrequisito, en progreso, pendiente de evaluación, completado, restringido por plan. El progreso ya aprobado se conserva aunque cambie el acceso del plan: la aprobación histórica y el estado de acceso son datos separados. Una entrega no demuestra aprobación; los proyectos se completan solo con los conjuntos de aprobación existentes. La aprobación pendiente se obtiene de la última entrega sin revisión humana registrada; no se inventa una nota.

Los requisitos del panel son relaciones existentes, no conexiones inferidas por afinidad visual. Las posiciones de tarjetas y su relieve son presentación. No se dibujan dependencias artificiales entre nodos consecutivos.

### Cursos publicados

Se reutilizan el guard de publicación, la sesión, la versión publicada, lecturas propias por usuario/versión, `unmetPrerequisites` y las rutas originales `/api/courses/read`. Se distingue explícitamente lectura de evaluación o certificación. Desmarcar un antecesor vuelve a bloquear descendientes con lecturas antiguas. Fallo de consulta = estado desconocido, tanto en el mapa como en el encabezado del curso; no se muestra un cero fingido.

El nodo bloqueado abre la ruta original para consultar los requisitos; el servidor sigue impidiendo mostrar o marcar el contenido no habilitado. Seleccionar, filtrar, cambiar vista o inclinar el mapa no guarda progreso.

## Compatibilidad y cambios

Sin migraciones, dependencias, cambios de Stripe, cobros, RLS o datos remotos. No se cambia Android/iOS nativo. `scripts/qa/academy-browser-fixture.mjs` activa formación por puesto únicamente en su entorno local sintético para validar ambas integraciones con la misma compilación.

La rama continúa `work/garciloga-360-support-20261024`, sobre main `6ed09ed0`. `git fetch origin main` confirmó que no había commits nuevos de main fuera de la base durante este ciclo. Zona #76 continúa abierta/Draft y con conflictos, HEAD `c88bb9ea`; no se toca, fusiona ni se crea un PR duplicado. No push ni despliegue.

## Medición del bloque Rutas inmersivas

Diez entregables con igual peso:

1. Conservar y proyectar los nueve programas reales.
2. Mostrar estados procedentes del progreso autorizado, sin acreditar interacción.
3. Exponer y respetar los requisitos del contenido real.
4. Tres presentaciones: lista, 2D y espacial CSS 3D.
5. Abrir Academia mediante los enlaces originales.
6. Filtrar etapas/módulos/estados y acotar nodos visibles.
7. Verificación local de planes, lectura, aislamiento entre cuentas y anchos solicitados.
8. Hitos/certificaciones y cobertura de todos los tipos de contenido del prompt.
9. Navegación espacial completa por gestos, revisión asistiva y rendimiento medido.
10. Aceptación remota multiempresa y dispositivos físicos.

Los primeros siete son el alcance de este incremento; los tres últimos permanecen pendientes. Solo después de pasar las pruebas finales se registra **70% local, 30% restante** para esta matriz, no como certificación de todo el producto. Los otros bloques mantienen la medición del ciclo 1; no se incrementan por este mapa.

## Verificación

- Suite general: **1.161 PASS / 0 FAIL / 0 SKIP**; incluye siete pruebas nuevas de dominio, las nueve rutas y cuatro idiomas, aislamiento de la proyección de datos, planes, prerrequisitos de examen/proyecto, aprobación histórica tras restricción de plan y bloqueo transitivo de lecturas antiguas.
- Build completo, TypeScript y 214 páginas: PASS sobre el último código funcional. La compilación se repite después de cada corrección visual que requiere verificar el bundle servido. `lint` del proyecto es alias de typecheck; no existe un ESLint independiente.
- Catálogo y auditoría de localización: sin omitir controles; traducciones nuevas EN/PT/FR y fuente común sincronizadas.
- Navegador: **9/9 comprobaciones PASS**. Incluyen los nueve programas, guardas de plan/avance, flujo editorial con revisión por otra cuenta, cinco anchos (320/360/390/412/1280), navegación real, separación de lecturas entre cuentas y error de consulta. **30 comprobaciones de contraste PASS** en los tres selectores de vista, cinco anchos y claro/oscuro, con el cursor sobre el botón; no es una auditoría global WCAG. Auth sintético y PostgreSQL PGlite con migraciones editoriales/de lectura existentes; sin credenciales ni operaciones productivas.
- Hallazgos corregidos: nombres accesibles de selectores; host local coherente con CSP para los formularios; espera de navegación de Next Link en el test; contraste del selector activo al pasar el cursor y al alternar tema. Se evita interpolar texto y fondo del selector entre temas, sin anular las preferencias de movimiento reducido. No se relaja CSP ni se fuerzan clicks.
- Aceptación pendiente: Supabase/Auth remotos, organizaciones reales, Android/iOS físico, VoiceOver/TalkBack, gestos completos y rendimiento medido. No hay compilación nativa, Xcode o publicación.

## Rollback

Revertir el commit del ciclo 2 restaura las páginas anteriores y conserva el ciclo 1. No hay migraciones o datos que revertir. Para la Zona #76 hay que conciliar primero su árbol divergente con main y repetir build/pruebas del resultado; esta evidencia no certifica una futura combinación de árboles.

## Siguiente ciclo

Ciclo 3: dashboard con indicadores reales individual/empresa, cobertura de errores y filtros/personalización, con continuidad hacia Skills. Los pendientes técnicos de rutas permanecen registrados para consolidación e integración; no se atribuyen al propietario. Android/iOS físico y Xcode son dependencias externas. No se configura una tarea futura autónoma.


## Tabla de cierre · ciclo 2 de 8 previstos · restan 6

| Bloque | Avance real | Restante | Estado | Bloqueos / restante |
|---|---|---|---|---|
| Glass Enterprise | N/D | N/D | Base existente; controles del mapa verificados | Aceptación visual global |
| Dashboard 360° | N/D | N/D | Existente; ciclo 3 previsto | Cobertura por rol/datos |
| Skills Universe 3D | 60% (6/10) | 40% | Incremento del ciclo 1 conservado | Gestos/relaciones y QA remota/física |
| Rutas inmersivas | 70% (7/10) | 30% | Incremento implementado y validado localmente | Hitos/certificaciones, gestos, QA remota/física |
| Command 3D | N/D | N/D | Organigrama/matriz existentes | Vista 3D y aceptación multiempresa |
| Simuladores | N/D | N/D | Implementaciones existentes | Rúbricas persistentes/evidencias |
| Android | N/D | N/D | Web de rutas validada en anchos móviles | Dispositivo físico y APK |
| iOS | N/D | N/D | Código fuente existente conservado | macOS/Xcode/iPhone |
| Soporte flotante | 80% (8/10) | 20% | Incremento del ciclo 1 conservado | Modos/accesibilidad y físico |
| Integración y QA | N/D | N/D | Pruebas locales del incremento aprobadas | Conciliación con Zona #76 y aceptación final |

Los porcentajes son de las matrices de entregables documentadas de cada incremento, no de la certificación productiva. N/D no significa cero. Dos ciclos realizados de ocho previstos tampoco equivalen a 25% del producto terminado.

## Evidencias y reproducción

- `evidence/node-tests.txt`: suite general 1.161/1.161, sin omitidas.
- `evidence/domain-tests.txt`: siete comprobaciones puras específicas del mapa.
- `evidence/localization.txt`: auditoría de traducciones.
- `evidence/build-and-fixture.txt`: build, TypeScript y servidor local.
- `evidence/browser.json` y `evidence/browser.txt`: recorridos y resultado de navegador.
- `evidence/course-390.png`: captura de presentación móvil revisada.
- Arrancar `node scripts/qa/academy-browser-fixture.mjs` y ejecutar `node scripts/qa/garciloga-360-cycle2-browser.mjs`. El script de navegador solo admite el localhost fijado, usando datos sintéticos y PGlite. No habilitar flags en producción para reproducir estas pruebas.
