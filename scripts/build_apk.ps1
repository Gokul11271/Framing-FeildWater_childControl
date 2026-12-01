<#
.SYNOPSIS
  Builds dist/FarmWater360.apk without Gradle (works fully offline).

.DESCRIPTION
  The Android shell has no third-party dependencies, so it can be built with the
  SDK tools directly: aapt2 -> javac -> d8 -> zipalign -> apksigner.
  The UI in /app is packaged as the APK's assets.

  Prefer Android Studio / Gradle if you have them:  cd android; gradle assembleDebug

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\build_apk.ps1
  powershell -ExecutionPolicy Bypass -File scripts\build_apk.ps1 -Sdk "C:\Android\Sdk" -Jdk "C:\jdk-17"
#>
param(
  [string]$Sdk = $(if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { "D:\Android\Sdk" }),
  [string]$Jdk = $(if ($env:JAVA_HOME) { $env:JAVA_HOME } else { "D:\Android\jdk-17.0.12+7" }),
  [string]$BuildTools = "35.0.0",
  [string]$Platform = "android-35"
)
$ErrorActionPreference = "Stop"

$root = Resolve-Path "$PSScriptRoot\.."
$main = "$root\android\app\src\main"
$out = "$root\android\build_direct"
$bt = "$Sdk\build-tools\$BuildTools"
$androidJar = "$Sdk\platforms\$Platform\android.jar"
$pkg = "com.farmwater360.app"

foreach ($p in @("$bt\aapt2.exe", "$bt\d8.bat", "$bt\zipalign.exe", "$bt\apksigner.bat", $androidJar, "$Jdk\bin\javac.exe")) {
  if (-not (Test-Path $p)) { throw "Missing $p - pass -Sdk / -Jdk / -BuildTools" }
}
$env:JAVA_HOME = $Jdk
$env:PATH = "$Jdk\bin;$env:PATH"

function Step($msg) { Write-Host "==> $msg" -ForegroundColor Green }
function Run($exe, [string[]]$argv) {
  # Tools print notes on stderr; judge success by exit code only (Windows PowerShell 5.1)
  $prev = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try { & $exe @argv 2>&1 | ForEach-Object { "$_" } } finally { $ErrorActionPreference = $prev }
  if ($LASTEXITCODE -ne 0) { throw "$exe failed ($LASTEXITCODE)" }
}

# Fresh intermediate folders (keystore is kept)
foreach ($d in @("gen", "obj", "dex", "apk", "res_compiled")) {
  if (Test-Path "$out\$d") { Remove-Item -Recurse -Force "$out\$d" }
  New-Item -ItemType Directory -Force "$out\$d" | Out-Null
}
New-Item -ItemType Directory -Force "$root\dist" | Out-Null

Step "Generating offline agronomy data"
Run "python" @("$root\scripts\gen_agronomy_js.py")

Step "Compiling resources"
Run "$bt\aapt2.exe" @("compile", "--dir", "$main\res", "-o", "$out\res_compiled\res.zip")

Step "Linking resources + packaging /app as assets"
# Gradle injects the package from `namespace`; aapt2 needs it in the manifest itself.
$manifest = (Get-Content -Raw -Encoding UTF8 "$main\AndroidManifest.xml") -replace '<manifest ', "<manifest package=`"$pkg`" "
[System.IO.File]::WriteAllText("$out\gen\AndroidManifest.xml", $manifest, (New-Object System.Text.UTF8Encoding $false))
Run "$bt\aapt2.exe" @("link", "-o", "$out\apk\base.apk", "-I", $androidJar,
  "--manifest", "$out\gen\AndroidManifest.xml", "--custom-package", $pkg,
  "--java", "$out\gen", "-A", "$root\app",
  "--min-sdk-version", "24", "--target-sdk-version", "35", "--version-code", "2", "--version-name", "2.0.0",
  "$out\res_compiled\res.zip")

Step "Compiling Java"
$sources = @(Get-ChildItem -Recurse "$main\java" -Filter *.java | ForEach-Object FullName) +
           @(Get-ChildItem -Recurse "$out\gen" -Filter *.java | ForEach-Object FullName)
Run "$Jdk\bin\javac.exe" (@("-source", "11", "-target", "11", "-Xlint:-options", "-encoding", "UTF-8",
  "-classpath", $androidJar, "-d", "$out\obj") + $sources)

Step "Dexing"
$classes = @(Get-ChildItem -Recurse "$out\obj" -Filter *.class | ForEach-Object FullName)
Run "$bt\d8.bat" (@("--min-api", "24", "--lib", $androidJar, "--output", "$out\dex") + $classes)

Step "Assembling APK"
Copy-Item "$out\apk\base.apk" "$out\apk\unaligned.apk"
Push-Location "$out\dex"
try { Run "$Jdk\bin\jar.exe" @("--update", "--no-manifest", "--file", "$out\apk\unaligned.apk", "classes.dex") }
finally { Pop-Location }
Run "$bt\zipalign.exe" @("-p", "-f", "4", "$out\apk\unaligned.apk", "$out\apk\aligned.apk")

Step "Signing (debug key)"
$ks = "$out\debug.keystore"
if (-not (Test-Path $ks)) {
  Run "$Jdk\bin\keytool.exe" @("-genkeypair", "-keystore", $ks, "-storepass", "android", "-keypass", "android",
    "-alias", "androiddebugkey", "-keyalg", "RSA", "-keysize", "2048", "-validity", "10000", "-dname", "CN=Android Debug,O=Android,C=US")
}
Run "$bt\apksigner.bat" @("sign", "--ks", $ks, "--ks-pass", "pass:android", "--key-pass", "pass:android",
  "--out", "$root\dist\FarmWater360.apk", "$out\apk\aligned.apk")
Run "$bt\apksigner.bat" @("verify", "$root\dist\FarmWater360.apk")

$size = [math]::Round((Get-Item "$root\dist\FarmWater360.apk").Length / 1KB)
Write-Host "Built dist\FarmWater360.apk ($size KB)" -ForegroundColor Cyan
