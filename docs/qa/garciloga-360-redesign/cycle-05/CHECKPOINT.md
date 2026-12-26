# Garciloga 360° · ciclo 5 de 8 · Immersive

Incremento implementado y validado localmente en `/simulator`. **Quedan 3 ciclos planificados (6–8)**. No equivale a terminar el bloque completo ni a estar listo para producción.

## Arquitectura y alcance

Se conservan los cuatro escenarios existentes, sus decisiones, explicaciones, errores críticos y versión `situation-simulator-v1`: incidente de soporte técnico, prospección, capacidad/liderazgo y experimento de Growth. El propósito sigue siendo aprendizaje profesional, sin decisiones de contratación. No se duplican ni sustituyen los cursos, prácticas escritas o revisiones humanas de #231.

- Guías editoriales con objetivos concretos y temas de la matriz canónica. Son temas relacionados, no relaciones automáticas de evidencia ni cálculos nuevos de nivel.
- Rúbrica visible: calidad 0–3 por decisión, resultado ponderado del caso y revisión ante errores críticos. Confianza/riesgo están identificados como estimaciones ficticias. El número de mejores alternativas registrado por el servidor es una medida diferente, explicada expresamente.
- Recorrido en lista y vista 2.5D con profundidad opcional. Los pasos futuros no son botones de aprobación. Solo confirmar una decisión avanza; volver a decidir reconstruye el estado sin conservar puntos descartados. Los pasos confirmados pueden revisitarse. La escena se carga bajo demanda y no tiene bucle de animación, WebGL o dependencias nuevas.
- Resultado confirmado por servidor separado de cambios locales posteriores. El contrato existente `record_activity_attempt` conserva decisiones, versión, resultados por decisión y puntuación por mejores alternativas. No se inventa una evidencia revisada ni se modifica el perfil de competencias, rutas aprobadas, certificados o desempeño laboral.
- Guardado automático al finalizar con promesa única por partida; los montajes repetidos comparten la petición. Reintento explícito tras fallo conserva UUID y respuestas originales, incluso después de volver a decidir. Un callback de una pantalla anterior no modifica la nueva partida. Repetir el caso crea UUID nuevo.
- Historial propio de los últimos 20 registros, con consulta de sesión y filtros explícitos por cuenta/tipo, bajo RLS. Proyección sin respuestas o IDs de otras personas. No se presenta como un total histórico ni como acreditación. Recarga mediante GET real para consultar intentos nuevos.
- Fuente no disponible se distingue de historial vacío; la práctica permanece abierta. Se corrige la afirmación heredada de que el simulador no guarda respuestas, pues ya existía persistencia.
- API conserva controles de feature flag, origen, sesión y frecuencia; rechaza JSON null/array con 400 y recalcula las decisiones, ignorando usuario/puntuación enviados por el cliente.
- Enlace a matriz real y enlace condicional a prácticas asignadas con revisión humana cuando el interruptor existente de cursos lo permite. No se activa un módulo apagado por razones visuales.

## Seguridad, datos y colaboración

No hay migraciones nuevas, aplicación de migraciones remotas, cambios de Stripe Live/CFDI/facturación ni APK/IPA. Se reutiliza la escritura privilegiada ya existente: usuario obtenido de la sesión, contexto de organización null y RPC cerrado a clientes. El historial utiliza exclusivamente el cliente de sesión; no service role para leer historiales privados.

Revisión Supabase: changelog y contrato existente inspeccionados; sin uso de metadata editable para autorización, ampliación de RLS ni claves en cliente. Revisión React: guías/historial en servidor, consultas paralelas independientes, escena dinámica, estados derivados y limpieza de suscripciones a resultados asíncronos, sin listeners o animaciones globales.

