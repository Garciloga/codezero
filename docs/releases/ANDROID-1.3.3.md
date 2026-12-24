# Android 1.3.3 (`versionCode` 14)

**Cambio:** la pantalla de arranque, el panel sin conexión y la barra superior usan la G oficial. No cambian permisos, dominio ni inicio de sesión.

## Compilar e instalar (Windows)

Requisitos: Android SDK 36, Build-tools 36.0.0 y JDK 17 o 21. Desde la raíz del repositorio, en `main` actualizado:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-garciloga-android-1.3.3.ps1
```

Deja `Garciloga-Android-1.3.3-debug.apk` en Descargas y muestra su SHA-256. Con un teléfono autorizado por USB, añade `-Install`.

Usa la misma computadora con la que se compiló la 1.3.2: Android solo actualiza si la firma coincide. La APK que genera GitHub Actions lleva otra firma y sirve para comprobar que compila, no para actualizar. Si Android rechaza la firma, no desinstales sin revisar antes qué datos locales se perderían.

## Comprobar en el teléfono

- [ ] Ajustes > Apps muestra 1.3.3.
- [ ] Al abrir en modo claro: G oficial sobre marfil.
- [ ] Al abrir en modo oscuro: G oficial en un círculo marfil.
- [ ] Sin conexión: la misma G en su círculo.
- [ ] La sesión sigue iniciada después de actualizar.

## Sin hacer

Es una APK de depuración. La firma de distribución y Google Play siguen pendientes; `/descargas` no ofrece esta versión.
