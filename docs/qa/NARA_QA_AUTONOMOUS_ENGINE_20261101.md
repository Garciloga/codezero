# Nara QA · Motor autónomo de impacto, diagnóstico y certificación (2026-11-01)

Estado: **autonomía parcial verificada localmente**. No se declara autonomía completa (ver bloqueos).

## Qué se añadió

| Componente | Archivo | Función |
|---|---|---|
| Motor de impacto | `lib/qa-master/impact.mjs` | diff Git → tipo de archivo (page/api/migration/source/test) → módulos dueños (`MODULE_PATHS`) → pruebas existentes (módulo + pruebas que referencian el archivo) → huecos `NOT_COVERED` con obligaciones por riesgo (migración ⇒ database+RLS+negativas; API ⇒ api+auth-negative+persistencia; página ⇒ E2E+responsive) |
| Diagnóstico | `lib/qa-master/diagnosis.mjs` | 12 categorías (FUNCTIONAL … TEST_DEFECT), distingue defecto de aplicación/prueba/infraestructura, ubicación probable, propuesta, y `autoFixAllowed=false` para RLS, AUTH, pagos y base de datos. Saneado de JWT, claves, contraseñas y emails |
| Centro de evidencias | `lib/qa-master/ledger.mjs` | registro JSONL append-only (módulo, prueba, tipo, SHA, rama, entorno, inicio, duración, resultado, error, severidad, causa, propuesta, PR, reintento). Máquina de estados PASS/FAIL/BLOCKED/NOT_COVERED/REGRESSION/CERTIFIED. CERTIFIED solo con todos los requisitos PASS en el mismo SHA **y** un registro `human-review`; nadie puede escribir CERTIFIED directamente |
| Ejecutor | `scripts/qa-master-impact.mjs` (`npm run qa:impact -- --base=origin/main`) | ejecuta cada prueba seleccionada aislada, con entorno de marcadores (sin secretos), timeout por prueba y presupuesto `--max-tests`; exceso ⇒ BLOCKED. Escribe `reports/qa-master/impact-evidence.json`, `impact-summary.md`, `ledger.jsonl` |
| Integridad | `scripts/qa-master-integrity.mjs` (`npm run qa:integrity`) | paridad Playwright imagen↔lock, hashes de integridad del lockfile, acciones fijadas por SHA, imagen del runner fijada por digest (si falta ⇒ BLOCKED, nunca PASS) |
| Orquestación | `.github/workflows/nara-qa-impact.yml` | Evento A (cada PR), B (rutas nuevas vía inventario), D (diagnóstico en el resumen), E (lunes–viernes 06:17 UTC). Sin secretos, `contents: read`, timeout 30 min, concurrencia cancelable, artefactos 30 días |
| Chromium | `scripts/qa-master.mjs` | `GARCILOGA_QA_CHROMIUM_PATH` permite un binario congelado (imagen o runner) sin descargar en cada ejecución |

## Demostración de autonomía (criterio 11)

`tests/qa-master-impact.test.mjs` la ejecuta en un repositorio Git temporal aislado, sin red ni producción:
1. añade la función QA `qa-demo-total` en una rama → 2/3. Nara la detecta y selecciona exactamente su prueba → 4. la ejecuta (PASS) →
5. fallo controlado → 6. detectado como **REGRESSION**, clasificado **FUNCTIONAL / application** → 7. propuesta generada →
8. corrección en rama aislada `fix/qa-demo-total` → 9/10. re-ejecución PASS, historial `PASS, FAIL, PASS` con SHA, rama y duración →
11. directorio temporal eliminado y verificado → 12. segunda función detectada y probada sin reconfigurar.

Resultado real local: `# pass 87 # fail 0` en `tests/qa-master-*.test.mjs`.

## Hallazgos reales del propio motor sobre la rama del laboratorio

Ejecución `qa:impact --base=origin/main` sobre la rama del PR #385 (fusionada con `main` f3a11ff): 305 pruebas seleccionadas, 60 ejecutadas en presupuesto, **58 PASS, 2 FAIL**, 22 `NOT_COVERED`. Ambas pruebas pasan en `main` ⇒ regresiones introducidas por la rama:

