[CmdletBinding()]
param([switch]$Install)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$android = Join-Path $repo 'mobile\android'
$gradleFile = Join-Path $android 'app\build.gradle.kts'
$gradleText = Get-Content -Raw -Path $gradleFile
if (-not $gradleText.Contains('versionName = "1.3.3"') -or
    -not $gradleText.Contains('versionCode = 14') -or
    -not (Test-Path (Join-Path $android 'app\src\main\res\drawable\ic_stat_garciloga.xml'))) {
    throw 'El checkout actual no contiene los cambios Android 1.3.3.'
}

# Find Android SDK 36 without altering system-wide settings.
$candidates = @($env:ANDROID_HOME, $env:ANDROID_SDK_ROOT)
if ($env:LOCALAPPDATA) {
    $candidates += (Join-Path $env:LOCALAPPDATA 'Android\Sdk')
}
$sdk = $candidates | Where-Object {
    $_ -and (Test-Path (Join-Path $_ 'platforms\android-36\android.jar')) -and
    (Test-Path (Join-Path $_ 'build-tools\36.0.0'))
} | Select-Object -First 1
if (-not $sdk) {
    throw 'Falta Android SDK Platform 36 o Build-tools 36.0.0. Instálalos en Android Studio > SDK Manager.'
}
$env:ANDROID_HOME = $sdk
$env:ANDROID_SDK_ROOT = $sdk

# Gradle 8.13 cannot run on Java 25. A Java executable on PATH alone is
# insufficient: inspect the version and select a compatible JDK for this process.
function Get-JavaMajor([string]$homePath) {
    if (-not $homePath) { return $null }
    $exe = Join-Path $homePath 'bin\java.exe'
    if (-not (Test-Path $exe)) { return $null }
    $proc = New-Object System.Diagnostics.Process
    try {
        $proc.StartInfo.FileName = $exe
        $proc.StartInfo.Arguments = '-version'
        $proc.StartInfo.UseShellExecute = $false
        $proc.StartInfo.RedirectStandardError = $true
        $proc.StartInfo.RedirectStandardOutput = $true
        if (-not $proc.Start()) { return $null }
        $info = $proc.StandardError.ReadToEnd() + [Environment]::NewLine + $proc.StandardOutput.ReadToEnd()
        $proc.WaitForExit()
        if ($proc.ExitCode -ne 0) { return $null }
        if ($info -match 'version\s+"(\d+)') { return [int]$Matches[1] }
        return $null
    } catch {
        return $null
    } finally {
        $proc.Dispose()
    }
}

$javaHomes = @()
if ($env:JAVA_HOME) { $javaHomes += $env:JAVA_HOME }
if ($env:ProgramFiles) {
    $javaHomes += (Join-Path $env:ProgramFiles 'Android\Android Studio\jbr')
    foreach ($vendor in @('Eclipse Adoptium', 'Microsoft', 'Java', 'Zulu')) {
        $vendorDir = Join-Path $env:ProgramFiles $vendor
        if (Test-Path $vendorDir) {
            $javaHomes += @(Get-ChildItem -LiteralPath $vendorDir -Directory -ErrorAction SilentlyContinue |
                Select-Object -ExpandProperty FullName)
        }
    }
}
$javaCommand = Get-Command java.exe -ErrorAction SilentlyContinue
if ($javaCommand) {
    $javaHomes += (Split-Path -Parent (Split-Path -Parent $javaCommand.Source))
}
$selectedJava = $null
foreach ($requiredMajor in @(17, 21)) {
    foreach ($homePath in @($javaHomes | Select-Object -Unique)) {
        if ((Get-JavaMajor $homePath) -eq $requiredMajor) {
            $selectedJava = $homePath
            break
        }
    }
    if ($selectedJava) { break }
}
if (-not $selectedJava) {
    throw 'No se encontró un JDK compatible (17 o 21). Java 25 no funciona con Gradle 8.13. Instala JDK 17 (Temurin) o el JBR 21 de Android Studio y vuelve a ejecutar el script.'
}
$env:JAVA_HOME = $selectedJava
$env:PATH = (Join-Path $selectedJava 'bin') + ';' + $env:PATH
Write-Host ("Gradle 8.13 usará Java {0}: {1}" -f (Get-JavaMajor $selectedJava), $selectedJava) -ForegroundColor Green

