# Garciloga Vision 3.0 — Fase 2 / Pantallas maestras

Rama: feat/garciloga-vision3-master-screens-20261105 (apilada sobre PR #597)

## Entrega
- Inicio personal: portada con jerarquía tipográfica y profundidad visual tema-adaptable, estadísticas con indicador fino, accesos rápidos más legibles, tarjetas de acción con superficies editoriales.
- Inicio empresarial y equipos: portada, resumen de alcance autorizado y tarjetas con apariencia común; el reporte detallado sigue dentro de la sección expandible existente, y sus ajustes de visibilidad no se eliminan.
- Inicio operador: vista de plataforma con el mismo tratamiento, sin mezclar datos de organizaciones.
- Administración: centro de mando de tres accesos contextualizados con conteos existentes y sus enlaces reales a Cuentas/Soporte/Revisión; encabezado editorial, navegación mejor segmentada, KPI legibles; soporte en modo sandbox enruta a su mesa, sin inventar un ancla oculta.
- Estilos contenidos en CSS Modules de las rutas, sin nuevas dependencias ni CSS global.

## Invariantes
- Los logos, colores/acentos personales, claro/oscuro y los cálculos de métricas permanecen intactos.
- No se modifica requireAdmin, accountNavigation, RLS, permisos por empresa, Supabase, Stripe, flujos de pagos, roles o filtros de privacidad ARCO.
- Respeto de mobile Classic/Pocket, Android WebView, scroll de tablas, reduced motion y forced colors.
- E2E no bloquea per se; aún se necesita revisión visual de sesiones reales, datos inaccesibles, 360/390/430px, 1280/1440/1920px y zoom.

## Validación
- node --test tests/garciloga-vision-3-master-screens.test.mjs
- npm run test:visual; npm run build (Vercel Preview)
- Pantallas: /inicio?vista=alumno, /inicio?vista=empresa, /inicio?vista=admin, /admin.
- La vista empresa está autorizada para owner/admin organizacional; /admin solo operador permitido. No confundir build READY con QA autenticada.
