# Procedencia de las FAQ negativas — revisión sin cambiar etiquetas

Se añadió `npm run nara:neural:faq:pairs`. Para cada ejemplo de los seis vectores conflictivos, identifica la consulta por hash y versión redactada, su FAQ objetivo y la FAQ candidata positiva o negativa. Incluye las preguntas/respuestas públicas de ambas FAQ, URL, índice y hash completo de página. No ejecuta acciones de la aplicación ni utiliza datos reales.

El constructor compartido admite un observador opcional `onPair`. Recibe metadatos escalares en un objeto congelado, sin referencias a vectores o registros de entrenamiento. Con la opción desactivada, los ejemplos siguen teniendo únicamente `vector`, `label` y `group`. Los índices de fuente son metadatos de auditoría, **no entradas del modelo**.

La auditoría reconstruye los mismos datos ampliados y exige sus hashes previos. Después verifica etiquetas, particiones, grupo FAQ, hash de consulta y recomputación del vector. Cada cita debe existir literalmente en la página pública local cuyo hash figura en el manifiesto. Los datos de entrada privados se rechazan; no se persiste la consulta cruda, y la redacción reutiliza el mecanismo existente. La redacción puede omitir palabras; el hash mantiene el vínculo con la consulta pública original.

## Resultado

Los seis conflictos abarcan **49 filas: 13 negativas y 36 positivas**, representadas por 24 observaciones únicas con sus frecuencias. Se conserva exactamente el recuento anterior. Ahora se sabe qué candidata recibió cada etiqueta negativa:

- Descarga de datos personales desde Perfil frente a descarga de datos desde la guía de Privacidad.
- Retirar una solicitud de misión frente a solicitar una misión.
- Localizar casos para practicar frente a elegir casos de práctica.
- Comprar o empezar el complemento técnico frente a su descripción general.

Estas relaciones tienen significados distintos y no se fusionan automáticamente. Dos preguntas parecidas no autorizan a invertir etiquetas. Los seis conflictos siguen presentes; no se eliminan filas ni se reetiquetan para mejorar métricas.

## Posible falso negativo respaldado por código

La guía de Perfil indica:

> En Perfil, en la sección de privacidad, pulsa «Descargar mis datos». Para pedir acceso o eliminación usa «Solicitar acceso o eliminación de datos».

La guía de Privacidad indica:

> En tu Perfil pulsa «Descargar mis datos». Es una descarga de tu propia cuenta.

Hay tres observaciones negativas que enfrentan esas FAQ para consultas de descarga de datos personales. El botón real está en `app/profile/page.tsx:180` y enlaza `/api/profile/export`. Se comprobó estáticamente esa línea y se registró el hash de archivo. No se llamó al endpoint, autenticó una cuenta ni descargó información.

**Evaluación técnica de Codex: candidato a falso negativo, pendiente de revisión independiente.** La evidencia respalda que ambos extractos describen la misma acción de descarga; no aprueba una equivalencia global ni cambia etiquetas. La eliminación de datos es otra acción, por lo que una regla futura debe conservar el contexto de la consulta.

## Reproducción y compatibilidad

```sh
npm run nara:neural:faq:pairs
```

Lee la referencia `query-conflicts-evidence.json` y genera `.cache/nara-neural/pair-provenance.json`. No necesita red, credenciales o pesos neuronales para auditar; tampoco certifica el sitio desplegado. La evidencia versionada está en `pair-provenance-evidence.json`.

Modificar el constructor cambia su hash de código. Se respaldaron los tres artefactos locales como `*-before-pair-observer.json` y se reprodujeron mediante sus comandos existentes:

```sh
npm run nara:neural:faq:train -- --output=.cache/nara-neural/faq-pair-v2-candidate.json
npm run nara:neural:faq:candidate:train
npm run nara:neural:faq:candidate:train -- --question-variants
```

Los tres conservan exactamente pesos, métricas y datasets; solo se actualiza su procedencia local. No se eluden controles ni se modifican referencias de evaluación.

## Pruebas ejecutadas

- PASS: 146 pruebas de software, incluidas cinco nuevas de observador inmutable, conservación del dataset, procedencia, fuentes alteradas, consultas privadas y salida sin identidad.
- PASS: TypeScript, exit 0; tres pruebas del cerebro; comando de pares, exit 0; reproducción de los tres modelos anteriores, exit 0.
- PASS: 42 respuestas de desarrollo y 134 salidas de regresión del suplemento conservan hashes; 14 casos de seguridad por conjunto sin fallos.
- FAIL, exit 2: calidad completa principal/adicional por seis y tres extractos pendientes. PASS, exit 0: suplemento transferencia. La ejecución principal v2 conserva referencias y sigue en FAIL por seis pendientes.
- NOT RUN: nueva candidata, evaluación aislada completa, sitio, aprendizaje desde memoria/feedback, build completo, QA autenticado, revisión independiente y producción en este bloque.

No cambia la inferencia, encoder, pesos activos, etiquetas, guías, flags o migraciones. Sin SQL remoto, merge, despliegue, publicación o datos reales; se conserva el trabajo de Claude. El posible falso negativo del dataset es una revisión adicional, distinta de las nueve revisiones de extractos pendientes.

Siguiente paso: preparar una regla acotada de equivalencia de acciones con evidencia pública y probarla fuera de las preguntas usadas para desarrollo. No se aprobarán etiquetas por similitud textual aislada.

La clasificación/relevancia neuronal propia existe; el modelo generativo propio continúa pendiente. Estimación orientativa del alcance original: 65% completado y 35% restante (±15 puntos), sin contar una revisión de datos como mejora de respuestas.
