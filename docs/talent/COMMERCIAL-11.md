# Frente 11 — web comercial y localización

Issue #453, sobre PR #455 (`7cded714d9df9e1c1fc1682ddff297ede9ee14ae`, contrato 1.0.0).
Rama `feature/talent-11-commercial-site`. No despliegue, merge ni modificación de producción.

## Implementación

- `/talent`, `/talent/services/{search,assessment,intelligence,development,advisory,success,employer-brand}`.
- `/talent/roles/{key}`: exactamente las nueve claves de `lib/position-curricula/published.json`.
  Títulos de niveles derivados del programa existente, sin publicar respuestas ni expedientes.
- `/talent/privacy`: aviso identificado como borrador, no como documento aprobado.
- `?lang=es|en|pt|fr`; fallback español para valores desconocidos, cookie existente si no hay
  query. Los enlaces propios conservan idioma; `lang` en la raíz del módulo permite su lectura
  correcta incluso si el idioma de la shell es otro. Copias completas y tipadas en JSON.
- `POST /api/talent/commercial/leads`: contacto empresarial → RPC existente
  `crm_create_account` → cuenta/contacto/actividad atómicos. Vacante y cotización son tipos
  de solicitud; no crean automáticamente vacantes, candidatos ni propuestas vinculantes.
- Resultado ficticio marcado, árbol interactivo con dos ramas y reinicio; no duplica el
  motor de simulaciones ni escribe aprendizaje. Employer Brand presenta el servicio y
  recoge solicitudes; publicación y herramientas de producción quedan fuera de este frente.
- CSS Modules, marca `brand-g.svg`, tarjetas translúcidas, reflow y movimiento reducido.
  Ningún CSS global o home modificado. Único cambio de shell: retorno específico de `/talent`
  para que usuarios autenticados también vean su cabecera comercial. Revisar al integrar.

## Flags y configuración (todos apagados/ausentes por defecto)

La web es marketing sintético sin datos de tenant: usa el kill switch global del contrato
(`talentGloballyEnabled` y `globallyDisabled('talent.core')`) y una puerta adicional de
preview. No inventa filas org ni nuevos permisos. **No usa `requireTalent` en la landing
pública**: ese helper exige identidad privada. Cualquier futura integración privada debe
usar `requireTalent` / `isTalentFeatureEnabled` con las filas reales de la organización.
El contrato 01 no define un flag comercial público: el frente 12 debe acordar ese gate
antes del lanzamiento; no se habilita por anticipado en esta rama.

| Variable servidor | Uso |
|---|---|
| `TALENT_ENABLED=1` | Kill switch global del contrato |
| `TALENT_COMMERCIAL_PREVIEW=1` | Opt-in de marketing en desarrollo/preview |
| `VERCEL_ENV=preview` | Necesario si `NODE_ENV=production`; `production` se bloquea siempre |
| `TALENT_FLAGS_DISABLED=talent.core` | Apaga landing y API |
| `TALENT_COMMERCIAL_PRICING_PREVIEW=1` | Mostrar tarifas solo a owner/admin activo verificado |
| `TALENT_COMMERCIAL_SEARCH_PRICING_JSON` | Array de tres objetos `{key,rate,minimumCents}`, nombres Essential/Professional/Executive; validado, nunca por query |
| `TALENT_COMMERCIAL_INTAKE_APPROVED=1` | Aviso autorizado para QA sintético; no aprobación legal ni producción |
| `TALENT_COMMERCIAL_ORIGIN` | Origen exacto de preview, sin slash final; no se confía en forwarded-host |
| `TALENT_COMMERCIAL_FORM_SECRET` | Secreto aleatorio de al menos 32 caracteres, solo servidor |
| `TALENT_COMMERCIAL_CRM_ACTOR_ID` | UUID de owner/admin activo autorizado en QA; el RPC lo verifica |
| `GARCILOGA_OPERATIONS_ENABLED=1` | Gate existente del CRM |
| Variables Supabase existentes | Solo proyecto/branch QA autorizado, nunca producción |

