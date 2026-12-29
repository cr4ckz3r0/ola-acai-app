# Bonlito – iPhone-App

Kleine native WebView-App fürs iPhone: lädt die **funktionale Gast-App** live von
`https://bonlito.de/app`. Kein Landingpage-Wrapper: die App startet direkt mit Anmeldung
bzw. Registrierung, „Meine Läden“, QR-Scanner, Punktekarte, QR-Code, Profil und
Vorbestellung – gestaltet mit dem Bonlito App Design System. Bundle-ID `de.bonlito.app`,
Icon aus `bonlito/marke/Bonlito-App.png`.

Die App ist eine generische Hülle. Läden, Karten, QR-Codes und Anmeldungen liegen auf
`bonlito.de`; neue Läden oder Kunden sind reine Serverdaten und brauchen kein App-Update.
Die Produktionsadresse ist fest `https://bonlito.de/app` (im Workflow über
`EXPO_PUBLIC_BONLITO_URL` gesetzt). Der Wechsel von den früheren Mac-Testservern auf
Produktion war einmalig; lokale/Tailscale-Adressen gehören nicht mehr in den App-Code.

Die WebView sperrt Doppeltipp- und Pinch-Zoom, Textauswahl und das iOS-Kontextmenü
(langer Druck auf Links, Bilder oder Text). Den Kartencode kopiert man in der App über
den Knopf „Kartencode kopieren“. Pull-to-Refresh ist aus: Hochscrollen lädt die Seite
nicht neu. Der Zurück-Wisch vom linken Rand ist aktiv; Unterseiten wie „Karte
wiederherstellen“ oder das Impressum haben zusätzlich einen Zurück-Link.

Der Marken-Splash erscheint nur beim Kaltstart. Beim Wechsel zwischen den Tabs
(Start, Karte, Vorbestellen, Profil) zeigt die Seite sofort Skeletons und tauscht den
Inhalt im Hintergrund, ohne die WebView neu zu laden. Der QR-Scanner läuft nativ über
`expo-camera` (`CameraView`, nur QR-Codes) und schickt den gescannten Code über die
WebView-Bridge (`window.ReactNativeWebView.postMessage({ type: "bonlito:scan" })` →
`window.__bonlitoScanResult(code)`) an die Seite zurück. Die Kamera-Berechtigung wird
beim ersten Öffnen des Scanners abgefragt.

Die Anmeldung mit Google/Apple läuft in der nativen App über
`ASWebAuthenticationSession` (`?app=1` → `/app/anmelden/<anbieter>`); der Server schickt
danach einen Einmal-Code an `bonlito://anmelden?code=…`, den die App unter
`/app/anmelden/uebernehmen?code=…` einlöst.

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

Die App braucht nur eine Internetverbindung zu `https://bonlito.de`; ein lokaler Server
oder Tailscale ist nicht mehr nötig. Beim ersten Start erscheint die Anmeldung bzw.
Registrierung; danach bleiben Konto und Läden in der App gespeichert (Cookies der WebView).
