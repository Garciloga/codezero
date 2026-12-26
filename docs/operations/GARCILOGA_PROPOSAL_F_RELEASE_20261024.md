# Garciloga · Propuesta F — plan y estado de entrega

Fecha: 24 de octubre de 2026. Referencia aprobada: G de cinta esmeralda/menta enviada por el propietario. Proyecto web: Vercel `codezero` / `codezero-nine.vercel.app`. App nativa: `mobile/android`.

## Diseño aprobado
- La G es **una letra del nombre «Garciloga»**, no un isotipo adicional antes de otra G.
- Se reutiliza el mismo par de trazos vectorizados del original en marca pública, menú autenticado, marca de agua de Inicio, iconos web/PWA y Android.
- Colores: verde esmeralda profundo (#003629–#006e53), cinta menta (#b6ffdf–#45d99b), sin cambiar la paleta configurable del usuario.
- Modos claro y oscuro: marca de agua tenue, no interactiva; no sustituye contenido ni datos.

## Fases de liberación
1. **Preparar identidad y mobile** — web SVG, BrandMark/BrandLogo, CSS, PWA y Android VectorDrawable; Android versionCode 10 / v1.2.1.
2. **Certificar web** — prueba de contratos de marca en prebuild, TypeScript y build Next, GET a SVG/icon/manifest y rutas principales; preview Vercel `dpl_6kMsmp3PZVyfA2KitjshUw285tmr` READY, siete rutas correctas.
3. **Publicar web** — merge PR #246, Vercel production desde SHA de merge, comprobar READY, alias y CSS; fecha/commit/deployment final en PR.
4. **Generar APK Android** — abrir ejecución del workflow `.github/workflows/android-apk.yml`, recuperar artefacto `Garciloga-Android-debug-apk` y verificar instalación, versión y SHA-256. **No se marca terminada hasta tener un APK descargable y comprobado.** Las ejecuciones de GitHub Actions de la rama reportaron fallo sin logs disponibles (BlobNotFound); posible limitación del servicio/cuota, causa no demostrada.
5. **QA visual y móvil** — comprobar Inicio y otros módulos con sesión/roles en 320/360/390/412 y escritorio, contraste real modo oscuro/claro, Android launcher, adaptive/monochrome icon, atajos, caché.

## Compatibilidad
- Sin migraciones, cambios de Supabase, Stripe, tarifas o lógica académica.
- La versión Android actual que carga la URL productiva sí recibirá la marca web tras actualización de caché, pero **el icono del launcher necesita un APK recompilado e instalado**.
- No publicar en la web un enlace de descarga de la nueva APK hasta que exista el archivo y esté verificado.
- Rollback web disponible por Vercel; rollback nativo requiere reinstalar paquete anterior firmado apropiadamente.
