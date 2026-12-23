import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { api, ApiError, BestellAntwort, bestellungAnLaden, LADEN_AKTIV, Menue, Seite } from "../api";
import Logo from "../components/Logo";
import { C, eur, S } from "../theme";

function zeitOptionen(): { label: string; iso: string | null }[] {
  const opts: { label: string; iso: string | null }[] = [{ label: "So schnell wie möglich", iso: null }];
  const now = new Date();
  const start = new Date(now.getTime() + 20 * 60000);
  start.setMinutes(Math.ceil(start.getMinutes() / 15) * 15, 0, 0);
  for (let i = 0; i < 6; i++) {
    const d = new Date(start.getTime() + i * 30 * 60000);
    const h = d.getHours();
    if (h >= 22) break;
    opts.push({ label: d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) + " Uhr", iso: d.toISOString() });
  }
  return opts;
}

export default function OrderScreen({ token, onDone, kunde }: { token: string; onDone: () => void; kunde?: { name?: string | null; email?: string | null } }) {
  const [menue, setMenue] = useState<Menue | null>(null);
  const [seite, setSeite] = useState<Seite | null>(null);
  const [fehler, setFehler] = useState("");
  const [laedt, setLaedt] = useState(true);
  const [size, setSize] = useState("medium");
  const [gewaehlt, setGewaehlt] = useState<string[]>([]);
  const [pickup, setPickup] = useState<string | null>(null);
  const [zahlung, setZahlung] = useState<"applepay" | "tresen">("applepay");
  const [notiz, setNotiz] = useState("");
  const [busy, setBusy] = useState(false);
  const [meldung, setMeldung] = useState("");

  const laden = useCallback(async () => {
    try {
      const [m, s] = await Promise.all([api<Menue>("/api/menu"), api<Seite>("/api/site")]);
      setMenue(m);
      setSeite(s);
      setFehler("");
    } catch (e) {
      setFehler(e instanceof ApiError ? e.message : "Karte konnte nicht geladen werden.");
    } finally {
      setLaedt(false);
    }
  }, []);

  useEffect(() => {
    laden();
  }, [laden]);

  const optionen = useMemo(() => zeitOptionen(), []);

  const alle = useMemo(() => {
    const map = new Map<string, { name: string; price: number; kat: string; max: number }>();
    if (menue) for (const c of menue.categories) for (const i of c.ingredients) map.set(i.slug, { name: i.name, price: i.price_cents, kat: c.slug, max: c.max_choices });
    return map;
  }, [menue]);

  const groesse = menue?.sizes.find((s) => s.slug === size) || menue?.sizes[1] || menue?.sizes[0];

  const extras = gewaehlt.reduce((sum, s) => sum + (alle.get(s)?.price || 0), 0);
  const total = (groesse?.price_cents || 0) + extras;
  const payable = seite?.promo && size === "small" ? 100 + extras : total;

  function umschalten(slug: string) {
    const info = alle.get(slug);
    if (!info) return;
    if (gewaehlt.includes(slug)) {
      setGewaehlt(gewaehlt.filter((x) => x !== slug));
      return;
    }
    if (info.max > 0) {
      const inKat = gewaehlt.filter((x) => alle.get(x)?.kat === info.kat);
      if (inKat.length >= info.max) {
        setMeldung("Bis zu " + info.max + " " + (menue?.categories.find((c) => c.slug === info.kat)?.name || "") + " – bitte zuerst eine andere abwählen.");
        return;
      }
    }
    setMeldung("");
    setGewaehlt([...gewaehlt, slug]);
  }

  async function bestellen() {
    if (!groesse || busy) return;
    setBusy(true);
    setMeldung("");
    try {
      const wunsch = { size: groesse.slug, ingredients: gewaehlt, pickup_at: pickup, payment_method: zahlung, note: notiz.trim() };
      let antwort: BestellAntwort;
      if (LADEN_AKTIV) {
        // 1) Zuerst ans Laden-Bestellpostfach – dort klingelt die Bestellung sofort.
        antwort = await bestellungAnLaden(wunsch, kunde);
        // 2) Zusätzlich ins OLA-Backend (Punkte/Historie) – Fehler hier blockiert die Bestellung nicht.
        api<BestellAntwort>("/api/app/order", { method: "POST", token, body: wunsch }).catch(() => {});
      } else {
        antwort = await api<BestellAntwort>("/api/app/order", { method: "POST", token, body: wunsch });
      }
      Alert.alert("Vorbestellung eingegangen", antwort.message);
      setGewaehlt([]);
      setNotiz("");
      setPickup(null);
      onDone();
    } catch (e) {
      setMeldung(e instanceof ApiError ? e.message : "Das hat nicht geklappt.");
    } finally {
      setBusy(false);
    }
  }

  if (laedt && !menue) {
    return (
      <View style={[st.flex, st.mitte]}>
        <ActivityIndicator color={C.acai} size="large" />
      </View>
    );
  }

  return (
    <ScrollView style={st.flex} contentContainerStyle={st.wrap} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={laedt} onRefresh={laden} tintColor={C.acai} />}>
      <View style={{ marginBottom: S.md }}>
        <Logo height={20} farbe={C.acai} />
      </View>
      <Text style={st.kicker}>VORBESTELLEN</Text>
      <Text style={st.titel}>Deine Bowl, abholbereit.</Text>
      <Text style={st.unter}>Stell deine Bowl zusammen, wir bereiten sie vor – du holst sie am Tresen ab und zahlst dort.</Text>

      {fehler && !menue ? (
        <View style={st.box}>
          <Text style={st.fehler}>{fehler}</Text>
        </View>
      ) : null}

      {menue ? (
        <>
          <Text style={st.abschnitt}>Größe</Text>
          <View style={st.reihe}>
            {menue.sizes.map((s) => (
              <Pressable key={s.slug} onPress={() => setSize(s.slug)} style={[st.groesse, size === s.slug && st.aktiv]}>
                <Text style={[st.groesseName, size === s.slug && st.aktivText]}>{s.name}</Text>
                <Text style={[st.groesseMl, size === s.slug && st.aktivText]}>{s.volume_ml} ml</Text>
                <Text style={[st.groessePreis, size === s.slug && st.aktivText]}>{eur(s.price_cents)}</Text>
              </Pressable>
            ))}
          </View>

          {menue.categories.map((c) => (
            <View key={c.slug} style={{ marginTop: S.lg }}>
              <View style={st.katKopf}>
                <Text style={st.katName}>{c.name}</Text>
                {c.note ? <Text style={st.katNote}>{c.note}</Text> : null}
              </View>
              <View style={st.chips}>
                {c.ingredients.map((i) => {
                  const an = gewaehlt.includes(i.slug);
                  return (
                    <Pressable key={i.slug} onPress={() => umschalten(i.slug)} style={[st.chip, an && st.chipAktiv]}>
                      <Text style={[st.chipText, an && st.chipTextAktiv]}>
                        {i.name}
                        {i.price_cents > 0 ? " +" + eur(i.price_cents) : ""}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))}

          <Text style={st.abschnitt}>Abholung</Text>
          <View style={st.chips}>
            {optionen.map((o) => (
              <Pressable key={o.label} onPress={() => setPickup(o.iso)} style={[st.chip, pickup === o.iso && st.chipAktiv]}>
                <Text style={[st.chipText, pickup === o.iso && st.chipTextAktiv]}>{o.label}</Text>
              </Pressable>
            ))}
          </View>

          <Text style={st.abschnitt}>Zahlung</Text>
          <Pressable onPress={() => setZahlung("applepay")} style={[st.zahlung, zahlung === "applepay" && st.zahlungAktiv]}>
            <Text style={[st.zahlungTitel, zahlung === "applepay" && st.aktivText]}>Mit Apple Pay zahlen</Text>
            <Text style={[st.zahlungText, zahlung === "applepay" && st.aktivText]}>Apple Pay ist vorbereitet – die Zahlung wird noch nicht abgebucht, bitte am Tresen bezahlen.</Text>
          </Pressable>
          <Pressable onPress={() => setZahlung("tresen")} style={[st.zahlung, zahlung === "tresen" && st.zahlungAktiv]}>
            <Text style={[st.zahlungTitel, zahlung === "tresen" && st.aktivText]}>Am Tresen zahlen</Text>
            <Text style={[st.zahlungText, zahlung === "tresen" && st.aktivText]}>Bar oder Karte bei der Abholung.</Text>
          </Pressable>

          <Text style={st.abschnitt}>Notiz (optional)</Text>
          <TextInput style={st.input} value={notiz} onChangeText={setNotiz} placeholder="z. B. ohne Banane, bitte wenig Granola" placeholderTextColor="#A8969C" maxLength={120} />

          <View style={st.summe}>
            <View style={st.summeZeile}>
              <Text style={st.summeLabel}>{groesse?.name} · {groesse?.volume_ml} ml</Text>
              <Text style={st.summeWert}>{eur(groesse?.price_cents || 0)}</Text>
            </View>
            <View style={st.summeZeile}>
              <Text style={st.summeLabel}>Extras ({gewaehlt.filter((x) => (alle.get(x)?.price || 0) > 0).length})</Text>
              <Text style={st.summeWert}>{eur(extras)}</Text>
            </View>
            <View style={[st.summeZeile, { marginTop: S.sm }]}>
              <Text style={st.summeTotal}>Vor Ort zu zahlen</Text>
              <Text style={st.summeTotal}>{eur(payable)}</Text>
            </View>
            {seite?.promo && payable !== total ? <Text style={st.promoHinweis}>{seite.promo.titel} – statt {eur(total)}</Text> : null}
          </View>

          {meldung ? <Text style={st.meldung}>{meldung}</Text> : null}
          <Pressable style={({ pressed }) => [st.knopf, pressed && { opacity: 0.88 }, busy && { opacity: 0.7 }]} onPress={bestellen} disabled={busy}>
            {busy ? <ActivityIndicator color={C.white} /> : <Text style={st.knopfText}>Vorbestellen · {eur(payable)}</Text>}
          </Pressable>
          <Text style={st.klein}>Vorbestellung ist eine Reservierung zur Abholung im Laden. Keine Lieferung, keine Online-Zahlung.</Text>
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
  unter: { fontSize: 14, lineHeight: 20, color: C.inkSoft, marginTop: S.sm },
  box: { backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.line, padding: S.lg, marginTop: S.lg },
  fehler: { color: "#A33A2A", fontSize: 14 },
  abschnitt: { fontSize: 13, letterSpacing: 1.6, fontWeight: "800", color: C.inkSoft, marginTop: S.xl, marginBottom: S.sm, textTransform: "uppercase" },
  reihe: { flexDirection: "row", gap: 8 },
  groesse: { flex: 1, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: S.md, alignItems: "center" },
  aktiv: { backgroundColor: C.acai, borderColor: C.acai },
  aktivText: { color: C.white },
  groesseName: { fontSize: 15, fontWeight: "800", color: C.ink },
  groesseMl: { fontSize: 12, color: C.inkSoft, marginTop: 2 },
  groessePreis: { fontSize: 16, fontWeight: "800", color: C.acai, marginTop: 4 },
  katKopf: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginBottom: S.sm },
  katName: { fontSize: 17, fontWeight: "800", color: C.ink },
  katNote: { fontSize: 12, color: C.inkSoft },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderWidth: 1, borderColor: C.line, backgroundColor: C.card, borderRadius: 18, paddingVertical: 9, paddingHorizontal: 13 },
  chipAktiv: { backgroundColor: C.acai, borderColor: C.acai },
  chipText: { fontSize: 14, fontWeight: "600", color: C.ink },
  chipTextAktiv: { color: C.white, fontWeight: "800" },
  zahlung: { borderWidth: 1, borderColor: C.line, backgroundColor: C.card, borderRadius: 14, padding: S.md, marginBottom: S.sm },
  zahlungAktiv: { backgroundColor: C.ink, borderColor: C.ink },
  zahlungTitel: { fontSize: 16, fontWeight: "800", color: C.ink },
  zahlungText: { fontSize: 13, lineHeight: 18, color: C.inkSoft, marginTop: 2 },
  input: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 12, fontSize: 15, color: C.ink },
  summe: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 16, padding: S.lg, marginTop: S.xl },
  summeZeile: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 },
  summeLabel: { fontSize: 14, color: C.inkSoft },
  summeWert: { fontSize: 14, color: C.ink, fontVariant: ["tabular-nums"] },
  summeTotal: { fontSize: 18, fontWeight: "800", color: C.ink },
  promoHinweis: { fontSize: 13, color: C.leaf, fontWeight: "700", marginTop: S.sm },
  meldung: { fontSize: 14, color: "#A33A2A", marginTop: S.md },
  knopf: { backgroundColor: C.acai, borderRadius: 14, paddingVertical: 16, alignItems: "center", marginTop: S.lg },
  knopfText: { color: C.white, fontSize: 17, fontWeight: "800" },
  klein: { fontSize: 12, lineHeight: 17, color: C.inkSoft, marginTop: S.md, textAlign: "center" },
});
