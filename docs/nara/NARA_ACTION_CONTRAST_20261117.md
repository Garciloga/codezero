# Contrastes de la regla de revisión: límites reforzados

Se añadieron 25 casos controlados para la heurística que propone revisar etiquetas por acciones compartidas. Una pregunta y sus dos respuestas proceden literalmente del paquete público; las otras formulaciones y restricciones son variantes sintéticas de prueba, identificadas como tales. No describen nuevas pantallas, permisos o políticas de Garciloga. No se incorporan al conocimiento ni a los gradientes.

El conjunto se ejecutó antes de corregir la regla: **15/25 casos pasaban, con diez propuestas indebidas**. Las fallas incluían consultas de datos ajenos o credenciales, requisitos de autorización y una mención de Perfil posterior a una acción ubicada en otro ámbito. Eran propuestas de revisión offline, no respuestas emitidas por Nara ni acceso a datos reales.

Se reforzó la heurística sin cambiar la regla versionada o sus fuentes:

- Reutiliza los controles de entrada y alcance público existentes.
- Exige que la pregunta contenga el objeto literal del botón, por ejemplo «mis datos». Compartir el verbo descargar no basta.
- Exige la ubicación explícita al inicio de la instrucción: «En Perfil» o «En tu Perfil». Una mención posterior no establece dónde ocurre la acción.
- Rechaza requisitos de permiso, autorización o rol, además de las condiciones/negaciones/cantidades ya excluidas.
- Rechaza consultas compuestas con «y». Es una limitación conservadora de esta propuesta, no una restricción del producto.

Con los mismos casos y el mismo registro de reglas, **pasan 25/25: cuatro formulaciones positivas y 21 negativas**, sin propuestas indebidas en este conjunto. Las entradas, etiquetas esperadas y reglas tienen los mismos hashes antes/después. Los hashes de implementación registran el cambio.

La regla continúa sin ser un motor de equivalencia semántica: puede abstenerse ante paráfrasis válidas que no repitan el objeto literal o usen otra construcción de ubicación. Estos casos ya orientaron la corrección, por lo que son evaluación de desarrollo del autor, **no una prueba independiente o reservada**. No se traduce 25/25 en precisión de Nara.

## Reproducción

```sh
npm run nara:neural:faq:actions:evaluate
npm run nara:neural:faq:actions
```

El primer comando evalúa la lógica sobre `action-review-contrast-v1.json` y guarda `.cache/nara-neural/action-contrast.json`. Falla con exit 2 si alguna decisión no coincide. No reemplaza la comprobación de fuentes/código del segundo comando, que revalida las propuestas reales.

El segundo comando sigue proponiendo la misma relación entre FAQ en tres consultas. Se compararon todos los registros contra la evidencia anterior: permanecen iguales, con cero etiquetas cambiadas y revisión del propietario/independiente pendiente. No se entrenó una candidata ni se promovió ningún modelo.

## Verificación ejecutada

- PASS: 24 pruebas relacionadas de contrastes, revisión de acciones, revisión del autor y procedencia de pares.
- PASS: TypeScript, exit 0; contraste corregido, exit 0; revisión real, exit 0; `git diff --check`.
- FAIL registrado antes de la corrección: contraste inicial, exit 2, diez propuestas indebidas. La evidencia conserva ese resultado.
- PASS: registros de propuestas reales sin cambios; hashes de pesos y manifiestos de los tres modelos conservados.
- NOT RUN: suite neuronal completa, cerebro, entrenamiento, calidad de respuestas, sitio, aprendizaje desde memoria/feedback, build completo, QA autenticado, revisión independiente y producción en este bloque.

Evidencia: `action-contrast-evidence.json`. El fixture está incluido en el comando de pruebas neuronales mediante un test de regresión. Las frases sintéticas no son guías públicas ni se muestran en la interfaz de Nara. Los resultados anteriores de respuestas permanecen: candidata aislada sin promover, tres respuestas de 42 conocidas y nueve revisiones de extractos pendientes.

No cambian guías, etiquetas, datasets de entrenamiento, pesos, constructor, encoder, inferencia, flags o migraciones. Sin SQL remoto, merge, despliegue, publicación o datos reales; se conserva el trabajo de Claude. La mejora se limita al filtro de propuestas de revisión.

Siguiente paso: contrastar propuestas con evidencia independiente antes de considerar cambios de etiquetas. La clasificación/relevancia neuronal propia existe; el modelo generativo propio sigue sin implementar. Estimación orientativa del alcance original: 65% completado y 35% restante (±15 puntos), sin contar estos contrastes como precisión o capacidad nueva de respuesta.
