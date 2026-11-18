# Nara: búsqueda experimental de FAQ para revisión, NO para respuestas

Fecha de corte: **16 de noviembre de 2026**. PR #722, rama `nara/banco-1000-preguntas-20261116`.

## Decisión: NO integrar en el servicio de Nara

Este bloque agregó un **candidato léxico de FAQ** en
`scripts/lib/nara-faq-review-candidate.mjs`. Lee solo el texto ya escrito
en las **61 guías públicas (287 preguntas frecuentes)**. Utiliza términos
exactos y n-gramas de caracteres (3–5), con pesos distintos para pregunta,
respuesta y título. La sugerencia contiene **slug, índice de FAQ, similitud
y margen**, nunca una respuesta ni una cita autorizada.

No utiliza ChatGPT, Claude, servicios externos, pesos descargados ni datos
de empleados/clientes. No está importado por `lib/nara/site-retrieval-v2.mjs`,
`app/api/` ni ninguna pantalla. **No se activó ningún modelo nuevo**.

### Evaluación del candidato en código GitHub aislado

Los umbrales experimentales son similitud >= 0.40 y margen respecto de
otra guía >= 0.20. El valor es únicamente un filtro de trabajo para una
cola de revisión: NO está calibrado como probabilidad de acierto.

| Conjunto | Pistas revisables | Fuente esperada | Fuente equivocada |
|---|---:|---:|---:|
| Regresión conocida | 114 de 134 | 114 | 0 |
| Challenge usado durante desarrollo | 12 de 24 | 12 | 0 |
| Paráfrasis redactadas por el asistente | 4 de 29 | 4 | 0 |
| Ocho consultas negativas | 0 de 8 | — | 0 |

En las 29 paráfrasis, solamente **2 sugerencias** apuntan también a la
**FAQ exacta** esperada. Estos conjuntos ya se han inspeccionado durante
el desarrollo: **no son una evaluación ciega ni un certificado**.

En el banco de 1,000 se generaron **47 pistas revisables**; **33** pertenecen
a consultas a las que el recuperador actual se abstiene. **Ninguna**
se ha validado independientemente como respuesta correcta.

**Falsos parecidos detectados en el banco:**

- #26, validez de un enlace de activación: el candidato apunta a *Mentorías*.
- #297, cerrar la aplicación sin marcar salida: apunta a *Offboarding*.
- #314, plantillas de turnos: apunta al *Kit de empleabilidad*.
- #329, tiempo de descanso restante: apunta a *Mentorías*.

Esas señales demuestran que la similitud **no autoriza a responder**,
aunque el experimento no cite fuentes equivocadas en los conjuntos
etiquetados de desarrollo. El candidato queda únicamente como pista
para un revisor y nunca aprueba una respuesta.

## Endurecimiento del recuperador ya existente

En `lib/nara/evidence-topic-guard.mjs` se añadieron dos reglas de
abstención general, para evitar que:

1. un comprobante de un documento firmado se conteste con el archivero
   general del equipo;
2. un aviso nuevo de la plataforma se conteste con alertas de
   configuración de asistencia.

El motor sigue recuperando las FAQ correctas de comprobantes y avisos.
Se agregaron pruebas de regresión a
`tests/nara-evidence-topic-guard.test.mjs`.

En la comprobación **aislada** con código real de la rama y validador URL
simplificado, el motor mantuvo las 134 respuestas con fuentes aceptadas,
las 24 FAQ de desarrollo y las 8 negativas. En las 29 paráfrasis:
**6 fuentes esperadas, 2 FAQ exactas, 0 fuentes equivocadas y 23
abstenciones**. La cobertura sigue siendo insuficiente para producción.

## Cómo producir la cola sin publicar nada

```sh
node scripts/nara-faq-review-candidate-eval.mjs
node --test tests/nara-faq-review-candidate.test.mjs tests/nara-evidence-topic-guard.test.mjs
```

La ejecución escribe el archivo local privado
`.cache/nara-faq-review-candidates.json` con la auditoría de los
conjuntos y los 47 indicios del banco. Solo crea archivos en `.cache`,
no envía correos, no llama APIs comerciales ni modifica la base remota.

**Pruebas reales Node:** NOT RUN desde un checkout completo.
**CI y Security GitHub:** fallando; los trabajos consultados no mostraron
pasos/logs útiles para atribuir la causa.
**QA independiente, sitio publicado y permisos autenticados:** pendientes.
**Merge, despliegue y activación del candidato:** NO REALIZADOS.

Para proponer integración futura se requieren preguntas reales etiquetadas
por revisores distintos, tasas de error por dominio, controles de privacidad,
comprobación de las páginas del sitemap publicadas y un mecanismo seguro de
abstención ante empates. El **estado de lanzamiento sigue siendo NO GO**.
