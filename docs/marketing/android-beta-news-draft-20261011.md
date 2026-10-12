# Novedades Android · borrador para Garciloga · 11/10/2026

**Estado:** solo propietario. No fusionar ni desplegar sin aprobación. La página pública `/news` utiliza `lib/release-notes.ts`; este lote no modifica esa fuente ni `LATEST_RELEASE` y por tanto no genera aviso de novedades a usuarios, insignias de “no leído” ni campañas automáticas.

## Entregables
- Entrada localizada ES/EN/PT/FR preparada en `docs/marketing/news-draft-android.ts`.
- Vista privada con control `requireOwner` en `/admin/marketing/news-drafts`, con selector de idioma y robots noindex/nofollow.
- Estado de descarga pública `null`; botón explícitamente desactivado hasta comprobar URL externa oficial y paquete aprobado.
- Test de bloqueo editorial, rutas privadas, versiones, idioma y descarga.
- Fuente de marketing editable en Notion: https://app.notion.com/p/3f652732bf9481e9a0cdf5b40acdb69b

## Evidencia y límites
- APK que probó el propietario: `Garciloga-Android-v1.0.1-debug.apk`, 875884 bytes; SHA-256 `aab5e5330ac07d5b4eacfd8f7f46ff30905efca043386b0bcb24539ceeba5d1f`. La copia se encuentra en la Biblioteca de ChatGPT, no en `public/`.
- Código nativo del repositorio es v1.0.3, pero no se ha comprobado un APK 1.0.3. La v1.0.1 es un contenedor híbrido web de prueba, no una app completa offline.
- No Google Play, no iOS, no enlace público firmado, no homologación final de seguridad/dispositivo/QA. Los 12 nuevos programas siguen Coming soon.
- No subir APK debug ni secretos a `public/` o a un release público como parte de este borrador.

## Antes de publicar
1. Construir y firmar APK/AAB de distribución, comprobando hash y versión; validar antivirus/protecciones, permisos, flujos de inicio de sesión, autenticación, RLS multiorganización y archivos.
2. Ejecutar pruebas en dispositivos y TalkBack, accesibilidad, rendimiento, privacidad y políticas de tienda; revisar EN/PT/FR con hablantes nativos.
3. Alojar el paquete validado en una URL HTTPS oficial que funcione sin autenticación inesperada, y probar descarga en dispositivos; reemplazar `downloadUrl: null` por enlace verificado solo en una PR aprobada.
4. Con aprobación editorial y técnica explícita, copiar la noticia aprobada a `RELEASE_NOTES`, ajustar `LATEST_RELEASE` si se desea generar indicador “nuevo”, actualizar el marketing y desplegar con CI/QA/Vercel READY.
5. Revisar el comportamiento de la ruta pública `/news`, versión de Android publicada y enlaces después del deploy.
