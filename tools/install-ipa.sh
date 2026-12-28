#!/bin/bash
# Signiert die unsignierte Bonlito.ipa mit dem Development-Profil und installiert sie aufs iPhone X.
# Voraussetzung: ../iphone-mcp-wda/signing/bonlito.mobileprovision existiert, iPhone per USB verbunden.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WDA_DIR="$(cd "$ROOT/../iphone-mcp-wda" && pwd)"
GO="$WDA_DIR/tools/goios/ios"
UDID="${UDID:-f9fbd99fd571cf4566b208b4e59475f323c2bdfd}"
IPA="${1:-$ROOT/releases/Bonlito.ipa}"
PW="$(cat "$WDA_DIR/signing/p12pw.txt")"
PROFILE="$WDA_DIR/signing/bonlito.mobileprovision"
WORK="$ROOT/artifacts/bonlito-build"

[ -f "$IPA" ] || { echo "✗ IPA nicht gefunden: $IPA – zuerst tools/build-ipa.sh"; exit 1; }
[ -f "$PROFILE" ] || { echo "✗ $PROFILE fehlt – zuerst Profil farm-bonlito-dev anlegen (siehe README)"; exit 1; }

echo "→ Entpacke $IPA"
rm -rf "$WORK"; mkdir -p "$WORK"
ditto -x -k "$IPA" "$WORK"
APP="$WORK/Payload/Bonlito.app"
[ -d "$APP" ] || { echo "✗ Payload/Bonlito.app nicht im Archiv"; exit 1; }

echo "→ Signiere + installiere (Bundle de.bonlito.app)"
"$GO" sign app --path "$APP" --bundleid de.bonlito.app \
  --p12file "$WDA_DIR/signing/farm.p12" --p12password "$PW" \
  --profile "$PROFILE" \
  --output "$ROOT/artifacts/Bonlito-dev.ipa" --install --udid "$UDID" 2>&1 \
  | grep -v -E 'WARN|no udid' | tail -3

echo "→ Starte App"
"$GO" launch de.bonlito.app --udid "$UDID" 2>&1 | grep -v -E 'WARN|no udid' | tail -2
echo "✓ Fertig"
