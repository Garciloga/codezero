# Evidencia DAT-01 · 15 octubre 2026

Captura real metadata-only de garciloga-qa; no datos de negocio. Fuente app/lib: main c3c1f8fb7f55daf794e589efd75ec00feeb9ae98, sin modificaciones de producto en este PR.

- qa-catalog.json: envelope original de catálogo QA.
- qa-dictionary.md: representación legible del mismo catálogo, sin inferir permisos efectivos.
- parity.json: referencias app/lib, ubicaciones, fingerprint y conciliación; CLI exit 1 esperado.
- tests.log: npm test 416/416.
- lint.log: npm run lint (TypeScript) PASS.
- build.log: npm run build PASS.
- ci-runs.json: jobs remotos fallidos sin pasos ejecutados; causa desconocida, PR Draft.
- SHA256SUMS: hashes de código, pruebas, SQL y evidencia; no firma de un tercero.

Pruebas/lint/build de la herramienta y del producto no certifican compatibilidad del esquema, CI remota, E2E, móvil ni despliegue. La captura caduca a las 24h para comprobaciones nuevas. Consultar ../../data-contract-parity.md para reproducir y límites.
