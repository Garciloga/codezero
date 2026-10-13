# Garciloga · Registro y recuperación de cuentas (BORRADOR)
Fecha: 13 de octubre de 2026. Rama propuesta: `draft/garciloga-registro-recuperacion-20261013`. Base: `draft/garciloga-local-qa-windows-20261012`.

## Alcance implementado
- Registro con nombre, correo, contraseña, autorización de edad/tutor, términos, puesto inicial y verificación de correo gestionada por Supabase.
- Contraseñas nuevas con mínimo **12 caracteres**, alineadas con `supabase/config.toml` local. El inicio de sesión permite contraseñas preexistentes de al menos 8 caracteres para compatibilidad.
- Redirección de confirmación de registro al login del mismo origen; posibilidad de reenviar el correo de confirmación con mensajes neutrales sin prometer entrega.
- Recuperación solicitada tanto desde el inicio de sesión como desde `/recuperar-acceso`, sin contraseña previa, con respuesta no enumerativa, validación del correo y tratamiento de límite de envíos.
- Actualización de contraseña solo tras un evento `PASSWORD_RECOVERY` o OTP tipado como recuperación, con identidad actual verificada por `getUser`; limpieza de tokens de la URL. Se conservan los controles existentes contra OTPs de registro/invitación y sesiones ajenas.
- Conservar seguridad de rutas protegidas y cierre de sesión; QA automatizada sin usuarios ni correos reales.

## Validaciones pendientes para la certificación E2E
1. En un Supabase **local/QA aislado**, registrar identidad sintética, observar correo en Mailpit y confirmar la dirección.
2. Iniciar sesión y salir; verificar que `/dashboard` no permite entrar sin nueva sesión.
3. Solicitar un enlace real, abrirlo una vez y actualizar la contraseña; verificar que la contraseña anterior ya no inicia sesión.
4. Probar enlace expirado/reutilizado, OTP de tipo distinto, solicitud con email inexistente y límites de tasa sin revelar identidades.
5. Revisar URL de Site URL/Redirect URLs en el entorno final y configurar SMTP propio; Mailpit del stack local no prueba entregabilidad a buzones reales.
6. Ejecutar build, regresiones y QA de navegadores. No publicar ni habilitar pagos hasta el visto bueno de los gates globales.

**Estado**: código en BORRADOR, pruebas estáticas/unitarias automatizables; `e2e_certified=false`, `production_approved=false`. No se han modificado datos, usuarios o configuración de autenticación en Supabase remoto. No se ha realizado ningún despliegue.
