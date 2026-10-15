# Piloto privado · confirmación de registro

Entrega: [PR #99](https://github.com/Garciloga/codezero/pull/99), Draft dependiente de la rama QA existente. Corrección sin desplegar.

Rama: `gpt-work/pilot-confirmation-errors-20261015`, basada en la vista previa QA existente `work/mvp0-acc01-acc02-qa-20261015`. No se modifica esa rama ni sus variables.

Implementado: distinguir errores temporales de Auth de un enlace inválido; rechazar parámetros ambiguos antes de llamar a Auth; exigir coincidencia entre usuario de la sesión intercambiada y usuario confirmado por el servidor. Pantalla de resultado con verde pizarrón, coral, controles redondos y área táctil mínima de 44px. Pruebas al final del bloque: 424 pruebas, lint TypeScript y compilación aprobados localmente. Sin validación visual/móvil; dependencias locales reutilizadas.

Decisión tomada: reutilizar la vista previa existente para evitar despliegues duplicados. No aprobar ACC-01 ni ACC-02 con pruebas sintéticas o llamadas GET. Sin producción, Stripe, Zona de abordaje, ramas Claude ni recursos nuevos.

Comprobado en la vista previa ya desplegada: registro devuelve HTTP 200; callback sin código, con códigos duplicados, con error de enlace vencido y con código ficticio devuelve HTTP 400 sin afirmar verificación. Esto no acredita registro ni verificación reales. Su compilación utiliza una guarda QA con destino exacto y acceso administrador deshabilitado.

Bloqueos: llamadas directas del ejecutor a Supabase QA devuelven HTTP 403; el navegador devuelve ERR_BLOCKED_BY_CLIENT para la vista previa. El conector Vercel permite GET, no completar formulario/cookies. Resend no tiene dominios, buzones ni mensajes recibidos. Gmail personal conectado, pero no se usa como buzón ficticio sin confirmar esa elección.

Piloto: 0/8. ACC-01 y ACC-02 pendientes de registro Free, entrega real de correo, confirmación e inicio de sesión. No se han creado usuarios ni enviado correos en este bloque.

Siguientes tres pendientes: disponer de navegador con acceso a la vista previa protegida; definir buzón de pruebas accesible; completar registro → correo → confirmación → login y rechazo de enlace consumido/vencido.
