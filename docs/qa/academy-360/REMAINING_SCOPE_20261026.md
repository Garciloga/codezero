# Continuación de QA · alcance sin finanzas, correo ni iOS

26 octubre 2026. Base: `53f7a3237230ab9f3b28eda81819f570391591e0`, rama de revisión del PR #261. Se conserva producción sin fusionar, desplegar ni habilitar módulos. No se configuraron proveedores ni se enviaron correos.

## Resultado por frente

| Frente | Evidencia actual | Alcance que sigue pendiente |
| --- | --- | --- |
| Regresión | 97 archivos seleccionados aprobados con `npm run test:review:scope`; sin archivos de finanzas, correo ni iOS | GitHub bloquea Actions por pagos de cuenta o límite de gasto; no se alteró facturación |
| Sesión web | 34 casos Playwright aprobados en escritorio y emulación Android; formulario, cookies, recarga, suspensión, permisos y salida | Auth/PostgREST simulado localmente; no es una sesión web real contra la vista previa |
| Auth real QA | 13 comprobaciones HTTP GoTrue/PostgREST con dos identidades temporales: contraseña, identidad, perfil propio/ajeno, nivel permitido y logout/refresh | La aplicación Next en preview necesita su configuración administrativa QA; health sigue 503 |
| Cursos | 19 cursos / 351 unidades; 49 comprobaciones PGlite de importación, práctica, migración, asignación, actividad y desarrollo de personas | No se publicaron cursos productivos; 12 cursos no incluyen aún EN/PT/FR, siete sí |
| Recuperación | PostgreSQL 17 local: dump/restore con 19 versiones, 351 unidades y 351 claves; datos, permisos y RLS comprobados | No sustituye un respaldo/restauración del proyecto real con Auth y objetos Storage |
| Traducción | 120 textos nuevos / 360 valores EN/PT/FR; auditoría de 10.855 apariciones con cero faltantes ni advertencias | Revisión nativa y los 12 paquetes curriculares sin traducir permanecen pendientes |
| Android | Ver sección de compilación al final | Teléfono físico, firma comercial y tienda requieren recursos externos |

El control específico de Academia sigue aprobando 393 textos y 1179 traducciones. Se regeneraron los catálogos por sección y se validó TypeScript; los tamaños permanecen dentro del presupuesto existente. Las traducciones añadidas cubren texto ya publicado, no alteran precios, pagos, envío de correo ni código iOS, aunque algunas frases conservan referencias a su estado pendiente.

## Pruebas corregidas con evidencia del producto vigente

El primer barrido detectó seis archivos fallidos. Cinco describían versiones antiguas: cuatro pestañas en vez de las cinco aprobadas, un único color aplicado indistintamente a todos los recursos Android y ausencia de la APK aprobada por defecto. Se actualizaron esos contratos, conservando los controles de TLS, hash, publicación explícita y accesibilidad. El sexto fallo era cobertura real de traducción: se añadieron 120 fuentes y sus tres idiomas.

Las comprobaciones de pestañas ahora renderizan el componente real con Next navigation/Link aislados y verifican cinco destinos, etiquetas accesibles, estado seleccionado y alternativas al deshabilitar cursos o formación por puesto. No se cambió el diseño ni la APK aprobada para adaptar el producto a una prueba vieja.

## Auth y PostgREST reales de QA

Destino exclusivo: `lfbviwinvgcydgcpfezp`. Se crearon dos usuarios ficticios confirmados con dominio `example.invalid` directamente para el ensayo, sin signup ni correo. Se verificó rechazo de contraseña incorrecta, login y `auth/user` de ambas identidades, lectura del perfil propio, ocultamiento del ajeno, bloqueo de lectura anónima de niveles, acceso autenticado al nivel permitido y logout con refresh rechazado.

Al terminar se cerraron sesiones, se eliminaron únicamente las dos identidades de prueba y se comprobó **cero usuarios/perfiles residuales**, con **siete usuarios antes y después**. No se guardaron tokens ni contraseñas en repositorio, evidencias o logs publicados; los archivos temporales de credenciales fueron eliminados. Este ensayo no implica que el token JWT expire inmediatamente al cerrar sesión: se comprobó revocación del refresh token.

## Dump y restauración con permisos

`node scripts/review-course-restore.mjs` reproduce el ensayo exclusivamente en un contenedor local PostgreSQL 17, `--network none`, sin puertos y con imagen ya disponible (`--pull=never`). Usa el esquema base sintético del checker existente, aplica la migración de cursos e importa los paquetes. No lee URLs ni credenciales de base remota.

El dump preserva ACL; no usa `--no-privileges`. La restauración transaccional comprueba iguales recuentos y fingerprints, tres tablas de cursos con RLS, claves privadas sin SELECT para authenticated, importación/aprobación/publicación sin EXECUTE para authenticated y **cero filas no publicadas visibles**. El contenedor se elimina en `finally`, y el dump no se publica ni se escribe al repositorio.

Estos son contenidos de autoría del repositorio y una base sintética: no se respaldaron usuarios reales, contraseñas, sesiones GoTrue ni archivos privados de Storage. La recuperación completa del Supabase real requiere acceso de backup y un destino aislado autorizado; no se creó infraestructura de pago.

## Reproducción y límites de salida

- `npm run test:review:scope`
- `npm run test:review:database`
- `CODEZERO_BROWSER_EXECUTABLE=/usr/bin/chromium npm run test:review:auth` (o Chromium instalado por Playwright)
- `node scripts/review-course-restore.mjs` (Docker local + imagen postgres:17 ya disponible)
- `node scripts/localization-audit.mjs` y `node scripts/academy-translation-audit.mjs`

El ensayo Playwright usa una allowlist de variables y datos sintéticos. El config de revisión solo selecciona desktop y Android: no ejecuta el proyecto iPhone/WebKit. No se declara prueba en Android físico, certificación nativa de idiomas, cursos completos activados, recuperación Auth/Storage real ni release productivo.

## Compilación Android

Se prepararon SDK 36, build-tools y Gradle 8.13 con artefactos verificados. El primer entorno solo tenía JRE; se añadió JDK 17 y se mantuvo la validación TLS usando el almacén de certificados del sistema. Resultado: **BUILD SUCCESSFUL**, `:app:assembleDebug` y `:app:lintDebug` aprobados (48 tareas), Android debug 1.2.1. Lint: {'Warning': 16}. No se reemplaza `public/downloads/garciloga-1.2.0.apk` ni se usan claves de distribución.

APK debug local: `mobile/android/app/build/outputs/apk/debug/app-debug.apk`; SHA-256 `c7520de9cee3b69af60df1a489fce7f968889f4b7a7a901c0582d28dafa8fcf6`. Destino de revisión: `https://codezero-dhh2ux7g2-codezerov1.vercel.app`. Firma debug de prueba, no distribución comercial. ADB no pudo completar el inventario (exit -6); no se afirma ausencia de dispositivos ni aceptación física.

La anotación de GitHub del job build 121422940820 indica que no arrancó por pagos recientes fallidos o límite de gasto; también avisa de migración de ubuntu-latest. No se cambiaron pagos, límites o runners para ocultar el bloqueo.
