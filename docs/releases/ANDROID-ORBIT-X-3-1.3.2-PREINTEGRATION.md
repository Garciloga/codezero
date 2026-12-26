# Garciloga Android 1.3.2 — previo a integración

PR maestro #302 (DRAFT). Incluye la G oficial de PR #299 y las acciones de notificaciones: abrir reto, responder y posponer 20 minutos.

**La APK 1.3.1 aprobada se conserva, sin reemplazos.** Aún no existe una APK 1.3.2 verificada.

En PowerShell dentro del repositorio actualizado a la rama `feat/orbit-x-3-integral-home-20261029`:

```powershell
git fetch origin feat/orbit-x-3-integral-home-20261029
git switch feat/orbit-x-3-integral-home-20261029
git pull --ff-only origin feat/orbit-x-3-integral-home-20261029
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-garciloga-android-1.3.2.ps1
```

Requiere Android SDK 36, Build Tools 36.0.0, JDK 17/21, Gradle Wrapper verificado. Ejecución: tests de iconografía y accesos de notificación, assembleDebug y lintDebug, copia al directorio Descargas como Garciloga-Android-1.3.2-debug.apk y muestra SHA256. Con `-Install` solo intenta actualizar el único dispositivo ADB autorizado. Si falla la firma: **no desinstalar ni borrar datos**.

No aplicar migraciones, no fusionar, no desplegar a producción. Validar en teléfono las acciones y la pantalla bloqueada cuando exista una APK compilada.
