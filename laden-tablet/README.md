# OLA Laden – Tablet-App (Android)

Eigenständige App für das Laden-Tablet:

1. **Bestellungen:** zeigt neue App-Vorbestellungen aus dem Cockpit-Bestellpostfach in Echtzeit (Poll alle 4 s), klingelt + vibriert bei neuen Bestellungen und erlaubt Annehmen → Abholbereit → Abgeholt sowie Stornieren.
2. **Code scannen:** scannt den Stempel-QR-Code aus der OLA-App (oder Apple Wallet) per Kamera oder Eingabe der Kartennummer. Zeigt Punkte, Belohnung, Guthaben und Coupons und bucht Punkte / Belohnung / Guthaben direkt über die Admin-API von `ola-acai.de`.

Bezahlt wird weiter am Tresen / Flatpay-Terminal – die App bucht nichts ab.

## Einrichtung auf dem Tablet

1. APK installieren (Release „android-latest“ im GitHub-Repo `cr4ckz3r0/ola-acai-app` oder per `adb install OLA-Laden.apk`). Paket-ID: `de.olaacai.laden`.
2. Beim ersten Start eintragen:
   - **Laden-Adresse (Cockpit):** z. B. `http://192.168.8.9:8787` oder `http://MacBook-Pro-von-Leonardo.local:8787` (muss vom Tablet im gleichen WLAN erreichbar sein, Cockpit läuft mit `--host 0.0.0.0`).
   - **Laden-Schlüssel:** aus dem Cockpit unter *Einstellungen → Laden-Bestellpostfach*.
   - **Admin-Schlüssel (optional, für Stempelkarte):** von `ola-acai.de` (auf dem Server in `/root/acai/creds/ola-admin.txt`).
3. Kamera erlauben, Ton ist standardmäßig an. Das Tablet hält den Bildschirm wach, solange die App offen ist.

## Bauen

- Automatisch per GitHub Actions (`.github/workflows/android-apk.yml`) bei Änderungen unter `laden-tablet/**` oder manuell starten. Ergebnis: Release `android-latest` mit `OLA-Laden.apk`.
- Lokal: `npm install`, `npx expo prebuild -p android`, `cd android && ./gradlew assembleRelease` (braucht JDK 17 + Android SDK).

## Aufbau

- `App.tsx` – Einrichtung, Tabs (Bestellungen / Code scannen), Statusleiste
- `src/api.ts` – Cockpit-Brücke (`/api/bridge/...`) und Stempel-Admin-API (`/api/admin/stempel`, `/api/admin/stempel/info`)
- `src/screens/OrdersScreen.tsx` – Bestellboard mit Ton (`assets/beep.wav`, `expo-audio`) und Vibration
- `src/screens/StampScreen.tsx` – QR-Scanner (`expo-camera`) mit Punkte vergeben, Belohnung/Guthaben einlösen, Coupon einlösen, Letzten Eintrag zurücknehmen
