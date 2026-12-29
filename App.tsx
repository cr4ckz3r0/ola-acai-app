import { useCallback, useEffect, useRef, useState, type ForwardRefExoticComponent } from "react";
import {
  Animated,
  AppState,
  BackHandler,
  Easing,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { File, Paths } from "expo-file-system";
import * as WebBrowser from "expo-web-browser";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView as WebViewBasis } from "react-native-webview";
import { farben, raum, schrift } from "./theme";

// Die mitgelieferten v14-Typen kollidieren mit React 19 (WebViewProps & undefined = never);
// zur Laufzeit ist WebView ein normales ForwardRef-Bauteil.
type WebViewHandle = { reload: () => void; injectJavaScript: (js: string) => void; goBack: () => void };
const WebView = WebViewBasis as unknown as ForwardRefExoticComponent<any>;

// Die App lädt die Gast-App live von bonlito.de. Läden, Karten, QR-Codes und
// Anmeldungen kommen vom Server; neue Läden brauchen kein App-Update.
const URLS = [process.env.EXPO_PUBLIC_BONLITO_URL || "https://bonlito.de/app"];

// Nur Seiten unseres eigenen Servers dürfen die App-Brücke (Scannen, Drucken,
// Teilen) ansprechen. Fremde Links öffnen im System-Browser.
const ERLAUBTE_HERKUNFT = URLS
  .map((u) => { try { return new URL(u).origin; } catch { return ""; } })
  .filter(Boolean);
function istEigeneAdresse(url: string): boolean {
  try { return ERLAUBTE_HERKUNFT.includes(new URL(url).origin); } catch { return false; }
}

// Doppeltippen und Pinch-Zoom im WebView sperren. Buttons, Links und Eingabefelder
// bleiben antippbar; nur die Zoom-Geste und der Doppeltipp auf freie Flächen fallen weg.
// Zusätzlich: keine Textauswahl und kein iOS-Kontextmenü (URL-Vorschau, „Bild sichern“).
const ZOOM_SCHUTZ = `
(function () {
  function install() {
    if (document.getElementById('bl-noselect')) return;
    var st = document.createElement('style');
    st.id = 'bl-noselect';
    st.textContent = 'html,body,body *{-webkit-touch-callout:none!important;-webkit-user-select:none!important;user-select:none!important}input,textarea,select,[contenteditable]{-webkit-user-select:text!important;user-select:text!important}img{-webkit-user-drag:none!important}';
    (document.head || document.documentElement).appendChild(st);
  }
  install();
  if (!document.head) document.addEventListener('DOMContentLoaded', install);
  document.addEventListener('contextmenu', function (e) {
    var t = e.target;
    if (t && t.closest && t.closest('input, textarea, select, [contenteditable]')) return;
    e.preventDefault();
  }, true);
  function block(e) { e.preventDefault(); }
  document.addEventListener('gesturestart', block, { passive: false });
  document.addEventListener('gesturechange', block, { passive: false });
  document.addEventListener('gestureend', block, { passive: false });
  document.addEventListener('touchstart', function (e) {
    if (e.touches && e.touches.length > 1) e.preventDefault();
  }, { passive: false });
  document.addEventListener('touchmove', function (e) {
    if ((e.touches && e.touches.length > 1) || (e.scale !== undefined && e.scale !== 1)) {
      e.preventDefault();
    }
  }, { passive: false });
  var lastEnd = 0;
  document.addEventListener('touchend', function (e) {
    var now = Date.now();
    var t = e.target;
    var bedienbar = t && t.closest && t.closest('a, button, input, select, textarea, summary, label, [role="button"]');
    if (!bedienbar && now - lastEnd < 350) e.preventDefault();
    lastEnd = now;
  }, { passive: false, capture: true });
})();
true;
`;

type ScanSeite = "geschlossen" | "kamera" | "verweigert";

const SCAN_RAHMEN = 220;

