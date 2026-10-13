# Garciloga · Contenido reforzado y criterios de salida · 12/oct/2026
**SOLO BORRADOR.** Estos casos amplían la base Faro sin activar cursos, cobros, certificados o roles en producción.

## Metodología transversal
Cada práctica exige: (1) diagnóstico inicial y supuestos; (2) dos decisiones intermedias con consecuencias distintas; (3) evidencia reproducible; (4) objeción o fallo crítico; (5) reflexión sobre una alternativa descartada; (6) evaluación humana de transferencia. No basta marcar «terminé». Ningún score es inferencia de empleabilidad.

## P01 — Service Desk y base de conocimientos
**Caso:** Faro reporta exportaciones 401 intermitentes para dos perfiles. El aprendiz debe distinguir incidente de solicitud, delimitar alcance, asignar severidad con justificación y registrar propietario y siguiente actualización. **Rama A:** recopilar pasos reproducibles con identificadores ficticios, verificar permisos con rol mínimo y escalar con impacto documentado. **Rama B:** declarar indisponibilidad global sin medición; genera un postmortem de comunicación y obliga a reabrir triage. **Entregables:** ticket completo, artículo KB con prerrequisitos y pasos de validación, borrador de respuesta empática, handoff con tiempos. **Error crítico:** pedir contraseñas o pegar tokens. **Revisión:** ¿se puede reproducir con otro rol? ¿el artículo distingue síntoma y causa? ¿tiene responsable de mantenimiento?

## P02/R03 — GRC y auditoría
**Caso:** Faro prepara revisión de permisos para dos empresas simuladas. Elaborar registro de tres riesgos con probabilidad/impacto 1–5, controles preventivos/detectivos, evidencia, dueño, residual ilustrativo y fecha de revisión. **Rama A:** verificar pruebas de acceso denegado y separación de deberes antes de recomendar liberación. **Rama B:** aprobar por contar con una política escrita, sin prueba; debe registrar hallazgo de control ineficaz. **Entregables:** matriz, plan de pruebas, hallazgos con severidad y corrección. **Error crítico:** exponer datos de otro tenant. **Fuentes:** mapear controles a normas vigentes y licencias verificadas por especialista; no afirmar cumplimiento ISO automático.

## P03/P09 — CRM, stakeholders y renovación
**Caso:** valor anual ficticio 450,000 MXN, costo 310,000 MXN y petición de 30% de descuento. A 30% los ingresos serían 315,000 y contribución 5,000 MXN antes de otros gastos. **Rama A:** documentar buyer, champion, sponsor, riesgo de renovación, sensibilidad 0/10/20/30%, autoridad de descuentos y propuesta de valor verificable. **Rama B:** prometer el descuento sin permiso; requiere revisión del comité. **Entregables:** ficha CRM ficticia, plan de cuentas, escenarios de contribución, minuta de negociación y plan de seguimiento. **Error crítico:** vender una cifra como ROI probado o descuento aprobado.

## P04/P08/R06 — Portafolio y evidencia longitudinal
**Caso:** el alumno tiene cuatro evidencias: una revisada y publicable solo en exportación privada, una con datos restringidos, una sin revisión y una con error crítico. Solo la primera es elegible para exportación autenticada; ninguna obtiene URL pública. **Rama A:** solicitar consentimiento, verificar titularidad, ocultar material de equipo/organización y comparar versiones con fechas. **Rama B:** exportar todo por conveniencia; bloqueado por política. **Entregables:** índice de artefactos, comparación antes/después, reflexión sobre competencias, borrador de CV e historia STAR. **Error crítico:** incluir datos ajenos o presentar la evidencia como garantía de empleo.

## P05 — Peer review moderado
**Caso:** dos compañeros revisan una decisión de onboarding, pero uno es el autor. El sistema debe rechazar auto-revisión; un revisor asignado evalúa cinco dimensiones 0–4 con dos referencias y el moderador decide publicar la retroalimentación solo al autor. **Rama A:** feedback específico con evidencia y mejora accionable. **Rama B:** juicio personal o filtración de identidad; rechazo y registro de moderación. **Entregables:** rúbrica, dos evidencias, justificación de discrepancias, respuesta de moderador. **Error crítico:** alterar nota académica automáticamente por opinión del par.

