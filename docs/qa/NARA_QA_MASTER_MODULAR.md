# Nara QA Master — Fase 1: certificación por módulo

**Estado:** implementación del orquestador modular, **NO** certificado global y **NO** cuentas maestras activas. La configuración y las sesiones QA reales siguen siendo necesarias. Esto NO cambia producción, ni crea usuarios, ni envía correos, ni modifica registros.

## Decisión de diseño
Un orquestador controla sesiones independientes con permisos reales; **no existe un usuario con bypass universal**. El modo de ejecución inicial es **solo lectura**. Cada módulo recibe una ficha con contratos de código, visitas autenticadas con Chromium, evidencia requerida y dependencias externas.

El catálogo contiene 20 módulos: acceso, navegación, soporte, organizaciones, academia, Prisma, GrowthPlan, Conversation Lab, MentorMatch, onboarding, One-on-One, Learning ROI, ProjectProof, campañas, movilidad, finanzas, pagos, notificaciones, idiomas y Android.

## Cómo iniciar
```sh
npm ci
npm run qa:master -- --list
npm run qa:master -- --module=soporte
npm run qa:master -- --module=prisma
npm run qa:master -- --all
```

Un entorno sin sesiones QA no puede certificar: el resultado será **BLOCKED**, aunque sus pruebas unitarias pasen. `reports/qa-master/modular-evidence.json` es privado, ignorado por git, e incluye SHA de código, checks y motivos de bloqueo, sin cookies, contraseñas, contenido de páginas ni información personal.

Los comandos de módulos ejecutan pruebas de contrato existentes en un subproceso **sin secretos ni URL de producción**. La evidencia de navegación solo requiere GET/HEAD; la política de red bloquea orígenes y mutaciones no permitidas. No captura pantallas privadas automáticamente.

## Configuración de QA navegador real (solo en runner privado)

1. Verificar en Vercel un **Preview exacto para el SHA evaluado**, configurado explícitamente con Supabase QA `lfbviwinvgcydgcpfezp`, **no** el proyecto productivo `kwfzhpapvpdatdfwhouf`. Confirmar en Vercel el ID del deployment, SHA, environment target y el ref del proyecto Supabase usado por ese Preview. **No basta** pasar una variable de entorno con el nombre QA: la inspección real del Preview es obligatoria.
2. Preparar en QA sesiones auténticas y separadas: `learner`, `manager`, `owner` y `outsider`, todos con datos ficticios. Cada `storageState` de Playwright debe permanecer en archivo `.json` bajo ruta absoluta **fuera del repositorio**, con acceso restringido. No subir estados a GitHub, Notion o este chat.
3. Solo después de verificar el paso 1, configurar en el proceso privado del ejecutor:

```sh
GARCILOGA_QA_BASE_URL=https://<preview-validado>.vercel.app
GARCILOGA_QA_APPROVED_HOST=<preview-validado>.vercel.app
GARCILOGA_QA_PROJECT_REF=lfbviwinvgcydgcpfezp
GARCILOGA_QA_DEPLOYMENT_SHA=<sha-completo-de-git>
GARCILOGA_QA_DEPLOYMENT_ID=dpl_<deployment-validado>
GARCILOGA_QA_ENV_CONFIRMED=1
GARCILOGA_QA_STATE_LEARNER=/ruta/privada/learner.json
GARCILOGA_QA_STATE_MANAGER=/ruta/privada/manager.json
GARCILOGA_QA_STATE_OWNER=/ruta/privada/owner.json
GARCILOGA_QA_STATE_OUTSIDER=/ruta/privada/outsider.json
GARCILOGA_QA_ORG_A=<uuid-de-empresa-a-qa>
```

La variable `GARCILOGA_QA_ENV_CONFIRMED` es una **atestación del operador**, no una verificación criptográfica independiente. Los reportes la distinguen correctamente. Instalar Chromium: `npx playwright install chromium`. No iniciar sesión con cuentas de clientes ni usar aplicaciones Stripe Live.

## Lo que mide hoy la Fase 1

- **UNIT / CONTRACT:** prueba código y reglas locales por módulo.
- **BROWSER / READ-ONLY:** abre páginas autenticadas en el Preview QA; comprueba acceso correcto o denegación y, en soporte, que la bandeja existe. Requiere todas las identidades y el origen validado.
- **BLOCKED — CERTIFICACIÓN:** sin pruebas reales de crear/editar/releer/eliminar datos, aislamiento RLS confirmado, fuente de deployment verificada y aceptación por módulo, **no se declara certificado**. Una pantalla 200, simulación o Vercel READY no reemplaza esos recorridos.
- **EXTERNAL:** Stripe Test con webhook firmado, correo sink, Android físico, etc., según el módulo. Mantenerlas como aceptaciones independientes.

El reporte distingue **PASS (check ejecutado), FAIL (check ejecutado pero erróneo) y BLOCKED (faltan condiciones/evidencia)**. Aunque todas las visitas estén en PASS, el módulo permanecerá BLOCKED para certificación hasta completar la prueba transaccional real con rollback/teardown. Un error real en el producto puede dar FAIL al check, pero un entorno sin sesiones da BLOCKED.

## Siguiente implementación antes de conceder certificaciones
- Provisionador autorizado y limitado al proyecto Supabase QA para crear/rotar las cuatro cuentas y dos empresas ficticias, sin permisos en producción.
- Suites Playwright de flujos **con escritura** por módulo: ejecutar bajo permisos del usuario, verificar efectos y limpiar por IDs exclusivos de la corrida (incluido rollback o teardown con evidencia).
- Comprobaciones reales de RLS entre organización A, B y outsider sobre lectura/escritura.
- Stripe Test, correo sink, dispositivos reales y certificación externa de flujos no simulables.
- Control de acceso a reportes y consola interna, sin exponer identidades ni tokens.

**Política:** E2E no es requisito de cada despliegue por instrucción del propietario. Solo es obligatorio para declarar que un módulo **está certificado**, y las evidencias deben corresponder al mismo commit y entorno.
