# Evidencia de entrega · Talent 06

Base: contrato #455, `7cded714d9df9e1c1fc1682ddff297ede9ee14ae`.
Los hashes de los archivos probados están en `evidence/source-sha256.json`.
Ejecución local: Node 24; entorno cloud aislado; sin servicios productivos.

| Comprobación | Resultado | Evidencia |
| --- | --- | --- |
| Typecheck completo | PASS | `evidence/typecheck.txt` |
| Unitarias + HTTP real con transporte/identidad dobles | PASS · 13 pruebas | `evidence/unit-http.txt`, `http-journeys.json` |
| Todas las secuencias de seis decisiones para cuatro puestos | PASS · 2.916 secuencias | prueba exhaustiva en suite anterior |
| Tres recorridos completos versionados y scores reproducibles | PASS · 75, 50, 65 | `*-v1.json` |
| Chromium → handler real → adaptador real → PostgreSQL/RLS desechable | PASS · tres recorridos + ensayo colectivo adicional; 25 controles | `evidence/browser-postgres.json`, `browser.txt`, capturas |
| Revisión con ajuste de criterio, contrafactual y Team Challenge Arena | PASS | checks de navegador; ajuste ponderado a 82/100 |
| RLS: candidato, otro tenant, outsider, HM no asignado | PASS | checks de navegador + suite de fundación |
| Consentimiento revocado y expediente ajeno | PASS | checks de navegador/HTTP |
| Integridad de sesión, caducidad, actor/tenant/expediente, replay, conflicto | PASS | suite unitaria/HTTP |
| Anchos 320, 390, 768 y 1440 sin desbordamiento | PASS | checks de navegador y capturas |
| Contrato compartido existente | PASS | `evidence/foundation-contract.txt` |
| Fundación: 13 bloques RLS/rollback y aislamiento | PASS | `evidence/foundation-db.txt` |
| Build completo con prebuild + compilación final | PASS | `evidence/build-summary.txt` |
| Workflow independiente en GitHub | IMPLEMENTADO · ejecución remota pendiente | `.github/workflows/talent-simulations-qa.yml` |
| Supabase Auth real + baseline productivo restaurado en QA | PENDING | dependencia de QA real de #455 |
| Composición de la interfaz Evidence Room de frente 05 | PENDING | adaptador y recuperación local disponibles; integración de ese frente pendiente |
| Revisión humana independiente y calibración de casos/rúbrica | PENDING | no se afirma validación predictiva ni certificación profesional |

Los selectores accesibles se corrigieron tras un primer fallo de navegador. El
harness corrige codificación UTF-8 y espera confirmación de cada respuesta antes
del siguiente comando; la ejecución final pasa. Ninguno de esos fallos se oculta
como un PASS previo. La identidad del navegador es sintética y PGlite utiliza el
stub de baseline del contrato; esto no equivale a E2E con login Supabase real.

El módulo permanece OFF, no se aplicaron migraciones remotas, no hubo despliegue
ni modificación de progreso educativo. No está certificado para uso comercial o
decisiones automáticas de contratación. El frente 12 debe certificar la integración
antes de habilitar el piloto.
