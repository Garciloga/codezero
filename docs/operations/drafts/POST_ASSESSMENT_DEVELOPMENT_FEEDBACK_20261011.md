# Garciloga · Informe de decisiones al terminar una evaluación

**Estado:** desarrollo protegido en borrador. No equivale a función publicada.

## Qué hace el piloto
Al concluir la evaluación avanzada de Customer Success de ocho decisiones, el servidor puede calcular un informe que explica consecuencias, señales de fortaleza, aspectos a practicar, apoyo sugerido, datos insuficientes y rutas de aprendizaje para explorar. Los ejemplos de apoyo no son un juicio de aptitud o contratación.

Reutiliza el motor de simulación existente, la matriz de competencias 0–4, el panel de competencias y la revisión humana. No inventa expedientes, personalidad ni puntuaciones nuevas. La argumentación escrita NO se califica automáticamente.

## Contrato de desarrollo y protecciones
- Motor puro: lib/assessment-development-feedback.ts. Analiza exclusivamente eventos recompuestos en el servidor tras completar las ocho decisiones. No modifica los puntos objetivos ni el progreso.
- Vista: app/components/assessment-development-report.tsx. Reutiliza la pantalla de evaluación existente y tiene secciones accesibles para fortalezas, mejora, insuficiencia de datos, momentos críticos, apoyo, rutas y plan 7/30 días.
- API existente: app/api/decisions/step/route.ts. Incluye el reporte únicamente con GARCILOGA_ASSESSMENT_FEEDBACK=1 y después de la octava respuesta; el valor predeterminado es APAGADO.
- ES/EN/PT/FR en lib/localization/assessment-development-feedback.ts, con traducciones beta pendientes de revisión nativa.
- Sin migraciones, sin claves externas, sin IA, sin cambiar Stripe, permisos, certificados, cuotas ni facturación. Sin envío a managers, correos ni publicidad.

## Evidencia y criterios conservadores
- Señal favorable: al menos 2 observaciones de esa competencia, indicio de 3/4 o superior, sin error crítico asociado.
- Apoyo/refuerzo: al menos 2 observaciones con indicio inferior a 3/4, o una decisión crítica vinculada.
- Menos de 2 observaciones significa DATOS INSUFICIENTES, no deficiencia.
- Consecuencias destacadas: decisión crítica, mayor riesgo, menor confianza, coste-beneficio adverso, sin divulgar respuestas correctas.
- Rutas de aprendizaje opcionales, nunca recomendaciones de empleo: Customer Success cuando diagnóstico y datos tienen señal favorable, Onboarding con planeación favorable, Gestión de proyectos con planeación y diagnóstico favorables.
- Apoyo recomendado: caso guiado, entrevista 1:1 con revisor humano o más evidencia independiente.
- Propuesta del primer ciclo: reflexión ahora, práctica adicional en 7 días y comparación revisada en 30 días.
- No generar opiniones sobre actitudes, salud, personalidad, condición social, inteligencia, empleabilidad o ascensos.

## Sugerencias de segunda fase, aún no implementadas
1. Feedback etapa por etapa: datos, decisión, riesgo, alternativa y aprendizaje, con revisión humana de la justificación escrita.
2. Plan de mejora individual 7/30/90 días, voluntario y ligado a metas de competencia y acompañamiento del manager.
3. Comparación de línea base frente a nueva simulación equivalente a 90 días; no atribuir causalidad en métricas de negocio.
4. Kit de conversación 1:1 con evidencia, preguntas abiertas y acuerdos de desarrollo no punitivos.
5. Portafolio opt-in de tres decisiones revisadas, con retiro del consentimiento y control de visibilidad.
6. Segunda oportunidad con nuevos escenarios, evitando memorización; error crítico exige revisión humana antes de certificación.
7. Nivel de confianza explicado por cantidad/diversidad de evidencias, revisión humana y antigüedad; no porcentajes ficticios.
8. Preguntar al alumno intereses y objetivos antes de proponer rutas educativas; no inferir encaje profesional de ocho respuestas.
9. Versión móvil WCAG AA, lector de pantalla, y traducción nativa de las cuatro lenguas.
10. Reporte personal exportable PDF/HTML con fecha, versión y estado preliminar sin compartir automáticamente con empleadores.

## Matriz de riesgos
- Código APAGADO: riesgo heurístico 20–30%, a reestimar después de CI.
- Activar informe para todos los programas o usarlo para selección, remuneración o decisiones laborales supera 50% sin QA específico, privacidad, calibración y revisión humana.
- El piloto implementado solo cubre la evaluación avanzada de ocho decisiones; no afirmar que todas las rutas están cubiertas.

## Aceptación
- Completitud obligatoria; rechazo ante eventos inconsistentes.
- Evidencia insuficiente nunca se llama debilidad.
- Las reglas no revelan la respuesta correcta, no alteran nota, permisos, matrícula ni certificado.
- ES/EN/PT/FR y navegador pasan CI completa, además de security, antes de clasificar como listo.
- Para un lanzamiento único, integrar después del QA a la rama de release de bajo riesgo, no directamente a main.