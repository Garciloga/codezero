# Auditoría local de las abstenciones de Nara

## Resultado y alcance

`npm run nara:neural:coverage` genera un diagnóstico offline de las preguntas
conocidas de desarrollo que el prototipo revisado no responde. No altera
recuperación, pesos, fuentes, etiquetas, umbrales ni configuración de producción.
No convierte preguntas pendientes en ejemplos de entrenamiento automáticamente.

Se observaron 11 abstenciones: seis desacuerdos entre red y FAQ, tres ambigüedades
y dos rechazos del selector. En nueve casos la red ordena primero la guía esperada.
Solo en tres sobrevive la FAQ esperada en el ranking filtrado; en ocho no aparece.
Por tanto, ampliar solo el clasificador de fuentes no aborda todos los fallos.
La próxima investigación debe revisar discriminación y recuperación de FAQ con
preguntas nuevas reservadas; no bajar umbrales para aprobar estos ejemplos.

Las etiquetas esperadas sirven exclusivamente para diagnosticar después de ejecutar
el prototipo: no participan en la elección de su respuesta. Cada fila contiene
la pregunta pública del fixture, causa, rankings, FAQ literal esperada y fuente.
Una posición nula significa ausencia en el ranking devuelto; el selector expone
solo tres posiciones, así que no demuestra ausencia de la guía en todas las clases.
Estos conjuntos ya se usaron durante desarrollo y no son evaluación independiente.
Los scores neuronales no son probabilidades de respuesta correcta calibradas.

## Integridad y privacidad

Se comprueban hashes de pesos, corpus, páginas públicas y fixtures. Un corpus
parcial o alterado aborta la auditoría en vez de aparentar falta de cobertura.
Se rechazan preguntas presentes en entrenamiento o validación, etiquetas de FAQ
inexistentes y preguntas que no pasan los límites de privacidad e instrucciones.
Solo se leen fixtures y guías públicos locales: no hay sesiones, empresas,
empleados, memoria de usuarios ni conexiones a modelos externos.

La herramienta escribe `.cache/nara-neural/coverage-audit.json`; la evidencia
revisable queda en [coverage-audit-evidence.json](coverage-audit-evidence.json).
Cada fila exige revisión del propietario y prohíbe entrenamiento automático.
`nara:aprender` mantiene su responsabilidad de propuestas estadísticas; este
comando distinto diagnostica fallos del prototipo neuronal, sin publicar nada.

## Verificación ejecutada

| Comprobación | Resultado |
|---|---|
| Suite neuronal, privacidad, requisitos y auditoría | PASS 39/39 |
| Cuatro pruebas de auditoría después del resumen diagnóstico | PASS 4/4 |
| TypeScript con heap de 6144 MB | PASS, exit 0 |
| `npm run nara:neural:coverage` | PASS, exit 0; genera 11 casos |
| `git diff --check` | PASS |
| Evaluación completa de cobertura | NOT RUN en este bloque; el FAIL anterior no se resuelve |
| Build completo, suite global, QA autenticado, sitio real | NOT RUN |

La suite usa un clasificador controlado para probar errores de integridad y
privacidad. El comando de auditoría usa el candidato propio entrenado, cuyo hash
queda en la evidencia. No hubo entrenamiento nuevo ni mejora de cobertura en
este bloque: siguen vigentes los resultados anteriores 15/24 y 10/12.

## Integración pendiente

GitHub registra el PR #717 como fusionado externamente, con merge `a73e5bf1`.
Codex no ejecutó esa fusión. Los incrementos locales posteriores están aislados
en `nara/answer-coverage-audit`, incluyendo el commit previo `a7a66412`.
No se publica sobre la rama fusionada. Para revisión posterior, crear un PR
separado con los commits locales; no ejecutar merge ni despliegue automáticamente.

Archivos nuevos: `scripts/lib/nara-coverage-audit.mjs`,
`scripts/nara-coverage-audit.mjs`, `tests/nara-coverage-audit.test.mjs` y estos dos
archivos de documentación/evidencia. `package.json` incorpora el comando y el test.
No se modifican las guías ni se integra el prototipo a rutas o UI.

Existe una red neuronal propia auxiliar; esta auditoría es determinista y no
constituye otra red ni un modelo generativo. Producción sigue sin aprobarse.
No hubo SQL remoto, sincronización, pagos, activación o cambios de datos reales.
