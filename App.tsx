import { useCallback, useRef, useState, type ForwardRefExoticComponent } from "react";
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView as WebViewBasis } from "react-native-webview";

// Die mitgelieferten v14-Typen kollidieren mit React 19 (WebViewProps & undefined = never);
// zur Laufzeit ist WebView ein normales ForwardRef-Bauteil.
type WebViewHandle = { reload: () => void; injectJavaScript: (js: string) => void };
const WebView = WebViewBasis as unknown as ForwardRefExoticComponent<any>;

// Bonlito-Demo-Server auf dem Mac: zuerst Tailscale, dann lokales WLAN als Rückfall.
const URLS = Array.from(new Set([
  process.env.EXPO_PUBLIC_BONLITO_URL || "http://100.79.9.93:3000/app",
  "http://192.168.188.32:3000/app",
]));

// Doppeltippen und Pinch-Zoom im WebView sperren. Buttons, Links und Eingabefelder
// bleiben antippbar; nur die Zoom-Geste und der Doppeltipp auf freie Flächen fallen weg.
const ZOOM_SCHUTZ = `
(function () {
  function block(e) { e.preventDefault(); }
  document.addEventListener('gesturestart', block, { passive: false });
  document.addEventListener('gesturechange', block, { passive: false });
  document.addEventListener('gestureend', block, { passive: false });
  document.addEventListener('touchstart', function (e) {
    if (e.touches && e.touches.length > 1) e.preventDefault();
  }, { passive: false });
  document.addEventListener('touchmove', function (e) {
    if (e.scale !== undefined && e.scale !== 1) e.preventDefault();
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

function AppInhalt() {
  const insets = useSafeAreaInsets();
  const webRef = useRef<WebViewHandle>(null);
  const [urlIndex, setUrlIndex] = useState(0);
  const [laden, setLaden] = useState(true);
  const [fehler, setFehler] = useState<string | null>(null);
  const [scanSeite, setScanSeite] = useState<ScanSeite>("geschlossen");
  const scanFertig = useRef(false);
  const [cameraPerm, requestCameraPerm] = useCameraPermissions();

  const neuLaden = useCallback(() => {
    setFehler(null);
    setLaden(true);
    if (urlIndex === 0) {
      webRef.current?.reload();
    } else {
      setUrlIndex(0);
    }
  }, [urlIndex]);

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

  const codeGescannt = useCallback((ergebnis: { data?: string }) => {
    if (scanFertig.current) return;
    scanFertig.current = true;
    setScanSeite("geschlossen");
    const code = JSON.stringify(String(ergebnis?.data ?? "")).replace(/</g, "\\u003c");
    webRef.current?.injectJavaScript(
      `window.__bonlitoScanResult && window.__bonlitoScanResult(${code}); true;`,
    );
  }, []);

  return (
    <View style={styles.wurzel}>
      <StatusBar style={scanSeite !== "geschlossen" ? "light" : "dark"} />
      <WebView
        key={urlIndex}
        ref={webRef}
        source={{ uri: URLS[urlIndex] }}
        style={styles.webview}
        contentInsetAdjustmentBehavior="never"
        allowsBackForwardNavigationGestures={false}
        pullToRefreshEnabled
        originWhitelist={["http://*", "https://*"]}
        injectedJavaScriptBeforeContentLoaded={ZOOM_SCHUTZ}
        onMessage={(e: { nativeEvent: { data?: string } }) => {
          try {
            const nachricht = JSON.parse(e.nativeEvent.data || "{}");
            if (nachricht && nachricht.type === "bonlito:scan") kameraOeffnen();
          } catch {
            // Andere Nachrichten der Seite werden ignoriert.
          }
        }}
        onLoadStart={() => { setFehler(null); setLaden(true); }}
        onLoadEnd={() => setLaden(false)}
        onError={(e: { nativeEvent: { description?: string } }) => {
          // Nächste Adresse probieren (Tailscale → WLAN), bevor ein Fehler angezeigt wird.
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
          if (req.url.startsWith("http://") || req.url.startsWith("https://")) return true;
          Linking.openURL(req.url).catch(() => {});
          return false;
        }}
      />

      {laden && !fehler ? (
        <View style={[styles.ladeOverlay, { paddingTop: insets.top }]} pointerEvents="none">
          <ActivityIndicator size="large" color="#2b102b" />
          <Text style={styles.ladeText}>Bonlito lädt …</Text>
        </View>
      ) : null}

      {fehler ? (
        <View style={[styles.fehlerOverlay, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          <Text style={styles.fehlerTitel}>Bonlito ist gerade nicht erreichbar</Text>
          <Text style={styles.fehlerText}>
            {fehler}
            {"\n\n"}Läuft der Demo-Server auf dem Mac? Ist das iPhone per Tailscale oder im
            gleichen WLAN mit dem Mac verbunden?
          </Text>
          <Text style={styles.fehlerUrl}>{URLS.join("\n")}</Text>
          <Pressable
            onPress={neuLaden}
            style={({ pressed }) => [styles.knopf, pressed && styles.knopfGedrueckt]}
          >
            <Text style={styles.knopfText}>Erneut versuchen</Text>
          </Pressable>
        </View>
      ) : null}

      <Modal
        visible={scanSeite !== "geschlossen"}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={kameraSchliessen}
      >
        <View style={[styles.scanWurzel, { paddingTop: insets.top }]}>
          <View style={styles.scanKopf}>
            <Text style={styles.scanTitel}>QR-Code scannen</Text>
            <Pressable
              onPress={kameraSchliessen}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Scanner schließen"
              style={({ pressed }) => [styles.scanZu, pressed && styles.knopfGedrueckt]}
            >
              <Text style={styles.scanZuText}>Schließen</Text>
            </Pressable>
          </View>

          {scanSeite === "kamera" ? (
            <View style={styles.scanBild}>
              <CameraView
                style={StyleSheet.absoluteFill}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                onBarcodeScanned={codeGescannt}
              />
              <View style={styles.scanRahmen} pointerEvents="none" />
              <Text style={styles.scanHinweis}>
                Richte die Kamera auf den QR-Code am Tresen oder auf deinem Bon.
              </Text>
            </View>
          ) : (
            <View style={[styles.scanBild, styles.scanVerweigert]}>
              <Text style={styles.scanVerweigertTitel}>Kamera ist nicht freigegeben</Text>
              <Text style={styles.scanVerweigertText}>
                Ohne Kamera kannst du den QR-Code nicht scannen. Erlaube den Kamerazugriff in den
                Einstellungen oder gib den Café-Code auf der Seite von Hand ein.
              </Text>
              <Pressable
                onPress={() => Linking.openSettings().catch(() => {})}
                style={({ pressed }) => [styles.knopf, pressed && styles.knopfGedrueckt]}
              >
                <Text style={styles.knopfText}>Einstellungen öffnen</Text>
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

const styles = StyleSheet.create({
  wurzel: { flex: 1, backgroundColor: "#fffdf9" },
  webview: { flex: 1, backgroundColor: "#fffdf9" },
  ladeOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "#fffdf9",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  ladeText: { color: "#2b102b", fontSize: 15 },
  fehlerOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "#fffdf9",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  fehlerTitel: { color: "#2b102b", fontSize: 20, fontWeight: "700", textAlign: "center" },
  fehlerText: {
    color: "#5a4a5a",
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
    marginTop: 10,
  },
  fehlerUrl: { color: "#9a8a9a", fontSize: 12, marginTop: 12, textAlign: "center" },
  knopf: {
    marginTop: 22,
    backgroundColor: "#2b102b",
    paddingVertical: 13,
    paddingHorizontal: 26,
    borderRadius: 999,
  },
  knopfGedrueckt: { opacity: 0.75 },
  knopfText: { color: "#fffdf9", fontSize: 16, fontWeight: "600" },
  scanWurzel: { flex: 1, backgroundColor: "#190819" },
  scanKopf: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  scanTitel: { color: "#fffdf9", fontSize: 18, fontWeight: "700" },
  scanZu: { paddingVertical: 6, paddingHorizontal: 10 },
  scanZuText: { color: "#ffdfd0", fontSize: 16, fontWeight: "600" },
  scanBild: { flex: 1, backgroundColor: "#000" },
  scanRahmen: {
    position: "absolute",
    top: "26%",
    bottom: "26%",
    left: "12%",
    right: "12%",
    borderWidth: 3,
    borderColor: "#fffdf9",
    borderRadius: 28,
  },
  scanHinweis: {
    position: "absolute",
    left: 24,
    right: 24,
    bottom: 36,
    color: "#fffdf9",
    fontSize: 15,
    lineHeight: 21,
    textAlign: "center",
    textShadowColor: "rgba(0,0,0,.6)",
    textShadowRadius: 6,
  },
  scanVerweigert: {
    backgroundColor: "#fffdf9",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  scanVerweigertTitel: { color: "#2b102b", fontSize: 20, fontWeight: "700", textAlign: "center" },
  scanVerweigertText: {
    color: "#5a4a5a",
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
    marginTop: 10,
  },
});
