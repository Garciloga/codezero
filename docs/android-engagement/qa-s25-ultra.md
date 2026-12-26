# F12 · protocolo pendiente en Galaxy S25 Ultra

Estado: **no ejecutado en teléfono**. Cuenta: propietaria. Registrar versión Android/One UI, SHA del candidato, firma pública y entorno dedicado al ejecutar. Conservar la instalación y sus datos: no desinstalar para resolver incompatibilidad de certificados.

| Recorrido | Resultado que debe comprobarse |
| --- | --- |
| Login y descarga ES/EN | Puesto personal, membresías activas y cursos publicados/asignados correctos; sin contenido ajeno ni claves de respuestas. |
| Modo avión | Abrir lección, responder parcialmente, guardar borrador, volver y continuar en la misma posición sin red. |
| Cerrar/reabrir y reiniciar | Borrador, cola y contenido siguen disponibles; alarmas se restablecen. |
| Reconectar con interrupción del acuse | Mismo UUID reintentado; una sola actividad/respuesta en la cuenta, sin duplicar meta. |
| Otro dispositivo con la misma cuenta | Tras sincronizar, mismo objetivo, preferencias, reflexiones y borrador/posición; el contenido se vuelve a descargar. |
| Ediciones simultáneas | Se conserva la versión de cuenta y la local; dependientes bloqueadas; elegir cuenta descarta la cadena local, elegir local conserva la última edición y genera nuevo UUID. |
| Cerrar sesión y abrir otra cuenta | Sin datos del usuario anterior; al volver con la cuenta original reaparecen pendientes cifrados. |
| Quitar descargas | Baja espacio de contenido; sobreviven borradores, reflexiones y pendientes. Volver a descargar sin duplicar trabajo. |
| Revocación empresarial en entorno aislado | Al refrescar/reconectar desaparece el material sin autorización; el historial retenido no se borra ni queda visible a otra cuenta. Un teléfono sin red no conoce aún una revocación remota. |
| Widgets pequeño/mediano | Racha, meta y siguiente lección de la caché sin red; un toque abre esa lección; sin datos al cerrar sesión. |
| Android 13+ y silencio | Denegar/revocar permiso impide avisos; activar/desactivar/silenciar se refleja en la cuenta; ningún aviso tras completar meta. |
| FCM con aplicación cerrada | Meta/racha llegan dentro de la ventana configurada; alarma local y push no duplican; mute/opt-out/goal se revalidan; registrar token rotado al volver a preferencias. |
| Calendario | Sin consentimiento propio o sin READ_CALENDAR no hay consulta; con ambos solo horarios; revocación detiene consultas. |
| Microrespuesta | Responder desde notificación, sincronizar y ver el texto en otro dispositivo/historial; una notificación de cuenta anterior no escribe en la actual. |
| Accesibilidad y privacidad | TalkBack, fuente grande, teclado, giros, contraste, biometría y captura protegida; ningún secreto/dato sensible en logs o pantalla bloqueada. |
| Actualización | Mismo package/certificado permitido, versionCode creciente y conservación de datos; probar solo con candidato firmado autorizado. |

Antes de esta prueba: instalar los borradores SQL en un entorno dedicado, conectar Firebase Spark sin facturación y configurar secretos únicamente en backend. No usar SQL remoto en QA compartida, Stripe Live o cobros. Registrar evidencia real y fallos; una casilla escrita no equivale a QA aprobada.
