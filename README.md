# Bonlito – iPhone-App

Kleine native WebView-App fürs iPhone: lädt die Bonlito-Demo-Web-App auf dem Mac
(`http://100.79.9.93:3000`, im Tailnet erreichbar). Bundle-ID `de.bonlito.app`,
Icon aus `bonlito/marke/Bonlito-App.png`.

## Bauen (GitHub Actions, ohne lokales Xcode)

```bash
tools/build-ipa.sh     # triggert .github/workflows/ios-ipa.yml, lädt releases/Bonlito.ipa
```

Der Workflow baut auf `macos-26-intel` mit `expo prebuild` + `xcodebuild` eine
unsignierte IPA und legt sie im Release `ipa-latest` ab.

## Signieren + Installieren (Mac, iPhone per USB)

In `../iphone-mcp-wda/`:

```bash
# einmalig: Profil farm-bonlito-dev für de.bonlito.app anlegen
./tools/goios/ios sign provision appstoreconnect \
  --bundleid de.bonlito.app --bundle-name "Bonlito" \
  --profile-name farm-bonlito-dev --certificate-id WF5XKA5YCK \
  --asc-key-id "$ASC_KEY_ID" --asc-issuer-id "$ASC_ISSUER_ID" \
  --asc-private-key "signing/AuthKey_${ASC_KEY_ID}.p8" \
  --profile-output signing/bonlito.mobileprovision \
  --udid=f9fbd99fd571cf4566b208b4e59475f323c2bdfd

# IPA signieren + installieren
../bonlito-app/tools/install-ipa.sh
```

Die App lädt die Demo-Web-App nur, wenn der Demo-Server auf dem Mac läuft
(`bonlito`-Projekt, `npm start` bzw. `npm run dev`) und Tailscale auf dem iPhone aktiv ist.
