# Frente 6 — QA visual reproducible

Preparación de pruebas de solo lectura. No realiza merges, despliegues, autenticación ni cobros.

## Ejecución exclusiva en un worktree independiente

1. Obtener un checkout verificado de workstream/public-experience.
2. Ejecutar node --test tests/public-experience.test.mjs, npm run typecheck y npm run build.
3. Iniciar la aplicación local en un puerto de pruebas (ejemplo: 3000).
4. Instalar Playwright temporalmente sin alterar el manifiesto: npm i --no-save --no-package-lock playwright
5. Instalar navegadores de pruebas: npx playwright install chromium firefox webkit
6. Ejecutar: GARCILOGA_PREVIEW_BASE_URL=http://localhost:3000 node 'app/(public)/garciloga/qa/browser-smoke.mjs'

## Cobertura automatizada preparada, todavía NO ejecutada

- Chromium, Firefox, WebKit; resoluciones 320, 375, 768, 1024, 1440.
- Siete rutas públicas, códigos HTTP, H1, overflow horizontal.
- Capturas a 375 y 1440 píxeles y reporte JSON fuera del repositorio.
- Selector de etapa, cambio de perspectiva, pestañas, filtros y FAQ.
- Preferencia de movimiento reducido.

## Comprobaciones manuales pendientes

- Zoom 200% y 400%; navegación solo por teclado; cierre del menú móvil con Escape.
- VoiceOver/NVDA: anuncios y lectura de contenido dinámico.
- axe, Lighthouse, LCP, INP y CLS con resultados reales.
- Comprobar compatibilidad de estilos con el layout compartido cuando el usuario está autenticado.

El script es optativo; no se incorpora al pipeline ordinario y requiere una URL local o una vista previa autorizada.
**Protección de destino:** sólo localhost está permitido por defecto. Una vista previa externa HTTPS necesita GARCILOGA_ALLOW_EXTERNAL_QA=1 además de su URL expresamente autorizada. Nunca usar producción como destino de estas pruebas.

- Se incluye un estilo específico para contraste forzado de Windows; validar con la opción del sistema activada, además de los cinco tamaños y el uso con teclado.

- El script cubre 11 rutas (incluidas 4 fichas por módulo), valida exactamente un H1 por ruta y comprueba noindex de la vista previa salvo si GARCILOGA_EXPECT_INDEXABLE=1 se establece tras autorización de publicación.
- También ejercita deep links ?etapa=solucion y ?area=soporte, navegación de pestañas por teclado con End y cierre del menú móvil mediante Escape.
