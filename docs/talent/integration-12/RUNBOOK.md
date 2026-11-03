# QA integrada independiente de Nara

La rama de revisión es `review/garciloga-talent-12`, basada en `integration/garciloga-talent` SHA `1486e48c7488d2c30d6e91c8365e1b3e5d4125bf`. Los once frentes están incorporados por merges Git; no se fusionó a main. Consultar REPORT.md y evidence.json para el corte ejecutado.

## Instalación y pruebas locales

```sh
npm ci --ignore-scripts
npm run typecheck
node scripts/talent-integration-12-checks.mjs
node scripts/talent-integration-12-schema.mjs
node scripts/talent-integration-12-audit.mjs
node scripts/talent-integration-12-audit.mjs --certify
```

`--certify` debe salir con código 1 y BLOCKED mientras falte cualquier caso de certificación. El runner guarda cada comando, SHA, exit code y log; sale con error si falla una suite. No modifica la matriz de certificación ni traslada PASS del autor de un PR.

El smoke SQL compone foundation, CRM existente y las extensiones 02/04/05/07/08/09/10/03 y contrato 1.2 en una PGlite desechable. Usa baseline mínimo de Auth/organizaciones/Storage/Academia, por lo que NO certifica Supabase hospedado. Su prueba negativa confirma que el rol sin grant explícito de cliente no obtiene candidatos tras componer 02.

## Navegador con fixtures

```sh
npx --no-install playwright install --with-deps chromium
node scripts/talent-integration-12-checks.mjs --browser
```

Alternativa con Chromium instalado:

```sh
CHROMIUM_PATH=/usr/bin/chromium node scripts/talent-integration-12-checks.mjs --browser
```

Ejecuta los arneses originales 02/04/05/06/07/09 y el recorrido combinado 12 (portal → oferta → finanzas). Las identidades/transporte/baseline usan fixtures con los límites documentados en cada módulo. No son E2E alojadas. Los arneses originales escriben capturas en sus directorios; conservar evidencia integrada en `reports/talent-integration-12/` sin sobrescribir la evidencia histórica de sus autores al preparar el commit final.

## Rutas Next con global apagado

Generar primero los catálogos existentes de localización y un build completo aislado. No usar claves o variables de producción.

```sh
node scripts/localization-sections.mjs
NODE_OPTIONS="${NODE_OPTIONS:+$NODE_OPTIONS }--max-old-space-size=4096" GARCILOGA_BUILD_CPUS=2 TALENT_ENABLED=0 NEXT_PUBLIC_SUPABASE_URL=https://lfbviwinvgcydgcpfezp.supabase.co NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=qa-only-placeholder node node_modules/next/dist/bin/next build --webpack
npm run test:talent:integration:e2e
```

El arnés inicia un servidor Next local sobre ese build con global apagado, sin claves Stripe o Supabase privilegiadas. Nueve checks ejercitan handlers reales y exigen el código TALENT_DISABLED; un 404 genérico no pasa. El endpoint de finanzas conserva 403 como estado de disabled y los restantes 404. No es navegador autenticado ni certificación funcional. Si el build no termina correctamente, este smoke queda BLOCKED: no falsificar BUILD_ID ni manifests.

## Baseline QA y cierre de contratos

No ejecutar `supabase db push` a ciegas. La inspección READ ONLY confirmó CRM pero ausencia de foundation en garciloga-qa. Preparar un branch desechable del baseline real, revisar historia, ensayar las propuestas SQL en orden y evaluar las políticas en conjunto antes de adoptar migraciones versionadas. No instalar todavía extensiones como migraciones productivas. Usar `schema.json` únicamente como evidencia local.

Los puentes están implementados en el contrato 1.2 y probados localmente. Ensayar TODOS los esquemas del manifest `scripts/talent-integration-12/schema-order.json` antes de adoptar la extensión; no aplicar únicamente el último archivo sobre una base sin foundation. Las extensiones son propuestas de adopción, no una autorización para producción.

Gates explícitos: `TALENT_INTEGRATION_ENABLED=1`, `TALENT_INTEGRATION_SCHEMA_APPROVED=1.2.0`, global, flags por organización y gates de módulo. No escribir estos valores en entornos remotos hasta validar el baseline. `VERCEL_ENV=production` bloquea integración.

Con Docker local disponible, ejecutar las pruebas reales de dos sesiones (contenedor PostgreSQL 17 fijado por digest, sin red y destruido al finalizar):

```sh
node --experimental-strip-types scripts/talent-integration-12/concurrency-check.mjs
```

Comprueba CAS obsoleto, outbox consumido una sola vez y orden de consentimiento tras bloqueo. No necesita base remota ni credenciales.

## Laboratorio y certificación

El registro incluye 11 frentes, 30 capacidades, flags y requiredScenarios. La matriz contiene 8 roles × 30 escenarios con reglas y pasos específicos. Es un formato de preparación; no se afirma registro en un backend Nara cuyo contrato de ingestión no está disponible.

Para cada caso registrar SHA exacto de aplicación/arnés, proyecto QA, identidad/tenant verificados, precondiciones, comando, fecha, assertions UI/API/SQL, artefacto y limpieza. Nunca guardar tokens, storageState, PII o secretos en Git/artefactos. Probar dos tenants, dos clientes dentro del mismo tenant, candidato con rol dual, revocación con página abierta y concurrencia real. Stripe solo TEST con claves exclusivas y firmas reales; los tests actuales usan dobles del SDK y no contactan Stripe.

Axe/teclado/lector de pantalla, móvil real, recuperación sobre baseline alojado y Auth/PostgREST/Storage reales siguen siendo requisitos de certificación aunque las suites de fixtures pasen. Revisar legal/STPS/privacidad/condiciones/IVA/CFDI y mantener planes actuales y precios Talent como propuestas.

## Reversión

No hay cambios remotos de esquema, flags, Stripe ni despliegues que revertir. Abandonar esta rama deja main y la rama base intactas. Si posteriormente se incorpora a integración, revertir el commit de composición y los merges con su primer padre en orden inverso, conservando la evidencia; no revertir otros frentes por números de PR sin comprobar el grafo. En QA desechable restaurar un checkpoint verificado; no ejecutar downs sobre datos reales ni borrar condiciones aceptadas. Una futura liberación necesita su propio plan de rollback y aprobación.
