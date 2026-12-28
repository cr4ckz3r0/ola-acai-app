# Bonlito – iPhone-App

Kleine native WebView-App fürs iPhone: lädt die **funktionale Gast-App** der Bonlito-Web-App
(`/app` auf dem Demo-Server, `http://100.79.9.93:3000/app` im Tailnet, Rückfall auf
`http://192.168.188.32:3000/app` im WLAN). Kein Landingpage-Wrapper: die App startet direkt
mit Punktekarte, „Karte holen“, QR-Code, Profil und Vorbestellung – gestaltet mit dem
Bonlito App Design System. Bundle-ID `de.bonlito.app`, Icon aus `bonlito/marke/Bonlito-App.png`.

## Bauen (GitHub Actions, ohne lokales Xcode)

```bash
tools/build-ipa.sh     # triggert .github/workflows/ios-ipa.yml, lädt releases/Bonlito.ipa
```

Der Workflow baut auf `macos-26-intel` mit `expo prebuild` + `xcodebuild` eine
unsignierte IPA und legt sie im Release `bonlito-ipa-latest` ab (Branch `bonlito-app`
im Repo `cr4ckz3r0/ola-acai-app`).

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

Die App lädt die Gast-App nur, wenn der Demo-Server auf dem Mac läuft
(`bonlito`-Projekt, `npm start`) und das iPhone per Tailscale oder im gleichen WLAN verbunden ist.
Beim ersten Start erscheint die Willkommensseite mit „Karte holen“; danach bleibt die Karte
in der App gespeichert (Cookie der WebView).
