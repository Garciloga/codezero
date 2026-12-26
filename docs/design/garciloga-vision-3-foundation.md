# Garciloga Vision 3.0 — Fase 1 / Foundation

Fecha: 2026-11-05. Rama: feat/garciloga-vision3-foundation-20261105

## Alcance implementado
- Consolidación sin agregar un nuevo import CSS global: se evoluciona Visual 2.2 en sus tres hojas existentes.
- Paneles privados: tokens de Apariencia, marco óptico visible pese al antiguo border:0, tipografía instalada, tablas, encabezados, botones, widgets, foco.
- Web pública: tarjetas neutrales, títulos y llamadas a la acción sin modificar logo, hero o estados comerciales.
- Móvil/Android: lectura, scroll interno de tablas, formularios de 48px y 16px, sin modificar navegación Clásico/Pocket.
- Tests de contrato añadidos a prebuild y test:visual.

## Límites y seguridad
- Sin nuevas dependencias, fuentes externas o cambios de lógica de negocio.
- Sin alterar cálculos, autenticación, Stripe, Supabase, roles ni aislamiento multiempresa.
- Sin recolorear visualizaciones semánticas, mapas de calor, módulos especializados o assets de marca.
- E2E no bloquea por sí sola; no declarar certificación visual sin navegar con roles reales.

## QA previsto
- node --test tests/garciloga-vision-3-foundation.test.mjs
- npm run test:visual
- npm run typecheck; npm run build, Vercel Preview
- Inspección manual: 1280/1440/1920px PC; Android 360/390/430px; oscuro, claro, personalizado; zoom 100/125%; Inicio, Suite 360, Harkat, Talent, BI, Finanzas, PRISMA, Administración y Time Tracking.

## Siguientes fases
1. Auditoría de CSS histórico y reducción incremental de redundancias.
2. Pantallas maestras Inicio personal, Empresa y Administración.
3. Evolución especializada de gráficos, mapa de decisiones de PRISMA, organigrama y presencia Nara.
4. Capturas comparativas con Playwright / QA Android, verificación de contraste y publicación escalonada.
