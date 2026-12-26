# Aceptación real y publicación en producción · 26 octubre 2026

## Resultado y autorización
El propietario pidió completar la validación y después indicó «continúa sin Qa». Este cierre usa **producción real**, con organizaciones e identidades sintéticas aisladas; no se reparó ni usó el entorno QA para este ensayo.

- Código: `b5e8e25d28ce04738fcbadd8a58a88f0e8f2086f`, PR #265 fusionado.
- Despliegue productivo READY: `dpl_5hKoAHP3oMNhj7vr1vzZBUMev5M2`.
- URL: https://codezero-nine.vercel.app
- URL inmutable: https://codezero-q57g7if4d-codezerov1.vercel.app
- **19 cursos / 351 unidades publicados**, con aprobación editorial previa del propietario. Se comprobaron nuevamente los 19 hashes, los recuentos de unidades y las claves privadas antes de publicar.
- `GARCILOGA_ECOSYSTEM=1` y `GARCILOGA_DRAFT_COURSES_PRODUCTION=1` habilitan las rutas. Los módulos conservan su autorización por empresa, plan y rol; ninguna empresa existente fue activada por el ensayo. La práctica requiere una asignación activa.
- `eco.daily` permanece deshabilitado. No se activaron correo, finanzas ni iOS.

## Corrección encontrada
Pulse seguía consultando `email_reminder` y enviando `p_email` a una RPC de cuatro argumentos, aunque la migración de correo se había excluido. #265 adapta lectura/formulario/RPC al esquema instalado de tres argumentos y retira el control de correo no disponible. No cambia otras funciones de correo ni SQL.

Pasaron TypeScript, dos casos del contrato real de renderizado/API y los 98 archivos seleccionados del alcance permitido. La compilación productiva ejecutó además las comprobaciones de base y la auditoría de traducciones.

## Sesiones y flujos reales
**9 comprobaciones de sesión** pasaron sobre la compilación productiva anterior del mismo código (antes de habilitar las rutas): contraseña incorrecta, login por formulario, cookies y recarga, perfil, aislamiento entre contextos, administración denegada, origen externo denegado, anchos 320/360/390/412 y logout con cierre de acceso privado.

**16 grupos de Academia** pasaron sobre el despliegue final, con GoTrue, PostgreSQL/PostgREST y Storage reales. Cinco identidades: owner de empresa, admin revisor independiente, alumno, partner y owner de otra empresa. Todos eran usuarios globales ordinarios, sin acceso de administración global.

1. Login real de las cinco identidades.
2. Activación de diez módulos solo en dos organizaciones de ensayo; administración de flags denegada al alumno.
3. Creación de artículo desde los campos del formulario mostrado.
4. Ocultación del borrador y rechazo de autoaprobación.
5. Publicación por revisor independiente, lectura del alumno y denegación a otra empresa.
6. Guardado y renderizado de preferencias Pulse sin correo.
7. Microlección publicada y respuesta del alumno.
8. Live: completar rechazado sin asistencia y aceptado después.
9. Portal de partner, descarga offline permitida y revocación efectiva al retirarlo.
10. Subida real de PDF sintético, descarga exacta autorizada y 404 para otra empresa.
11. Guild público entre empresas, protección del Guild privado y denegación a partners.
12. Contenido inicial de IA e idiomas como borradores, sin proveedores externos.
13. Plan Launchpad desde una plantilla publicada.
14. Curso asignado con lectura y cinco prácticas; identidad sin asignación sin acceso.
15. Cinco entregas reales, revisión propia/externa denegadas, aprobación independiente y apertura de la unidad siguiente.
16. Eliminación del archivo mediante la aplicación, comprobada también en Storage.

Los archivos JSON adjuntos conservan resultados, fechas y alcance. Los arneses están en `scripts/qa/production-real-session-check.mjs` y `scripts/qa/production-academy-e2e.mjs`. Requieren credenciales sintéticas creadas expresamente por un operador; no incluyen cuentas, claves ni contraseñas reutilizables y no deben ejecutarse sobre personas o empresas reales.

## Transporte y límites de navegador
Se mantuvo la protección de Vercel y la verificación TLS. Chromium no reconocía correctamente el certificado del proxy gestionado; los requests de navegador se reenviaron sin modificar a APIRequestContext con TLS verificado y respuestas remotas reales. No se simularon Auth, datos ni respuestas. Los campos del formulario se editaron en el navegador y se enviaron mediante ese transporte compartiendo su sesión. Esto no certifica la confianza TLS nativa de otro dispositivo ni todos los controladores de navegación del navegador.

Se corrigieron solo condiciones del arnés: expansión del panel de preferencias, marcadores sin sintaxis de cursiva, acceso temporal de Vercel renovado y reconocimiento de redirecciones de Next transmitidas con HTTP 200. No se debilitaron controles del producto para hacer pasar las pruebas.

## Limpieza y verificación posterior
- Dos organizaciones de ensayo, sus contratos/membresías, contenido, revisiones y auditoría sintética retirados.
- Archivo de ensayo retirado: permanecen los **2 objetos Storage originales**, cero objetos de la fixture.
- Cero sesiones de fixture y cero perfiles de fixture activos.
- El borrado físico de Auth falló repetidamente con `Invalid or expired requestState` del conector; se comprobó que no se había aplicado y se usó retiro seguro: **5 registros Auth conservados como historial, bloqueados por 100 años, sin contraseña**, perfiles suspendidos y con deleted_at. Total Auth: 9 (los 4 previos + 5 retirados). No se presentan como eliminados físicamente.
- Credenciales temporales locales eliminadas y acceso temporal del ensayo final revocado.
- Cero módulos de empresa habilitados después de retirar las organizaciones de prueba; cero trabajos eco automáticos activos.
- Salud productiva final: HTTP 200, ok:true, database:true.
- Sin coincidencias error/fatal en la consulta final de 10 minutos. La consulta de una hora fue rechazada por retención del plan; no se interpreta como ausencia de errores. Sin drains configurados.

## Pendientes que este cierre no acredita
Traducciones EN/PT/FR de 12 cursos / 246 unidades; aceptación física y distribución Android; restauración integral DB/Auth/Storage; bloqueo de GitHub Actions por facturación/límite de gasto. La revisión editorial del propietario se aplica al contenido existente y no crea traducciones faltantes. La credencial del preview QA sigue sin repararse por la instrucción de omitir QA.

Este cierre sustituye el pendiente de E2E real del alcance académico probado y la publicación de las 19 versiones en #235/#264; no convierte los módulos excluidos ni la recuperación integral en aceptados.
