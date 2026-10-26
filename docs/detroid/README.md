# detroid · Perfil vivo y decisiones profesionales
Fecha: 26 de octubre de 2026.
Estado: especificación para implementación. Este PR no implementa ni habilita funcionalidades de producto.

## Objetivo
Conectar decisiones, consecuencias, evidencias, evolución de competencias, recomendaciones y seguimiento. Explorar desarrollo entre puestos, inicialmente Customer Success → Account Manager, mediante prácticas observables y revisión humana. Marca pública: Garciloga. Nombre del PR: detroid.

## Experiencia visual solicitada
Referencia aportada por el propietario: 80789.jpg, diagrama ramificado con recorrido destacado, alternativas atenuadas, finales y controles de desplazamiento/zoom. Usar una composición original coherente con Garciloga; no reutilizar imágenes ni personajes del videojuego.
- Árbol navegable con inicio, decisiones, alternativas, consecuencias inmediatas y diferidas, convergencias y finales.
- Resaltar la ruta realmente tomada. Diferenciar alternativas no exploradas, bloqueadas y disponibles. No confundir porcentaje explorado con dominio.
- Zoom, desplazamiento, ajustar al contenido, volver a decisión actual, leyenda y filtros por competencia/intento/fecha.
- Seleccionar un nodo muestra contexto, opción elegida, justificación, alternativas consideradas, métricas antes/después, causa de cada consecuencia y evidencia asociada.
- Durante una evaluación ocultar soluciones y consecuencias futuras; desbloquear comparación explicada al finalizar según la política del caso.
- Móvil: navegación por etapas y detalle en panel, además del árbol. Contención del desplazamiento dentro del visor. Alternativa textual accesible con teclado; color acompañado de texto, iconos y valores.

## Perfiles y permisos
Individual: usuario ve exclusivamente sus árboles, resultados, evolución y recomendaciones.
Equipo: team leader autorizado ve árboles y mapas de calor de miembros bajo su alcance activo. Comprobar alcance en servidor y RLS, también en exportaciones; no confiar en IDs del cliente.
Mantener separado el historial personal del corporativo. Definir explícitamente qué retroalimentación propia recibe el empleado; esto no habilita el panel de compañeros.
Cambiar equipo, salir de una organización o revocar permisos debe revocar acceso. No copiar datos personales a notificaciones.

## Aprendizaje y motor de decisiones
1. Casos ramificados versionados con alternativas plausibles y compromisos entre objetivos; evitar una opción evidentemente buena frente a distractores triviales.
2. Registrar decisión, razonamiento, hechos usados, incertidumbre, alternativa descartada, coste de oportunidad y método de comprobación.
3. Consecuencias acumulativas sobre confianza, valor/adopción, ingresos, margen, riesgo, tiempo y capacidad. Son métricas del escenario, no predicciones del desempeño real.
4. Separar conocimiento, criterio demostrado y autonomía; registrar ayuda usada y revisión.
5. Distinguir errores recurrentes, incidentes aislados, mejora sostenida y evidencia insuficiente.
6. Generar hasta tres acciones prioritarias con motivo, práctica vinculada, objetivo y criterio de cierre.
7. Reevaluar con un caso equivalente diferente; comparar antes/después sin inflar niveles por repetir la misma respuesta.
8. Permitir explicación del contexto, intereses declarados y solicitud de revisión del participante.

## CS → Account Manager: primera exploración
Evaluar discovery comercial, valor y resultados del cliente, negociación, expansión responsable, stakeholders, forecast basado en evidencia, manejo de objeciones y equilibrio entre relación y rentabilidad.
Caso inicial: cuenta con baja adopción, renovación próxima, solicitud de descuento y posible expansión. Ramificar entre investigar valor, escalar, ofrecer descuento, negociar compromisos y proponer expansión. Mostrar impactos diferidos: una venta temprana puede aumentar ingresos simulados y dañar confianza si falta valor.
Entregable: propuesta de renovación/expansión con evidencia, alternativas, riesgos y siguiente paso verificable.
Mostrar competencias transferibles, brechas observadas, dimensiones sin evaluar y un recorrido de prueba del puesto destino. El interés declarado se presenta separado del desempeño.
No convertir el porcentaje de afinidad en probabilidad de éxito laboral ni decidir automáticamente promociones, cambios de puesto o compensación. La conclusión debe ser una hipótesis de desarrollo explicable, revisable por la persona y su responsable.
Antes de recomendar una transición exigir cobertura suficiente de las dimensiones relevantes, diversidad de casos y revisión humana de entregables complejos; calibrar umbrales con rúbricas y validación, no inventar precisión.
No emitir una recomendación concluyente si faltan evidencias; proponer el siguiente caso para reducir esa incertidumbre.

