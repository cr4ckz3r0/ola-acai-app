import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { api, ApiError, Menue } from "../api";
import Logo from "../components/Logo";
import { C, eur, S } from "../theme";

export default function MenuScreen() {
  const [daten, setDaten] = useState<Menue | null>(null);
  const [fehler, setFehler] = useState("");
  const [laedt, setLaedt] = useState(true);

  const laden = useCallback(async () => {
    try {
      const m = await api<Menue>("/api/menu");
      setDaten(m);
      setFehler("");
    } catch (e) {
      setFehler(e instanceof ApiError ? e.message : "Speisekarte konnte nicht geladen werden.");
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

  return (
    <ScrollView
      style={st.flex}
      contentContainerStyle={st.wrap}
      refreshControl={<RefreshControl refreshing={laedt} onRefresh={laden} tintColor={C.acai} />}
    >
      <View style={{ marginBottom: S.md }}>
        <Logo height={20} farbe={C.acai} />
      </View>
      <Text style={st.kicker}>SPEISEKARTE</Text>
      <Text style={st.titel}>Bau dir deine Açaí.</Text>

      {fehler && !daten ? (
        <View style={st.fehlerBox}>
          <Text style={st.fehler}>{fehler}</Text>
          <Pressable onPress={laden} style={st.neu}>
            <Text style={st.neuText}>Noch einmal versuchen</Text>
          </Pressable>
        </View>
      ) : null}

      {daten ? (
        <>
          <View style={st.groessen}>
            {daten.sizes.map((s) => (
              <View key={s.slug} style={st.groesse}>
                <Text style={st.groesseName}>{s.name}</Text>
                <Text style={st.groesseMl}>{s.volume_ml} ml</Text>
                <Text style={st.groessePreis}>{eur(s.price_cents)}</Text>
              </View>
            ))}
          </View>

          {daten.categories.map((c) => (
            <View key={c.slug} style={st.kat}>
              <View style={st.katKopf}>
                <Text style={st.katName}>{c.name}</Text>
                {c.note ? <Text style={st.katNote}>{c.note}</Text> : null}
              </View>
              {c.ingredients.map((i) => (
                <View key={i.slug} style={st.zeile}>
                  <View style={{ flex: 1 }}>
                    <Text style={st.zutat}>{i.name}</Text>
                    {i.allergens === null ? (
                      <Text style={st.allergen}>Allergene: frag am Tresen nach den Produktinformationen</Text>
                    ) : i.allergens ? (
                      <Text style={st.allergen}>Allergene: {i.allergens}</Text>
                    ) : null}
                  </View>
                  {i.price_cents > 0 ? <Text style={st.extra}>+{eur(i.price_cents)}</Text> : null}
                </View>
              ))}
            </View>
          ))}
          <Text style={st.fuss}>Preise in Euro inkl. MwSt. Änderungen vorbehalten.</Text>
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
  groessen: { flexDirection: "row", gap: 10, marginTop: S.lg },
  groesse: { flex: 1, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 16, padding: S.md, alignItems: "center" },
  groesseName: { fontSize: 15, fontWeight: "800", color: C.ink },
  groesseMl: { fontSize: 12, color: C.inkSoft, marginTop: 2 },
  groessePreis: { fontSize: 18, fontWeight: "800", color: C.acai, marginTop: 6 },
  kat: { marginTop: S.xl },
  katKopf: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: C.line, paddingBottom: 6, marginBottom: 4 },
  katName: { fontSize: 19, fontWeight: "800", color: C.ink },
  katNote: { fontSize: 12, color: C.inkSoft },
  zeile: { flexDirection: "row", alignItems: "center", paddingVertical: 9, gap: 8 },
  zutat: { fontSize: 15, color: C.ink },
  allergen: { fontSize: 11.5, color: C.inkSoft, marginTop: 2, lineHeight: 16 },
  extra: { fontSize: 15, fontWeight: "700", color: C.acai },
  fuss: { fontSize: 12, color: C.inkSoft, marginTop: S.xl, lineHeight: 18 },
  fehlerBox: { backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.line, padding: S.lg, marginTop: S.lg },
  fehler: { color: "#A33A2A", fontSize: 14, lineHeight: 20 },
  neu: { marginTop: S.md, alignSelf: "flex-start" },
  neuText: { color: C.acai, fontWeight: "700", fontSize: 15 },
});
