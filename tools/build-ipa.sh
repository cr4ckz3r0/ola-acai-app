#!/bin/bash
# Baut die Bonlito-IPA in der GitHub-Actions-Cloud (macos-26, ohne Signierung) und lädt sie nach releases/Bonlito.ipa.
# Usage: tools/build-ipa.sh
# Voraussetzung: Branch bonlito-app in cr4ckz3r0/ola-acai-app (GitHub-Token in der Keychain).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIST="$ROOT/releases"
REPO="cr4ckz3r0/ola-acai-app"
BRANCH="bonlito-app"
OUT="$DIST/Bonlito.ipa"

TOKEN="$(printf 'protocol=https\nhost=github.com\n\n' | git credential fill 2>/dev/null | sed -n 's/^password=//p')"
[ -n "$TOKEN" ] || { echo "✗ Kein GitHub-Token in der macOS-Keychain gefunden"; exit 1; }
API="https://api.github.com/repos/$REPO"
AUTH=(-H "Authorization: token $TOKEN" -H "Accept: application/vnd.github+json")

cd "$ROOT"
# Build-Artefakte (artifacts/, releases/) dürfen uncommittet bleiben; sie werden nicht gepusht.
DIRTY="$(git status --porcelain -- . ':(exclude)artifacts' ':(exclude)releases')"
if [ -n "$DIRTY" ]; then
  echo "✗ Uncommittete Änderungen im App-Repo – bitte erst committen:"; echo "$DIRTY"; exit 2
fi

git fetch -q origin "$BRANCH"
LOCAL="$(git rev-parse HEAD)"; REMOTE="$(git rev-parse "origin/$BRANCH")"
if [ "$LOCAL" != "$REMOTE" ]; then
  echo "→ Pushe $(git rev-list --count "$REMOTE..$LOCAL") Commit(s) nach origin/$BRANCH …"
  git push -q origin "$BRANCH"
fi

RUN_ID=""
for _ in $(seq 1 10); do
  RUN_ID="$(curl -fsS "${AUTH[@]}" "$API/actions/workflows/ios-ipa.yml/runs?branch=$BRANCH&per_page=10" \
    | python3 -c "import sys,json; sha='$LOCAL'; rs=json.load(sys.stdin).get('workflow_runs',[]); m=[r for r in rs if r['head_sha']==sha]; print(m[0]['id'] if m else '')" 2>/dev/null || true)"
  [ -n "$RUN_ID" ] && break
  sleep 2
done
if [ -z "$RUN_ID" ]; then
  echo "→ Starte Workflow manuell …"
  curl -fsS "${AUTH[@]}" -X POST "$API/actions/workflows/ios-ipa.yml/dispatches" -d "{\"ref\":\"$BRANCH\"}" >/dev/null
  sleep 3
  RUN_ID="$(curl -fsS "${AUTH[@]}" "$API/actions/workflows/ios-ipa.yml/runs?branch=$BRANCH&per_page=5" \
    | python3 -c "import sys,json; rs=json.load(sys.stdin).get('workflow_runs',[]); m=[r for r in rs if r['head_sha']=='$LOCAL']; print(m[0]['id'] if m else '')")"
fi
[ -n "$RUN_ID" ] || { echo "✗ Kein Workflow-Run gefunden"; exit 1; }
echo "→ Workflow-Run #$RUN_ID für Commit ${LOCAL:0:7} läuft (ca. 5–8 Min.) …"

while :; do
  INFO="$(curl -fsS "${AUTH[@]}" "$API/actions/runs/$RUN_ID" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d['status'], d['conclusion'] or '-')")"
  STATUS="${INFO%% *}"; CONCL="${INFO##* }"
  if [ "$STATUS" = "completed" ]; then break; fi
  sleep 20
done
echo "→ Run beendet: $CONCL"
if [ "$CONCL" != "success" ]; then
  echo "✗ Build fehlgeschlagen – Log: https://github.com/$REPO/releases/tag/bonlito-build-log"
  exit 1
fi

echo "→ Lade IPA herunter …"
mkdir -p "$DIST"
ASSET_URL="$(curl -fsS "${AUTH[@]}" "$API/releases/tags/bonlito-ipa-latest" \
  | python3 -c "import sys,json; [print(a['url']) for a in json.load(sys.stdin).get('assets',[]) if a['name']=='Bonlito.ipa']")"
[ -n "$ASSET_URL" ] || { echo "✗ Kein IPA-Asset im Release ipa-latest"; exit 1; }
curl -fsSL -H "Authorization: token $TOKEN" -H "Accept: application/octet-stream" "$ASSET_URL" -o "$OUT"
echo "✓ IPA gespeichert: $OUT ($(du -h "$OUT" | cut -f1))"
