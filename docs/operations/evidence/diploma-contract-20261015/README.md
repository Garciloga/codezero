# Evidencia de diplomas

Base main c3c1f8fb7f55daf794e589efd75ec00feeb9ae98. Captura QA exclusivamente de función y catálogos; tests usan datos sintéticos en PGlite y HTTP local, nunca filas cloud.

- tests.log: 429/429 suite completa.
- focused.log: 35/35 resultados específicos, incluidos subcasos PostgreSQL.
- lint.log: TypeScript PASS.
- build.log: Next build PASS.
- ci-runs.json: jobs remotos fallidos sin pasos, causa no determinada.
- SHA256SUMS: integridad de fuentes/tests/evidencia, no firma externa.

La definición QA está en tests/fixtures/diploma-qa-contract.json. No hay migración ni ejecución de la RPC en Supabase cloud. No equivale a E2E comercial ni QA móvil física. Ver ../../diploma-contract.md.
