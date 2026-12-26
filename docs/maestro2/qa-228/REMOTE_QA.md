# QA remoto · PR #228

Fecha: 23 octubre 2026, America/Mexico_City.

**Cerrados los tres pendientes solicitados: Auth real, Preview del SHA y WebKit.** Se verificaron ocho escenarios funcionales entre el recorrido completo y una continuación dirigida. No es una certificación global de Garciloga ni aprobación de publicación productiva.

## Preview verificada

- URL protegida: https://codezero-5hv4lw9xf-codezerov1.vercel.app
- Deployment: dpl_GgYYJ1n1X9Ygtsu2LwsRiHJohg8F, READY, Preview (target API staging).
- Código: a9dd21993096c0a6cfde77249f8f2b1d25483607. Coincide con el head del PR al preparar esta prueba; no se modificó código de aplicación durante el QA.
- Proyecto existente codezero / equipo CodeZero. Configuración aislada reutilizada de qa/f6-portal-integrated-20261019; URL Supabase comprobada: lfbviwinvgcydgcpfezp.supabase.co.
- Ocho variables no secretas configuradas solo para esa rama Preview: editor, cursos publicados, entorno sandbox, sandbox habilitado, ref QA, producción deshabilitada, correo capture y móvil pausado. Las claves sensibles permanecieron en Vercel. Ninguna variable ni alias de producción cambió.
- Acceso de prueba de una hora limitado a ese deployment; revocado al terminar. La URL vuelve a exigir SSO (302 sin acceso). No se deshabilitó Deployment Protection.

## Identidad y datos reales de QA

Se crearon cuatro identidades descartables nuevas en Auth y sus identidades email, con contraseñas aleatorias protegidas y bcrypt, email confirmado para la prueba y perfiles QA activos. Dos perfiles nuevos tuvieron rol owner para autor/revisor; los usuarios existentes no se modificaron. Este aprovisionamiento SQL de fixtures no prueba el formulario de registro ni SMTP.

Los cuatro usuarios obtuvieron sesiones firmadas por Supabase Auth real y entraron además por el formulario real de la Preview. No se simularon respuestas Auth, SQL ni RPC en este recorrido remoto. No se enviaron correos ni se cambió contraseña alguna de usuarios existentes.

WebKit arrancó con bibliotecas Debian descargadas y extraídas en /tmp; el sistema no recibió instalación de paquetes. Se omitió únicamente la comprobación estática de bibliotecas de Playwright porque el buscador del host no ve esas rutas privadas; el motor sí arrancó y ejecutó navegación y formularios. TLS permaneció validado. Chromium remoto no se certificó: su almacén de CA del proxy rechazaba el certificado; Chromium local ya tiene nueve escenarios aprobados en el QA anterior. Los almacenes temporales de CA y archivos de credenciales se retiraron al terminar.

## Cobertura

| Escenario remoto | Resultado |
|---|---|
| Cuatro logins por formulario con Auth real | PASS |
| Crear curso y guardar reglas de lectura | PASS |
| Revisión por otra identidad, reglas visibles y autor sin autoaprobación | PASS |
| Acceso directo y envío manipulado a lectura bloqueada | PASS |
| Completar ancestros desbloquea; desmarcar vuelve a bloquear | PASS |
| Otra persona sin progreso heredado ni permiso editorial | PASS |
| Editor y curso a 320/360/390/412/768/1440, 12 controles de ancho | PASS |
| Publicar v2 con otra identidad, cero progreso heredado y contenido bloqueado | PASS en continuación dirigida |

El recorrido completo pasó siete escenarios y terminó con timeout al sincronizar la revisión de v2. Se conserva esa ejecución fallida. La continuación abrió y recargó explícitamente la página de revisión: mostró v2 en revisión, aprobó y publicó mediante formularios, y verificó v2/0 de 3 lecturas y cuerpo bloqueado desde la identidad aprendiz. No se editó el producto para hacer pasar la prueba. El arnés ahora espera navegación de forma conjunta y usa entrada de teclado para email en WebKit. No se presenta el conjunto como una sola ejecución limpia 8/8.

Fallo de lectura de progreso: se mantiene la prueba local con inyección de error del QA anterior; no se inyectó un fallo en Supabase remoto. Dispositivo físico, iOS nativo y todas las pantallas/idiomas permanecen fuera de esta aceptación.

## Limpieza

Sesiones revocadas/eliminadas; cursos y versiones sintéticos eliminados antes de retirar los cuatro usuarios. Verificación SQL: 0 usuarios Auth, 0 perfiles, 0 sesiones y 0 cursos del fixture; 7 perfiles activos anteriores conservados. Un intento de login de una identidad eliminada fue rechazado. Un primer intento de limpieza usó un valor no admitido del enum account_status; la transacción falló sin cambios, se corrigió usando deleted_at y la limpieza final pasó.

El acceso temporal a la Preview se revocó y sus credenciales no se versionaron. La Preview queda READY y protegida para revisión del propietario, sin promoción, merge ni producción.

## Incidencia adicional encontrada

QA carece de public.notice_read_states, public.mentoring_requests y public.organization_messages. El módulo Avisos registra NOTIFICATIONS_SOURCE_UNAVAILABLE. Debe conciliarse su esquema antes de certificar toda la plataforma. No se aplicaron migraciones de otros módulos para ocultar este hallazgo ni se considera resuelto por estas pruebas académicas.

## Evidencia y continuidad

remote-integration.json registra deployment, fuente y limpieza. evidence/remote-coverage.json enlaza el resultado de cada escenario; se conservan ejecución fallida y continuación. Capturas: evidence/remote-locked-320.png y evidence/remote-version-2-locked.png. Los datos visibles son de fixtures de QA.

Siguiente acción: revisar PR #228 con esta evidencia, cerrar el hallazgo de esquema de Avisos en un alcance separado y continuar los materiales privados del Builder. Este QA no completa programas, adjuntos, prerrequisitos entre cursos o historial íntegro, ni cambia los porcentajes integrales N/D de las 42 áreas.
