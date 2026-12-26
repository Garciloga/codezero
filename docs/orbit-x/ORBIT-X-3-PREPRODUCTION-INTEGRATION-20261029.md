# Garciloga · Orbit X 3.0 — Integración técnica previa a producción

Fecha: 29/oct/2026.
Objetivo: reconciliar los frentes #299 (G aprobada en notificaciones Android 1.3.1) y #302 (experiencia Orbit X 3.0, Android 1.3.2), para presentar un boceto antes de cualquier salida a producción.

## Código reconciliado
- Merge commit de **dos padres**: primero el HEAD de #302 `691b34c7a527f64ebd9bb9d4ddb842995bf69cf7` y segundo el HEAD de #299 `40fbd03bd3f05c2d37c66a5fb1fe5ac4b27661ac`.
- La resolución conserva como árbol final el del PR #302 más este informe, ya que el contenido sustancial de #299 se portó antes: **mismo drawable G con blob SHA `435d32be6d35f3b12d5a64a480b5d8ed4aff911e`**, registro FCM, iconos de avisos, script Android y pruebas actualizadas.
- El historial original de build 1.3.1, su guía y su script quedan en el segundo padre y en #299, preservando trazabilidad. Para construir el código combinado **usar solo** `scripts/build-garciloga-android-1.3.2.ps1`; el script 1.3.1 no es compatible con versionCode=13.
- La APK 1.3.2 debug fue adjuntada y su funcionamiento confirmado por el propietario; no es una firma release ni reemplaza la versión 1.3.1 aprobada.
- El módulo de reconocimientos está detrás de `ORBIT_PEER_ENDORSEMENTS_ENABLED` (OFF por defecto). El SQL de PostgreSQL sigue en el código, **no aplicado**. Esto no certifica multiempresa ni autoriza ejecutar migraciones.
- El rediseño contempla las nueve áreas: cards, microinteracciones, progreso radial, tipografía, Action Hub, avisos Android, reconocimientos (gated), Focus y onboarding.

## Puertas que permanecen cerradas
1. El merge técnico de ramas NO es merge a `main`. El PR #302 debe seguir DRAFT para previsualización.
2. No ejecutar Vercel producción, Supabase remoto ni publicación móvil.
3. No aplicar la migración de reconocimientos hasta su validación de multiempresa; para probarla posteriormente necesitará revisión independiente.
4. El boceto generado es ilustrativo: no afirmar que sus usuarios, rachas, porcentajes o gráficas sean datos reales.
5. Validar posteriormente la preview de esta reconciliación (SHA exacto), la experiencia real por roles y la coherencia con el boceto antes de autorizar cualquier despliegue.

## Evidencias
- Tests Orbit X: 17/17 PASS en vista previa anterior a este merge; aplicar nuevo build al SHA del merge.
- Android 1.3.2: compilado e instalado satisfactoriamente según el propietario; pruebas particulares de notificaciones y bloqueo de pantalla pendientes.
- Historial técnico en `docs/orbit-x/ORBIT-X-3-QA-PR302-20261029.md`.

**Autorización pendiente**: publicación de producción tras la aprobación visual.
