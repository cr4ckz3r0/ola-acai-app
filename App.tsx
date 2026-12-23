import { useCallback, useEffect, useRef, useState } from "react";
import { Animated, AppState, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import Svg, { Circle, Path } from "react-native-svg";
import { api, ApiError, Member, tokenLaden, tokenLoeschen } from "./src/api";
import { imLadenBereich, startBerechtigungenErledigt } from "./src/notify";
import AuthScreen from "./src/screens/AuthScreen";
import BerechtigungenScreen from "./src/screens/BerechtigungenScreen";
import CardScreen from "./src/screens/CardScreen";
import OrderScreen from "./src/screens/OrderScreen";
import StoreScreen from "./src/screens/StoreScreen";
import NewsScreen from "./src/screens/NewsScreen";
import AccountScreen from "./src/screens/AccountScreen";
import Logo from "./src/components/Logo";
import { C, S } from "./src/theme";

// Start: Der native Splash (Logo auf Papierfarbe) bleibt sichtbar, bis die App darunter steht.
SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ duration: 300, fade: true });

type Tab = "card" | "order" | "news" | "laden" | "konto";

function Icon({ tab, farbe }: { tab: Tab; farbe: string }) {
  const p = { fill: "none", stroke: farbe, strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      {tab === "card" ? (
        <>
          <Path d="M4 7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5v-9z" {...p} />
          <Path d="M4 10h16M8 15h3" {...p} />
        </>
      ) : null}
      {tab === "order" ? (
        <>
          <Path d="M4 12h16a8 8 0 0 1-16 0z" {...p} />
          <Path d="M9 8.5c0-1.4 1-1.9 1-3M13 8.5c0-1.4 1-1.9 1-3" {...p} />
        </>
      ) : null}
      {tab === "news" ? (
        <>
          <Path d="M4 11.5V10a1.5 1.5 0 0 1 1.5-1.5H8l6-3.5v12l-6-3.5H5.5A1.5 1.5 0 0 1 4 12z" {...p} />
          <Path d="M17 9.5a4 4 0 0 1 0 5" {...p} />
        </>
      ) : null}
      {tab === "laden" ? (
        <>
          <Path d="M12 21s6.5-5.6 6.5-11a6.5 6.5 0 1 0-13 0c0 5.4 6.5 11 6.5 11z" {...p} />
          <Circle cx={12} cy={10} r={2.3} {...p} />
        </>
      ) : null}
      {tab === "konto" ? (
        <>
          <Circle cx={12} cy={8.5} r={3.6} {...p} />
          <Path d="M5 20c.8-3.4 3.6-5.2 7-5.2s6.2 1.8 7 5.2" {...p} />
        </>
      ) : null}
    </Svg>
  );
}

const TABS: { key: Tab; label: string }[] = [
  { key: "card", label: "My Card" },
  { key: "order", label: "Bestellen" },
  { key: "news", label: "News" },
  { key: "laden", label: "Laden" },
  { key: "konto", label: "Konto" },
];