Base remota revisada `2532f81d` (#231), ya incorporada en el ciclo 4; fetch sin nuevos commits pendientes de main al cierre. PR #220 fusionado. Zona #76 continúa abierta/Draft, HEAD `c88bb9ea`, no fusionable según GitHub; intacta. Sin push, PR duplicado, merge remoto o despliegue.

## Verificación

- Suite general: **1.199 PASS / 0 FAIL / 0 SKIP**. Siete pruebas nuevas de persistencia/reintento, proyección del historial, guías, cargador y ruta real con gates, JSON malformado y puntuación/usuario manipulados. La prueba antigua de estructura del reproductor se ajustó a la nueva separación; se mantienen los controles críticos existentes.
- Build/TypeScript y **216 páginas** aprobados. El script lint del repositorio es alias de TypeScript, no ESLint independiente.
- Navegador: **9/9** comprobaciones, incluyendo pérdida de respuesta después de persistir, reintento con payload idéntico, volver a decidir sin nuevo registro, reinicio con registro nuevo, historial actualizado mediante GET, aislamiento de cuentas, fuente caída, origen indebido y usuario/puntuación manipulados.
- Anchos 320/360/390/412/1280, cuatro casos en la interacción inicial, teclado/foco, vista diferida y transform CSS efectivo, ausencia de desbordamiento y de escrituras al explorar o confirmar pasos incompletos. Capturas locales revisadas; soporte flotante y navegación inferior conservados.
- SQL: **10 comprobaciones PASS** en `academic-activity-db-check.mjs`, siete heredadas y tres nuevas de simulaciones. Se aplican migraciones existentes a PGlite descartable; se verifican idempotencia, respuestas originales, RLS propia, writer cerrado y exclusión de métricas empresariales de labs/diplomas.
- Auth del navegador sintético; RPC/tabla/RLS de intentos son PostgreSQL PGlite real local. No es certificación de Supabase remoto, Android físico, TalkBack o VoiceOver.
- EN/PT/FR agregados; aviso de privacidad también en el catálogo heredado del simulador. Presupuestos de sección conservados. La revisión visual detectó una importación CSS faltante; corregida y comprobada con transform calculado en navegador antes del cierre.

## Matriz local de Simuladores

Diez entregables con igual peso:

1. Reutilizar el motor y rúbricas existentes sin cambiar la lógica de aprobación académica.
2. Objetivos y competencias editoriales canónicas, con límites claros.
3. Recorrido accesible y profundidad opcional con consecuencias reales del motor.
4. Guardado confirmado, reintento idempotente, reinicio y cambios posteriores diferenciados.
5. Historial propio, permisos y manejo honesto de errores.
6. Traducciones, teclado, carga diferida y adaptación web a los cinco anchos.
7. Pruebas locales de dominio, servidor, SQL y navegador.
8. Ampliación y aprobación editorial de los demás escenarios solicitados: recuperación CS, expectativas de Account Management, implementación retrasada, prioridad de incidentes y riesgos de proyectos. No se presentan los cuatro casos actuales como cobertura completa de esos ejemplos.
9. Integración adicional de entregables/evidencias revisadas con Academia cuando exista una rúbrica aprobada y sin convertir puntuación simulada en competencia acreditada.
10. Aceptación remota, asistiva, física y rendimiento representativo.

Los siete primeros están implementados y validados localmente: **70% local (7/10), 30% restante**. No es porcentaje de certificación productiva ni del proyecto total.

## Tabla de cierre · ciclo 5 de 8 previstos · restan 3

| Bloque | Avance real | Restante | Estado | Bloqueos / restante |
|---|---|---|---|---|
| Glass Enterprise | N/D | N/D | Base conservada | Aceptación visual global |
| Dashboard 360° | 80% (8/10) | 20% | Validado localmente | Conciliación global, escala y QA remota/física |
| Skills Universe 3D | 60% (6/10) | 40% | Incremento conservado | Gestos/relaciones y QA |
| Rutas inmersivas | 70% (7/10) | 30% | Incremento conservado | Hitos/certificaciones y QA |
| Command 3D | 80% (8/10) | 20% | Validado localmente | Escala y QA remota/asistiva/física |
| Simuladores | 70% (7/10) | 30% | Implementado y validado localmente | Más escenarios, entregables revisados y aceptación externa |
| Android | N/D | N/D | Web verificada en cinco anchos | Teléfono físico y APK |
| iOS | N/D | N/D | Código existente conservado | macOS/Xcode/iPhone |
| Soporte flotante | 80% (8/10) | 20% | Incremento conservado | Accesibilidad y físico |
| Integración y QA | N/D | N/D | Main conciliado localmente | Zona #76 y aceptación final |

Matrices locales: N/D significa no determinado, no cero. Cinco ciclos de ocho no equivalen a 62,5% del producto terminado.

## Continuación, reproducción y reversión

Siguiente: **ciclo 6, Android e iOS**, inspección de arquitectura nativa, densidad/tacto/áreas seguras y preparación verificable de compilación. Los escenarios restantes siguen registrados para consolidación; si requieren más trabajo, se ajustará el plan en lugar de prometer aceptación al octavo ciclo. No hay ejecución futura autónoma programada.

Fixture descartable: `PM5_IMMERSIVE_QA=1 node scripts/qa/academy-browser-fixture.mjs`, luego `node scripts/qa/garciloga-360-cycle5-browser.mjs`. SQL local: `node scripts/academic-activity-db-check.mjs`. El flag de simulador se activa únicamente dentro del fixture; no se modifica producción. Evidencias en `evidence/`.

Revertir el commit del ciclo 5 restaura la UI previa y el mismo contrato de datos. Los intentos previos permanecen; no se borran datos ni se requiere revertir migraciones. El parche acumulado incluye #231 recibido de main; la entrega diferencial frente a main se puede revisar con `git diff origin/main...HEAD`.
