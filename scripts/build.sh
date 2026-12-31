#!/usr/bin/env bash
# Build, align and sign the Sakhi APK without Gradle.
# Needs: JDK 17+ (javac, keytool), Android SDK with build-tools 36.1.0 and platforms;android-35.
#   ANDROID_HOME   Android SDK folder (default: ~/Android/Sdk)
#   BUILD_TOOLS    build-tools version (default: 36.1.0)  -- do NOT use 34.x d8 with JDK 21 (crashes)
#   PLATFORM       platform folder name (default: android-35)
#   SAKHI_KS_PASS  keystore + key password (required: asked for if not set; there is no default)
# Output: release/Sakhi-Period-Tracker-v<version>.apk
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SDK="${ANDROID_HOME:-$HOME/Android/Sdk}"
BT="$SDK/build-tools/${BUILD_TOOLS:-36.1.0}"
JAR="$SDK/platforms/${PLATFORM:-android-35}/android.jar"
PASS="${SAKHI_KS_PASS:-}"
if [ -z "$PASS" ]; then read -r -s -p "Keystore password for sakhi-release.jks: " PASS; echo; fi
[ -n "$PASS" ] || { echo "No keystore password given (set SAKHI_KS_PASS)"; exit 1; }
KS="$ROOT/keystore/sakhi-release.jks"
APP="$ROOT/app"; B="$ROOT/build/apk"; OUT="$ROOT/release"
[ -x "$BT/aapt2" ] || { echo "aapt2 not found in $BT"; exit 1; }
[ -f "$JAR" ] || { echo "android.jar not found at $JAR"; exit 1; }
VER=$(grep -o 'android:versionName="[^"]*"' "$APP/AndroidManifest.xml" | cut -d'"' -f2)
JSVER=$(grep -o "var VERSION = '[^']*'" "$APP/assets/app.js" | cut -d"'" -f2)
[ "$VER" = "$JSVER" ] || { echo "Version mismatch: manifest $VER vs app.js $JSVER"; exit 1; }
rm -rf "$B"; mkdir -p "$B/res" "$B/classes" "$B/dex" "$OUT"
"$BT/aapt2" compile --dir "$APP/res" -o "$B/res/"
"$BT/aapt2" link -o "$B/base.apk" -I "$JAR" --manifest "$APP/AndroidManifest.xml" -A "$APP/assets" --java "$B/gen" "$B"/res/*.flat
javac -source 8 -target 8 -nowarn -Xlint:-options -encoding UTF-8 -bootclasspath "$JAR" -d "$B/classes" $(find "$APP/src" "$B/gen" -name '*.java')
"$BT/d8" --release --min-api 24 --lib "$JAR" --output "$B/dex" $(find "$B/classes" -name '*.class')
cp "$B/base.apk" "$B/unsigned.apk"; (cd "$B/dex" && zip -q -j ../unsigned.apk classes.dex)
"$BT/zipalign" -f -p 4 "$B/unsigned.apk" "$B/aligned.apk"
[ -f "$KS" ] || { echo "Keystore missing: $KS  (never create a new one for updates!)"; exit 1; }
APK="$OUT/Sakhi-Period-Tracker-v$VER.apk"
"$BT/apksigner" sign --ks "$KS" --ks-pass "pass:$PASS" --key-pass "pass:$PASS" --ks-key-alias sakhi \
  --v1-signing-enabled false --v2-signing-enabled true --v3-signing-enabled true --out "$APK" "$B/aligned.apk"
rm -f "$APK.idsig"
"$BT/apksigner" verify --print-certs "$APK" | grep -E "SHA-256|DN"
"$BT/aapt2" dump permissions "$APK"
sha256sum "$APK"
echo "Built $APK"
