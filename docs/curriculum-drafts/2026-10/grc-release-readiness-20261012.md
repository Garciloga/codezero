# GRC avanzado — paquete de preparación para despliegue (BORRADOR)
Fecha: 2026-10-12. No fusionar, publicar, matricular ni activar sin orden explícita y actas de validación.

## Frente 1 — Evaluación progresiva (P0)
**Desarrollado en borrador:** 15 niveles con cortes 80/84/88/90 en el currículo; función de calificación validada contra nivel fuera de rango, notas inválidas y granularidad de 5 puntos. El mínimo efectivamente alcanzable es 80/85/90/90. Cinco competencias 0–4, todas >=3; cinco prácticas, cinco evidencias independientes, revisor diferente del alumno, fecha válida y veto de errores críticos.
**Falta:** pruebas automatizadas de frontera y conectar solo después de autorizar el backend; no confundir `readyForHumanReviewedDraftProgress` con progreso autorizado.

## Frente 2 — Evaluación segura y progreso (P0)
**Diseño:** API autenticada de entregas y revisión con esquema validado; claves, soluciones y criterios privados exclusivamente en servidor; revisores autorizados por organización, asignación y nivel; artefactos de evidencia con hash y permisos; transacción atómica de calificación + historial de decisiones + progreso; idempotencia y auditoría inmutable. La aprobación no puede depender de longitud o presencia de texto.
**Pruebas exigidas:** falsificación de revisor, evidencia repetida, ID de práctica duplicado, replay, acceso directo a soluciones, bypass del nivel y rechazo de evaluación crítica.

## Frente 3 — Organizaciones y permisos (P0)
**Diseño:** matriz owner/admin, manager, instructor, reviewer y learner con alcance tenant. RLS por tenant en tablas de asignación, entrega, revisión y evidencia; denegar por defecto; propietario no puede revisar su propia entrega. Managers asignan cursos solo dentro de su organización/equipo; revisores ven solo expedientes asignados.
**Pruebas exigidas:** dos organizaciones sintéticas, múltiples roles, lectura/escritura cruzada, cambio de tenant en URL/payload, revocación de acceso y sesión caducada.

## Frente 4 — Calidad académica (P1)
**Desarrollado en borrador:** casos complementarios de privacidad independiente/integrada en niveles 3/10/15 y priorización de riesgos/capacidades en 1/2/13/15. Cada unidad requiere objetivos medibles, ejemplo verificable, tres alternativas defendibles, efectos posteriores, contraejemplo, rúbrica y revisión humana.
**Falta:** auditoría manual de todas las unidades, cálculo y fuentes por nivel, cobertura de proyectos, coherencia de dificultad y derechos sobre textos ISO. No afirmar conformidad ISO ni certificación.

## Frente 5 — Fuentes y localización (P1)
**Diseño:** matriz por afirmación: norma, edición, URL oficial, fecha de consulta, unidad afectada, alcance y revisor. Comprobar ISO/IEC 27701:2025, ISO 19011:2026, ISO 37001:2025, NIST CSF 2.0 y NIST SP 1308 sin reproducir normas licenciadas. Traducciones EN/PT/FR con revisión por experto y paridad de preguntas/rúbricas; no sustituir traducción profesional por traducción automática sin revisión.
**Falta:** evidencias firmadas de revisión editorial y lingüística.

## Frente 6 — QA técnico y móvil (P1)
**Plan ejecutable:** npm run typecheck; npm test; npm run build; pruebas de integridad curricular; migración Supabase aislada con rollback; E2E autenticación/entrega/revisión/asignación; regresión Android, pantallas estrechas y navegadores; accesibilidad teclado, lector de pantalla y contraste. Registrar SHA, entorno, resultado y defectos.
**Falta:** ejecución y evidencia de CI y sandbox; no marcar pruebas como aprobadas por describirlas.

## Frente 7 — Puerta de lanzamiento (P0)
**Checklist de aprobación:** cero vulnerabilidades P0/P1 abiertas, pruebas cross-tenant aprobadas, evaluaciones en servidor verificadas, acta académica, revisión legal/derechos, traducciones aceptadas, QA móvil y rollback probado. Revisión de PR por persona independiente; luego autorización expresa del propietario para merge, deploy y activación (acciones separadas). Mantener feature flag OFF hasta entonces.

## Estado de avance
Especificaciones de los siete frentes: preparadas. Implementación parcial: currículo y política prototipo. Integración backend, seguridad, traducciones, QA y validación externa: pendientes. No listo para despliegue.
