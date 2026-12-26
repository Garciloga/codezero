# Garciloga 360° · ciclo 3 de 8 previstos

Al cerrar este incremento quedan **5 ciclos planificados** (4–8). La previsión es revisable: no es una fecha, una certificación completa ni una garantía de terminar en exactamente ocho ciclos. [Plan y criterios de reporte](../CYCLE-PLAN.md).

## Implementación

Dashboard individual y empresarial con widgets reales y configurables. Se reutilizan `/inicio`, `positionState`, `trainingPerson`, `loadHomeInsights`, los cálculos de competencias y las gráficas existentes. Se conservan los controles de rol, organización y planes. El sitio sigue orientado a formación y desarrollo profesional.

### Widgets y presentación

- `app/components/dashboard-widget-layout.tsx` y `lib/dashboard-widgets.ts`: visibilidad y orden real del DOM mediante botones accesibles. No se reordena con CSS. Al mover se conserva el foco en un control habilitado del mismo widget.
- Preferencias de diseño por cuenta + organización + audiencia; solo se guardan IDs de widgets y campos `order`/`hidden` en localStorage. Nunca se guardan métricas, nombres, cursos, evidencias ni borradores privados. Se normalizan IDs repetidos/desconocidos, se incorporan widgets nuevos y se permite restablecer el diseño. Fallo de almacenamiento no bloquea la sesión.
- Los widgets cerrados no montan su contenido interactivo: las gráficas se inicializan al desplegarlas. Filtros plegables, objetivos táctiles de 44 px, tokens Executive y alternativas semánticas nativas. Se conserva la personalización anterior de Inicio.
- `EvidencePanel` sale del panel detallado en el inicio individual, sin duplicar su contenido. En alumno, supervisor y empresa mantiene los filtros y las gráficas/objetivos existentes. Los errores y la fecha de consulta quedan fuera de los widgets que pueden ocultarse.
- Grupos: evaluaciones/proyectos, actividad reciente, cursos publicados, asignaciones/objetivos, gráficas/evolución, competencias; empresa añade el resumen por equipos. Los widgets académicos se omiten si formación por puesto no está activada; cursos se omite si su flag está apagado.

### Datos reales y aprobación

`lib/dashboard-learning.ts` proyecta datos ya autorizados, sin nuevas reglas de aprobación:

- Evaluaciones aprobadas desde `progress.passed`, proyectos aprobados desde `progress.projects`, denominadores del programa real. Una entrega no suma aprobación.
- Revisión pendiente únicamente para la última entrega de un proyecto sin aprobación ni revisión humana registrada de la misma organización.
- Cinco entregas recientes de la ruta seleccionada, con fechas válidas no futuras y enlaces al contenido original. No se presentan como logros aprobados.
- Fortalezas y brechas medidas incluyen **todas** las competencias con evidencia suficiente. Se corrige el contador anterior que reutilizaba las tres sugerencias principales del modelo como si fueran el total. No se cambia la rúbrica ni el cálculo de niveles.

`lib/dashboard-courses-server.ts` reutiliza el catálogo de versiones publicadas y lee `course_lesson_reads` con el cliente de la sesión, identidad verificada y políticas RLS existentes. Una consulta paginada por usuario y versiones, sin una consulta por curso. `courseProgress` conserva prerrequisitos y excluye lecturas antiguas o de otra versión.

Los contadores dicen **Cursos en lectura** y **Cursos leídos**: no equivalen a competencia, evaluación ni certificado. El alcance se declara en la interfaz: versiones actuales dentro de los primeros cien cursos del catálogo existente. No son totales ilimitados de toda la plataforma. Fallo del catálogo/lecturas produce estado no disponible, nunca cero. No se activa ningún flag productivo.

### Errores, filtros y alcance