| Prueba | Clasificación | Causa | Acción |
|---|---|---|---|
| `admin-owner-discount-navigation` | TEST_DEFECT | el menú owner-only se movió de `vivo-shell.tsx` a `lib/navigation-workspaces.ts`; la prueba leía el archivo antiguo | **Corregida**: ahora verifica comportamiento real (owner ve `/admin/p0-discounts`; admin, manager y anónimo no). Más estricta que antes |
| `data-contract` (caso 11) | DATABASE | 11 tablas `suite_*` de las migraciones Growth Suite sin clasificación de datos (PII/retención) | **Pendiente de decisión humana**: clasificar PII y retención es gobierno de datos; no se automatiza |

## Matriz de los 25 requisitos (estado real)

| # | Requisito | Estado | Evidencia / bloqueo |
|---|---|---|---|
| 1 | Imagen Chromium publicada | BLOCKED | sin daemon Docker en este runner; `qa/browser/Dockerfile` listo. Acción del propietario: `docker build` + push al registro y fijar `GARCILOGA_QA_BROWSER_IMAGE=<repo>@sha256:…` |
| 2 | Chromium arranca sin descargar | PASS (local) | Chromium 153 preinstalado arrancó, rellenó un input e hizo clic; `GARCILOGA_QA_CHROMIUM_PATH` |
| 3 | Fallos de GitHub Actions | BLOCKED | todos los jobs de `main` fallan en ~2 s sin logs (404) ni anotaciones ⇒ no es el YAML: patrón de cuenta bloqueada / límite de gasto o minutos. Acción del propietario: GitHub → Settings → Billing and plans (y Actions → General). El workflow del navegador se salta por diseño sin `[nara-qa-e2e]` |
| 4 | Ejecutor reproducible | PASS (local) | `qa-master-impact.mjs`; en CI pendiente de #3 |
| 5 | Integridad de imágenes/dependencias | PASS / BLOCKED digest | `qa-master-integrity.mjs` |
| 6–13 | Identidades, organizaciones, login UI, roles, logout, limpieza | Implementado previamente (provision/capture/browser-smoke); **no re-ejecutado** en esta sesión: requiere secretos QA y Preview atestada |
| 14 | Ejecución automática por PR | Implementado, BLOCKED por #3 |
| 15 | Descubrimiento automático | PASS (local) | impacto + inventario de rutas |
| 16 | 191 rutas pendientes | NOT_COVERED | aparecen como deuda explícita, no como PASS |
| 17–19 | Navegación/regresión/persistencia E2E | BLOCKED | Preview + sesiones |
| 20 | Finanzas | NOT_COVERED E2E | contratos unitarios existentes |
| 21 | Stripe Test Mode | NOT_COVERED E2E | nunca Live |
| 22 | Push/correo | BLOCKED | requiere sumidero de correo controlado |
| 23 | Android | BLOCKED | sin emulador/dispositivo; web de escritorio no certifica Android |
| 24 | 4 idiomas | contratos PASS, navegador NOT_COVERED |
| 25 | Resto de módulos | contratos PASS; ningún módulo CERTIFIED |

Notion: tablero creado en Garciloga HQ → "Nara QA · Tablero de certificación" (https://app.notion.com/p/10e81dccb823404a84cc4cc972a31a33), con los 25 requisitos a SHA ce7f642. Se actualiza manualmente; la sincronización automática desde el ledger está pendiente (requiere un token de integración de Notion como secreto de CI).

## Operación (manual mínimo)

- Nuevo módulo: añadir la entrada en `catalog.mjs` y sus patrones en `MODULE_PATHS`; si se olvida, el motor marca sus páginas/APIs/migraciones como `NOT_COVERED`.
- Local: `npm run qa:impact -- --base=origin/main` · `npm run qa:integrity`.
- CI: automático en cada PR y diario; el artefacto `nara-qa-impact-<sha>` contiene el ledger.
- Las correcciones automáticas solo se proponen; seguridad, permisos, facturación y migraciones requieren revisión humana. Sin merges automáticos.
