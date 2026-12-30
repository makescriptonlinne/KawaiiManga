#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SDK_ROOT="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-$HOME/.android-sdk}}"
TOOLS="${ANDROID_BUILD_TOOLS_VERSION:-37.0.0}"
export ANDROID_HOME="$SDK_ROOT"
export ANDROID_SDK_ROOT="$SDK_ROOT"

if [ -z "${JAVA_HOME:-}" ] || [ ! -x "$JAVA_HOME/bin/javac" ]; then
  JAVA_HOME=""
  for candidate in "$HOME"/.local/jdks/* /usr/lib/jvm/*; do
    if [ -x "$candidate/bin/javac" ]; then JAVA_HOME="$candidate"; break; fi
  done
  if [ -z "$JAVA_HOME" ]; then
    echo "No se encontró un JDK completo (javac); instala JDK 17 o superior." >&2
    exit 1
  fi
  export JAVA_HOME
fi
export PATH="$JAVA_HOME/bin:$PATH"

if [ ! -x "$ROOT/gradlew" ]; then
  echo "No se encontró gradlew. Usa la distribución Gradle 9.6 o genera el wrapper desde settings.gradle." >&2
  exit 1
fi

"$ROOT/gradlew" --no-daemon --stacktrace assembleDebug

APK_IN="$ROOT/app/build/outputs/apk/debug/app-debug.apk"
APK_OUT="$ROOT/KawaiiManga-1.0.11-anime-player.apk"
APKSIGNER="$SDK_ROOT/build-tools/$TOOLS/apksigner"
if [ ! -f "$APK_IN" ]; then
  echo "Gradle terminó sin generar el APK esperado: $APK_IN" >&2
  exit 1
fi
cp "$APK_IN" "$APK_OUT"
if [ -x "$APKSIGNER" ]; then
  "$APKSIGNER" verify --print-certs "$APK_OUT" | head -8
else
  echo "Aviso: no se encontró apksigner para verificar la firma." >&2
fi
ls -lh "$APK_OUT"
echo "APK generado: $APK_OUT"
SOURCE_OUT="$ROOT/KawaiiManga-1.0.11-source.zip"
python3 - "$ROOT" "$SOURCE_OUT" <<'PY'
import pathlib, sys, zipfile
root = pathlib.Path(sys.argv[1]).resolve()
destination = pathlib.Path(sys.argv[2]).resolve()
excluded = {'.git', '.gradle', '.idea', 'build', 'captures', 'out'}
with zipfile.ZipFile(destination, 'w', zipfile.ZIP_DEFLATED) as archive:
    for path in sorted(root.rglob('*')):
        if not path.is_file() or path.resolve() == destination:
            continue
        relative = path.relative_to(root)
        if any(part in excluded for part in relative.parts):
            continue
        if path.suffix.lower() in {'.apk', '.aab', '.class', '.zip'}:
            continue
        if path.name == 'local.properties':
            continue
        archive.write(path, relative.as_posix())
with zipfile.ZipFile(destination) as archive:
    bad = archive.testzip()
    if bad:
        raise SystemExit(f'ZIP dañado: {bad}')
    print(f'Código fuente empaquetado: {destination} ({len(archive.namelist())} archivos)')
PY
