# Respuesta inmediata: envíos de Nara Desarrollo

Continúa [CRM-INBOX-PAGINATION](PERFORMANCE-20261112-CRM-INBOX-PAGINATION.md). Base funcional `c0481b7`. Main comprobado `689c74a`; #677 conserva `3b95b334` y no modifica el chat, su página o su endpoint. Este bloque no depende de migraciones.

## Archivos y problema corregido

`app/nara/desarrollo/chat.tsx`: el guardia `busy` dependía del siguiente commit de React. Dos eventos conservando el mismo cierre podían observar `false` y enviar dos consultas. El formulario y los botones de sugerencias ahora comparten una referencia local que se adquiere antes de actualizar la conversación o llamar a `fetch`. Las activaciones solapadas se ignoran sin añadir turnos, borrar el siguiente borrador o enviar otro POST.

La referencia se libera en `finally`, tanto con éxito como ante HTTP no satisfactorio, JSON inválido o error de transporte. Una pregunta nueva o repetida deliberadamente después de terminar sigue permitida. Los mensajes vacíos no adquieren la exclusión; se mantienen el trim y el máximo de 500 caracteres.

Se conserva el feedback visual existente: botón deshabilitado y texto localizado de espera antes del `await`. No se cambian JSX, estilos, colores, transparencia, logotipos, animaciones, textos, enlaces, estructura visual o separación entre Nara Soporte y Desarrollo. El borrador puede seguir escribiéndose mientras llega la respuesta, como antes. Se revisaron los selectores globales: no se añade `aria-busy` al formulario porque activaría un spinner del diseño existente.

La página, el endpoint y el router de respuestas permanecen idénticos. No se cambian flags, autenticación, origen confiable, sesión de soporte, coincidencia del actor, rate limits, lecturas autorizadas, privacidad, rechazo de acciones de cuenta/pago o reglas empresariales. El modo sigue siendo determinista y de solo orientación; no se conecta un proveedor de IA ni se añaden gastos.

`tests/helpers/nara-career-chat-fixture.mjs`: ejecuta el componente y sus cierres reales con hooks y HTTP simulados. Retiene respuestas para activar eventos antes del siguiente render. Usa el copy real de los cuatro idiomas, solicitudes sintéticas y un sustituto de Link/estilos para la comparación de markup. No monta un navegador ni crea cuentas.

`tests/nara-career-first-action.test.mjs`: cinco casos nuevos comprueban la exclusión compartida de formulario/sugerencias, feedback antes de resolver HTTP, conservación del siguiente borrador, liberación tras errores, reintento explícito, límite de texto, cuatro idiomas, fallback de respuesta y preguntas repetidas deliberadas después del éxito.

`scripts/compare-nara-career-actions.mjs`: reproduce contra el componente anterior una secuencia de dos envíos del formulario y una sugerencia, todos antes de confirmar otro render. Compara además el HTML de un único envío en sus estados inicial, pendiente y completado, sin normalizar atributos o contenido. Las clases del fixture representan los mismos nombres en ambos componentes; no es una comprobación visual en navegador.

## Mediciones locales

| Secuencia sintética de tres activaciones solapadas | Antes | Después |
| --- | --- | --- |
| POST de orientación | 3 | 1 |
| Turnos del usuario añadidos | 3 | 1 |
| Respuestas añadidas, excluyendo saludo | 3 | 1 |

Para una única acción, el HTML comparado se conserva exactamente en los tres estados comprobados. No se midieron renderizados reales de React, consumo heap, latencia, INP, LCP o CLS. La prueba mide peticiones y turnos de una reproducción con hooks/transporte simulados; no afirma que se haya medido velocidad en Android o producción.

Reproducción:

```sh
git show c0481b7:app/nara/desarrollo/chat.tsx > /tmp/garciloga-nara-career-before.tsx
node --experimental-strip-types scripts/compare-nara-career-actions.mjs /tmp/garciloga-nara-career-before.tsx
node --experimental-strip-types --test --test-isolation=none --test-reporter=spec \
  tests/nara-career-first-action.test.mjs \
  tests/garciloga-evolution-nara-challenges.test.mjs \
  tests/nara-publications-first-action.test.mjs
```

## Validaciones permitidas

- **18 casos PASS, cero fallos**, en tres archivos, repetidos para la versión final: cinco nuevos, diez de Desarrollo/retos y tres de la protección existente de publicaciones. Las pruebas existentes comprueban separación de soporte, rechazo de acciones restringidas/datos sensibles, contexto propio, copy y enlaces en cuatro idiomas y guardias de revisión de publicaciones.
- Comparador final PASS: tres POST/turnos/respuestas pasan a uno; HTML idéntico de un envío único en los estados inicial, pendiente y completado, sin normalización.
- Semgrep final con las seis reglas existentes, app/lib: **PASS, salida 0**, 2.305 archivos, cero hallazgos y cero errores, repetido tras retirar el atributo del formulario.
- Detect-secrets 1.5.0 focalizado en los cuatro archivos de código/pruebas, configuración original: cero hallazgos. No se modifica el allowlist ni se considera aprobado el control global pendiente de bloques anteriores.
- Build final Next.js 16.4.3, TypeScript y generación de 315 páginas: **PASS, salida 0**, posterior a retirar el atributo del formulario. No hubo cambios de código funcional durante esta ejecución final. Comando `npm exec --ignore-scripts -- next build`, dos workers, heap de 6 GiB y los placeholders existentes, sin prebuild agregado.
- `git diff --check`: PASS.
- Sin E2E, Playwright, migraciones, SQL remoto, credenciales nuevas o dependencias añadidas.

## Integración, límites y avance

Preparado en `perf/navigation-search-index`, [PR #686](https://github.com/Garciloga/codezero/pull/686), borrador. Sin merge o promoción a producción. Los controles globales pendientes siguen abiertos; E2E está expresamente excluido de los requisitos de entrega.

La exclusión es local a la instancia del chat mientras la petición está pendiente. No es idempotencia del servidor, coordinación entre pestañas o cancelación de peticiones ya iniciadas al desmontar. Tampoco agrega reintentos automáticos. El endpoint no ejecuta cambios de negocio. No se verificó interacción táctil o respuesta en red real y este bloque no completa la auditoría general de Nara.

Inventario previo 35/47. Se añade y cierra localmente la tarea concreta 48: evitar consultas y turnos duplicados por activaciones previas al commit de React en Nara Desarrollo, conservando feedback y reintentos. Avance local **36/48 = 75%**; no equivale a porcentaje de despliegue o certificación productiva. No se añaden unidades por pruebas o diagnóstico, ni se incluyen E2E.

Rollback: revertir el commit del bloque; no hay datos, esquema o configuración de servicios que restaurar.

Continuación: [guardado del editor de Nara](PERFORMANCE-20261112-NARA-EDITOR-GATE.md).
