# Build, align and sign the Sakhi APK on Windows without Gradle.
# Needs: JDK 17+ on PATH (javac, java), Android SDK with build-tools 36.1.0 and platforms;android-35
#   (Android Studio installs the SDK at %LOCALAPPDATA%\Android\Sdk; add packages with SDK Manager or
#    sdkmanager "build-tools;36.1.0" "platforms;android-35").
# Usage:  powershell -ExecutionPolicy Bypass -File scripts\build.ps1
param(
  [string]$Sdk = $(if ($env:ANDROID_HOME) { $env:ANDROID_HOME } elseif ($env:ANDROID_SDK_ROOT) { $env:ANDROID_SDK_ROOT } else { "$env:LOCALAPPDATA\Android\Sdk" }),
  [string]$BuildTools = "36.1.0",
  [string]$Platform = "android-35",
  [string]$Pass = $env:SAKHI_KS_PASS
)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$BT = Join-Path $Sdk "build-tools\$BuildTools"
$Jar = Join-Path $Sdk "platforms\$Platform\android.jar"
$App = Join-Path $Root "app"; $B = Join-Path $Root "build\apk"; $Out = Join-Path $Root "release"
$Ks = Join-Path $Root "keystore\sakhi-release.jks"
if (-not $Pass) {
  # No default password: it comes from SAKHI_KS_PASS or is typed in (never written to any file)
  $sec = Read-Host "Keystore password for sakhi-release.jks" -AsSecureString
  $Pass = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
}
if (-not $Pass) { throw "No keystore password given (set SAKHI_KS_PASS)" }
if (-not (Test-Path "$BT\aapt2.exe")) { throw "aapt2.exe not found in $BT - install build-tools $BuildTools" }
if (-not (Test-Path $Jar)) { throw "android.jar not found at $Jar - install platforms;$Platform" }
if (-not (Test-Path $Ks)) { throw "Keystore missing: $Ks (never create a new one for updates!)" }
$man = Get-Content "$App\AndroidManifest.xml" -Raw
$Ver = [regex]::Match($man, 'android:versionName="([^"]+)"').Groups[1].Value
$js = Get-Content "$App\assets\app.js" -Raw
$JsVer = [regex]::Match($js, "var VERSION = '([^']+)'").Groups[1].Value
if ($Ver -ne $JsVer) { throw "Version mismatch: manifest $Ver vs app.js $JsVer" }
function Run($exe, [string[]]$a) { & $exe @a; if ($LASTEXITCODE -ne 0) { throw "$exe failed ($LASTEXITCODE)" } }
if (Test-Path $B) { Remove-Item -Recurse -Force $B }
New-Item -ItemType Directory -Force "$B\res","$B\classes","$B\dex","$B\gen",$Out | Out-Null
# no trailing backslash: "...\res\" would turn into an escaped quote in the Windows command line
Run "$BT\aapt2.exe" @("compile","--dir","$App\res","-o","$B\res")
$flats = Get-ChildItem "$B\res\*.flat" | ForEach-Object { $_.FullName }
Run "$BT\aapt2.exe" (@("link","-o","$B\base.apk","-I",$Jar,"--manifest","$App\AndroidManifest.xml","-A","$App\assets","--java","$B\gen") + $flats)
$srcs = Get-ChildItem -Recurse "$App\src","$B\gen" -Filter *.java | ForEach-Object { $_.FullName }
Run "javac" (@("-source","8","-target","8","-nowarn","-Xlint:-options","-encoding","UTF-8","-bootclasspath",$Jar,"-d","$B\classes") + $srcs)
$classes = Get-ChildItem -Recurse "$B\classes" -Filter *.class | ForEach-Object { $_.FullName }
Run "$BT\d8.bat" (@("--release","--min-api","24","--lib",$Jar,"--output","$B\dex") + $classes)
Copy-Item "$B\base.apk" "$B\unsigned.zip"
Add-Type -AssemblyName System.IO.Compression.FileSystem
$z = [System.IO.Compression.ZipFile]::Open("$B\unsigned.zip", "Update")
[void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z, "$B\dex\classes.dex", "classes.dex")
$z.Dispose()
Run "$BT\zipalign.exe" @("-f","-p","4","$B\unsigned.zip","$B\aligned.apk")
$Apk = Join-Path $Out "Sakhi-Period-Tracker-v$Ver.apk"
Run "$BT\apksigner.bat" @("sign","--ks",$Ks,"--ks-pass","pass:$Pass","--key-pass","pass:$Pass","--ks-key-alias","sakhi","--v1-signing-enabled","false","--v2-signing-enabled","true","--v3-signing-enabled","true","--out",$Apk,"$B\aligned.apk")
Remove-Item -ErrorAction SilentlyContinue "$Apk.idsig"
Run "$BT\apksigner.bat" @("verify","--print-certs",$Apk)
Run "$BT\aapt2.exe" @("dump","permissions",$Apk)
(Get-FileHash $Apk -Algorithm SHA256).Hash.ToLower()
Write-Host "Built $Apk"