`lib/dashboard-availability.ts` centraliza qué fuentes necesita cada indicador. Fallos de miembros, evidencia, perfiles, planes o resultados no se convierten en ausencia de metas, equipo vacío ni brecha cero. La recarga conserva vista, equipo, periodo, programa y competencia en un enlace interno codificado. Los códigos técnicos de tablas no se muestran en la nueva alerta.

Los avisos de Inicio solo afirman un total cuando todas las fuentes de `loadNotices` están disponibles; ante una carga parcial remiten al centro de notificaciones. La vista detallada y principal distinguen competencias no disponibles de cero fortalezas. No se altera el sistema de avisos ni se envían mensajes.

El periodo continúa filtrando asignaciones/planes y cortes de evolución. Los resúmenes de ruta y lecturas muestran el estado actual acumulado; la actividad reciente muestra las últimas cinco entregas, sin afirmar que sea un total del periodo. Las autorizaciones se comprueban en los cargadores existentes: un parámetro de URL o una preferencia de widgets no concede vistas empresariales.

## Seguridad y compatibilidad

Sin cambios de esquemas, migraciones, dependencias, Stripe, CFDI, facturación, jerarquías, APK/IPA o producción. Se reutiliza la lectura administrativa **solo del catálogo publicado**, como en `/courses`; las lecturas individuales usan la sesión/RLS. No se usa service role para contar lecturas privadas.

El fixture local de Academia admite datos sintéticos extra solo bajo `PM3_DASHBOARD_QA=1`, con dos organizaciones y roles. Las rutas `/__qa` pertenecen al servidor descartable de pruebas, no a la aplicación. La organización REST es sintética; los cursos/lecturas se prueban en PostgreSQL PGlite con políticas reales. No confundir esa prueba con certificación RLS remota multiempresa.

Base main `6ed09ed0`, ciclo anterior `8bd406d3`, rama `work/garciloga-360-support-20261024`. Fetch de main sin commits nuevos fuera de la base. Zona #76 abierta/Draft, HEAD `c88bb9ea`, con conflictos; intacta. Sin push, PR duplicado, merge o despliegue.

## Matriz local del bloque Dashboard 360°

Diez entregables con igual peso:

1. Evaluaciones/proyectos desde aprobación real, con denominadores canónicos.
2. Cursos actuales por cuenta/versión, distinguiendo lectura de acreditación.
3. Actividad reciente propia y contadores de competencias sin truncar a tres sugerencias.
4. Widgets con orden DOM, visibilidad, restauración y separación por cuenta/organización.
5. Vistas individuales/manager/empresa bajo los cargadores y filtros existentes.
6. Errores parciales, valores desconocidos y recarga que conserva filtros.
7. Montaje bajo demanda, filtros compactos y adaptación a los anchos solicitados.
8. Pruebas locales de dominio, servidor, navegador y traducciones.
9. Conciliación completa de todos los indicadores/módulos y rendimiento medido sobre datos de escala real; incluyendo los estados heredados de perfil público y vistas administrativas.
10. Aceptación remota multiempresa, lectores de pantalla y dispositivos físicos.

Los ocho primeros son el alcance de este ciclo; los dos últimos quedan pendientes. Registrar **80% local (8/10), 20% restante** solo al cerrar la evidencia final. No es un porcentaje de certificación productiva ni del proyecto completo.

## Verificación

