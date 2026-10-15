# Garciloga · handoff

## Sprint 2026-10-15 · integridad del reporte del manager
- Rama: `gpt-work/manager-report-integrity-20261015`.
- Base remota verificada: `c3c1f8fb7f55daf794e589efd75ec00feeb9ae98` (main).
- Fuentes: Garciloga HQ; Roadmap «Plan de desarrollo entre manager y colaborador» y «Prueba de avance».
- Main no tenía HANDOFF.md. Copia local reconstruida y cotejada por hash de todos los blobs del árbol remoto; el commit inicial local solo sirve de baseline de diff.
- Pendientes del sprint: comparación mensual con personas emparejadas; revisiones/vencimientos deterministas; pantalla y exportaciones consistentes con pruebas móviles.

## Decisión tomada
- Corregir el reporte existente antes de añadir otro resumen de impacto: ya se usa para decisiones de formación y contiene cálculos engañosos.
- Comparar solo a las mismas personas con evidencia humana suficiente en ambos cortes; no atribuir crecimiento a cambios de composición del equipo.
- Una revisión humana prevalece sobre un registro legado; empates contradictorios fallan de forma conservadora. Evidencia propia/automática no demuestra una actividad revisada.
- Mantener roles y RLS existentes; no cambiar bases remotas, flags, precios ni producción. No tocar ramas `claude/*`.
- Instrucción actual del propietario autoriza GitHub/PR en este sprint y sustituye la pausa histórica de Notion. Desactivar despliegue automático de esta rama en vercel.json.

## Estado
Cálculos implementados y probados; pantalla, CSV y PDF integrados. PR [#94](https://github.com/Garciloga/codezero/pull/94), Draft. Commit de implementación: `703adf459137f9c8b7d348b6f23e1bbf5c813e6e`.
- PASS: 407/407 Node (13 nuevas); las nuevas detectan 9 fallos contra main original.
- PASS: lint del repositorio (TypeScript), Next.js 16.3.8 production build y recorrido HTTP sobre Next real con Auth/REST sintéticos (pantalla, CSV, PDF, roles, dependencia caída).
- Pendiente: validación visual/móvil 320/360/390/412/768/1280. Script completo entregado con opción --browser; su ejecución falla explícitamente porque falta Chromium y la descarga devuelve HTTP 403.
- CI remoto de `45fbb20`: FAILURE, runs CI 38805270247 y Security 38805270214; todos los jobs terminaron en 2–3 segundos con steps=[] (ningún paso ejecutado). Causa no demostrada; no atribuir a código ni confirmar cuota. No se hicieron reintentos ciegos. Auth/RLS cloud real pendiente.
- Vercel – codezero-practice-engine informó success; es otro proyecto y no acredita el sitio principal ni producción. No reutilizar certificaciones de otros PR.
- Cierre documental posterior con [skip ci], sin cambios de fuente respecto al commit probado: no certifica remotamente la nueva SHA documental.
- El sprint NO cumple todavía la definición de terminado del propietario por la puerta móvil pendiente. PR debe permanecer Draft, fuera de Zona #76.
- Dependencias locales recuperadas de paquetes existentes; npm ls confirma versiones declaradas. No se hizo npm ci limpio. Build inicial falló por enlace externo a node_modules y falta de Inter; resueltos copiando dependencias completas y @fontsource/inter 5.2.8 sin tocar package.json/lock.
- Evidencia durable y hashes: docs/operations/evidence/manager-report-20261015/.

## Siguientes 3 pendientes
1. Conciliación Next–SQL G4/G5 y Auth/RLS real de dos organizaciones en QA.
2. Completar correo de registro/recuperación e invitaciones con recepción verificable.
3. Finanzas/CFDI y conciliación Stripe Test con los criterios comerciales aprobados.

## Lanzamiento
Último estado documental: 0/17 E2E comerciales certificados. El porcentaje de lanzamiento integral no tiene denominador completo verificado; no estimarlo a partir del número de PR o tests unitarios.
