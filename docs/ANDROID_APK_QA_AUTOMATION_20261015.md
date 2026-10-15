# Garciloga · Automatización de APK Android · 15 de octubre de 2026

## Objetivo y aislamiento

Compilar automáticamente un APK **debug exclusivo de QA** para la última línea aislada Android 1.0.4, desde un teléfono móvil y sin máquina Windows ni Android Studio. No hay firma comercial, actualización de Vercel, cambio de Supabase, fusión a `main`, despliegue web, distribución ni publicación en Google Play.

- Repositorio: `Garciloga/codezero`.
- Base revisada: `draft/android-responsive-accessibility-20261015` (17 commits posteriores a `main`; contiene 1.0.4 y correcciones responsive).
- Rama de implementación: `draft/apk-automation-20261015`.
- Pull request protegido por revisión (borrador, NO fusionar): [PR #93](https://github.com/Garciloga/codezero/pull/93), dirigido a la rama Android base.
- Archivo modificado: `.github/workflows/android-apk.yml`.
- Commit confirmado: `af231eea5eeda95c3d834eca170c288cd7c40931`.
- La rama **no tiene protección de rama de GitHub configurada**; su aislamiento real consiste en PR en borrador, destino no productivo y ausencia de merges. No confundirlo con una regla de branch protection.

## Qué automatiza el workflow

1. Disparador `push` en la rama de QA cuando cambian `mobile/android/**` o el workflow; ejecución manual por `workflow_dispatch`. Los triggers existentes para las dos ramas de release histórico permanecen intactos.
2. Gate de presencia de Kotlin/Gradle/manifest y dos suites estáticas Node (`tests/android-mobile-ui.test.mjs` y `tests/android-responsive-ux-20261015.test.mjs`).
3. Si el gate pasa, runner Ubuntu con JDK 17, Android SDK 36 y Gradle 8.13; compila y ejecuta `:app:lintDebug :app:assembleDebug`.
4. Valida que el archivo exista y que `aapt` detecte `com.garciloga.android` y una activity lanzable.
5. Genera `apk-sha256.txt` y `apk-badging.txt`; publica archivo comprimido de artifacts para QA durante 14 días. En fallo del build, intenta preservar el reporte de lint.

## Ejecución real (no aprobar aún)

El commit disparó automáticamente [GitHub Actions #38718052489](https://github.com/Garciloga/codezero/actions/runs/38718052489). Resultado **FAILURE**, el job de source-check terminó sin pasos ni logs disponibles (`steps: null`) y el build Android quedó **SKIPPED**. Esta salida no prueba un defecto Kotlin ni un éxito de compilación. Revisión de causas de runners/billing/settings pendiente.

- El 14 de octubre, [run #38654595328](https://github.com/Garciloga/codezero/actions/runs/38654595328) del workflow Android 1.0.4 también falló con jobs sin pasos; acceso a logs da 404.
- Lectura directa independiente del código fuente: 10/10 aserciones de texto **satisfactorias**; no equivale a ejecutar las 10 pruebas Node ni a certificar Gradle o APK.
- El estado público de GitHub no registraba un incidente global Actions el 15/oct al consultar. Eso **no confirma** el estado de facturación de la cuenta; la causa precisa debe leerse en la interfaz de run / Settings > Billing and licensing.

## Pasos para desbloquear desde Galaxy S25 Ultra

1. Abrir la [ejecución fallida](https://github.com/Garciloga/codezero/actions/runs/38718052489) desde Chrome con sesión iniciada. Entrar al job fallido y ver el **banner/annotation** que GitHub muestra sobre por qué no inicia. Guardar el texto exacto; no inferir facturación sin él.
2. Si menciona pago, cuota o presupuesto, abrir GitHub **Settings > Billing and licensing** y revisar uso de Actions, límites, presupuesto y método de pago. Antes de autorizar cargos, revisar cualquier gasto; no subir límites a ciegas.
3. Si no existe problema de cuenta, revisar **Repository > Settings > Actions > General**: permisos de Actions y uso de runners hospedados.
4. Tras resolver el bloqueo, **Re-run failed jobs** en la ejecución del workflow; verificar jobs, pruebas, lint, Gradle y artefacto.
5. Desde el teléfono, abrir la ejecución exitosa, bajar **Artifacts > Garciloga-Android-QA-debug-...** (ZIP), extraer `app-debug.apk`, y probarlo con cuentas ficticias. Comprobar versión, login, navegación, selector de foto, competencias, barras de navegación, modo claro/oscuro y cierre de sesión.
6. Revisar conflictos de firma entre instalaciones previas; si requiere desinstalar, confirmar antes la posible pérdida de datos locales.

**Estado actual:** automatización escrita y disparador confirmado; **APK 1.0.4 nuevo: no compilado ni entregado**. No añadir enlace público de APK a la web hasta contar con artefacto real verificado, seguridad y reglas de distribución aprobadas.
