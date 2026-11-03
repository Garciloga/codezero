# Evidencia QA — Talent 11

Fecha: 2026-11-03. Implementación probada: `a312aef` (primer commit de esta rama).
Contrato base: `7cded714d9df9e1c1fc1682ddff297ede9ee14ae`, PR #455.
Los commits posteriores de evidencia no cambian la implementación probada.

Historia: contacto empresarial abre `/talent` → elige servicio/tipo de solicitud →
consiente → API valida → CRM persiste cuenta/contacto/actividad → UI confirma.
No se crean vacantes, ofertas, candidatos ni cobros por enviar el formulario.

| Comprobación ejecutada | Estado | Evidencia |
|---|---|---|
| `npm run typecheck` | PASS | Sin errores |
| `node tests/talent-commercial.test.mjs` | PASS | 9 pruebas; validación, HMAC, consentimiento, precio configurable, contraste y CRM SQL |
| `node tests/talent-core-contract.test.mjs` | PASS | 9 pruebas del contrato original |
| `npm run test:talent:db` | PASS | 13 comprobaciones originales de aislamiento/RLS/ownership en PGlite |
| Browser Chromium + Next + supabase-js + facade RPC local + PGlite | PASS | 4 leads sintéticos `example.test` persistidos, uno por idioma |
| ES/EN/PT/FR × 360/768/1440 px | PASS | 12 casos sin overflow, interacción de ambas ramas y reinicio |
| Axe 4.14.0 WCAG 2A/2AA/2.1AA | PASS automático con revisión manual indicada | 0 infracciones en 12 casos; `color-contrast` incompleto por fondos transparentes |
| Contraste de paleta real del CSS | PASS | Luminancia AA ≥4.5:1 para texto sobre extremos de gradiente y tarjetas; capturas revisadas |
| Lighthouse 13.6.0 accesibilidad | PASS | 100/100 en desarrollo local, sin warnings de Lighthouse |
| Siete servicios y nueve puestos publicados | PASS | HTTP 200; rutas desconocidas/IDs privados 404; fallback ES |
| Antispam y errores | PASS | Honeypot, duplicados, tamaño, origen, tokens, rate limit, no falso éxito ante fallo SQL |
| Carrera de dos envíos con el mismo token | PASS | Un 201, un 409, una cuenta/contacto/actividad |
| Anónimo sin tarifas | PASS | No muestra Talent Essential ni tarifas propuestas en los 12 casos |
| `next build` (con configuración local ficticia y flags apagados) | PASS | Compila, TypeScript y generación de páginas completados; rutas Talent presentes |
| `next start`: flags apagados | PASS | GET `/talent` 404; POST API 404 `{code:disabled}` |
| `npm run prebuild` completo | FAIL previo al cambio | Falla en `qa-prisma-cs-am-showcase.test.mjs`; reproducido en worktree limpio del SHA base |
| Supabase QA alojado con baseline real | BLOCKED | No se configuró un proyecto/actor QA autorizado; PGlite no lo certifica |
| Preview remota publicada | BLOCKED | Sin URL de despliegue QA en esta entrega; rama/PR listos para integración |
| E2E de precio con staff autenticado en QA alojado | BLOCKED | Requiere sesión QA owner/admin; la lógica reutiliza verificación existente y tarifas siguen privadas |
| Revisión legal/comercial/fiscal | PENDING | Modelos marcados como borradores, flags sin activar |

## Regresión de baseline

`npm run prebuild` alcanza el test de showcase QA y falla en tres de sus ocho casos.
Ejecutado directamente, tanto en esta rama como en `/tmp/talent-11-base-check` creado
desde el commit base sin modificaciones, produce:

- `QA demo preview generates 19/24 real chapter journeys…`: `Unexpected end of JSON input`.
- `QA seeder rejects accidental application…`: stderr vacío, no encuentra `QA_PROJECT_REF_MISMATCH`.
- `all 24 actual PRISMA scenarios replay…`: `Unexpected end of JSON input`.

Son invocaciones de subprocesos del showcase; no se modifica ese motor, sus tests ni
sus seeders en este frente. El resto posterior de la cadena `prebuild` no se ejecutó
tras ese fallo, por lo que no se declara PASS del comando completo. La compilación
`next build` se ejecutó por separado y terminó correctamente.

## Artefactos y límites

Resumen compacto versionado: [qa-commercial-11/summary.json](qa-commercial-11/summary.json).
Las auditorías completas, capturas móviles/escritorio por idioma y logs se generaron en
`/tmp/talent-commercial-evidence`. CI independiente reproduce y adjunta esos artefactos.
No se declara que CI remoto haya pasado antes de ejecutarse.

La prueba usa el SQL existente de CRM y rate limit con baseline mínimo, no un proyecto
Supabase real. Los casos de front 01 también usan su stub documentado. Sin producción,
sin contactos reales, sin mensajes enviados, sin Stripe ni migraciones nuevas.

Las capturas verifican la composición móvil/escritorio. Axe no resuelve automáticamente
todos los fondos transparentes: se complementó con inspección visual y cálculo de
contraste del CSS, no se presenta como certificación integral WCAG. Lighthouse solo
midió accesibilidad local; rendimiento en preview alojada sigue pendiente. La shell
heredada emite avisos de `eval` de React en desarrollo por el CSP existente; no se
relajó CSP ni se afirma consola global libre de avisos.

Antes de fusionar: cerrar gates pendientes de 01/12, confirmar aviso y retención,
configurar QA autorizado, probar precio con staff y repetir flujo en la preview alojada.
