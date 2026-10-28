# Garciloga · Prisma: piloto guiado con clientes

## Decisión y alcance

El usuario indicó continuar sin las E2E autenticadas y permitir experimentación directa del cliente. Se registra como **E2E autenticadas pendientes**, no PASS ni certificación. Se conserva la evidencia anterior de 1444 pruebas, TypeScript/build, roles/RLS de QA y APK debug; nada de ello sustituye el recorrido de usuario autenticado omitido.

El piloto es un Preview protegido de Vercel, proyecto codezero del equipo codezerov1, exclusivamente con garciloga-qa (`lfbviwinvgcydgcpfezp`) y la rama `feat/detroid-chat-06-integracion`. No se fusiona a detroid/main, no se despliega a producción, no se instala SQL remoto y no se envían invitaciones o mensajes al cliente. El propietario entrega el enlace temporal y las credenciales QA por su canal privado.

Se prepararon diez variables públicas/de funcionamiento con alcance **preview + rama 06**: URL/clave publicable QA, CODEZERO_ENVIRONMENT=sandbox, CODEZERO_SANDBOX_PROJECT_REF=lfbviwinvgcydgcpfezp, CODEZERO_WORKSPACE_SANDBOX=1, CODEZERO_WORKSPACE_PRODUCTION=0, CODEZERO_DETROID=1, CODEZERO_DETROID_EXPERIENCE=1, CODEZERO_ROLE_TRAINING=1 y CODEZERO_ROLE_TRAINING_PRODUCTION=0. La clave servidor usa la configuración Preview existente, sin recuperarla ni exportarla. Su funcionamiento sólo puede confirmarse con comprobaciones del servicio; la mera presencia de la variable no lo prueba.

No se debilitan SSO/password protection de Vercel ni la sesión y propiedad de los intentos de Garciloga. Un enlace temporal de Vercel sólo permite llegar a la aplicación; no concede una sesión de Garciloga.

## Experiencia disponible y límites

Capítulo 1 personal: iniciar una empresa ficticia, decidir y justificar, persistir/reanudar, visualizar consecuencias observadas, comparar dos intentos terminados de la misma versión, consultar prácticas sugeridas y la vista canónica personal. Competencias y pasaporte conservan la revisión humana existente. Los resultados de una simulación no certifican ni califican el desempeño laboral.

Las cuentas Prisma QA A y Prisma QA B tienen empresas de prueba distintas. Usar sólo información inventada. Los capítulos 2–24 y el laboratorio corporativo continúan sin activar. Una vista vacía de competencias no representa incapacidad; puede no haber evidencia académica revisada en estas cuentas.

El APK debug anterior usa un dominio reservado de prueba y no es el acceso a este piloto. Para probar en Android, abrir el enlace del Preview en el navegador. La aceptación nativa sigue pendiente.

## Guía del participante

1. Abrir el enlace temporal que facilite el propietario. Si aparece un control de Vercel, completar el acceso autorizado; después iniciar sesión en Garciloga con una cuenta QA.
2. Ir a `/detroid`, iniciar una historia con nombre de empresa ficticia y completar el capítulo. Elegir libremente: no hay una ruta que conceda por sí sola una competencia.
3. Recargar y comprobar que se conservan las decisiones confirmadas. Si una operación falla, utilizar el reintento del mismo formulario o recargar el estado autorizado según su mensaje.
4. Iniciar un segundo intento del mismo capítulo y completarlo tomando alguna decisión diferente.
5. Abrir el enlace Prisma del jugador, o `/detroid/experiencia`. Seleccionar ambos intentos terminados y abrir la comparación. Revisar ruta observada, diferencias simuladas y prácticas sugeridas. Las razones del comparador permanecen ocultas.
6. Abrir Mis competencias y Mi pasaporte profesional; distinguir evidencia revisada, ausencia de evidencia y resultados de simulación.
7. Si se prueba la cuenta B, cerrar la sesión A primero. No compartir contraseñas ni introducir datos de clientes reales.

## Devolución manual

Registrar: tarea intentada, pasos, resultado esperado, resultado observado, navegador/dispositivo y captura sin datos sensibles. Son especialmente útiles fallos de guardado/reanudación, comparación vacía o inválida, cambios de sesión y desbordamientos móviles. La opinión del cliente informa la mejora del producto y no se convierte en una aprobación automática de QA o seguridad.

## Estado

Vercel indica READY para `dpl_ATFhfozxAQVB9oUCjYFYNYq3Wfti`, target API `staging` (Preview, no producción), SHA `0e66913546aa15685df88cf8892b6e370976d2d9`, host `codezero-jnt9srtak-codezerov1.vercel.app`. No está listo para entregar al cliente: la comprobación básica de acceso obtuvo 500 en POST /api/auth/login. Los logs del despliegue confirman Invalid API key al consultar QA con la clave servidor general de Preview.

La API personal rechaza acceso anónimo (401) y la página de experiencia dirige al login. Estos controles no prueban el recorrido autenticado. Una prueba de navegador encontró falta de confianza de Chromium en la CA del proxy del entorno; las comprobaciones HTTP posteriores se hicieron con el almacén CA del sistema y TLS verificado, sin desactivar validación. El enlace temporal de acceso no se guarda en Git ni se entrega como acceso funcional mientras exista el 500.

No se recuperó/exportó la clave servidor de otra rama. La consulta de metadatos no entrega un valor reutilizable. Se necesita una variable branch-specific SUPABASE_SECRET_KEY válida para garciloga-qa; no se necesitan las cuatro variables de contraseñas del arnés E2E omitido.

Configuración pendiente en Vercel: proyecto codezero → Settings → Environment Variables → añadir SUPABASE_SECRET_KEY con la clave servidor QA, tipo Secret, sólo Preview y rama feat/detroid-chat-06-integracion. No modificar variables Production ni otras ramas. Después crear un nuevo Preview y repetir arranque/denegación básica. Esto es un requisito de funcionamiento del producto, no una exigencia de ejecutar las E2E omitidas.

Se mantiene el PR #262 DRAFT y el PR de preparación #279 DRAFT. El bloqueo de facturación de GitHub Actions no se resuelve mediante este Preview; Vercel es una ejecución de build independiente. El 27% histórico no se recalcula por iniciar un piloto.
