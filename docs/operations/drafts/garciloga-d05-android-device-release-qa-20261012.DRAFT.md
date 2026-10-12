# D05 · Android beta privada — Matriz de QA y release firmado (BORRADOR)
Fecha: 12/oct/2026. **No distribuir APK nuevo, no firmar release y no subir a Play** hasta QA.
Código actual inspeccionado: `mobile/android/app/build.gradle.kts`: Android 1.0.3, versionCode 4, release no depurable. `AndroidManifest.xml`: no backups y tráfico sin cifrar desactivado. `MainActivity.kt`: cancelación de error TLS, permisos WebView denegados, depuración solo debug, cookies terceros desactivadas. Son inspecciones estáticas, no una prueba real de instalación.
Fuente de revisión: [GitHub carpeta Android](https://github.com/Garciloga/codezero/tree/integration/garciloga-complete-next-release-20261012/mobile/android).
| Caso | Resultado exigido | Estado |
|---|---|---|
| AND-01 | Instalación limpia de 1.0.3 en Android físico, anotar APK SHA y sistema | PENDIENTE |
| AND-02 | Actualización desde 1.0.1/1.0.2 sin perder configuración autorizada | PENDIENTE |
| AND-03 | Inicio/cierre/reinicio de sesión con cuenta de prueba | PENDIENTE |
| AND-04 | Recuperación y expiración/revocación de sesión | PENDIENTE |
| AND-05 | Roles alumno/manager/owner y cambio de organización sin fugas | PENDIENTE |
| AND-06 | Entrega de práctica, feedback y progreso real sin doble registro | PENDIENTE |
| AND-07 | Selector de archivos, MIME y descarga HTTPS autorizada | PENDIENTE |
| AND-08 | Enlaces externos/OAuth/SSO/MFA; no asumir sesiones compartidas | PENDIENTE |
| AND-09 | Bloqueo HTTP, TLS inválido, host externo y permisos peligrosos | PENDIENTE |
| AND-10 | ES/EN/PT/FR de pantallas disponibles y textos largos | PENDIENTE |
| AND-11 | TalkBack, contraste, escalado de texto, teclado/orientación | PENDIENTE |
| AND-12 | Modo claro/oscuro, Android 15/16, barras y gestos | PENDIENTE |
| AND-13 | Confirmar comportamiento con WebView offline y sin reenviar compras | PENDIENTE |
| AND-14 | Firmar AAB/APK tras QA en equipo autorizado, comprobar huella y versión | BLOQUEADO POR QA |
| AND-15 | Consentimiento, privacidad, identidad visual oficial, política Play | BLOQUEADO POR QA |
Evidencia histórica: propietario confirmó Android físico y corrección visual Avisos/Idioma de 11/oct; **no trasladar esta evidencia a AND-01/02 de 1.0.3**.
Prueba automática de seguridad estática: `tests/garciloga-d05-android-release-gate.test.mjs` en PR #64.
Responsable humano de pruebas: propietario / revisor de dispositivo. Ningún token, contraseña, APK firmado o keystore debe compartirse aquí.