Write-Host '[1/4] Revisando el branding de las notificaciones...' -ForegroundColor Cyan
$node = Get-Command node.exe -ErrorAction SilentlyContinue
if ($node) {
    Push-Location $repo
    try {
        & node.exe --test 'tests/android-notification-branding.test.mjs'
        if ($LASTEXITCODE -ne 0) { throw 'Falló la prueba de branding Android.' }
        & node.exe --test 'tests/orbit-x-3-android-quick-actions.test.mjs'
        if ($LASTEXITCODE -ne 0) { throw 'Falló la prueba de acciones nativas Android.' }
        & node.exe --test 'tests/garciloga-proposal-f-brand.test.mjs'
        if ($LASTEXITCODE -ne 0) { throw 'Falló la prueba del logo oficial.' }
    } finally { Pop-Location }
} else {
    Write-Warning 'Node.js no está disponible; se ejecutará la compilación y Android Lint.'
}

Write-Host '[2/4] Preparando el Gradle Wrapper oficial verificado...' -ForegroundColor Cyan
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $android 'tools\prepare-wrapper.ps1')
if ($LASTEXITCODE -ne 0) { throw 'No se pudo verificar el Gradle Wrapper.' }

Write-Host '[3/4] Compilando APK debug 1.3.3 + Android Lint...' -ForegroundColor Cyan
Push-Location $android
try {
    # Gradle Wrapper honors JAVA_HOME already set above. Do NOT pass a -D
    # value containing Program Files through a .bat invocation: Windows
    # PowerShell 5.1 splits/quotes it and Gradle treats task names as a path.
    & (Join-Path $android 'gradlew.bat') '--no-daemon' ':app:assembleDebug' ':app:lintDebug'
    if ($LASTEXITCODE -ne 0) { throw 'Gradle no terminó correctamente. No se publicó ningún APK.' }
} finally { Pop-Location }

$apk = Join-Path $android 'app\build\outputs\apk\debug\app-debug.apk'
if (-not (Test-Path $apk)) { throw 'Gradle terminó sin generar el APK esperado.' }
$downloads = Join-Path $env:USERPROFILE 'Downloads'
if (-not (Test-Path $downloads)) { New-Item -ItemType Directory -Path $downloads | Out-Null }
$dest = Join-Path $downloads 'Garciloga-Android-1.3.3-debug.apk'
Copy-Item -Path $apk -Destination $dest -Force

Write-Host '[4/4] APK generada y copiada:' -ForegroundColor Green
Write-Host $dest
Write-Host ('SHA-256: ' + (Get-FileHash -Path $dest -Algorithm SHA256).Hash)
Write-Warning 'Es una APK debug. Para distribución pública, usa firma release y pruebas en un Android físico.'

if ($Install) {
    $adbCommand = Get-Command adb.exe -ErrorAction SilentlyContinue
    $adbPath = if ($adbCommand) { $adbCommand.Source } else { Join-Path $sdk 'platform-tools\adb.exe' }
    if (-not (Test-Path $adbPath)) { throw 'APK compilada, pero falta adb. Instala Android SDK Platform-Tools.' }
    $deviceLines = @(& $adbPath devices)
    $deviceCount = @($deviceLines | Where-Object { $_ -match '^[^\s]+\s+device$' }).Count
    if ($deviceCount -ne 1) {
        throw "APK compilada. Para instalar, conecta exactamente un teléfono autorizado por USB (detectados: $deviceCount)."
    }
    & $adbPath install -r $dest
    if ($LASTEXITCODE -ne 0) {
        throw 'No se instaló la APK. Una firma diferente requiere recuperar la clave original; no desinstales ni borres datos automáticamente.'
    }
    Write-Host 'APK 1.3.3 instalada correctamente en el dispositivo conectado.' -ForegroundColor Green
}
