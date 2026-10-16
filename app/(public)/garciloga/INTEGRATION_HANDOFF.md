# Frente 6 — Solicitud de integración con el shell global

Repositorio: `Garciloga/codezero`
Rama de origen: `workstream/public-experience`
Fecha: 2026-10-16
Estado: pendiente de coordinación; **no implementado fuera del Frente 6**.

## Hallazgo observado en `main`

El componente compartido `app/components/vivo-shell.tsx` considera públicas algunas rutas a través de las listas `publicPaths` y `publicHeaderPaths`. Ninguna contempla `/garciloga` ni sus rutas hijas.

Para una sesión autenticada, `/garciloga/**` puede caer en el layout de aplicación interna, con navegación lateral y controles ajenos a la experiencia pública. El portal ya implementa navegación propia bajo `app/(public)/garciloga/**`; modificar `VivoShell` desde este frente violaría el aislamiento acordado.

## Solicitud para el propietario del shell / Frente 1 o integración

Tratar exactamente `path === "/garciloga" || path.startsWith("/garciloga/")` como ruta pública. No usar `path.startsWith("/garciloga")` sin separador, porque podría clasificar indebidamente prefijos similares.

El booleano calculado debe aplicarse tanto a la decisión de no mostrar el shell interno como a la decisión de no añadir la barra flotante `vivo-toolbar` sobre el encabezado público. Mantener el comportamiento existente del resto de rutas y sus flujos de autenticación.

Este texto es una propuesta de contrato entre frentes, **no** una autorización para modificar archivos compartidos desde `workstream/public-experience`.

## Criterios de aceptación a verificar en QA

1. Visitante sin sesión: landing, módulos, preguntas, precios y demo renderizan dentro del encabezado y footer públicos, sin sidebar interna.
2. Usuario con sesión: esas mismas rutas siguen usando el layout público; no se añaden controles internos superpuestos.
3. Las rutas privadas siguen requiriendo su autenticación y permisos sin cambios.
4. Las vistas de demo siguen siendo ficticias y no consumen APIs de RR. HH., CRM o soporte.
5. Navegación de retorno hacia el producto autenticado intacta, con teclado y en móvil.
6. No ampliar accesos ni políticas de autorización por clasificar una ruta como pública.

## Validación / dependencias pendientes

Ejecutar tests de integración y navegador con sesiones autenticadas en un entorno QA separado; no usar producción para estas pruebas. La revisión y el merge del shell deben coordinarse con el frente propietario de ese archivo. No desplegar sin autorización.
