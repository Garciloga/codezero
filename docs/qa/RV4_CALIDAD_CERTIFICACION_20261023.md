# RV-4 · Calidad y certificación del release · 23 de octubre de 2026

Estado: **código integrado en rama, sin desplegar**. Nada de esta entrega toca Vercel, Supabase, Stripe ni la app Android publicada. Las sesiones de esta suite son sintéticas: no certifican producción.

## Objetivo del roadmap

Siguiente paso declarado de RV-4: «Completar E2E autenticados, regresión móvil y Android físico. Las pruebas históricas no certifican este candidato.»

## Plan y entregables

| # | Entregable | Archivo | Estado |
|---|---|---|---|
| 1 | Supabase sintético (Auth + PostgREST mínimo) dentro del destino desechable | `scripts/release-supabase-fixture.mjs`, `scripts/release-fixture-server.mjs` | Hecho |
| 2 | E2E autenticado por el formulario real de login | `tests/e2e/authenticated.spec.mjs` (A01–A09) | Hecho |
| 3 | Regresión móvil 320/360/390/412 px de páginas privadas y login | `tests/e2e/authenticated.spec.mjs` (A10–A11) | Hecho |
| 4 | Protocolo de Android físico y validador de evidencia | `lib/android-physical-acceptance.mjs`, `scripts/android-physical-evidence.mjs`, `docs/qa/android-physical/TEMPLATE.json` | Hecho; falta ejecutarlo en un teléfono |
| 5 | Integración en `npm run release:certify` | `playwright.release.config.mjs`, `lib/release-certification.mjs`, `scripts/certify-release.mjs` | Hecho |
| 6 | Estado público RV-4 | `lib/product-status.ts` | Preparado para el próximo despliegue |

## 1 · Supabase sintético

- Tres personas ficticias con dominio `.invalid`: aprendiz (`user`, plan free), operación (`owner`, plan pro) y cuenta suspendida.
- Auth: `token` (contraseña y refresh con rotación), `user`, `logout`. Los tokens son JWT HS256 sin `kid`, así que `getClaims()` los verifica contra `GET /auth/v1/user`, igual que con claves simétricas.
- PostgREST: filtros `eq`, `neq`, `in`, `is`, `gt/gte/lt/lte` y `not.`; `.single()` devuelve 406 si no hay exactamente una fila. Las escrituras se aceptan sin persistir. Tablas sin sembrar responden `[]` y se listan al apagar el servidor (`unseeded: …`).
- Sin sesión, Auth sigue respondiendo 401: la suite anónima existente (`release.spec.mjs`) no cambia.
- `RELEASE_FIXTURE_TRACE=1` imprime cada petición para depurar.

## 2–3 · Recorridos autenticados

| ID | Comprobación |
|---|---|
| A01 | Aprendiz inicia sesión con el formulario, llega a `/inicio`, cookies `sb-*` sin `SameSite=None`, sin errores de página |
| A02 | Contraseña incorrecta: 401 y ninguna cookie de sesión |
| A03 | Cuenta suspendida: 401, sin cookie y `/inicio` redirige al login |
| A04 | La sesión sobrevive a recargar; la respuesta privada lleva `no-store` |
| A05 | `/profile` muestra la identidad propia y no la de otra persona |
| A06 | Aprendiz no entra a `/admin` |
| A07 | Owner sí entra a `/admin` |
| A08 | Con sesión, una petición de otro origen a `/api/profile/update` recibe 403 |
| A09 | Cerrar sesión borra cookies; `/inicio` y Atrás terminan en el login |
| A10 | `/inicio` y `/profile` sin desplazamiento horizontal a 320, 360, 390 y 412 px |
| A11 | Login a 320–412 px: sin desbordamiento y botón de envío alcanzable |

Corre en los tres proyectos de `playwright.release.config.mjs`: escritorio, Android emulado (Pixel 7) y WebKit (iPhone 13).

## 4 · Android físico

Quince escenarios (A01–A15): instalación y versión, arranque, inicio y persistencia de sesión, cierre de sesión, navegación y Atrás, orientación, fuente grande y zoom, TalkBack, subida de archivos, descarga de PDF, modo avión, enlaces externos, dominio no permitido y tema oscuro.

Cómo registrar una ejecución:

1. `node scripts/android-physical-evidence.mjs --template > docs/qa/android-physical/AAAA-MM-DD-modelo.json`
2. Llenar persona, fecha, SHA completo de la web probada, fabricante, modelo, versión de Android y de WebView, `versionCode`/`versionName` del APK y el resultado de cada escenario. `emulator` debe quedar en `false`.
3. `node scripts/android-physical-evidence.mjs --check` valida todos los registros.

Reglas: un fallo o bloqueo exige nota con motivo o ticket; cada escenario aparece una vez; solo un registro válido con los quince en `passed` cuenta como aceptado. Las corridas emuladas nunca cuentan.

## 5 · Certificación

`npm run release:certify` añade a `reports/release/certification.json`:

- `androidPhysical`: `pending`, `incomplete`, `invalid` o `accepted`, más el detalle `androidEvidence`.
- Aceptaciones externas nuevas: `android-physical` (desaparece solo con un registro aceptado) y `production-auth` (sesión real en el SHA desplegado).
- `deploymentAuthorized` sigue en `false`: la certificación local nunca despliega.

## Validación en este entorno

- `tests/rv4-release-quality.test.mjs` y `tests/release-certification.test.mjs`: validador, plantilla, estado de certificación, Auth y PostgREST sintéticos.
- Playwright contra el build de producción del fixture, Chromium escritorio y Pixel 7: autenticada 34/34 y anónima 70/70.
- WebKit (iPhone 13) no está instalado en este contenedor: se ejecuta en el workflow `Release certification evidence`, que instala Chromium y WebKit.

## Pendiente fuera del código

- Ejecutar el registro de Android físico en al menos un teléfono real.
- Sesión real con una cuenta de prueba autorizada sobre el SHA desplegado (después de «despliega todo»).
