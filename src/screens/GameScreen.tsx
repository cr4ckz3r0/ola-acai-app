import { StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";
import BOWL_RUSH_HTML from "../game/bowlRushHtml";
import { C } from "../theme";

// Fester Origin, damit localStorage (Rekord, Versuche, Rangliste) im WebView erhalten bleibt.
const BASE_URL = "https://ola-acai.de/";

/**
 * Bowl Rush – das Fruchtfang-Spiel, offline als lokale HTML-Seite im WebView.
 * Die Seite ist vollständig eigenständig (Schriften, Bilder, Sound) und im OLA-AÇAÍ-Design gebaut.
 */
export default function GameScreen() {
  return (
    <View style={st.wrap}>
      <WebView
        source={{ html: BOWL_RUSH_HTML, baseUrl: BASE_URL }}
        originWhitelist={["*"]}
        onShouldStartLoadWithRequest={(req) => req.url === "about:blank" || req.url.startsWith(BASE_URL)}
        style={st.web}
        containerStyle={st.web}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustContentInsets={false}
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback
        setSupportMultipleWindows={false}
        textInteractionEnabled={false}
        allowsLinkPreview={false}
      />
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: C.paper },
  web: { flex: 1, backgroundColor: C.paper },
});
