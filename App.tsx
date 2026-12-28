import { useCallback, useRef, useState, type ForwardRefExoticComponent } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView as WebViewBasis } from "react-native-webview";

// Die mitgelieferten v14-Typen kollidieren mit React 19 (WebViewProps & undefined = never);
// zur Laufzeit ist WebView ein normales ForwardRef-Bauteil.
type WebViewHandle = { reload: () => void };
const WebView = WebViewBasis as unknown as ForwardRefExoticComponent<any>;

// Bonlito-Demo-Server auf dem Mac, im Tailnet erreichbar.
const APP_URL = process.env.EXPO_PUBLIC_BONLITO_URL || "http://100.79.9.93:3000";

function AppInhalt() {
  const insets = useSafeAreaInsets();
  const webRef = useRef<WebViewHandle>(null);
  const [laden, setLaden] = useState(true);
  const [fehler, setFehler] = useState<string | null>(null);

  const neuLaden = useCallback(() => {
    setFehler(null);
    setLaden(true);
    webRef.current?.reload();
  }, []);

  return (
    <View style={styles.wurzel}>
      <StatusBar style="dark" />
      <WebView
        ref={webRef}
        source={{ uri: APP_URL }}
        style={styles.webview}
        contentInsetAdjustmentBehavior="never"
        allowsBackForwardNavigationGestures
        pullToRefreshEnabled
        originWhitelist={["http://*", "https://*"]}
        onLoadStart={() => { setFehler(null); setLaden(true); }}
        onLoadEnd={() => setLaden(false)}
        onError={(e: { nativeEvent: { description?: string } }) => {
          setLaden(false);
          setFehler(e.nativeEvent.description || "Verbindung fehlgeschlagen");
        }}
        onHttpError={(e: { nativeEvent: { statusCode: number } }) => {
          if (e.nativeEvent.statusCode >= 400) {
            setLaden(false);
            setFehler(`Server antwortet mit HTTP ${e.nativeEvent.statusCode}`);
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
            {"\n\n"}Läuft der Demo-Server auf dem Mac und ist Tailscale auf beiden Geräten aktiv?
          </Text>
          <Text style={styles.fehlerUrl}>{APP_URL}</Text>
          <Pressable
            onPress={neuLaden}
            style={({ pressed }) => [styles.knopf, pressed && styles.knopfGedrueckt]}
          >
            <Text style={styles.knopfText}>Erneut versuchen</Text>
          </Pressable>
        </View>
      ) : null}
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
  fehlerUrl: { color: "#9a8a9a", fontSize: 12, marginTop: 12 },
  knopf: {
    marginTop: 22,
    backgroundColor: "#2b102b",
    paddingVertical: 13,
    paddingHorizontal: 26,
    borderRadius: 999,
  },
  knopfGedrueckt: { opacity: 0.75 },
  knopfText: { color: "#fffdf9", fontSize: 16, fontWeight: "600" },
});