function AppInhalt() {
  const insets = useSafeAreaInsets();
  const webRef = useRef<WebViewHandle>(null);
  const [urlIndex, setUrlIndex] = useState(0);
  const [laden, setLaden] = useState(true);
  const [fehler, setFehler] = useState<string | null>(null);
  const [scanSeite, setScanSeite] = useState<ScanSeite>("geschlossen");
  const scanFertig = useRef(false);
  const [cameraPerm, requestCameraPerm, getCameraPerm] = useCameraPermissions();

  // Nach Rückkehr aus den iOS-Einstellungen den Kamerazugriff neu prüfen:
  // Wurde er dort erlaubt, öffnet sich der Scanner sofort weiter.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (zustand) => {
      if (zustand !== "active") return;
      getCameraPerm().then((antwort) => {
        if (antwort.granted) setScanSeite((seite) => (seite === "verweigert" ? "kamera" : seite));
      }).catch(() => {});
    });
    return () => sub.remove();
  }, [getCameraPerm]);

  const splashLauf = useRef(new Animated.Value(0)).current;
  const scanLinie = useRef(new Animated.Value(0)).current;

  // Marken-Splash: dünner Balken läuft ruhig hin und her, bis die Seite geladen ist.
  const splashSichtbar = laden && !fehler;
  useEffect(() => {
    if (!splashSichtbar) return;
    splashLauf.setValue(0);
    const loop = Animated.loop(
      Animated.timing(splashLauf, {
        toValue: 1,
        duration: 1300,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [splashSichtbar, splashLauf]);

  // Scanner-Linie fährt im Rahmen auf und ab.
  const scanAktiv = scanSeite !== "geschlossen";
  useEffect(() => {
    if (!scanAktiv) return;
    scanLinie.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scanLinie, { toValue: 1, duration: 1500, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(scanLinie, { toValue: 0, duration: 1500, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [scanAktiv, scanLinie]);

  const neuLaden = useCallback(() => {
    setFehler(null);
    setLaden(true);
    if (urlIndex === 0) {
      webRef.current?.reload();
    } else {
      setUrlIndex(0);
    }
  }, [urlIndex]);

  // Android-Zurücktaste: erst den Scanner schließen, sonst im WebView zurückgehen.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (scanSeite !== "geschlossen") {
        setScanSeite("geschlossen");
        return true;
      }
      webRef.current?.goBack?.();
      return true;
    });
    return () => sub.remove();
  }, [scanSeite]);

  // Wird von der Webseite über window.ReactNativeWebView.postMessage({type:'bonlito:scan'}) gerufen.
  const kameraOeffnen = useCallback(async () => {
    scanFertig.current = false;
    if (cameraPerm?.granted) {
      setScanSeite("kamera");
      return;
    }
    const antwort = await requestCameraPerm();
    setScanSeite(antwort.granted ? "kamera" : "verweigert");
  }, [cameraPerm, requestCameraPerm]);

  const kameraSchliessen = useCallback(() => {
    setScanSeite("geschlossen");
  }, []);

  // Anmeldung mit Google/Apple: In der WebView blockieren Google und Apple den
  // OAuth-Flow. Die Anmeldeseite verlinkt mit ?app=1 auf /app/anmelden/<anbieter>;
  // wir öffnen das in der sicheren System-Sitzung (ASWebAuthenticationSession).
  // Der Server schickt danach einen Einmal-Code an bonlito://anmelden?code=…,
  // den wir in der WebView über /app/anmelden/uebernehmen einlösen.
  const anmeldungOeffnen = useCallback(async (startUrl: string) => {
    try {
      const ergebnis = await WebBrowser.openAuthSessionAsync(startUrl, "bonlito");
      if (ergebnis.type !== "success" || !ergebnis.url) return;
      const treffer = /[?&]code=([^&#]+)/.exec(ergebnis.url);
      const herkunft = /^(https?:\/\/[^/]+)/.exec(startUrl);
      if (!treffer || !herkunft) return;
      const ziel = `${herkunft[1]}/app/anmelden/uebernehmen?code=${encodeURIComponent(treffer[1])}`;
      webRef.current?.injectJavaScript(`window.location.href = ${JSON.stringify(ziel)}; true;`);
    } catch {
      // Abgebrochen oder nicht verfügbar: Die Anmeldeseite bleibt stehen.
    }
  }, []);

  // CSV-Export: Die Seite schickt die fertige Datei (bonlito:share), wir legen
  // sie im Cache ab und öffnen das iOS-Teilen-Menü (Files, Mail, AirDrop …).
  // Ohne das würde WKWebView die CSV nur als Rohtext anzeigen.
  const exportTeilen = useCallback(async (dateiname: string, mime: string, inhalt: string) => {
    try {
      const sauber = String(dateiname || "export.csv").replace(/[^A-Za-z0-9._-]/g, "_");
      const datei = new File(Paths.cache, sauber.endsWith(".csv") ? sauber : `${sauber}.csv`);
      datei.create({ overwrite: true });
      await datei.write(inhalt);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(datei.uri, {
          mimeType: mime || "text/csv",
          UTI: "public.comma-separated-values-text",
          dialogTitle: "CSV exportieren",
        });
      }
    } catch {
      // Teilen nicht verfügbar: Die Seite bleibt unverändert stehen.
    }
  }, []);

  const codeGescannt = useCallback((ergebnis: { data?: string }) => {
    if (scanFertig.current) return;
    scanFertig.current = true;
    setScanSeite("geschlossen");
    const code = JSON.stringify(String(ergebnis?.data ?? "")).replace(/</g, "\\u003c");
    webRef.current?.injectJavaScript(
      `window.__bonlitoScanResult && window.__bonlitoScanResult(${code}); true;`,
    );
  }, []);

  const balkenX = splashLauf.interpolate({ inputRange: [0, 1], outputRange: [-96, 138] });
  const linieY = scanLinie.interpolate({ inputRange: [0, 1], outputRange: [0, SCAN_RAHMEN - 31] });

  return (
    <View style={stile.wurzel}>
      <StatusBar style={scanSeite !== "geschlossen" ? "light" : "dark"} />
      <WebView
        key={urlIndex}
        ref={webRef}
        source={{ uri: URLS[urlIndex] }}
        style={stile.webview}
        contentInsetAdjustmentBehavior="never"
        allowsBackForwardNavigationGestures={false}
        allowsLinkPreview={false}
        suppressMenuItems={["copy", "cut", "select", "selectAll", "lookup", "share", "translate"]}
        originWhitelist={["http://*", "https://*"]}
        applicationNameForUserAgent="BonlitoApp/1.0"
        injectedJavaScriptBeforeContentLoaded={ZOOM_SCHUTZ}
        onMessage={(e: { nativeEvent: { data?: string; url?: string } }) => {
          if (!istEigeneAdresse(e.nativeEvent.url || "")) return;
          try {
            const nachricht = JSON.parse(e.nativeEvent.data || "{}");
            if (nachricht && nachricht.type === "bonlito:scan") kameraOeffnen();
            // WKWebView kann nicht selbst drucken: Die Seite schickt den fertigen
            // Aufsteller (HTML mit eingebetteten Styles) an den iOS-Druckdialog.
            if (nachricht && nachricht.type === "bonlito:print" && typeof nachricht.html === "string") {
              Print.printAsync({ html: nachricht.html }).catch(() => {});
            }
            // CSV-Export: Datei anlegen und iOS-Teilen-Menü öffnen.
            if (nachricht && nachricht.type === "bonlito:share" && typeof nachricht.data === "string") {
              void exportTeilen(nachricht.filename, nachricht.mime, nachricht.data);
            }
          } catch {
            // Andere Nachrichten der Seite werden ignoriert.
          }
        }}
        // Der Marken-Splash läuft nur beim Kaltstart (und bei „Erneut versuchen“).
        // Tab-Wechsel innerhalb der App zeigen stattdessen Skeletons der Seite.
        onLoadStart={() => { setFehler(null); }}
        onLoadEnd={() => setLaden(false)}
        onError={(e: { nativeEvent: { description?: string } }) => {
          // Nächste Adresse probieren, bevor ein Fehler angezeigt wird.
          if (urlIndex + 1 < URLS.length) {
            setUrlIndex(urlIndex + 1);
            setLaden(true);
            setFehler(null);
          } else {
            setLaden(false);
            setFehler(e.nativeEvent.description || "Verbindung fehlgeschlagen");
          }
        }}
        onShouldStartLoadWithRequest={(req: { url: string }) => {
          if (istEigeneAdresse(req.url) && /\/app\/anmelden\/(google|apple)(\?|$)/.test(req.url) && /[?&]app=1/.test(req.url)) {
            anmeldungOeffnen(req.url);
            return false;
          }
          if (req.url.startsWith("http://") || req.url.startsWith("https://")) {
            if (istEigeneAdresse(req.url)) return true;
            Linking.openURL(req.url).catch(() => {});
            return false;
          }
          if (req.url.startsWith("/") || req.url.startsWith("#")) return true;
          Linking.openURL(req.url).catch(() => {});
          return false;
        }}
      />

      {splashSichtbar ? (
        <View style={stile.splash} pointerEvents="none">
          <Image
            source={require("./assets/bonlito-stacked-reverse.png")}
            style={stile.splashLogo}
            resizeMode="contain"
            accessibilityLabel="Bonlito"
          />
          <View style={stile.splashBalken}>
            <Animated.View style={[stile.splashBalkenFull, { transform: [{ translateX: balkenX }] }]} />
          </View>
          <Text style={stile.splashHinweis}>Deine Punktekarte wird geladen</Text>
        </View>
      ) : null}

      {fehler ? (
        <View style={[stile.fehler, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
          <Image
            source={require("./assets/bonlito-stacked-color.png")}
            style={stile.fehlerLogo}
            resizeMode="contain"
            accessibilityLabel="Bonlito"
          />
          <Text style={stile.fehlerTitel}>Gerade keine Verbindung</Text>
          <Text style={stile.fehlerText}>
            Bonlito konnte bonlito.de nicht erreichen. Prüfe deine Internetverbindung und versuche
            es noch einmal.
          </Text>
          <Pressable
            onPress={neuLaden}
            accessibilityRole="button"
            accessibilityLabel="Erneut versuchen"
            style={({ pressed }) => [stile.knopf, pressed && stile.knopfGedrueckt]}
          >
            <Text style={stile.knopfText}>Erneut versuchen</Text>
          </Pressable>
          <Text style={stile.fehlerDetail} numberOfLines={2}>{fehler}</Text>
        </View>
      ) : null}

      <Modal
        visible={scanSeite !== "geschlossen"}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={kameraSchliessen}
      >
        <View style={[stile.scanWurzel, { paddingTop: insets.top + 6 }]}>
          <View style={stile.scanKopf}>
            <Text style={stile.scanTitel}>QR-Code scannen</Text>
            <Pressable
              onPress={kameraSchliessen}
              accessibilityRole="button"
              accessibilityLabel="Scanner schließen"
              style={({ pressed }) => [stile.scanZu, pressed && stile.scanZuGedrueckt]}
            >
              <Text style={stile.scanZuText}>Schließen</Text>
            </Pressable>
          </View>

          {scanSeite === "kamera" ? (
            <View style={stile.scanBild}>
              <CameraView
                style={StyleSheet.absoluteFill}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                onBarcodeScanned={codeGescannt}
              />
              <View style={stile.scanRahmen} pointerEvents="none">
                <View style={[stile.scanEcke, stile.scanEckeTL]} />
                <View style={[stile.scanEcke, stile.scanEckeTR]} />
                <View style={[stile.scanEcke, stile.scanEckeBL]} />
                <View style={[stile.scanEcke, stile.scanEckeBR]} />
                <Animated.View style={[stile.scanLinie, { transform: [{ translateY: linieY }] }]} />
              </View>
              <Text style={[stile.scanHinweis, { bottom: insets.bottom + 28 }]}>
                Richte die Kamera auf den QR-Code am Tresen.
              </Text>
            </View>
          ) : (
            <View style={[stile.scanVerweigert, { paddingBottom: insets.bottom + 24 }]}>
              <View style={stile.scanVerweigertSymbol}>
                <View style={stile.scanVerweigertSymbolStrich} />
              </View>
              <Text style={stile.scanVerweigertTitel}>Kamera ist nicht freigegeben</Text>
              <Text style={stile.scanVerweigertText}>
                Erlaube den Kamerazugriff in den Einstellungen oder gib auf der vorherigen Seite den
                Café-Code von Hand ein.
              </Text>
              <Pressable
                onPress={() => Linking.openSettings().catch(() => {})}
                accessibilityRole="button"
                style={({ pressed }) => [stile.knopf, pressed && stile.knopfGedrueckt]}
              >
                <Text style={stile.knopfText}>Einstellungen öffnen</Text>
              </Pressable>
              <Pressable
                onPress={kameraSchliessen}
                accessibilityRole="button"
                style={({ pressed }) => [stile.knopfLeise, pressed && stile.knopfLeiseGedrueckt]}
              >
                <Text style={stile.knopfLeiseText}>Café-Code eingeben</Text>
              </Pressable>
            </View>
          )}
        </View>
      </Modal>
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppInhalt />
    </SafeAreaProvider>
  );
}

const serife = { fontFamily: schrift.titel ?? "Georgia" };
const fill = { position: "absolute" as const, top: 0, left: 0, right: 0, bottom: 0 };

const stile = StyleSheet.create({
  wurzel: { flex: 1, backgroundColor: farben.milk },
  webview: { flex: 1, backgroundColor: farben.milk },

  // Marken-Splash (dunkel, Logo, ruhiger Ladebalken)
  splash: {
    ...fill,
    backgroundColor: farben.ink,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  splashLogo: { width: 196, height: 147 },
  splashBalken: {
    width: 150,
    height: 5,
    borderRadius: 99,
    backgroundColor: "rgba(255, 253, 249, 0.18)",
    overflow: "hidden",
    marginTop: 26,
    flexDirection: "row",
  },
  splashBalkenFull: {
    width: 70,
    height: 5,
    borderRadius: 99,
    backgroundColor: farben.orange,
  },
  splashHinweis: {
    marginTop: 14,
    fontSize: 13,
    fontWeight: "600",
    color: farben.onDarkMuted,
  },

  // Fehlerzustand im Marken-Stil
  fehler: {
    ...fill,
    backgroundColor: farben.milk,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  fehlerLogo: { width: 148, height: 111, marginBottom: 22 },
  fehlerTitel: {
    ...serife,
    color: farben.ink,
    fontSize: 28,
    fontWeight: "600",
    lineHeight: 33,
    textAlign: "center",
    letterSpacing: -0.4,
  },
  fehlerText: {
    color: farben.muted,
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
    marginTop: 10,
    maxWidth: 300,
  },
  fehlerDetail: {
    color: farben.muted,
    opacity: 0.7,
    fontSize: 12,
    lineHeight: 17,
    textAlign: "center",
    marginTop: 20,
    maxWidth: 300,
  },

  // Buttons (mindestens 48pt hoch, Press-Feedback)
  knopf: {
    marginTop: 24,
    minHeight: raum.touch,
    paddingHorizontal: 28,
    borderRadius: 999,
    backgroundColor: farben.orange,
    alignItems: "center",
    justifyContent: "center",
  },
  knopfGedrueckt: { transform: [{ scale: 0.97 }], backgroundColor: "#FF6A44" },
  knopfText: { color: farben.orangeInk, fontSize: 16, fontWeight: "700", letterSpacing: -0.2 },
  knopfLeise: {
    marginTop: 10,
    minHeight: raum.touch,
    paddingHorizontal: 20,
    justifyContent: "center",
  },
  knopfLeiseGedrueckt: { opacity: 0.6 },
  knopfLeiseText: { color: farben.onDark, fontSize: 15, fontWeight: "600" },

  // Scanner (dunkler Marken-Look, Ecken in Orange, laufende Linie)
  scanWurzel: { flex: 1, backgroundColor: farben.inkDeep },
  scanKopf: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 10,
    minHeight: 56,
  },
  scanTitel: {
    ...serife,
    color: farben.onDark,
    fontSize: 22,
    fontWeight: "600",
    letterSpacing: -0.3,
  },
  scanZu: {
    minHeight: raum.touchSm,
    paddingHorizontal: 18,
    borderRadius: 999,
    backgroundColor: farben.onDarkFaint,
    alignItems: "center",
    justifyContent: "center",
  },
  scanZuGedrueckt: { transform: [{ scale: 0.96 }], opacity: 0.8 },
  scanZuText: { color: farben.onDark, fontSize: 15, fontWeight: "600" },
  scanBild: { flex: 1, backgroundColor: "#000" },
  scanRahmen: {
    position: "absolute",
    top: "25%",
    alignSelf: "center",
    width: SCAN_RAHMEN,
    height: SCAN_RAHMEN,
    borderRadius: 26,
    backgroundColor: "rgba(25, 8, 25, 0.18)",
    overflow: "hidden",
  },
  scanEcke: {
    position: "absolute",
    width: 34,
    height: 34,
    borderColor: farben.orange,
    borderWidth: 4,
  },
  scanEckeTL: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0, borderTopLeftRadius: 20 },
  scanEckeTR: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0, borderTopRightRadius: 20 },
  scanEckeBL: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0, borderBottomLeftRadius: 20 },
  scanEckeBR: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0, borderBottomRightRadius: 20 },
  scanLinie: {
    position: "absolute",
    left: 16,
    right: 16,
    top: 14,
    height: 3,
    borderRadius: 99,
    backgroundColor: farben.orange,
    ...Platform.select({
      ios: { shadowColor: farben.orange, shadowOpacity: 0.8, shadowRadius: 10, shadowOffset: { width: 0, height: 0 } },
      default: { elevation: 6 },
    }),
  },
  scanHinweis: {
    position: "absolute",
    left: 28,
    right: 28,
    color: farben.onDark,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: "600",
    textAlign: "center",
  },
  scanVerweigert: {
    flex: 1,
    backgroundColor: farben.inkDeep,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  scanVerweigertSymbol: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: farben.inkSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  scanVerweigertSymbolStrich: {
    width: 26,
    height: 4,
    borderRadius: 2,
    backgroundColor: farben.peach,
    transform: [{ rotate: "-45deg" }],
  },
  scanVerweigertTitel: {
    ...serife,
    color: farben.onDark,
    fontSize: 26,
    fontWeight: "600",
    lineHeight: 31,
    letterSpacing: -0.4,
    textAlign: "center",
  },
  scanVerweigertText: {
    color: farben.onDarkMuted,
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
    marginTop: 10,
    maxWidth: 300,
  },
});
