# Garciloga Evolution · Corte 15 · Corrección PostgreSQL 22P02 F4-03

**PR:** #293 DRAFT. **Origen:** captura de Windows PowerShell enviada por el usuario el 29 de octubre de 2026.

## Error observado

La prueba F4-03 mediante `scripts/evolution-import-batch-docker.ps1` terminó con:

```text
AssertionError [ERR_ASSERTION]: ERROR: 22P02
at success (.../scripts/evolution-import-stage-disposable-check.mjs:37:33)
at async .../scripts/evolution-import-stage-disposable-check.mjs:93:1
```

La línea 93 estaba preparando la aprobación de una intención:
`qApprove(BATCH,'dddddddd-dddd-4ddd-8ddd-ddddddddddddda')`.

**Causa verificada en el código:** el UUID de la acción de aprobación tenía **38 caracteres**, cuando un UUID PostgreSQL exige 36. Había además dos UUID de acciones de test con 37 caracteres, más adelante en el mismo programa. Los tres causaban errores de tipo 22P02 antes de comprobar el funcionamiento transaccional del bridge F4-03.

## Cambios

1. `scripts/evolution-import-stage-disposable-check.mjs`: se corrigieron los tres identificadores de acciones (último grupo de 12 caracteres hexadecimales).
2. Se añadió `uuid(value,label)` en el propio comprobador; `qPrepare`, `qApprove`, `qStage` y `qRollback` validan el formato UUID antes de emitir SQL. Un identificador inválido provoca un error claro de fixture en Node.
3. Nueva suite `tests/evolution-import-stage-fixtures.test.mjs` con tres regresiones: todos los UUID literales cumplen longitud y formato; todos los constructores de comandos SQL aplican la comprobación; y los tres ID previamente incorrectos son válidos.
4. El lanzador `scripts/evolution-import-batch-docker.ps1` ejecuta la nueva suite antes de correr el comprobador PostgreSQL F4-03.

## Evidencia obtenida

- Se inspeccionaron 12 literales UUID de la rama: **12/12 ahora válidos**.
- Tres callbacks de la nueva suite: **3/3 PASS** en una ejecución aislada JS usando el contenido real actualizado de GitHub.
- **La prueba PostgreSQL F4-03 corregida aún NO fue ejecutada.** La captura existente documenta el error anterior; no debe interpretarse como un PASS de SQL.
- Las pruebas PostgreSQL de F4-02 (idempotencia, CAS) aprobadas en una ejecución anterior no se modificaron.

## Reproducción en el PC Windows del usuario

```powershell
git fetch origin feat/garciloga-evolution-master
git switch feat/garciloga-evolution-master
git pull --ff-only origin feat/garciloga-evolution-master
powershell -ExecutionPolicy Bypass -File .\scripts\evolution-import-batch-docker.ps1
```

Debe aprobarse la suite de UUID y, posteriormente, emitirse `EVOLUTION_F4_STAGE_BRIDGE: PASS` para el fixture de staging. Esa prueba **sigue usando un fixture canónico simplificado**, por lo que no certifica el pipeline real de Garciloga ni RLS de Supabase QA.

**Avance:** F4-03 PARCIAL; 11/25 hitos (44%, +0 pp), 8 parciales. Sin merge, deploy, migración remota, usuarios ni pagos.