## P06 — Roleplays sin APIs
**Escena 1:** comprador pide descuento sin autorización. **Escena 2:** sponsor exige causa raíz de una interrupción no investigada. **Escena 3:** gerente solicita cerrar onboarding sin aceptación. Para cada escena, exigir dos turnos de respuesta, objeción nueva, decisión, justificación, minuta y plan de seguimiento. Evaluar claridad, manejo de incertidumbre, negociación ética, escalación y trazabilidad; los guiones no son conversación generativa ni se presentan como tal.

## P07 — Git simulado
**Caso:** bug de exportación ficticia. Flujo: issue con pasos y aceptación → rama aislada → propuesta de PR con cambios y riesgos → revisión con comentario bloqueante → corrección → aprobación ficticia. El motor offline solo registra secuencia y estados, no usa GitHub API. **Error crítico:** simular aprobación como merge real. **Evidencia:** diff narrado, caso de prueba y nota de rollback.

## P10/R05 — Mentoría privada
Reutilizar agenda existente para 1:1, con solicitud voluntaria, objetivo observable, consentimiento, invitación a manager autorizado, acuerdo de confidencialidad, plan 30/60/90, próxima sesión y decisión humana. No grabar, transcribir, enviar correo ni compartir notas entre empresas automáticamente. Validar Auth y permisos antes de abrir interfaz.

## P11 — Tres postmortems completos como pauta editorial
**401 de roles:** cronología de alerta→reproducción→aislamiento→corrección→prueba negativa; causa raíz por confirmar; acciones con responsable y fecha; revisar impacto de permisos. **Duplicados CSV:** cronología de importación→detección de filas→mapeo→idempotencia→reconciliación; evitar borrar registros por suposición. **Descuento sin autorización:** cronología de oferta→validación de margen→escalación→renegociación; registrar qué control preventivo faltó. En cada uno distinguir hechos, hipótesis, impacto, mitigación, acciones preventivas y verificación de efectividad.

## R01 C / R02 A — Siete especializaciones en paralelo editorial, sin publicación
1. **Ingeniería y escalación:** nivel diagnóstico de logs sintéticos → reproducibilidad → decisión de escalar → RCA con evidencia.
2. **Implementaciones de alto riesgo:** permisos por rol → dependencias → piloto limitado → rollback → aceptación firmada.
3. **Integraciones sin código:** CSV → esquema → claves → idempotencia → conciliación → recuperación.
4. **Brechas de producto:** promesa comercial → gap verificable → priorización → workaround → revisión con Product.
5. **Adopción y cambio:** segmentación → baseline → tareas → intervención → medición → revisión de sesgos.
6. **Renovación y ROI:** costos → escenarios → stakeholders → concesiones → riesgos → decisión aprobada.
7. **Clientes multipaís:** zonas horarias → soporte → minimización → handoff → revisión legal local.
Cada tema tendrá ejercicios de razonamiento progresivo y una evaluación integradora; la profundización de rutas existentes tiene prioridad antes de habilitar nuevas especializaciones.

## A01–A09 — Guía para el dictamen de cada proyecto final
Cada revisor humano debe verificar: cálculos correctos y unidades; evidencia de origen; decisión ante al menos dos alternativas; error crítico probado; criterios de aceptación; privacidad; comunicación profesional; dificultad correspondiente a nivel 15; traducción; accesibilidad. Registrar nombre/rol del revisor, versión, fecha, cambios exigidos y decisión **pendiente/aprobado/rechazado**. La propuesta de ponderaciones 25/25/20/15/15 NO está aprobada por el propietario como rúbrica final. 0/9 dictámenes.

## Criterio «listo para próximo despliegue»
**NO** basta tener código y tests unitarios. Deben constar integración funcional en rama combinada, Auth/RLS real en sandbox, pruebas de flujo con datos sintéticos, revisión académica y legal donde aplique, tres navegadores, accesibilidad, Android físico si se afecta, reversión y autorización posterior. Las políticas y datasets offline pueden quedar **listos como insumos de desarrollo**; ninguna funcionalidad de este lote se declara publicable automáticamente.
