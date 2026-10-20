# Garciloga · Descargas móviles y mejora de tickets — borrador protegido

**Fecha:** 2026-10-15. **Base:** main @ `c3c1f8fb7f55daf794e589efd75ec00feeb9ae98`. **Estado:** implementación en rama fuente, no integrada, no desplegada, no certificada. NO pasar a Zona de abordaje hasta cumplir los gates.

## Página oficial

- `/descargas` ofrece tres tarjetas: APK Android directo (únicamente tras validación), Google Play e iOS como «Próximamente».
- `/descargas/android.apk` es un redirect estable HTTPS **deshabilitado por defecto**. No hospeda ni crea un APK, ni acepta una URL de descarga por el usuario.
- Para habilitar la descarga hay que disponer de un APK de distribución firmado, instalado en dispositivos de prueba, alojado en HTTPS estable, con SHA-256 recalculado a partir del binario final. Configurar de forma conjunta:
  - `GARCILOGA_ANDROID_APK_URL`: HTTPS público hacia APK aprobado.
  - `GARCILOGA_ANDROID_APK_VERSION`: versión verificada.
  - `GARCILOGA_ANDROID_APK_SHA256`: 64 dígitos hexadecimales verificados.
  - `GARCILOGA_ANDROID_APK_PUBLISHED=1`: autorización expresa de lanzamiento.
- **No usar** un artifact efímero de Actions, un ZIP de ChatGPT, un APK debug de pruebas, ni un URL privado de Notion como descarga pública. La versión 1.0.4 compilada localmente no debe darse por distribuible por esa sola razón.
- Verificar URL final con HEAD/GET, bytes descargados, hash, certificado de firma, Play Protect, instalaciones Android, expiración del enlace y rollback desactivando el flag. Sin variables, 404 y estado «no disponible».

## Soporte

- Mantiene `/help/tickets` y RPC `mutate_support_ticket`; agrega catálogo de módulos con identificadores estables y selector obligatorio, descripción de lo sucedido y captura **opcional** JPEG/PNG/WebP.
- Límite bruto 2 MiB; el servidor comprueba contenido, convierte y remueve metadatos mediante Sharp para guardar WebP. El bucket `support-ticket-evidence` es privado, sin acceso Storage para `anon` o `authenticated`.
- Upload a nombre aleatorio `<user_uuid>/<random_uuid>.webp`, luego transacción RPC que asocia módulo y evidencia al ticket; si falla RPC se intenta eliminar objeto. Verificar y gestionar orfandad ante fallos de red/muerte de proceso.
- Evidencia accesible al autor de ticket y personal owner/admin activo mediante `GET /api/support/tickets/:id/evidence`; comprobación por ticket antes de descargar. El panel admin muestra el módulo y enlace autorizado.
- Nueva migración SQL en rama **no aplicada**. El rollback requiere retirar UI/endpoint, limpiar referencias y conservar respaldos de datos; **no borrar evidencias antes de revisar retención**.

## QA / puertas de salida

1. `node --test tests/downloads-support-evidence.test.mjs`, `npm run typecheck`, `npm run build` y auditorías de localización en la SHA final.
2. PostgreSQL real con migración y validación del RPC existente y del nuevo; insertar casos con y sin imagen, comprobar módulo y ruta.
3. Sesiones reales de al menos dos empresas: el usuario A no descarga captura de B; usuario anónimo 401; un usuario autenticado ajeno 404; admin activo autorizado; admin revocado denegado.
4. Rechazar SVG, archivos disfrazados, imágenes enormes, formatos animados, 413 y fallos de almacenamiento; confirmar que el ticket sin imagen sigue funcionando.
5. E2E de formulario, uso táctil Android y tres navegadores, accesibilidad, modos claro/oscuro, localización; comprobar privacidad y limpieza.
6. Verificar la firma y la descarga del APK en dispositivo real, sin desactivar protecciones. Certificación comercial no declarada.
7. Reconciliar con el trabajo paralelo de soporte W3 y cualquier PR derivado (p. ej. #75). No fusionar ni modificar Zona de abordaje #76 sin evidencia exacta y autorización.

**Estado inicial de esta rama:** diseño e implementación fuente preparados. No se han ejecutado CI, PostgreSQL real, QA de permisos ni firmado APK desde esta creación; actualizar estado solo con evidencia de resultados.
