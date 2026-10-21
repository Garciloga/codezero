# DAT-02 · Sesiones · 21 octubre 2026

El proxy renueva la sesión antes de renderizar y devuelve las cookies al navegador. Los Server Components reciben las mismas cookies renovadas. Cada solicitud crea su cliente; no hay estado de identidad compartido. Se conservan redirects canónicos y las restricciones de soporte. Las respuestas con sesión usan private/no-store. Un fallo de cierre global devuelve 503 en lugar de aparentar éxito.

## Evidencia

- PR #166; base main #165, SHA 6b5b29cd9803e80f38dfe8bc3aaeafb860215146.
- 9/9 pruebas focales Node PASS: anónimo, renovación bidireccional, opciones de cookie, chunks/eliminaciones, concurrencia A/B, token inválido, excepción transitoria, salida global/origen/error y sesión/perfil activo.
- TypeScript sin errores. Preview Vercel dpl_DG2DRr1TqLCa5RKqw32mT7PSrWe2 READY en 9db62db2ec1524bbd6933769b9e53036cf8bc5ff. HTTP GET /login 200 mediante acceso autenticado de Vercel. Los commits posteriores de pruebas y documentación no cambian el código de aplicación validado.
- 19/19 comprobaciones HTTP/SDK con Supabase Auth real garciloga-qa: login, perfil propio, marcadores ajenos ocultos, lectura 75/35 persistida, UPDATE cliente denegado, helper SSR real, refresh e identidad conservada por dos cuentas; clientes concurrentes aislados; signout global impide renovar con refresh_token anterior.
- Fixtures exclusivas con UUID da702000-0000-4000-8000-000000000001/2 y correo example.invalid; no se enviaron correos. Borradas al terminar. SQL confirmó users=0 y checkpoints=0; no se usó producción para estos datos.
- Regresión general de main #165 + seis pruebas nuevas: 679 PASS / 3 FAIL de 682. Fallos previos, en fuentes no modificadas por esta entrega: brand-polish y tactile-system esperan las últimas hojas CSS antiguas; localization-quality detecta 696 textos sin traducciones de páginas públicas/release-notes. No atribuir CI integral PASS. La séptima prueba nueva pasó en el lote focal final (9/9 incluyendo workspace-session).
- Build local Turbopack bloqueado por creación de junctions en el sandbox Windows; compilación Next/TypeScript real de Vercel READY reemplaza esa comprobación. GitHub Actions no se declara ejecutado.

## Límites de aceptación

Estas 19 comprobaciones no equivalen a las cinco puertas integrales DAT-02. Registro y confirmación de correo, recuperación por correo, caducidad por tiempo real, escrituras de progreso/intentos/certificados/equipos con dos organizaciones en navegador, reintentos de red del flujo completo y Android físico/TalkBack siguen pendientes. El refresh explícito real no certifica caducidad natural de un JWT.

Salir revoca refresh tokens de todas las sesiones. Un access token ya emitido puede seguir válido hasta su expiración; no se anuncia revocación inmediata universal del JWT. La cuenta activa y los permisos de cada operación siguen verificándose en servidor/RLS.

Estado documental: código entregado; Por validar para certificación integral. QA aprobadas 0/5 sin inventar puertas completas. Sin cambios de calificaciones, cobros, esquemas ni APK.

## Reversión

Revertir PR #166 para volver al proxy anterior. Sin migración de datos. Si hay incidente, restaurar el despliegue productivo anterior y confirmar el alias y los redirects. El rollback restaura también el comportamiento previo de renovación; evaluar sesiones abiertas.