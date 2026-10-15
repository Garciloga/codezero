# Integridad del reporte mensual del manager

El reporte anterior podía indicar un deterioro cuando entraban personas nuevas, ocultar vencimientos con evidencia fallida y permitir que una marca legada de completado sustituyera una revisión humana negativa.

El cambio compara por competencia únicamente a personas con tres evidencias independientes revisadas en ambos cortes. Publica por separado el número con evidencia actual y el número comparable; el promedio actual sigue describiendo a todas las personas con evidencia suficiente. Las prácticas propias o automáticas siguen disponibles en la ficha individual, pero no acreditan el resumen mensual revisado. Las fortalezas requieren nivel >=3; las brechas requieren evidencia suficiente y una expectativa del perfil, nunca solo datos ausentes.

La resolución de actividades es independiente del orden de entrada. La última revisión humana tiene prioridad sobre snapshots legados, incluso posteriores; un empate entre aprobado y fallido se resuelve como pendiente. Un posterior aprobado humano permite volver a cerrar. Las actividades solo legadas conservan la compatibilidad histórica. Se unifican claves numéricas por catálogo y se deduplican asignaciones vencidas. Una revisión débil o con error crítico deja la actividad pendiente.

Pantalla y PDF presentan la misma metodología y cobertura. CSV mantiene su formato por persona y neutralización de fórmulas. La tabla tiene nombre accesible, encabezados, región desplazable por teclado y contención horizontal; los filtros y descargas se adaptan a pantallas pequeñas con objetivos táctiles de 44px. Traducciones nuevas EN/PT/FR incluidas. No se alteran roles, RLS, Auth, precios, migraciones ni datos remotos.

## Validación reproducible

```sh
npm run lint
npm test
npm run build
node scripts/monthly-report-integration-check.mjs
node scripts/monthly-report-integration-check.mjs --browser
```

El ejecutor HTTP usa el build de producción de Next, puertos locales 3277/5477 y Auth/REST sintéticos; prueba pantalla/CSV/PDF, permisos por rol, anonimato, tercero sin membresía, formato inválido y fallo cerrado de dependencia. No prueba RLS de Postgres ni GoTrue real. El modo --browser añade Playwright y comprueba 320/360/390/412/768/1280px, desbordamiento de página, enlaces táctiles y acceso por teclado a la tabla. Si falta el navegador, falla: no omite el control ni devuelve PASS.

Resultados conservados en ../evidence/manager-report-20261015/summary.json: 407/407 Node, 13 regresiones nuevas (9 fallan contra main original), lint/TypeScript y build PASS, HTTP PASS. Browser BLOQUEADO: ejecutable ausente y CDN HTTP 403. npm ci limpio y CI remoto del SHA final pendientes. Las dependencias locales declaran las versiones correctas; esto no sustituye una instalación limpia.

## Entrega y reversión

La rama gpt-work/manager-report-integrity-20261015 tiene deploymentEnabled=false en vercel.json. Entregar en PR Draft contra main, sin merge, deploy o incorporación a Zona #76. Mantener el sprint incompleto hasta la validación móvil exigida. La instrucción actual del propietario autoriza este PR y sustituye la pausa histórica de GitHub para este trabajo. Reversión: revertir el commit del PR; no hay migración o datos que revertir.

No representa el resumen de impacto completo del Roadmap: quedan fuera el indicador de negocio, checkpoint de fin de ruta y página personal. No marca completa esa iniciativa ni cambia el 0/17 comercial documentado.