Si falta configuración de captura se muestra aviso, no un falso envío exitoso. La prueba
de navegador genera secreto efímero y credenciales ficticias para un RPC local desechable.
No cambia `.env`, flags remotos, catálogo Stripe ni esquema. Los precios no aparecen en
HTML de anónimos, incluso si activan query params; el endpoint no recibe importes.
El configurador en este frente cubre honorarios de búsqueda; proyectos/RPO/SaaS se cotizan
por alcance, con catálogo/cálculo definitivo delegado al frente 08 (sin duplicarlo).

## Captura y límites

Validación server de tipos, longitudes, email, servicio, idioma, intención y consentimiento
versionado; rechaza controles, archivos y duplicados escalares. Tope de 8 KiB de bytes reales,
origen estricto, honeypot, HMAC de 32 bytes, edad mínima 2 s y máxima 30 min, limitado al
bucket horario de emisión. Claim distribuido de un solo uso **antes** del RPC evita dos
leads concurrentes. Rate global 100/h y correo 3/h; claves de correo HMAC, sin IP ni PII
en logs. Reutiliza `consume_api_rate_limit`, sin contadores en memoria de producción.

No es protección de identidad: un atacante que obtenga formularios válidos puede provocar
denegación temporal al consumir el límite global. Antes de exposición externa el integrador
debe evaluar CAPTCHA/WAF según tráfico real. No se añade dependencia externa a esta preview.

Tras fallo de guardado el token queda consumido; recargar genera uno nuevo. No se promete
idempotencia ante pérdida de respuesta después de un commit: con un token nuevo puede
haber otra oportunidad para la misma empresa. Resolución/merge de prospectos corresponde
al CRM, no se revela si un email existe. Respuesta 201 solo tras éxito del RPC; errores
genéricos sin SQL ni IDs. Sin envíos de correos o mensajes.

`next_step` del CRM contiene JSON compacto: `i` intención, `s` servicio, `r` puesto,
`l` idioma, `c` versión de consentimiento de contacto, `at` fecha UTC, `m` permiso de
marketing. Cabe en 300 caracteres incluso con el puesto máximo escapado. No hay tenant
derivado del cliente ni acceso público a expedientes. Esto no reemplaza el ledger de
consentimiento de candidatos ni la trazabilidad de evaluaciones privadas.

## Reproducción

```bash
npm ci --cache /tmp/talent-npm-cache
node scripts/localization-sections.mjs
npm run typecheck
node tests/talent-commercial.test.mjs
node tests/talent-core-contract.test.mjs
AXE_PATH=/ruta/axe-core/axe.min.js node scripts/talent-commercial-browser-check.mjs
```

Browser usa Playwright del lockfile y Chromium en `/usr/bin/chromium` (override
`CHROMIUM_PATH`). Axe opcional vía `AXE_PATH`; si no está se registra BLOCKED, no PASS.
Artefactos por defecto `/tmp/talent-commercial-evidence`: screenshots, auditorías, log
y resumen. El script inicia Next en 3101 y usa PGlite con el SQL existente de CRM y rate
limit, servido a supabase-js por un facade RPC **exclusivo de prueba**. Es evidencia local
del flujo completo, no evidencia de un Supabase desplegado ni de baseline real certificado.

Para preview remota, conectar esta rama al entorno QA autorizado mediante el frente de
integración y registrar URL/SHA/pruebas. No hay despliegue de preview remoto autorizado o
configurado por este cambio. Documentos modelo: `COMMERCIAL-11-LEGAL-DRAFTS.md`.

## Dependencias de integración

- 01: contrato v1, certificación pendiente en esquema QA real según PR #455.
- CRM existente: migraciones `20261021120000_operations_crm_seats_retention_beta.sql` y
  `034_add_api_rate_limits.sql` verificadas en el proyecto QA; staff activo configurado.
- 02: seguimiento operativo/deduplicación de solicitudes mediante CRM, sin suplantar ownership.
- 05/06/09/10: ejemplos siguen siendo sintéticos; no se conectan expedientes privados.
- 08: catálogo comercial/fiscal definitivo, sin Stripe desde la web.
- 12: coordinación del retorno específico de shell, gate comercial público, baseline real,
  QA alojado, autorización legal y publicación. Feature flags apagados antes de merge.
