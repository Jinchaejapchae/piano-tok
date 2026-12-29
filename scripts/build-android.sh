#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
ANDROID_SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/opt/android-sdk}}"
BUILD_TOOLS="$(ls -d "$ANDROID_SDK"/build-tools/* | sort -V | tail -n 1)"
PLATFORM_JAR="$ANDROID_SDK/platforms/android-35/android.jar"
if [ ! -f "$PLATFORM_JAR" ]; then
  PLATFORM_JAR="$(ls "$ANDROID_SDK"/platforms/android-*/android.jar | sort -V | tail -n 1)"
fi

echo "[PianoTok] 1/4 Building web core (PIANOTOK_INCLUDE_PRIVATE=${PIANOTOK_INCLUDE_PRIVATE:-0})..."
(cd "$ROOT_DIR/web" && npm run build)

echo "[PianoTok] 2/4 Syncing web/dist -> android/app/src/main/assets/www..."
node "$SCRIPT_DIR/sync-web.mjs"

# Ensure launcher icon exists in Android res/mipmap-xxxhdpi
mkdir -p "$ROOT_DIR/android/app/src/main/res/mipmap-xxxhdpi"
cp "$ROOT_DIR/web/public/icons/icon-512.png" "$ROOT_DIR/android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png"

echo "[PianoTok] 3/4 Compiling & packaging APK via local Android SDK ($BUILD_TOOLS)..."
BUILD_DIR="$ROOT_DIR/android/app/build/sdk-apk"
rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR/gen" "$BUILD_DIR/obj" "$BUILD_DIR/dex" "$BUILD_DIR/res-compiled"

"$BUILD_TOOLS/aapt2" compile --dir "$ROOT_DIR/android/app/src/main/res" -o "$BUILD_DIR/res-compiled/res.zip"
"$BUILD_TOOLS/aapt2" link \
  -I "$PLATFORM_JAR" \
  --manifest "$ROOT_DIR/android/app/src/main/AndroidManifest.xml" \
  -R "$BUILD_DIR/res-compiled/res.zip" \
  -A "$ROOT_DIR/android/app/src/main/assets" \
  --java "$BUILD_DIR/gen" \
  -o "$BUILD_DIR/unsigned.apk"

javac --release 17 -cp "$PLATFORM_JAR" -d "$BUILD_DIR/obj" \
  "$ROOT_DIR/android/app/src/main/java/com/pianotok/app/MainActivity.java" \
  "$BUILD_DIR/gen/com/pianotok/app/R.java"

CLASS_FILES=()
while IFS= read -r f; do CLASS_FILES+=("$f"); done < <(find "$BUILD_DIR/obj" -name '*.class')
"$BUILD_TOOLS/d8" --lib "$PLATFORM_JAR" --min-api 26 --output "$BUILD_DIR/dex" "${CLASS_FILES[@]}"

(cd "$BUILD_DIR/dex" && zip -q "$BUILD_DIR/unsigned.apk" classes.dex)
"$BUILD_TOOLS/zipalign" -f -p 4 "$BUILD_DIR/unsigned.apk" "$BUILD_DIR/aligned.apk"

KEYSTORE="$ROOT_DIR/android/debug.keystore"
if [ ! -f "$KEYSTORE" ]; then
  keytool -genkeypair -v -keystore "$KEYSTORE" -storepass android -alias androiddebugkey \
    -keypass android -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=PianoTok Debug,O=PianoTok,C=KR" >/dev/null 2>&1
fi

mkdir -p "$ROOT_DIR/dist-packages"
OUT_APK="$ROOT_DIR/dist-packages/PianoTok-android.apk"
"$BUILD_TOOLS/apksigner" sign --ks "$KEYSTORE" --ks-pass pass:android \
  --key-pass pass:android --out "$OUT_APK" "$BUILD_DIR/aligned.apk"

echo "[PianoTok] 4/4 Verifying APK signature & contents..."
"$BUILD_TOOLS/apksigner" verify "$OUT_APK"
ls -lh "$OUT_APK"
echo "[PianoTok] Done -> $OUT_APK"