function Haupt({ token, member, setMember, onLogout, onDeleted }: {
  token: string;
  member: Member;
  setMember: (m: Member) => void;
  onLogout: () => void;
  onDeleted: () => void;
}) {
  const [tab, setTab] = useState<Tab>("card");
  const [imLaden, setImLaden] = useState(false);
  const insets = useSafeAreaInsets();
  const lastPresence = useRef(0);

  const aktualisieren = useCallback(async () => {
    try {
      const r = await api<{ member: Member }>("/api/app/me", { token });
      setMember(r.member);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) onLogout();
    }
  }, [token, setMember, onLogout]);

  // Beim Öffnen und Zurückkehren in den Vordergrund: Stempelstand holen und Laden-Nähe prüfen.
  useEffect(() => {
    aktualisieren();
    const pruefen = async () => {
      // Standort „Beim Verwenden“ genügt für den Laden-Hinweis; die Server-Einwilligung braucht es nur für Standort-Hinweise im Hintergrund.
      const da = await imLadenBereich();
      setImLaden(da);
      if (da && member.einwilligung.standort && Date.now() - lastPresence.current > 30 * 60 * 1000) {
        lastPresence.current = Date.now();
        api("/api/app/presence", { method: "POST", body: { source: "geofence" }, token }).catch(() => {});
      }
    };
    pruefen();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") {
        aktualisieren();
        pruefen();
      }
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  return (
    <View style={st.flex}>
      <View style={st.inhalt}>
        {tab === "card" ? <CardScreen member={member} token={token} onRefresh={aktualisieren} imLaden={imLaden} /> : null}
        {tab === "order" ? <OrderScreen token={token} onDone={aktualisieren} kunde={{ name: member.email || member.phone || undefined, email: member.email || undefined }} /> : null}
        {tab === "news" ? <NewsScreen /> : null}
        {tab === "laden" ? <StoreScreen /> : null}
        {tab === "konto" ? (
          <AccountScreen member={member} token={token} onMember={setMember} onLogout={onLogout} onDeleted={onDeleted} />
        ) : null}
      </View>
      <View style={[st.leiste, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        {TABS.map((t) => {
          const aktiv = t.key === tab;
          return (
            <Pressable
              key={t.key}
              style={st.tab}
              onPress={() => setTab(t.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: aktiv }}
              accessibilityLabel={t.label}
            >
              <Icon tab={t.key} farbe={aktiv ? C.acai : "#8E7E84"} />
              <Text style={[st.tabText, aktiv && st.tabTextAktiv]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function AppInhalt({ onBereit }: { onBereit: () => void }) {
  const [zustand, setZustand] = useState<"laden" | "anmelden" | "berechtigungen" | "bereit">("laden");
  const [erledigt, setErledigt] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [member, setMember] = useState<Member | null>(null);

  useEffect(() => {
    (async () => {
      const flag = await startBerechtigungenErledigt();
      setErledigt(flag);
      const t = await tokenLaden();
      if (!t) {
        setZustand("anmelden");
        return;
      }
      try {
        const r = await api<{ member: Member }>("/api/app/me", { token: t });
        setToken(t);
        setMember(r.member);
        setZustand(flag ? "bereit" : "berechtigungen");
      } catch {
        await tokenLoeschen();
        setZustand("anmelden");
      }
    })();
  }, []);

  // Sobald feststeht, welcher Screen kommt, blendet das Logo-Skeleton sanft aus.
  useEffect(() => {
    if (zustand !== "laden") onBereit();
  }, [zustand, onBereit]);

  const abmelden = useCallback(async () => {
    if (token) api("/api/app/logout", { method: "POST", token }).catch(() => {});
    await tokenLoeschen();
    setToken(null);
    setMember(null);
    setZustand("anmelden");
  }, [token]);

  const geloescht = useCallback(async () => {
    await tokenLoeschen();
    setToken(null);
    setMember(null);
    setZustand("anmelden");
  }, []);

  if (zustand === "laden") return <View style={st.flex} />;
  if (zustand === "anmelden" || !token || !member) {
    return (
      <AuthScreen
        onLogin={(t, m) => {
          setToken(t);
          setMember(m);
          setZustand(erledigt ? "bereit" : "berechtigungen");
        }}
      />
    );
  }
  if (zustand === "berechtigungen") {
    return (
      <BerechtigungenScreen
        token={token}
        onFertig={() => {
          setErledigt(true);
          setZustand("bereit");
        }}
      />
    );
  }
  return <Haupt token={token} member={member} setMember={setMember} onLogout={abmelden} onDeleted={geloescht} />;
}

export default function App() {
  const [weg, setWeg] = useState(false);
  const opacity = useRef(new Animated.Value(1)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const puls = useRef<Animated.CompositeAnimation | null>(null);
  const gestartet = useRef(Date.now());

  // Der Overlay-Screen sieht aus wie der native Splash – er übernimmt nahtlos und blendet dann aus.
  const onLayout = useCallback(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  // Logo pulsiert kurz (Scale 1 → 1,06 → 1), solange der Splash steht.
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scale, { toValue: 1.06, duration: 360, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: 360, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    puls.current = loop;
    loop.start();
    return () => loop.stop();
  }, [scale]);

  // Mindestens 1,9 s sichtbar; danach Puls stoppen und weich ausblenden.
  const onBereit = useCallback(() => {
    const rest = Math.max(0, 1900 - (Date.now() - gestartet.current));
    setTimeout(() => {
      if (puls.current) puls.current.stop();
      Animated.timing(opacity, {
        toValue: 0,
        duration: 650,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setWeg(true);
      });
    }, rest);
  }, [opacity]);

  return (
    <SafeAreaProvider>
      <View style={st.wurzel} onLayout={onLayout}>
        <SafeAreaView style={st.flex} edges={["top"]}>
          <StatusBar style="dark" />
          <AppInhalt onBereit={onBereit} />
        </SafeAreaView>
        {!weg ? (
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, st.skeleton, { opacity }]}>
            <Animated.View style={{ transform: [{ scale }] }}>
              <Logo height={138} farbe={C.acai} />
            </Animated.View>
          </Animated.View>
        ) : null}
      </View>
    </SafeAreaProvider>
  );
}

const st = StyleSheet.create({
  wurzel: { flex: 1, backgroundColor: C.paper },
  safe: { flex: 1, backgroundColor: C.paper },
  flex: { flex: 1, backgroundColor: C.paper },
  skeleton: { backgroundColor: C.paper, alignItems: "center", justifyContent: "center" },
  inhalt: { flex: 1 },
  leiste: {
    flexDirection: "row",
    backgroundColor: C.card,
    borderTopWidth: 1,
    borderTopColor: C.line,
    paddingTop: 8,
    paddingHorizontal: S.sm,
  },
  tab: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 4, gap: 2 },
  tabText: { fontSize: 11, fontWeight: "600", color: "#8E7E84" },
  tabTextAktiv: { color: C.acai, fontWeight: "800" },
});
