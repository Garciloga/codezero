# Preparación de calidad, finanzas y expansión

El comando `npm run release:certify` produce `reports/release/certification.json`, logs por comprobación, informe HTML, capturas y trazas de fallos de navegador. No publica el sitio ni cambia flags, precios, proveedores o base de datos remota.

## Ejecutar

Con Node 24: `npm ci`, `npx playwright install chromium webkit` y `npm run release:certify`. En Linux usar `npx playwright install --with-deps chromium webkit`. `npm run test:e2e:release` ejecuta solo navegador. `npm run release:certify -- --only=unit,tenants,finance` sirve para diagnóstico; una ejecución parcial deja la certificación bloqueada. `--list` enumera las comprobaciones.

Se invalida cualquier informe anterior al empezar. Se registra el SHA y un hash del código, incluyendo archivos nuevos; un cambio durante la ejecución invalida los resultados. Los informes de un árbol con cambios son evidencia local, no evidencia de CI del commit posterior. Reejecutar en CI después de integrar. No combinar resultados de distintos SHA.

La concurrencia BI utiliza exclusivamente `postgresql://release:release@127.0.0.1:5496/release_certification`, una base desechable cuyo esquema se reemplaza. El workflow la crea como servicio PostgreSQL 17; para ejecutar todo en local se necesita ese servicio y `psql` en PATH. No apuntar esta prueba a una base compartida o de producción.

## Cobertura y límites

- 35 escenarios E2E repetidos en escritorio Chromium, Android Pixel 7 y WebKit iPhone 13: 105 ejecuciones. Ocho páginas públicas con comprobación de desbordamiento, doce barreras de acceso, ocho negativas de API y siete escenarios de formularios, cobros, cabeceras y navegación. Usan Next real y Auth/REST sintéticos locales, sin credenciales productivas. No representan 35 flujos empresariales autenticados completos.
- Multiempresa: comprobaciones existentes de PostgreSQL desechable para aislamiento, jerarquía, membresías múltiples, cupos, invitaciones y delegaciones. Los fixtures REST del navegador no acreditan RLS.
- Finanzas: suites existentes de documentos, conciliación, obligaciones, asientos, renovaciones e idempotencia; ninguna prueba local acredita cobros Stripe reales ni integración fiscal.
- Expansión: las pruebas unitarias existentes incluyen SkillProof, Career GPS, BI, claves API con alcance, movilidad y rutas. Se conserva el estado piloto y los permisos existentes.
- Regresión móvil web emulada. La app SwiftUI requiere Mac, Xcode/XCTest, iPhone físico y distribución; no se certifica iOS nativo desde Windows.

La política `QA_E2E_POLICY.md` mantiene E2E informativo en CI. El workflow nuevo publica evidencia y advertencias; los checks obligatorios del workflow principal se conservan. La certificación local requiere todos sus checks aprobados. Un fallo, ausencia, omisión o resultado obsoleto bloquea esa certificación.

## Pendientes antes de habilitar capacidades nuevas

| Frente | Código existente | Aceptación pendiente |
| --- | --- | --- |
| Pagos USD | Checkout mensual, seats y renovaciones MXN/USD; referencia fija aprobada 19.60, Starter USD 12.70 y Pro USD 35.66 | Configurar Prices USD en Stripe y probar pagos/webhooks antes de activar el flag; ver `docs/usd-billing.md` |
| Fiscal | Lectura CFDI, borradores y revisión | El usuario aún no tiene proveedor PAC; pendientes timbrado, cancelación y aceptación contable |
| Suscripciones | Webhooks verificados, renovaciones y conciliación | Checkout, reintentos, cancelación y renovaciones contra proveedor en test |
| SkillProof / Career GPS | Modelos y rutas piloto | Validación de evidencias y aceptación de resultados del piloto |
| BI / API / movilidad | Consultas, alcance y políticas | Ejecución en staging con migraciones aplicadas y cuentas de dos empresas |
| iOS | Fuente SwiftUI/WKWebView | Compilación, pruebas nativas, firma, privacidad y distribución |

Cuando Isaac diga «despliega todo», revisar el SHA integrado, ejecutar la certificación y resolver los pendientes que correspondan a lo que se vaya a habilitar. No declarar esas capacidades operativas a partir de un build o de pruebas con fixtures. El informe local nunca autoriza ni ejecuta un despliegue por sí mismo.
