# Nara · el cerebro propio (Fase 7)

**Principio.** Nara es de Garciloga y solo de Garciloga. Su conocimiento, memoria, personalidad y aprendizaje viven en el código y en la base de datos de Garciloga (Supabase propio). Ningún proveedor externo (OpenAI, Anthropic, Google u otro) es necesario para que responda ni para que aprenda: si mañana desaparecen todos, Nara sigue igual. Lo que aprende no sale de Garciloga ni sirve para entrenar modelos ajenos.

Todo esto vive detrás de `GARCILOGA_NARA_SITE_BRAIN_ENABLED=1`. Con cualquier otro valor la ruta `/api/nara/conocimiento` (y la nueva `/feedback`) responde `404 NOT_FOUND` exactamente como antes.

## Capas

| Capa | Estado | Qué es |
|---|---|---|
| 1 | **Entregada** | Recuperación y aprendizaje propios, estadísticos y por reglas (puntos a–h). |
| 2 | **Solo la interfaz** | `lib/nara/brain.ts`: `entender(pregunta)`, `responder(contexto)`, `aprender(feedback)`. Un motor más avanzado, propio y alojado en infraestructura de Garciloga, puede sustituir al actual con `setBrain()` sin tocar la ruta, la UI ni las guías. **No hay ningún modelo implementado.** |

La ruta solo habla con `getBrain()`. El motor por defecto (`statisticalBrain`) envuelve el motor léxico ya existente (`site-retrieval-v2.mjs`).

## Mapa de módulos

| Archivo | Punto | Función |
|---|---|---|
| `supabase/migrations/20261116120000_nara_own_brain_memory.sql` (+ `supabase/rollbacks/…down.sql`) | a, b, g | Tablas `nara_question_memory` y `nara_source_votes`, RPC de escritura y purga. **Sin aplicar en remoto.** |
| `lib/nara/question-memory.mjs` | a, g | Redacción de nombres, correos, números, enlaces e identificadores; qué se recuerda. |
| `app/api/nara/conocimiento/feedback/route.ts` + `app/components/nara-knowledge-chat.tsx` | b | «Me sirvió / No me sirvió»: solo voto + fuente mostrada. |
| `lib/nara/learning.mjs`, `lib/nara/learned-lexicon.mjs` | c | Agrupar preguntas, proponer sinónimos (verificados contra el motor) y pesos por votos. |
| `scripts/nara-aprender.mjs` (`npm run nara:aprender`) | d | Reporte de propuestas. Solo lectura (salvo `--purge`). |
| `lib/nara/identity.ts` | e | Perfil fijo y versionado, plantillas deterministas, derivación a una persona. |
| `lib/nara/self-knowledge.mjs` | f | «¿Qué sabes?» / «¿Qué no sabes?» desde su propio índice. |
| `lib/nara/memory-store.ts` | a, b, f | Persistencia best-effort, solo en los proyectos Supabase aprobados de Garciloga. |

## Qué se guarda (y qué nunca)

**`nara_question_memory`**: `question_text` (solo letras minúsculas y espacios, ya redactado), `reason` (`sin_respuesta` | `baja_confianza`), `times_asked`, `first_seen_on`, `last_seen_on` (día, sin hora). **Sin** usuario, empresa/tenant, correo, IP ni texto original.

**`nara_source_votes`**: `source_url` (página pública de garciloga.com o `none`), `vote_day`, dos contadores. **Sin** usuario, empresa ni texto de la pregunta o de la respuesta.

