# Ejecución independiente de Nara

El registro contiene planes, no resultados de E2E ejecutadas. Los jobs de validación documental pueden pasar mientras readiness sigue BLOCKED.

## Sin servicios externos

```sh
node --experimental-strip-types tests/talent-core-contract.test.mjs
node scripts/talent-integration-12-audit.mjs
node scripts/talent-integration-12-audit.mjs --certify
```

El último comando sale con código 1 mientras falte cualquier certificación. No cambiar BLOCKED a PASS para hacer verde el workflow.

## Smoke de kill switch de API con Playwright

Después de integrar los módulos 06/09/10, instalar dependencias con npm ci.
Levantar Next **localmente**, con TALENT_ENABLED apagado, configuración de Supabase QA aislada
y ningún secreto productivo. El runner no inicia servidores ni modifica flags.
Confirmar que el proceso servidor usa ese mismo entorno: la variable del runner por sí sola no prueba el destino del servidor.

```sh
TALENT_QA_BASE_URL=http://127.0.0.1:3000 NEXT_PUBLIC_SUPABASE_URL=https://lfbviwinvgcydgcpfezp.supabase.co npx --no-install playwright test --config=playwright.talent-integration.config.mjs
```

Solo tres GET: exige status 404 y código TALENT_DISABLED. No acepta un 404 genérico de ruta inexistente.
No necesita Nara, sesiones ni Stripe. Configuración o módulos ausentes producen BLOCKED antes de ejecutar, nunca skip/PASS.
No es navegación de navegador ni E2E autenticado. La suite 240 casos aún requiere implementación de journeys
tras identificar los frentes faltantes y acordar permisos.

## Certificación futura

Para cada caso: registrar SHA exacto de aplicación y arnés, proyecto QA, identidad/tenant verificados,
precondiciones, comando, fecha, pasos/assertions UI/API/SQL, artefacto y limpieza de datos.
Nunca guardar tokens, storageState o PII en Git ni subirlos a artefactos.
Incluir dos tenants, cliente distinto dentro del tenant, candidato con rol dual, revocación en sesión abierta,
concurrencia de sesiones reales y evidencia negativa de cada permiso.
Stripe solo sandbox TEST con eventos firmados y reintentos; ningún job de este PR llama Stripe.
Accesibilidad: axe + teclado/foco y lector de pantalla manual; móvil a 320/390/768/1440 y revisión física cuando corresponda.
Para Nara: importar módulos y requiredScenarios del registro cuando exista contrato de ingestión del laboratorio;
no se afirma que este JSON ya esté registrado en su backend.
