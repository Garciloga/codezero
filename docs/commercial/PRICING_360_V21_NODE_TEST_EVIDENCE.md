# Evidencia de ejecución Node aislada — 26 noviembre 2026

Commit evaluado: 311af60f50d60afd3497eab7ef634528d957831f. Node v22.16.0. Sin dependencias, sin credenciales y sin acceso de red a GitHub desde el contenedor. Archivos recuperados mediante el conector y reproducidos localmente; cada blob verificado con git hash-object, idéntico a GitHub.

| Archivo | Blob SHA |
|---|---|
| lib/commercial/pricing-360-v2.json | 2877c7f135917e5b8b61ada98d8c58ac6fdd852a |
| lib/commercial/pricing-360-financial-preflight.mjs | 6ed7343890ee25a64ebdb9206564d6ea8f88bf68 |
| tests/pricing-360-financial-preflight.test.mjs | f08833e9c466ec86ab95c825c215301776bef827 |
| lib/commercial/pricing-360-v21-price-reader.mjs | 9dbad927175c3c28b2d96f349297fd4241545396 |
| tests/pricing-360-v21-price-reader.test.mjs | af19a4c16c436779f9437aca1cd1a76c00c3cc20 |
| lib/commercial/pricing-360-v21-checkout-protocol.mjs | 2d5c6833fa2ca2e51f75872d6e7245edda6a0c48 |
| tests/pricing-360-v21-checkout-protocol.test.mjs | e581a6c9183d85ffe439b0ac44c7cf49ba5dbbce |

Comando ejecutado: node --test tests/*.test.mjs en directorio aislado que contiene exclusivamente esos tres archivos de pruebas y cuatro dependencias. TAP: tests=9 pass=9 fail=0 cancelled=0 skipped=0. Preflight 4, lector 2, protocolo checkout 3. Son tests unitarios con fixtures, no llamadas Stripe ni ejecución de endpoints reales. No sumar como validaciones independientes de comprobaciones simuladas previas que cubrían la misma lógica.

git ls-remote falló por DNS github.com; no hay checkout completo ni npm ci/build. La cuenta Stripe accesible sigue siendo únicamente Live, por lo que no se creó ni verificó ningún SKU remoto. Sin cambios de datos, sin despliegue, sin cobros. No certificación integral.

Pendiente: acceso autorizado al sandbox Stripe mediante conector, integración efectiva, pruebas completas y revisión fiscal previa a automatic_tax. No publicar por aprobación de estas pruebas solamente.