Capas de protección, en orden:
1. `assessNaraInput` y `publicOnlyQuestionSafe` (ya existentes) rechazan contraseñas, claves, tarjetas y preguntas sobre datos de cuenta/empresa **antes** de cualquier búsqueda o escritura.
2. `redactQuestionForMemory`: correos, UUID, enlaces, códigos tipo RFC/CURP/tokens, números, frases «me llamo / soy …» y palabras con mayúscula que no son vocabulario del producto pasan a marcadores (`xcorreox`, `xnumerox`, `xenlacex`, `xidx`, `xnombrex`); un barrido final elimina cualquier dígito. Si queda poco texto real, no se guarda.
3. La base de datos rechaza lo que no sea `^[a-z]+( [a-z]+){2,}$` (≤ 140 caracteres), así que ni un bug del servidor puede insertar dígitos, `@` o símbolos.
4. Los reportes solo muestran frases preguntadas **3+ veces** (anonimato por umbral).
5. Retención: las preguntas se borran a más tardar **90 días** después de la última vez que se hicieron (`nara_purge_expired_memory`, además de una purga oportunista en cada escritura y la opción `--purge`). Los contadores de votos (sin texto) se conservan 400 días.
6. Límite de tasa: 30 preguntas / 10 min y 60 votos / 10 min por persona; la clave del límite vive solo en la tabla de rate-limit y nunca llega a lo que Nara aprende. La tabla de memoria tiene tope de 20 000 filas.

Limitación conocida: un nombre propio escrito todo en minúsculas dentro de una pregunta («pedro») no se puede distinguir de una palabra común. Por eso existen el umbral de 3+ y la retención de 90 días.

## Propuestas, no autopublicación

`npm run nara:aprender` genera `.cache/nara-learning/report-AAAA-MM-DD.md` (+ `.proposal.json`) con:
1. Preguntas frecuentes sin respuesta → guías candidatas (ampliar la guía más cercana o escribir una nueva).
2. Sinónimos sugeridos: cada uno se **verifica** (con el equivalente, la pregunta se responde desde la misma página y extracto que sin la palabra). Solo los de confianza «alta» (confirmados por 2+ formulaciones) entran al JSON aprobable.
3. Fuentes con mala calificación y el peso propuesto (0.8–1.2, mínimo 20 votos, con contracción hacia 1).

Nada de eso está activo hasta que el propietario copia entradas a `lib/nara/learned-lexicon.mjs` (o escribe la guía) y se aprueba un PR. Por eso los pesos por votos no se aplican en vivo desde la base de datos: un voto abusivo no puede mover el ranking de producción.

## Identidad (e)

`NARA_IDENTITY` (v`2026-11-16.1`): nombre Nara; tono cercano, claro y profesional, español de México, trato de «tú». Siempre se declara asistente automático de Garciloga que responde con páginas públicas verificadas (campo `nara.disclosure` en cada respuesta y línea fija en la interfaz). Admite que no sabe con una frase fija, ofrece hasta 3 páginas cercanas y deriva a una persona (ticket de Soporte) cuando no hay evidencia, la coincidencia es baja, la pregunta es una regla que define cada empresa o la persona marcó «No me sirvió». Cambiar cualquier texto exige subir `NARA_IDENTITY_VERSION`.

## Verificación

```
npm run test:nara:guides                       # guías, preguntas reales, cobertura de rutas
node --test tests/nara-own-brain.test.mjs tests/nara-own-brain-routes.test.mjs
npm run test:nara:native                       # motor y rutas existentes
npx tsc --noEmit
```

`npm run nara:site:evaluate` necesita el snapshot de `garciloga.com` (`npm run nara:site:learn`) y no se pudo ejecutar en el entorno donde se escribió esto (el proxy bloquea ese host).

## Pasos posteriores al merge (los hace el propietario)

1. Aplicar `supabase/migrations/20261116120000_nara_own_brain_memory.sql` (QA primero, luego producción). Rollback: `supabase/rollbacks/20261116120000_nara_own_brain_memory.down.sql`.
2. Desplegar y esperar a que las páginas `/guias/*` estén publicadas.
3. `npm run nara:site:learn` (y el sync habitual) para que Nara indexe las guías nuevas.
4. Pasadas unas semanas: `npm run nara:aprender`, revisar el reporte y aprobar lo que convenga por PR.
