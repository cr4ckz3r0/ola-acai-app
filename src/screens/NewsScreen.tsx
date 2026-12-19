import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { api, ApiError } from "../api";
import Logo from "../components/Logo";
import { C, datumKurz, S } from "../theme";

type Neuigkeit = { id: number; art: "news" | "event" | "angebot"; titel: string; text: string; beginnt: string | null; endet: string | null; seit: string };

const ART: Record<string, string> = { news: "Neuigkeit", event: "Event", angebot: "Angebot" };

export default function NewsScreen() {
  const [liste, setListe] = useState<Neuigkeit[] | null>(null);
  const [fehler, setFehler] = useState("");
  const [laedt, setLaedt] = useState(true);

  const laden = useCallback(async () => {
    try {
      const r = await api<{ neuigkeiten: Neuigkeit[] }>("/api/app/neuigkeiten");
      setListe(r.neuigkeiten);
      setFehler("");
    } catch (e) {
      setFehler(e instanceof ApiError ? e.message : "Neuigkeiten konnten nicht geladen werden.");
    } finally {
      setLaedt(false);
    }
  }, []);

  useEffect(() => {
    laden();
  }, [laden]);

  return (
    <ScrollView
      style={st.flex}
      contentContainerStyle={st.wrap}
      refreshControl={<RefreshControl refreshing={laedt} onRefresh={laden} tintColor={C.acai} />}
    >
      <View style={{ marginBottom: S.md }}>
        <Logo height={20} farbe={C.acai} />
      </View>
      <Text style={st.kicker}>NEUIGKEITEN</Text>
      <Text style={st.titel}>Was gerade los ist.</Text>

      {laedt && !liste ? <ActivityIndicator color={C.acai} style={{ marginTop: S.xl }} /> : null}
      {fehler && !liste ? (
        <View style={st.box}>
          <Text style={st.fehler}>{fehler}</Text>
          <Pressable onPress={laden}>
            <Text style={st.link}>Noch einmal versuchen</Text>
          </Pressable>
        </View>
      ) : null}
      {liste && liste.length === 0 ? (
        <View style={st.box}>
          <Text style={st.leer}>Noch nichts Neues. Neue Aktionen, Events und Angebote erscheinen hier – und mit Benachrichtigungen sagen wir dir Bescheid.</Text>
        </View>
      ) : null}

      {liste?.map((n) => (
        <View key={n.id} style={[st.karte, n.art === "angebot" && st.karteAngebot]}>
          <View style={st.kopf}>
            <Text style={[st.art, n.art === "angebot" && st.artAngebot]}>{ART[n.art] || "Neuigkeit"}</Text>
            <Text style={st.datum}>{n.endet ? "bis " + datumKurz(n.endet) : datumKurz(n.seit)}</Text>
          </View>
          <Text style={st.titelKarte}>{n.titel}</Text>
          <Text style={st.text}>{n.text}</Text>
          {n.beginnt ? <Text style={st.zeit}>Ab {datumKurz(n.beginnt)}{n.endet ? " · bis " + datumKurz(n.endet) : ""}</Text> : null}
        </View>
      ))}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  flex: { flex: 1, backgroundColor: C.paper },
  wrap: { padding: S.lg, paddingBottom: S.xxl },
  kicker: { fontSize: 12, letterSpacing: 2.4, fontWeight: "800", color: C.acai },
  titel: { fontSize: 28, lineHeight: 33, fontWeight: "800", color: C.ink, marginTop: 6, letterSpacing: -0.4 },
  box: { backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.line, padding: S.lg, marginTop: S.lg },
  leer: { fontSize: 15, lineHeight: 22, color: C.inkSoft },
  fehler: { color: "#A33A2A", fontSize: 14, lineHeight: 20 },
  link: { color: C.acai, fontWeight: "700", fontSize: 15, marginTop: S.sm },
  karte: { backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.line, padding: S.lg, marginTop: S.md },
  karteAngebot: { borderColor: C.gold, backgroundColor: "#FFF8EA" },
  kopf: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  art: { fontSize: 11, letterSpacing: 1.6, fontWeight: "800", color: C.acai, textTransform: "uppercase" },
  artAngebot: { color: "#8A5A00" },
  datum: { fontSize: 12, color: C.inkSoft },
  titelKarte: { fontSize: 19, fontWeight: "800", color: C.ink, marginTop: 6 },
  text: { fontSize: 15, lineHeight: 22, color: C.ink, marginTop: 4 },
  zeit: { fontSize: 13, color: C.inkSoft, marginTop: S.sm },
});
