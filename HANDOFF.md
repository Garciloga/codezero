# Garciloga · handoff

## Sprint AUTH · 15 octubre 2026
Rama `gpt-work/auth-recovery-session-20261015`; base exacta PR #69, `208ffcc5640a0bc31c468e9a314c910fd657e848`, verificada por hashes. Entrega dependiente contra la rama de #69: no incorpora sus 230 archivos heredados como cambios propios ni modifica esa rama.

## Pendientes elegidos
1. Fijar identidad y token de recuperación durante operaciones asíncronas para impedir mutación sobre una sesión sustituida.
2. Homogeneizar respuestas de recuperación ante errores que revelan existencia de cuenta.
3. Limpiar credenciales y errores de la URL también en rutas rechazadas, con pruebas de regresión y SDK real contra servicio sintético.

## Decisión tomada
- Reutilizar registro/recuperación de #69; no duplicar sus páginas ni arrastrar todo a main.
- La prueba de recuperación procede solo de PASSWORD_RECOVERY o de OTP recovery verificado. Guardar exclusivamente identidad/token en memoria del componente; nunca en logs o almacenamiento adicional.
- Actualizar la contraseña con un cliente Supabase aislado, sin persistencia ni auto-refresh ni detección de URL, usando la sesión capturada y validada. No usar updateUser del cliente compartido después de una espera.
- Mantener diferencias de red y rate limiting operativas, pero hacer neutros los errores específicos de existencia de cuenta.
- No cambiar precios, datos remotos, políticas de producción ni ramas claude/*.

## Estado previo preservado
PR #94 (reporte del manager) Draft: 407/407 Node, lint/build y HTTP sintético PASS; móvil y CI remoto pendientes. Las alternativas de navegador de esta continuación no pudieron acceder al servidor local aislado ni abrir archivos locales por política; no se intentó eludir esa restricción.

## Estado de este sprint
Tres defensas implementadas: sesión fija con prueba de recuperación identidad+token, respuesta neutra de existencia y limpieza de URL incluso rechazada. Traducciones ausentes del borrador base corregidas (EN/PT/FR).
- PASS: 701/701 Node en la base Auth; 16 pruebas focales de guardas y SDK. No sumar este total al del PR #94 como pruebas nuevas.
- PASS: lint/TypeScript y build Next.js 16.3.8. Dependencias locales reutilizadas; npm ci limpio no acreditado.
- Carrera reproducida en fuente original 208ffcc: getUser valida A y updateUser acaba sobre B. El test corregido usa SDK real contra HTTP sintético y la actualización queda ligada a A después de sustituir la sesión compartida por B.
- Pendiente: móvil/navegador, GoTrue/SMTP reales y revocación efectiva, RLS cloud, instalación limpia y CI/Security final. El ejecutable detect-secrets falta; su fallo se conserva y NO se llama escaneo aprobado.
- Sin cambios visuales a la pantalla: se conserva el formulario, etiquetas y estilo aprobado; esto NO acredita QA móvil.
- PR [#95](https://github.com/Garciloga/codezero/pull/95), implementación `df760038ba7c910372b182bbc0b6cbe1d2f381d2`. Draft dependiente de #69; no marcar SEC-AUTH-01 completo, ni integrar a Zona #76 o producción.
- Logs completos y hashes: docs/operations/evidence/auth-recovery-session-20261015/.

## Siguientes 3 pendientes
1. Prueba real de confirmación/recuperación y recepción de correo en QA, revocación y aislamiento multiempresa.
2. Conciliación de contratos Next/SQL G4/G5.
3. Finanzas/CFDI y Stripe Test según alcance aprobado.

## Lanzamiento
El último denominador comercial documentado es 0/17 E2E certificados; el porcentaje global de construcción no es medible con evidencia completa.