- Suite general final: **1.172 PASS / 0 FAIL / 0 SKIP**. Incluye once pruebas nuevas: ocho de dominio/normalización/localización y tres del cargador de cursos (flag apagado, Auth, catálogo, consultas propias/versiones y errores).
- Build completo, TypeScript y 214 páginas: **PASS**. El script `lint` del repositorio es alias de typecheck; no se afirma un ESLint independiente.
- Navegador: **10/10 comprobaciones PASS**, incluyendo los cinco anchos 320/360/390/412/1280, montaje diferido de gráficas, orden DOM mediante teclado y foco, visibilidad y recarga, cambio de cuentas dentro del mismo navegador, vistas manager/empresa/alumno, filtro real por equipo/periodo y denegación de la vista empresa al empleado. Datos organizacionales REST sintéticos, no prueba remota de RLS.
- Lecturas de curso: flujo editorial de creación/aprobación por otra cuenta, lectura explícita y resumen actualizado solo para esa cuenta, con PostgreSQL PGlite y políticas existentes. La avería simulada muestra no disponible, sin contadores cero.
- Errores: prioridades desconocidas y avisos parciales no se convierten en cero; aviso de error visible incluso con todos los widgets ocultos; enlace de recarga conserva filtros.
- Traducciones EN/PT/FR registradas explícitamente en el catálogo cliente, incluidas etiquetas de widgets y botones de movimiento. Se mantiene el presupuesto de transferencia por sección; no se incrementa el límite para aprobar la compilación.
- Capturas revisadas del inicio móvil y capturas complementarias de widgets individual/empresa en `evidence/`. Son datos locales ficticios, no capturas productivas.
- No se certifican TalkBack/VoiceOver, Android/iPhone físicos, rendimiento de grandes organizaciones, Supabase Auth/RLS remotos o todos los módulos del dashboard administrativo.

## Continuación y rollback

Siguiente: **ciclo 4, Command**, sobre jerarquías, equipos y analítica autorizada con vistas accesibles. Permanecen los pendientes de este bloque para consolidación/QA final. No hay una tarea futura autónoma configurada.

Revertir el commit del ciclo 3 restaura el dashboard anterior; los ciclos 1–2 y los datos persistentes permanecen. Las preferencias de widgets no contienen datos y dejan de leerse al retirar el componente; no requieren migración ni borrado remoto. La incorporación a #76 exige conciliar su árbol y repetir la validación de la combinación final.


## Tabla de cierre · ciclo 3 de 8 previstos · restan 5

| Bloque | Avance real | Restante | Estado | Bloqueos / restante |
|---|---|---|---|---|
| Glass Enterprise | N/D | N/D | Base conservada | Aceptación visual global |
| Dashboard 360° | 80% (8/10) | 20% | Incremento implementado y validado localmente | Conciliación de todos los módulos, escala, QA remota/asistiva/física |
| Skills Universe 3D | 60% (6/10) | 40% | Incremento del ciclo 1 conservado | Gestos/relaciones y QA |
| Rutas inmersivas | 70% (7/10) | 30% | Incremento del ciclo 2 conservado | Hitos/certificaciones, gestos y QA |
| Command 3D | N/D | N/D | Siguiente ciclo previsto | Desarrollo y validación de jerarquías autorizadas |
| Simuladores | N/D | N/D | Implementaciones existentes | Rúbricas persistentes/evidencias |
| Android | N/D | N/D | Dashboard web verificado en cinco anchos | Teléfono físico y APK |
| iOS | N/D | N/D | Código fuente existente | macOS/Xcode/iPhone |
| Soporte flotante | 80% (8/10) | 20% | Incremento del ciclo 1 conservado | Accesibilidad y físico |
| Integración y QA | N/D | N/D | Pruebas locales aprobadas | Conciliación con Zona #76 y aceptación final |

Porcentajes: aceptación local de los entregables definidos por incremento; no certificación productiva. N/D no significa cero. Tres ciclos de ocho previstos no equivalen a 37,5% del producto terminado.

## Reproducción

Ejecutar `PM3_DASHBOARD_QA=1 node scripts/qa/academy-browser-fixture.mjs` y, con el servidor listo, `node scripts/qa/garciloga-360-cycle3-browser.mjs`. Host fijo localhost para conservar CSP de formularios/redirecciones. El fixture no hereda credenciales productivas y se elimina al detener el proceso; no activarlo en una aplicación publicada. Evidencias: `evidence/node-tests.txt`, `evidence/build-and-fixture.txt`, `evidence/browser.json`, `evidence/browser.txt` y capturas PNG.
