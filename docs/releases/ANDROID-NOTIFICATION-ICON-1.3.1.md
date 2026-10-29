# APK Android 1.3.1 · logotipo en notificaciones

- PR: https://github.com/Garciloga/codezero/pull/299
- Rama: `fix/android-notification-icon-20261029`
- Corrección: icono monocromático G en barra de estado, avisos FCM y recordatorios, incluida la vista bloqueada.
- Incremento nativo: `versionCode=12`, `versionName=1.3.1`.

## Compilación local en Windows (no depende de GitHub Actions)

Abrir PowerShell dentro de una copia local del repositorio `codezero`:

```powershell
git fetch origin fix/android-notification-icon-20261029
git switch fix/android-notification-icon-20261029
git pull --ff-only origin fix/android-notification-icon-20261029
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-garciloga-android-1.3.1.ps1
```

Necesita Android Studio SDK Platform 36 + Build-tools 36.0.0, un JDK **17 o 21**, y acceso a Internet para obtener Gradle. El script comprueba los JDK instalados y elige Java 17 o 21 en esta sesión, aunque el Java global en PATH sea 25. Java 25 no es compatible con Gradle 8.13 (Gradle admite Java 25 para ejecución desde 9.1). Si no encuentra uno compatible, detiene el proceso e indica instalar Temurin JDK 17. El script verifica los recursos, compila `assembleDebug`, ejecuta Android Lint y copia el resultado a `Downloads\Garciloga-Android-1.3.1-debug.apk`. No pide credenciales, no altera producción, no publica y no desinstala datos del teléfono.

Opcionalmente, en un PC con exactamente un dispositivo Android autorizado por USB y con `adb`:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-garciloga-android-1.3.1.ps1 -Install
```

Si la APK instalada tiene una firma distinta de la firma debug local, Android rechazará una instalación de actualización; no eliminar datos automáticamente. El cambio **no aparecerá en el teléfono** sin instalar una APK compatible y recibir una notificación nueva.

## Bloqueo de CI observado

El workflow `Garciloga Android APK (test)` en el PR #299 finalizó `failure` en los intentos 1 y 2 del run 40837873138, sin pasos ejecutados ni logs de Gradle y sin artefactos. El problema puede estar en la disponibilidad o configuración de GitHub Actions: el estado no demuestra un fallo de compilación del código. Revisa el aviso del workflow y la disponibilidad de minutos / facturación antes de reintentarlo.
