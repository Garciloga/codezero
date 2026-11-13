# Integración: revisión exacta de huellas de código

Continúa [LEAVE-REQUEST-PAGES](PERFORMANCE-20261112-LEAVE-REQUEST-PAGES.md). Base `3faca80`. Este bloque es de validación/integración; no cambia la aplicación ni afirma una mejora de velocidad.

## Cambios

`scripts/review-security-fingerprints.py` verifica valores de dos inventarios existentes contra bytes de archivos del repositorio: SHA-256 de `reports/talent-integration-12/source-sha256.json` y SHA de blobs Git de `docs/orbit-x/inventory.json`. Solo propone excepciones para el detector Hex High Entropy String y la coincidencia exacta archivo/detector/hash del hallazgo. No acepta rutas absolutas, escapes del root, enlaces finales o archivos .env. No imprime valores de credenciales ni hace verificaciones contra proveedores.

`scripts/localization-secret-allowlist.json` añade únicamente las coincidencias verificadas de esos dos inventarios. Las entradas anteriores, su orden y sus valores se conservan. No se cambian `scripts/security-secrets.py`, detectores, versiones, exclusiones o reglas Semgrep. No se permiten todos los hashes, todos los JSON ni todos los hallazgos de un archivo. Los valores nuevos o modificados siguen fallando hasta revisión independiente.

La evidencia se verificó contra los bytes de trabajo al preparar la propuesta. La huella del propio allowlist anterior se corroboró además con su blob inmutable en el padre Git `3faca80`, porque escribir el nuevo allowlist modifica ese archivo. Una huella histórica conocida no se convierte en credencial al cambiar después su archivo de origen.

`tests/security_fingerprint_review_test.py` usa el detector instalado y una copia exacta del escáner original en directorios temporales. Cuatro casos acreditan: aceptación de huellas corroboradas; bloqueo de una cadena opaca nueva; bloqueo del mismo digest fuera de la ruta revisada; y bloqueo de un valor modificado/no corroborado. Comprueba también que no se impriman los valores del probe sintético. No crea cuentas ni usa credenciales reales.

`.github/workflows/security.yml` añade esas pruebas unitarias después de las reglas existentes y antes del escaneo global. No elimina pasos, permisos o límites y no incorpora E2E.

## Validaciones y límites

- Cuatro pruebas unitarias con el escáner real: PASS, cero fallos.
- YAML validado; los probes preceden al escaneo global existente.
- Se verificó que cada excepción nueva corresponde a un digest de código corroborado, que todas las entradas anteriores permanecen y que no se permite otro detector o archivo.
- El escaneo global original se ejecutó de nuevo y **continúa en FAIL**, con alertas pendientes. No se transforma ese resultado en éxito ni se certifican las alertas restantes como inocuas.
- Los nuevos archivos de herramientas no añadieron alertas al escaneo global.
- App/lib, dependencias y reglas originales están intactos. No se repite la compilación: este bloque no modifica fuentes de ejecución; la evidencia de build anterior corresponde al bloque de solicitudes.
- No se midieron INP/LCP/CLS, memoria o velocidad del escáner. La excepción se aplica después de detectar: reduce falsos positivos reportados, no el alcance ni el trabajo del detector.
- Sin E2E, Playwright, SQL remoto, proveedores nuevos o gastos contratados.

La utilidad requiere un informe real de detect-secrets con `--no-verify`, guardado fuera de la raíz escaneada. En una copia aislada puede reproducirse la propuesta con el allowlist previo y el informe original. Sin `--apply` solo muestra conteos:

```sh
python scripts/review-security-fingerprints.py --scan /tmp/current-secret-report.json
python -B -m unittest discover -s tests -p security_fingerprint_review_test.py -v
```

La prueba necesita las herramientas ya fijadas en `.security/requirements.txt`; falla si no están instaladas. El script no aprueba por sí mismo otras clases de alertas o inventarios. Los detalles de los controles globales restantes se mantienen en el informe privado de integración del propietario.

## Estado y avance

Preparado en `perf/navigation-search-index`, PR #686 borrador. Sin merge ni publicación en producción; el escaneo global pendiente mantiene abierta la integración. No se alteran controles para forzar el merge.

Avance de optimizaciones locales **33/45 = 73,33%**, sin cambios. Esta revisión no se cuenta como nueva optimización ni cierra la validación global. E2E no forma parte del denominador o de los requisitos.

Rollback: retirar las entradas nuevas del allowlist y el paso/helper/probes del bloque. El escáner original no necesita restauración porque permanece idéntico.

Continuación: [verificación de huellas históricas](PERFORMANCE-20261112-HISTORICAL-FINGERPRINTS.md).
