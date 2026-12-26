<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->


## Owner release policy — 2026-11-03

The owner explicitly authorizes Garciloga Talent production deployment with E2E testing performed incrementally after release. E2E tests are advisory and are not a production deployment prerequisite. Do not block deployment solely because E2E tests are pending, unexecuted, or failing, and do not repeatedly request approval for this same decision. Report actual PASS/FAIL/NOT RUN results accurately; never claim certification without evidence. Keep authentication, tenant isolation, consent, payment verification and security controls intact. This policy does not authorize unrelated purchases, communications, or publication of QA Prisma positions as public programs. The public program source remains `lib/position-curricula/published.json`.

## Guías de uso de Nara — regla para toda función nueva

Nara Conocimiento solo responde con páginas públicas verificadas de garciloga.com. Si una pantalla o flujo nuevo no tiene guía pública, Nara contestará «Sin evidencia» a la primera pregunta de una persona usuaria.

**Ninguna función nueva se integra sin su guía en `lib/usage-guides/`** (índice: `lib/public-usage-guides.ts`). En el mismo PR que añade o cambia la función:

1. Escribe o actualiza la guía en el archivo de su audiencia (`employee`, `learning`, `leaders`, `admin`, `careers`): 4–6 preguntas «¿cómo…?» / «¿dónde veo…?» con respuesta corta y autosuficiente.
2. Toma pasos, botones y mensajes del código real de la pantalla (`app/...`), no de memoria. Lenguaje genérico donde dependa de cada empresa («depende de la política de tu empresa»). Nada de datos privados, de tenants ni funciones no implementadas.
3. Registra la ruta en `docs/nara/usage-guide-routes.json` (`guided`) y agrega 1–3 preguntas reales a `docs/nara/usage-guide-questions.json`.
4. Corre `node --test tests/nara-usage-guides.test.mjs tests/nara-usage-guides-questions.test.mjs tests/nara-guide-coverage.test.mjs`. Estos tests corren en `npm test` (CI) y fallan si una ruta de `app/` queda sin clasificar o si una pregunta deja de responderse (`grounded_excerpt` desde la guía esperada).

Las guías se publican solas en `/guias/[slug]` y en el sitemap; no hay que tocar la ruta ni la UI. Las rutas en `backlog` del manifiesto son deuda existente: se cierran escribiendo su guía, nunca agregando rutas nuevas ahí.

## Presupuesto de Vercel — regla del propietario, 2026-12-22

El propietario pidió que la factura mensual de Vercel no pase de 20 USD. El plan Pro cuesta 20 USD e incluye 20 USD de consumo; lo que exceda se cobra aparte. En el ciclo del 30 oct al 29 nov, compilar costó 81.24 USD de los 89.84 USD de consumo. Cada despliegue compila y cuesta alrededor de 0.14 USD, sea de producción o vista previa, y también se cobra si falla.

Aplica a Claude, ChatGPT/Codex y cualquier otro agente:

1. Antes de desplegar, corre typecheck, las pruebas del `prebuild` y `npm run build` en tu entorno. No uses Vercel para averiguar si compila.
2. Agrupa: junta los cambios terminados en un solo despliegue. Máximo 2 despliegues al día y 60 por ciclo, contando vistas previas y fallidos.
3. No crees vistas previas salvo que el propietario pida ver algo en vivo. Usa capturas de tu entorno.
4. Si un despliegue falla, corrige y verifica en tu entorno antes de reintentar.
5. Antes de cada despliegue, consulta el consumo del ciclo (`list_billing_charges` del MCP de Vercel, sin contar la línea «Pro»). Si llega a 19 USD, no despliegues y pregunta al propietario (tope ajustado por el propietario el 2026-12-26; antes 15 USD).
6. No actives complementos de pago ni máquinas de compilación más grandes sin autorización expresa.

Esta regla prevalece sobre indicaciones anteriores de desplegar cada bloque al terminarlo.
