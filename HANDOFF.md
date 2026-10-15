# ACC-04 · recuperación de acceso del piloto

Rama `gpt-work/pilot-access-recovery-20261015`, basada en la vista previa QA de ACC-01/02. No modifica la rama ni la vista previa ensayada en el otro chat. Autodeploy deshabilitado.

Implementado: petición dedicada de recuperación y respuesta neutral, enlace al origen actual, formulario con prueba de recuperación real, identidad/token fijados para evitar cambiar contraseña de otra sesión, limpieza de URL, confirmación sólo tras respuesta efectiva del proveedor e invitación a iniciar sesión con la nueva contraseña. Reutiliza las defensas de PR #95 sin arrastrar sus otros módulos.

Decisión tomada: no autorizar recuperación con una sesión normal ni con un enlace de registro/invitación. No intercambiar dos veces el código PKCE que el SDK procesa al iniciar. Requisito de contraseña nueva: 12 caracteres, como la implementación de recuperación existente. Fin de sesión sólo local, sin prometer revocar otros dispositivos.

Piloto: 2/8 según el cierre ACC-01/02 en Notion. ACC-04 pendiente de correo, cambio real y login con contraseña nueva; no se contabilizan pruebas sintéticas como aceptación.

Pendiente ensayo: recuperación de cuenta QA ya verificada, rechazo del enlace reutilizado/inválido, rechazo de contraseña anterior y acceso con la nueva. Usar únicamente Supabase garciloga-qa, sin producción, Stripe, ramas Claude ni Zona de abordaje.

Verificación al final del bloque: 438 pruebas, lint TypeScript y compilación aprobados localmente. Incluye 44 pruebas de recuperación, con SDK real contra servidor sintético; no equivale a correo ni Auth QA reales. Sin navegador/móvil acreditados. Dependencias locales reutilizadas.

Siguientes tres pasos: disponer de Preview separada QA con retorno /reset-password autorizado, probar correo y cambio real y entrar con contraseña nueva comprobando el rechazo de la anterior. No se solicitan contraseñas por chat.
