# Garciloga Evolution — Corte 12: corrección de pruebas Windows CRLF

PR #293 DRAFT. **No producción, no Supabase remoto, no pagos ni altas.**

## Incidencia comunicada

El usuario ejecutó el lanzador Docker/PowerShell `scripts/evolution-import-batch-docker.ps1` desde Windows. La captura muestra exactamente:

```text
# tests 10
# pass 9
# fail 1
FAIL: prueba de CAS, idempotencia o permisos. Revisa el log anterior.
```

La captura no incluye el nombre de la prueba fallida ni el detalle de la aserción: **no es posible confirmar con certeza su causa solo a partir de la imagen**. No llegó a ejecutarse el comprobador de PostgreSQL en esta corrida porque el lanzador encadena `node --test ... && node scripts/evolution-import-batch-parallel-postgres-check.mjs`.

## Causa potencial identificada y corrección

El contrato estático de DDL exigía `/\nbegin;\n/`. En Windows, Git puede guardar SQL con CRLF (`\r\n`), lo que hace fallar esa aserción aun cuando el contenido SQL sea correcto. Se normalizan saltos de línea al cargar archivos de prueba:

```js
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8').replace(/\r\n?/g,'\n');
```

Se añadió la regresión `line-ending normalization is portable across Windows CRLF and Unix LF`. El cambio solo afecta al lector de pruebas; **no cambia el SQL, el código de la API ni las políticas en producción**.

## Validación realizada en esta entrega

- Se evaluaron 11/11 callbacks de aserciones del archivo actual de GitHub en un entorno JS aislado con entradas LF: **PASS**.
- Se reevaluaron 11/11 callbacks simulando archivos GitHub guardados como CRLF y usando el lector normalizado: **PASS**.
- Se ejecutó **Node 22.16.0** de forma local con una cadena SQL CRLF sintética: el patrón original falló como se esperaba y la fuente normalizada pasó: `NODE22_CRLF_REGRESSION: PASS`.
- **No se ejecutó** `node --test` completo en un checkout del repositorio ni la suite ampliada PostgreSQL desde este entorno.

## Próxima evidencia necesaria

En Windows, actualizar la rama y ejecutar nuevamente el lanzador. Confirmar `# fail 0` y ambos marcadores:

```text
REAL_POSTGRES_IMPORT_IDEMPOTENCY: PASS
REAL_POSTGRES_TWO_CONNECTION_CAS: PASS
```

Si vuelve a haber un fallo, la captura o texto debe incluir el nombre del `not ok` y las líneas `error:`, `expected:`, `actual:` anteriores al resumen. No marcar el gate PostgreSQL como PASS hasta recibir esa evidencia.

**Avance:** 10/25 hitos = 40%, +0 puntos; F4-02 parcial, PR DRAFT.
