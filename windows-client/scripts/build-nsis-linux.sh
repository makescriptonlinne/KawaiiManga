#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
command -v makensis >/dev/null || { echo 'Falta NSIS: instala el paquete nsis (makensis).' >&2; exit 2; }
test -f anime-worker/build/libs/anime-worker-all.jar || { echo 'Falta anime-worker/build/libs/anime-worker-all.jar.' >&2; exit 2; }
test -f resources/jre/bin/java.exe || { echo 'Falta el JRE Windows en resources/jre/bin/java.exe.' >&2; exit 2; }
npm run check
npx electron-builder --win dir --x64
mkdir -p dist-1.0.22
APP_SOURCE="$(pwd)/dist-1.0.22/win-unpacked"
OUTPUT_FILE="$(pwd)/dist-1.0.22/KawaiiManga-Setup-1.0.22-x64.exe"
makensis -V2 -DAPP_SOURCE="$APP_SOURCE" -DOUTPUT_FILE="$OUTPUT_FILE" installer.nsi
printf '\nInstalador creado: %s\n' "$OUTPUT_FILE"
ls -lh "$OUTPUT_FILE"
