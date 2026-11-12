# Integración: huellas históricas verificadas

Continúa [FINGERPRINT-REVIEW](PERFORMANCE-20261112-FINGERPRINT-REVIEW.md), sobre `2e1ab58`. No modifica fuentes de la aplicación, consultas, estilos, dependencias, RLS o migraciones.

## Cambios y evidencia

`scripts/audit-historical-fingerprints.py` audita, sin modificar excepciones, revisiones ya fijadas en los dos inventarios del bloque anterior. Comprueba el ID del commit contra sus bytes Git, extrae su árbol raíz y reconstruye todos los árboles del inventario recursivo. Cada árbol debe coincidir con su ID Git. Rechaza revisiones ajenas a los inventarios, listas truncadas, rutas inválidas o duplicadas, padres ausentes y cambios de nombre, modo, tipo o digest. Solo acepta archivos regulares como origen de una huella; no enlaces simbólicos, submódulos o archivos `.env` para la lectura SHA-256.

Para `source-sha256.json`, además lee los blobs disponibles del repositorio local, verifica sus IDs y calcula SHA-256 sobre sus bytes. Para `inventory.json`, comprueba el ID del blob en la ruta exacta del árbol histórico. No presupone que un digest sea inocuo por su formato. No importa objetos, modifica referencias Git, llama proveedores de credenciales o imprime código fuente.

Se verificaron cuatro revisiones completas: las tres fijadas por el inventario SHA-256 y el merge fijado por Orbit. La revisión base adicional de Orbit no se incorporó porque no se reconstruyó su commit firmado con coincidencia exacta. Otros 210 blobs históricos distintos no están disponibles localmente. Ninguna de esas ausencias se trata como prueba satisfactoria.

`scripts/review-security-fingerprints.py` admite opcionalmente esa evidencia mediante `--history-proof`; valida de nuevo las pruebas antes de proponer excepciones. Sin el argumento conserva la comprobación de bytes actuales. Se añadieron **401 coincidencias exactas** al allowlist: 189 del inventario SHA-256 y 212 de Orbit. Todas corresponden al detector Hex High Entropy String, al archivo inventario exacto y al hash exacto del hallazgo original. Se conservan todas las entradas anteriores y su orden.

Los bundles de prueba y el resultado completo se guardan fuera del repositorio, en el workspace del propietario. No forman parte de los recursos públicos ni de las cachés de Garciloga. Para reproducir la auditoría con esos objetos:

```sh
python -B scripts/audit-historical-fingerprints.py \
  --proof /workspace/GARCILOGA-HISTORICAL-FINGERPRINT-PROOF-20261112.json \
  --output /tmp/historical-fingerprint-audit.json
python -B -m unittest discover -s tests -p '*fingerprint*_test.py' -v
```

Las pruebas usan únicamente objetos sintéticos y el detector local ya fijado. La evidencia real procede de los objetos Git de las revisiones fijadas, recuperados mediante la conexión existente al repositorio. La auditoría falla si el contenido recibido no reproduce sus IDs; no confía solo en las etiquetas del JSON.

## Validaciones

- Nueve pruebas unitarias: PASS. Incluyen árboles anidados válidos y rechazo de commits, rutas, modos, tipos, digests, entradas, padres o listas adulterados; una prueba con el escáner original verifica también que una prueba histórica no fijada sea rechazada y que una propuesta sin aplicar conserve el fallo.
- AST de los cuatro scripts/pruebas, YAML y orden de pasos: PASS. El workflow ejecuta ambos archivos de pruebas antes del escáner global existente.
- Revisión del allowlist: 401 adiciones, cero eliminaciones y orden anterior conservado. No se modifica el escáner original, sus detectores, versiones o exclusiones.
- Escaneo global original ejecutado de nuevo: **FAIL**, exit 1, con alertas restantes. La reducción coincide exactamente con las 401 excepciones corroboradas. Los cuatro scripts/pruebas de este bloque no añadieron hallazgos. No se clasifica el resto como falsos positivos ni se certifica su inocuidad.
- Sin build nuevo: no hay cambios de app/lib, configuración de compilación o dependencias. La compilación de aplicación anterior sigue siendo evidencia del bloque de solicitudes, no una nueva certificación.
- Sin E2E, Playwright, SQL remoto, servicios nuevos o compras.

## Estado, métricas y límites

Preparado en `perf/navigation-search-index`, PR #686 borrador. Sin merge ni despliegue. El trabajo de integración continúa mientras queden controles sin resolver.

Esta mejora reduce falsos positivos comprobados; no reduce el alcance del detector ni acredita una mejora de INP, LCP, CLS, memoria o latencia de la aplicación. No se midieron esas métricas en este bloque. Los hallazgos restantes requieren revisión propia; no se les atribuye aquí una causa ni se los declara inocuos.

Avance de optimizaciones locales sin cambios: **33/45 = 73,33%**. Este bloque de integración no se cuenta como otra optimización ni incluye E2E en el denominador.

Rollback: retirar las 401 entradas nuevas y el soporte opcional de pruebas históricas. El escáner original permanece intacto.

Continuación: [bandeja de prospectos de Harkat](PERFORMANCE-20261112-CRM-INBOX.md).
