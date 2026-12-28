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
./setup-signing.sh        # legt u. a. farm-bonlito-dev für de.bonlito.app an (überspringt Vorhandenes)
```

Dann im `bonlito-app`-Projekt:

```bash
tools/install-ipa.sh      # signiert releases/Bonlito.ipa mit farm.p12 + bonlito.mobileprovision,
                          # installiert auf dem iPhone X und startet die App
```

Die App lädt die Demo-Web-App nur, wenn der Demo-Server auf dem Mac läuft
(`bonlito`-Projekt, `npm start` bzw. `npm run dev`) und Tailscale auf dem iPhone aktiv ist.
