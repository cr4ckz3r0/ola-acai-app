import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Linking, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { api, ApiError, Seite } from "../api";
import Logo from "../components/Logo";
import { C, S, TAGE } from "../theme";

export default function StoreScreen() {
  const [daten, setDaten] = useState<Seite | null>(null);
  const [fehler, setFehler] = useState("");
  const [laedt, setLaedt] = useState(true);

  const laden = useCallback(async () => {
    try {
      const s = await api<Seite>("/api/site");
      setDaten(s);
      setFehler("");
    } catch (e) {
      setFehler(e instanceof ApiError ? e.message : "Laden konnte nicht geladen werden.");
    } finally {
      setLaedt(false);
    }
  }, []);

  useEffect(() => {
    laden();
  }, [laden]);

  if (laedt && !daten) {
    return (
      <View style={[st.flex, st.mitte]}>
        <ActivityIndicator color={C.acai} size="large" />
      </View>
    );
  }

  const a = daten?.adresse;
  const adresseText = a ? `${a.strasse}, ${a.plz} ${a.ort}` : "";
  function route() {
    if (!a) return;
    const q = encodeURIComponent(`${a.strasse}, ${a.plz} ${a.ort}`);
    const url = Platform.OS === "ios" ? `https://maps.apple.com/?q=${q}` : `geo:0,0?q=${q}`;
    Linking.openURL(url).catch(() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${q}`));
  }

  const jetzt = new Date().getDay(); // 0 = Sonntag

  return (
    <ScrollView
      style={st.flex}
      contentContainerStyle={st.wrap}
      refreshControl={<RefreshControl refreshing={laedt} onRefresh={laden} tintColor={C.acai} />}
    >
      <View style={{ marginBottom: S.md }}>
        <Logo height={20} farbe={C.acai} />
      </View>
      <Text style={st.kicker}>LADEN</Text>
      <Text style={st.titel}>SIX16TEEN Kiosk</Text>

      {daten?.promo ? (
        <View style={st.promo}>
          <Text style={st.promoTitel}>{daten.promo.titel}</Text>
          <Text style={st.promoText}>{daten.promo.text}</Text>
        </View>
      ) : null}

      {fehler && !daten ? (
        <View style={st.box}>
          <Text style={st.fehler}>{fehler}</Text>
          <Pressable onPress={laden}>
            <Text style={st.link}>Noch einmal versuchen</Text>
          </Pressable>
        </View>
      ) : null}

      {daten ? (
        <>
          <View style={st.box}>
            <View style={st.statusZeile}>
              <View style={[st.punkt, { backgroundColor: daten.status.open ? C.leaf : C.acaiMid }]} />
              <Text style={st.status}>{daten.status.text}{daten.status.bis ? " · bis " + daten.status.bis + " Uhr" : ""}</Text>
            </View>
            <Text style={st.adresse}>{a?.strasse}</Text>
            <Text style={st.adresse}>{a?.plz} {a?.ort}</Text>
            {a?.hinweis ? <Text style={st.hinweis}>{a.hinweis}</Text> : null}
            <Pressable style={st.route} onPress={route}>
              <Text style={st.routeText}>Route öffnen</Text>
            </Pressable>
          </View>

          <View style={st.box}>
            <Text style={st.boxTitel}>Öffnungszeiten</Text>
            {daten.zeiten.map((z) => {
              const heute = (jetzt + 6) % 7 + 1 === z.day;
              return (
                <View key={z.day} style={st.zeitZeile}>
                  <Text style={[st.tag, heute && st.heute]}>{TAGE[z.day - 1]}</Text>
                  <Text style={[st.zeit, heute && st.heute]}>{z.open} – {z.close} Uhr</Text>
                </View>
              );
            })}
          </View>

          <View style={st.box}>
            <Text style={st.boxTitel}>Folgen & mehr</Text>
            <Pressable onPress={() => Linking.openURL("https://instagram.com/" + String(daten.instagram || "").replace(/^@/, ""))}>
              <Text style={st.link}>Instagram {daten.instagram}</Text>
            </Pressable>
            <Pressable onPress={() => Linking.openURL("https://ola-acai.de")}>
              <Text style={st.link}>Website ola-acai.de</Text>
            </Pressable>
            <Pressable onPress={() => Linking.openURL("https://ola-acai.de/impressum")}>
              <Text style={st.link}>Impressum</Text>
            </Pressable>
            <Pressable onPress={() => Linking.openURL("https://ola-acai.de/datenschutz")}>
              <Text style={st.link}>Datenschutz</Text>
            </Pressable>
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  flex: { flex: 1, backgroundColor: C.paper },
  mitte: { alignItems: "center", justifyContent: "center" },
  wrap: { padding: S.lg, paddingBottom: S.xxl },
  kicker: { fontSize: 12, letterSpacing: 2.4, fontWeight: "800", color: C.acai },
  titel: { fontSize: 28, lineHeight: 33, fontWeight: "800", color: C.ink, marginTop: 6, letterSpacing: -0.4 },
  promo: { backgroundColor: C.acaiDeep, borderRadius: 16, padding: S.lg, marginTop: S.lg },
  promoTitel: { color: C.goldSoft, fontSize: 19, fontWeight: "800" },
  promoText: { color: C.paper, fontSize: 14, lineHeight: 20, marginTop: 4 },
  box: { backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.line, padding: S.lg, marginTop: S.md },
  boxTitel: { fontSize: 16, fontWeight: "800", color: C.ink, marginBottom: S.sm },
  statusZeile: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: S.sm },
  punkt: { width: 10, height: 10, borderRadius: 5 },
  status: { fontSize: 15, fontWeight: "700", color: C.ink },
  adresse: { fontSize: 17, color: C.ink, lineHeight: 24 },
  hinweis: { fontSize: 14, color: C.inkSoft, marginTop: 2 },
  route: { marginTop: S.md, backgroundColor: C.acai, borderRadius: 10, paddingVertical: 11, alignItems: "center", alignSelf: "flex-start", paddingHorizontal: 18 },
  routeText: { color: C.white, fontWeight: "700", fontSize: 15 },
  zeitZeile: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 6 },
  tag: { fontSize: 15, color: C.inkSoft },
  zeit: { fontSize: 15, color: C.ink, fontVariant: ["tabular-nums"] },
  heute: { fontWeight: "800", color: C.ink },
  link: { color: C.acai, fontSize: 15, fontWeight: "600", paddingVertical: 7 },
  fehler: { color: "#A33A2A", fontSize: 14, lineHeight: 20 },
});
