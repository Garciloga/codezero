# Garciloga — Frente 6 · Portal web y experiencia visual

Fecha: 2026-10-16
Rama exclusiva: `workstream/public-experience`
Repositorio: `Garciloga/codezero`
Último commit de código/pruebas antes de este checkpoint: `d942dc47bae4b63cb4129d0371816272676e6596`.
`main` observado: `c3c1f8fb7f55daf794e589efd75ec00feeb9ae98`.

## Resumen de alcance existente

Se conservan la landing `/garciloga`, catálogo `/garciloga/modulos`, cuatro fichas `/garciloga/modulos/[id]`, demo `/garciloga/demo`, recorrido ilustrativo `/garciloga/recorrido`, planes `/garciloga/planes` y contacto `/garciloga/contacto`. Todas estas páginas son propias del dominio público. La demo y el recorrido no envían ni almacenan datos. La comparativa de planes lee los precios comerciales ya aprobados; los módulos conceptuales nunca se presentan como vendibles.

El SEO de estas páginas continúa en modo `noindex` por defecto hasta publicación expresamente autorizada. No se desarrollan checkout ni autenticación.

## Ciclo actual, cambios guardados

1. `c49e7538d277e8015bfd5631220e72c843e44423`: menú móvil nativo tipo details, cierre con Escape, resaltado de página activa; anuncios accesibles de cambio de escenario/etapa; corrección de índice no finito; nueva página `/garciloga/preguntas`, con FAQ transparente y enlaces a información pública.
2. `abbb8150ddb795db048488ffc4ccb0bd288ee6ff`: pruebas estructurales de menú móvil, FAQ y live regions; nuevas pruebas ejecutables opcionales de parsing TSX e importaciones relativas con TypeScript.
3. `af61d81ae5f7b8696036633c7244719a2e1b2bf7`: corrección de dos referencias CSS no declaradas; prueba de consistencia de todas las referencias a CSS Module en código del frente.
4. `c62df5606c3662f7c709331c554ed4a33f549a4c`: preparación de QA visual optativo en `qa/browser-smoke.mjs` y manual `QA_BROWSER.md` con 3 navegadores, 5 anchos y 7 rutas, sin despliegues ni escritura de datos.
5. `62e36297729e168ca4ab404da2351dcc81669981`: acceso remoto a QA solo con permiso explícito y HTTPS; contraste mejorado de notas del recorrido.
6. `d942dc47bae4b63cb4129d0371816272676e6596`: prueba adicional de contraste para la nota del recorrido.

## Evidencia verificada en esta sesión

- GitHub: 20 commits por delante de `main`, 0 por detrás; 23 archivos en el diff, todos de `app/(public)/garciloga/**` y `tests/public-experience.test.mjs`. No hay merge ni despliegue.
- 17 casos estructurales sin fallos, evaluados en dos grupos sobre texto exacto leído de GitHub mediante un evaluador aislado. Esto **no** es una ejecución de `node --test`. Los otros 3 casos de pruebas asíncronas de TypeScript/importaciones/CSS requieren el checkout completo y no se ejecutaron.
- Contraste WCAG AA matemático para cinco combinaciones verificadas: razones 5.57, 5.58, 5.65, 4.67 y 5.40 (todas al menos 4.5:1). No equivale a auditoría WCAG integral.
- Revisión de referencias a estilos: 160 usos entre 10 componentes principales y otras 75 referencias en componentes complementarios consultados; sin clases faltantes en los grupos observados. Las pruebas definitivas en checkout quedan pendientes.
- Sintaxis básica del script QA validada mediante parser JS aislado tras separar imports; script de navegador **no ejecutado**.
- Sin ejecuciones ni estados CI en GitHub Actions para la rama en esta comprobación.
- Acceso de terminal al repositorio privado continúa bloqueado por DNS; no hay worktree independiente ni Next.js instalado en esta sesión.

## Pendientes obligatorios antes de declarar 100%

1. En worktree real independiente: ejecutar `node --test tests/public-experience.test.mjs`, `npm run typecheck`, `npm run build`; corregir errores observados.
2. Ejecutar `qa/browser-smoke.mjs` en local o preview explícitamente autorizada para Chromium, Firefox y WebKit, 320/375/768/1024/1440, y revisar capturas.
3. Auditoría accesible real con teclado, zoom 200%/400%, NVDA/VoiceOver y axe. Registrar hallazgos y correcciones.
4. Medir Lighthouse y Core Web Vitals (LCP, INP, CLS), sin estimaciones no verificadas.
5. Coordinar con el propietario de `app/components/vivo-shell.tsx` para dar tratamiento público a `/garciloga` en sesiones autenticadas. No editar shell desde este frente.
6. Revisar afirmaciones comerciales y disponibilidad con los propietarios de los módulos antes de liberar una experiencia pública; conservar diferencia entre demostración y producto activo.
7. Sólo preparar/desplegar una vista previa en Vercel con autorización explícita del usuario. No merge, no despliegue de producción.

## Continuidad

Al recibir «Continúa», volver a leer este checkpoint, los archivos reales y los HEAD de `main` y `workstream/public-experience`. Respetar la propiedad exclusiva de `app/(public)/garciloga/**` y `tests/public-experience.test.mjs`. Priorizar tareas concretas desbloqueadas sin repetir trabajo y sin alterar CSS, configuración ni lógica compartida.

**Estado: avances incrementales conservados; verificación de ejecución y revisión visual pendientes. No terminado.**