## Mapas de calor
- Individual: competencias × casos/periodos, con evolución y objetivos del puesto.
- Equipo: empleados autorizados × competencias; filtros por puesto, equipo, periodo y estado de revisión.
- Separar nivel validado, señal provisional, brecha frente al esperado, tendencia y confianza. No promediarlos en una calificación única de la persona.
- Sin evidencia = gris con etiqueta, nunca rojo ni cero de capacidad.
- Cada celda abre la evidencia y el tramo del árbol que la produjo; mostrar fecha, cantidad de observaciones, rúbrica y versión.
- Vista de cobertura de equipo para formación y mentoría; sin ranking global de empleados ni etiquetas fijas de personalidad.

## Avisos y seguimiento
Eventos: nueva brecha respaldada, error crítico, dificultad persistente, mejora sostenida, refuerzo vencido/sin resultado y recorrido de exploración disponible.
Destino: usuario individual o líder con alcance vigente en contexto corporativo, respetando preferencias y política de visibilidad.
Incluir qué cambió, evidencia resumida, acción recomendada y fecha de seguimiento. Agrupar eventos menores; deduplicar por evento/usuario/contexto y enfriar alertas repetidas.
Persistir outbox transaccional, reintentos acotados y estado de entrega. Validar permisos otra vez antes de enviar. Evitar detalles sensibles en correo/push.
El aviso de revisión existente no sustituye el aviso de cambio de competencias.

## Integración técnica propuesta
Reutilizar y extender competency-matrix, learning_evidence_history, role-training-server, home-insights, assessment-development-feedback y el sistema de notificaciones existente.
Revisar career-guidance y su laboratorio antes de integrar: normalización con datos incompletos, cobertura por puesto, confianza y explicaciones.
No duplicar perfiles ni mezclar autoevaluación con niveles validados.
Contratos propuestos:
- ScenarioVersion: nodos, aristas, condiciones, rúbricas, consecuencias, finales y versión inmutable.
- DecisionAttempt: usuario, contexto individual/organización, escenario/versión, estado y timestamps.
- DecisionEvent: secuencia, nodo/opción, estado anterior/posterior, razón, ayuda y clave idempotente.
- EvidenceLink: evento, competencia, resultado provisional/revisado, fuente y versión de rúbrica.
- ProfileSnapshot: contexto, ventana, cobertura, niveles, confianza y procedencia.
- DevelopmentRecommendation: evidencias, acciones, revisión requerida, vencimiento y resolución.
- NotificationOutbox: evento, destinatario, contexto, deduplicación y estado.
Reproducir y puntuar decisiones en servidor; validar transición legal y estado anterior. No aceptar puntuaciones, consecuencias ni destinatarios calculados por el cliente.
Migraciones y flags con rollback; no activar producción en este PR de planificación. Los nombres son contratos propuestos, sujetos a reconciliación con el esquema real.

## Lotes de implementación
- [ ] D1: contratos, rúbricas, permisos y escenarios CS/AM.
- [ ] D2: motor ramificado persistente e idempotente con replay.
- [ ] D3: árbol interactivo y alternativa accesible móvil/escritorio.
- [ ] D4: perfil vivo, historial, mapas de calor y recomendaciones.
- [ ] D5: exploración CS → AM con cobertura y revisión humana.
- [ ] D6: avisos individual/equipo, seguimiento y reevaluación.
- [ ] D7: verificación integral, documentación y preparación para zona de abordaje.

## Criterios de aceptación
- [ ] Dos decisiones distintas producen rutas/consecuencias distintas, reproducibles desde eventos.
- [ ] Recargar, reintentar o repetir una petición no duplica decisiones, evidencias ni avisos.
- [ ] Rechazar saltos de nodo, alteración de puntuación, versión incorrecta y acceso cruzado.
- [ ] Cada nodo y celda muestran evidencia real; las alternativas simuladas están identificadas.
- [ ] Falta de datos no se presenta como deficiencia. Repeticiones del mismo caso no fabrican confianza.
- [ ] Revisiones humanas actualizan el perfil con historial auditable y sin borrar evidencia previa.
- [ ] Individual recibe solo sus resultados; líder recibe solo miembros autorizados, incluso tras revocación/cambio de equipo.
- [ ] Caso completo CS → AM ofrece motivos, competencias transferibles, brechas, incertidumbre y siguiente práctica.
- [ ] Un refuerzo termina en reevaluación y comparación; mejora o persistencia produce el aviso correcto.
- [ ] Árbol y mapas funcionan en modo claro/oscuro, teclado y anchos 320/360/390/412 px y escritorio.
- [ ] Pruebas de motor, permisos, persistencia, deduplicación y dos recorridos completos (individual/equipo).
- [ ] Verificar activación/configuración real antes de declarar disponible. Separar código terminado, pruebas y despliegue.

## Estado de este PR
Solo alcance y criterios registrados. Desarrollo funcional, pruebas de ejecución y despliegue pendientes. Mantener como borrador y separado de la zona de abordaje hasta completar controles.
