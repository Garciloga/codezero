# QA · Ocultar «Tus primeros pasos» (2026-11-03)
Harness: componente real `OrbitWelcomeWizard` + `OnboardingNavigation` en página temporal (eliminada), Chromium/Playwright, escritorio 1440×900 y Pixel 7. Script: `welcome-card-qa.cjs`.
Resultado: 22/22 PASS (11 por viewport): botón ≥44px, sin scroll horizontal, ocultar, aviso + deshacer, persistencia tras recarga, progreso (`garciloga:welcome:v3:<id>`) intacto, acceso desde menú, guía abre con la tarjeta oculta, ocultación automática con onboarding completado, aislamiento por usuario.
NOT RUN: E2E autenticado contra /inicio con Supabase real (sin credenciales en el entorno).
