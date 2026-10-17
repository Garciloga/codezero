# Garciloga · Constancias de QA independientes (alcance acotado)

**Fecha de ejecución:** 16 de octubre de 2026. **Sistema:** Garciloga. **Ambiente:** única preview protegida QA `https://codezero-git-qa-enterprise-integrated-20261016-codezerov1.vercel.app`, despliegue `dpl_5htNaDUjhKjhCeFFrrvg8rvNzaMB` **READY** con aplicación **SHA `3dfd566e0b68b511e21bff1a4dd967431d4dd9cf`**. Los scripts QA se ejecutaron desde la rama `qa/enterprise-integrated-20261016` (PR #129 Draft, commits de pruebas posteriores al SHA de la app). No se realizó despliegue nuevo ni se modificó producción.

## Resultado

| Constancia QA | Reglas comprobadas | Resultado | Estado |
|---|---|---:|---|
| QA-PUB-SEO · portal público, metadatos e indexación | Navegación y SEO de ocho páginas, robots, sitemap, imagen social | **14/14 PASS** (11 + 3) | **VALIDADO en alcance público QA** |
| QA-PUB-DEMO · interacción pública | Demo de competencias/organigrama/antes-después, teclado y formulario de contacto sin enviar | **6/6 PASS** | **VALIDADO en alcance demo QA** |
| QA-PUB-MOBILE-A11Y · móvil y accesibilidad automatizada | 4 páginas × anchos 320/360/390/412, axe-core WCAG 2.0/2.1 A/AA a 390px, control de errores/hosts | **23/23 PASS** | **VALIDADO en alcance automatizado QA** |
| QA-PUB-COMPAT · visitantes multiplataforma | Chromium, Firefox, WebKit (seis páginas públicas, CTA registro, controles por Enter, acceso protegido y redirecciones) | **42/42 PASS** (14 × 3) | **VALIDADO en alcance navegador visitante QA** |
| QA-SEC-GUEST · solicitudes negativas | Exportación anónima 401; invitaciones, checkout y tickets con origen ajeno 403; webhook Stripe de QA deshabilitado 503 | **5/5 PASS** | **VALIDADO en alcance de rechazos HTTP QA** |

**Total de verificaciones ejecutadas y aprobadas en las cinco constancias: 90/90.** Son comprobaciones *por ámbito de prueba*, no 90 procesos funcionales únicos; hay recorridos superpuestos entre navegadores y páginas. No mezclar el total con la matriz empresarial de 35 escenarios.

**Verificación de la herramienta de pruebas:** `tests/enterprise-qa-visitor-security.test.mjs` pasó **2/2 tests Node** adicionales en sandbox *sin red* para impedir solicitudes fuera del inventario autorizado; estos dos tests **no** se contabilizan entre las 90 comprobaciones E2E.

## Evidencia y reproducibilidad

- `scripts/enterprise-qa-cross-browser-e2e.mjs`: ejecutado por separado en Chromium **14/14**, Firefox **14/14** y WebKit **14/14**, todos con `failed:0`. Se utilizaron Playwright **1.62.1** y la preview de QA protegida, sin credenciales de usuarios de aplicación.
- `scripts/enterprise-qa-public-acceptance.mjs`: ejecutado en Chromium segmentado con `QA_PUBLIC_SUITE=metadata` **11/11**, `demo` **6/6**, `mobile` **23/23**; `failed:0` en los tres segmentos. Se corrigió previamente la instrumentación de `axe-core 4.11.1` instalándola antes de la navegación, para evitar interferencias del toolbar de la preview. El comando del script retorna **exit 1 intencionalmente** porque su *gate global* `/api/health` no está aprobado; no confundir eso con los resultados parciales `passed/failed` por segmento.
- `scripts/enterprise-qa-public-indexing-e2e.mjs`: **3/3** sobre HTTP real con la sesión de preview protegida: robots impide indexar rutas privadas, sitemap contiene únicamente el host QA, imagen social responde `image/png`.
- `scripts/enterprise-qa-visitor-security-e2e.mjs`: **5/5** respuestas negativas verificadas mediante peticiones reales con sesión de preview protegida; salida `integralE2eCertified:false`. Ningún cobro se intentó con solicitud válida; los POST sensibles se enviaron con un `Origin` deliberadamente no autorizado o sin firma Stripe.
- Controles adicionales: comprobadas las 3 redirecciones al login para visitantes en los tres motores; cero excepciones JavaScript no controladas durante esos recorridos. El acceso temporal de Vercel no debe quedar activo.

Se utilizaron entornos Vercel Sandbox efímeros con **Supabase QA** como único destino Supabase autorizado, sin usar Stripe Live, producción ni claves privilegiadas. La evidencia se sustenta en resultados concretos del navegador y respuestas HTTP, no en mocks. Los mocks de prueba de regresión solo validan el comportamiento del propio runner.

## Límite de estas constancias y bloqueos restantes

**NO son un certificado de lanzamiento ni el cierre de escenarios E2E empresariales completos.** La matriz integral de [35 escenarios](./enterprise-e2e-coverage-20261016.md) sigue **0/35 certificados** por definición de aceptación y flujos de identidad/sesiones de QA aún no ejecutados. En todas las ejecuciones públicas que lo comprobaron, `GET /api/health` devolvió **503**, `database:false`. La clave de servidor QA se rechaza en el gateway Supabase (`UNAUTHORIZED_INVALID_API_KEY` / `bad_length`): [issue #130](https://github.com/Garciloga/codezero/issues/130).

Especialmente NO verificado aquí: registro/login real con correo, recuperación de contraseña, aislamiento E2E entre usuarios de organizaciones distintas, transacciones firmadas Stripe Test, entrega real de correos, lectores de pantalla manuales, pruebas de carga, ni datos de producción. La revisión de axe-core cubre **reglas automatizables**, no conformidad integral WCAG.

Estas constancias son pruebas funcionales de **un único despliegue QA**. Cualquier nueva compilación de aplicación, cambio de configuración de autenticación o corrección del issue #130 requiere repetir las verificaciones pertinentes. No se autoriza merge de este PR a Zona #76 o a producción con base en este documento.

**Referencias:** [PR #129](https://github.com/Garciloga/codezero/pull/129) · [Incidente Supabase #130](https://github.com/Garciloga/codezero/issues/130) · [Informe de QA](./enterprise-qa-integration-20261016.md).
