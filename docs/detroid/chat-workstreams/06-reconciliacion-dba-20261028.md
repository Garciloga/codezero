# Garciloga Prisma · Reconciliación candidata de Detroid (28/10/2026)

**Estado:** **código candidato consolidado**, validación de cobertura de archivos y contratos estáticos; **NO** certificado para despliegue. **No fusionar ni publicar**.

## Procedencia exacta y destino

- Repositorio: `Garciloga/codezero`.
- Rama candidata aislada: `feat/detroid-chat-06-reconciled-dba`.
- Base: HEAD del PR DBA **#276** `2a6e4e4347cdff9b354aa33e2994caa2154fa508`, cuya primera base es `detroid` HEAD `616b58be362b22cdba9400e3757fc87427ab0dbe`.
- Rama origen de integración: `feat/detroid-chat-06-integracion` `c887e158fea1507315d1b719d70140f016e52a84`.
- Fuentes recientes complementarias:
  - Frente 01 `feat/detroid-chat-01-motor`: `793c929521108dd3cf44e6ad2239806ce8bc76a6`.
  - Frente 02 `feat/detroid-chat-02-capitulos`: `bb612d358ffd220ae1861c7f7ff9b856b5f17182`.
  - Frente 05 `feat/detroid-chat-05-experiencia`: `235d6d8484eef8e85d6214f6562b510fc15c0830`.
  - Frentes 03 y 04: sus ramas quedaron **behind** de `detroid`, con **0 commits ahead**; no repetir su código antiguo.

## Resolución del conflicto de 305 commits

Un `compare` contra `detroid` reportó 176 archivos de Front 06: **138** no modificados en la evolución reciente de `detroid` y **38** con trabajo concurrente de Front 03/04 en la base. No se hizo un `merge` forzado de 351 commits ni `rebase` ciego.

- Se trasplantaron **138 blobs exactos** de 06 sobre la base DBA; los **38 archivos concurrentemente modificados** conservaron las versiones de `detroid`, evitando retroceder competencias y laboratorio empresarial.
- De las 138 incorporaciones, `lib/detroid/scenarios/public-catalog.ts` se eligió en su versión posterior del Frente 02 con `Object.freeze`, conservando el catálogo público inmutable y su estado **1 sandbox + 23 unreleased**.
- `app/components/detroid/experience/saved-attempt-comparison.tsx` conserva deliberadamente los tipos `SavedComparison` adaptados por el integrador y no expone `side.reason` ni `side.requestId`.
- Se recuperaron otros **43 blobs** aún ausentes de la copia del Frente 06: **17 motor (incluye `engine.ts` y `attempt-service.ts`)**, **4 editorial/capítulos**, **22 experiencia**. Estos cambios provienen de las ramas fuente y se incorporaron solamente en esta candidata. **Los cambios del motor son un riesgo de regresión que requiere ejecutar los tests.**
- Total de archivos de fuente incorporados: **181** (138+17+4+22). Además se agregó un contrato de seguridad de candidata y se modificó el gate de integración. **No se modificaron** `app/api/`, `supabase/`, `package.json`, `.github/`, `main`, `detroid`, el PR #276 ni el PR #262.

## Verificación efectuada

- **PASS, GitHub Compare:** candidata derivada del HEAD DBA; se preserva el código certificado en QA del PR #276. La rama candidata está adelante, no se han fusionado PR.
- **PASS, árbol GitHub:** `scripts/detroid-integration-qa.mjs` lista **88 suites distintas**, y **88/88 rutas existen** en el árbol de la candidata, 0 faltantes. Son **88 suites disponibles, NO 88 PASS**.
- **PASS, 4 contratos estáticos** comprobados mediante JavaScript sobre contenido leído directamente de GitHub: integración conjunta con DBA sin variables de pruebas PostgreSQL remotas, sandbox bloqueado, catálogo inmutable, personal-only `organizationId:null` y adaptador de comparación privado.
- `scripts/detroid-integration-qa.mjs` acepta exclusivamente las dos ramas de integración declaradas y ahora ejecuta las **88 suites** y `scripts/detroid-dba-gate.mjs` sobre el mismo checkout. `--full` también ejecuta `npm run typecheck` y `npm run build` si los tests pasaron. CI, PostgreSQL remoto, producción y despliegue no se invocan.
- La migración incremental `20261028063750` ya fue aplicada **solo a Supabase QA**, antes de esta reconciliación. No se añadió ningún SQL nuevo ni se repitieron migraciones en QA.
- **NOT RUN**: 88 suites integradas, gate DBA sobre el SHA candidato, TypeScript `typecheck`, build, E2E SSR/JWT, UI desktop/Android y pruebas de multiempresa sobre la composición completa. No hay evidencia suficiente para declarar integración terminada o mover el PR #262 a Zona de Abordaje.

## Comando seguro en PowerShell (checkout de pruebas)

```powershell
cd "$HOME\OneDrive\Desktop\garciloga-qa-local\codezero"
git fetch origin feat/detroid-chat-06-reconciled-dba:refs/remotes/origin/feat/detroid-chat-06-reconciled-dba
git switch --track origin/feat/detroid-chat-06-reconciled-dba
npm ci
node .\scripts\detroid-integration-qa.mjs --full
```

Si la rama candidata ya existe localmente, cambiarla con `git switch feat/detroid-chat-06-reconciled-dba` y `git pull --ff-only` en vez de repetir `--track`. El comando **no despliega**; escribe logs en el directorio temporal de Windows y muestra una ruta `summary.json` por SHA. Guardar salida `PASS/FAIL/BLOCKED` exacta, corregir fallos únicamente en la rama candidata y repetir hasta lograr evidencia completa.

## Puertas de aceptación

1. Gate conjunto real: 88 suites integradas + gate DBA en **un único SHA candidato**.
2. `npm run typecheck` y `npm run build` en esa misma candidata.
3. Auditoría de API y autorización: capítulo 1 sandbox; capítulos 2–24 no publicados, acceso `service_role` solo en backend y no asignar certificados automáticamente.
4. Verificación de contratos del laboratorio corporativo, RLS/aislamiento multiempresa y UI; aún independientes de la persistencia personal DBA.
5. Revisión de merge controlado y dependencia de PR #276 por coordinador del Frente 06. Mantener **DRAFT** hasta aprobar todas las puertas.
