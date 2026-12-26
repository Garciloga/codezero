# Garciloga · Prisma: piloto guiado con clientes

## Decisión y alcance

El usuario indicó continuar sin las E2E autenticadas y permitir experimentación directa del cliente. Se registra como **E2E autenticadas pendientes**, no PASS ni certificación. Se conserva la evidencia anterior de 1444 pruebas, TypeScript/build, roles/RLS de QA y APK debug; nada de ello sustituye el recorrido de usuario autenticado omitido.

El piloto es un Preview protegido de Vercel, proyecto codezero del equipo codezerov1, exclusivamente con garciloga-qa (`lfbviwinvgcydgcpfezp`) y la rama `feat/detroid-chat-06-integracion`. No se fusiona a detroid/main, no se despliega a producción, no se instala SQL remoto y no se envían invitaciones o mensajes al cliente. El propietario entrega el enlace temporal y las credenciales QA por su canal privado.

Se prepararon diez variables públicas/de funcionamiento con alcance **preview + rama 06**: URL/clave publicable QA, CODEZERO_ENVIRONMENT=sandbox, CODEZERO_SANDBOX_PROJECT_REF=lfbviwinvgcydgcpfezp, CODEZERO_WORKSPACE_SANDBOX=1, CODEZERO_WORKSPACE_PRODUCTION=0, CODEZERO_DETROID=1, CODEZERO_DETROID_EXPERIENCE=1, CODEZERO_ROLE_TRAINING=1 y CODEZERO_ROLE_TRAINING_PRODUCTION=0. El propietario configuró SUPABASE_SECRET_KEY como sensible, sólo Preview y rama 06, sin que el agente recuperara ni exportara su valor. Su funcionamiento sólo puede confirmarse con comprobaciones del servicio; la mera presencia de la variable no lo prueba.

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

El nuevo despliegue `dpl_2BP69hcLnco7v8CgwjCMtwiSNT3o` está READY, target API `staging` (Preview), SHA `f5a1d52f5770cb5efd4fe141fbad088095fa08db`, host `codezero-b06mw2u7t-codezerov1.vercel.app`. El propietario configuró la clave servidor QA como sensible exclusivamente para esta rama Preview. No se leyó su valor. El despliegue anterior devolvía 500 por Invalid API key; el nuevo rechaza credenciales ficticias con 401 INVALID_CREDENTIALS.

Comprobación básica ejecutada con TLS verificado y acceso protegido de Vercel: API personal anónima 401 UNAUTHENTICATED; login ficticio 401 INVALID_CREDENTIALS; experiencia personal dirige al login (respuesta streaming HTTP 200). PASS limitado a estas comprobaciones; no demuestra login real, persistencia, comparación o aislamiento con dos sesiones reales. Las E2E autenticadas siguen pendientes por decisión del usuario.

Listo para iniciar el piloto manual mediante enlace temporal protegido, que no se guarda en Git. El propietario entrega el enlace y las cuentas QA por un canal privado. El participante debe validar primero su login y después seguir la guía anterior. No hay certificación ni liberación pública.

Se mantiene el PR #262 DRAFT y el PR de preparación #279 DRAFT. El bloqueo de facturación de GitHub Actions no se resuelve mediante este Preview; Vercel es una ejecución de build independiente. El 27% histórico no se recalcula por iniciar un piloto.
