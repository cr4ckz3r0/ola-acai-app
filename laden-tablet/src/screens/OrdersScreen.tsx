import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useAudioPlayer, setAudioModeAsync } from "expo-audio";
import * as Haptics from "expo-haptics";
import { Bestellung, holeBestellungen, setzeBestellStatus } from "../api";
import { C, S, eur, uhr } from "../theme";

const POLL_MS = 4000;
const GRUPPEN = [
  { status: "offen", titel: "Neu" },
  { status: "in_zubereitung", titel: "In Zubereitung" },
  { status: "abholbereit", titel: "Abholbereit" },
] as const;

type Props = { cockpitUrl: string; bridgeToken: string };

export default function OrdersScreen({ cockpitUrl, bridgeToken }: Props) {
  const [orders, setOrders] = useState<Bestellung[]>([]);
  const [fehler, setFehler] = useState<string | null>(null);
  const [verbunden, setVerbunden] = useState(false);
  const [tonAn, setTonAn] = useState(true);
  const [zieht, setZieht] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [frischIds, setFrischIds] = useState<Set<number>>(new Set());

  const bekannteIds = useRef<Set<number> | null>(null);
  const laeuft = useRef(false);
  const tonAnRef = useRef(true);
  const player = useAudioPlayer(require("../../assets/beep.wav"));

  tonAnRef.current = tonAn;

  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
  }, []);

  const klingeln = useCallback(() => {
    if (!tonAnRef.current) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    const stoesse = [0, 900, 1800];
    for (const ms of stoesse) {
      setTimeout(() => {
        try {
          player.seekTo(0).then(() => player.play()).catch(() => {});
        } catch {
          // egal
        }
      }, ms);
    }
  }, [player]);

  const laden = useCallback(
    async (manuell = false) => {
      if (laeuft.current) return;
      laeuft.current = true;
      if (manuell) setZieht(true);
      try {
        const liste = await holeBestellungen(cockpitUrl, bridgeToken);
        setVerbunden(true);
        setFehler(null);

        const ids = new Set(liste.map((o) => o.id));
        if (bekannteIds.current === null) {
          // Erstes Laden: nur klingeln, wenn gerade eben eine Bestellung eingegangen ist.
          const jetzt = Date.now();
          const frische = liste.filter((o) => o.status === "offen" && jetzt - new Date(o.created_at).getTime() < 90000);
          if (frische.length > 0) {
            klingeln();
            setFrischIds(new Set(frische.map((o) => o.id)));
            setTimeout(() => setFrischIds(new Set()), 9000);
          }
        } else {
          const neue = liste.filter((o) => !bekannteIds.current!.has(o.id));
          if (neue.length > 0) {
            klingeln();
            setFrischIds((alt) => {
              const neu = new Set(alt);
              neue.forEach((o) => neu.add(o.id));
              return neu;
            });
            setTimeout(() => {
              setFrischIds((alt) => {
                const neu = new Set(alt);
                neue.forEach((o) => neu.delete(o.id));
                return neu;
              });
            }, 9000);
            const erste = neue[0];
            Alert.alert(
              neue.length === 1 ? `Neue Bestellung ${erste.order_no}` : `${neue.length} neue Bestellungen`,
              neue.length === 1 ? "Bitte annehmen oder stornieren." : neue.map((o) => o.order_no).join(", ")
            );
          }
        }
        bekannteIds.current = ids;
        setOrders(liste);
      } catch (e: any) {
        setVerbunden(false);
        setFehler(e?.message || "Keine Verbindung zum Laden-Bestellpostfach.");
      } finally {
        laeuft.current = false;
        if (manuell) setZieht(false);
      }
    },
    [bridgeToken, cockpitUrl, klingeln]
  );

  useEffect(() => {
    bekannteIds.current = null;
    setOrders([]);
    laden();
    const timer = setInterval(() => laden(), POLL_MS);
    return () => clearInterval(timer);
  }, [laden]);

  async function statusWechseln(o: Bestellung, status: string) {
    if (status === "storniert") {
      const ok = await new Promise<boolean>((resolve) => {
        Alert.alert("Stornieren?", `Bestellung ${o.order_no} wirklich stornieren?`, [
          { text: "Nein", style: "cancel", onPress: () => resolve(false) },
          { text: "Stornieren", style: "destructive", onPress: () => resolve(true) },
        ]);
      });
      if (!ok) return;
    }
    setBusyId(o.id);
    try {
      await setzeBestellStatus(cockpitUrl, bridgeToken, o.id, status);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      await laden();
    } catch (e: any) {
      Alert.alert("Hat nicht geklappt", e?.message || "Bitte noch einmal versuchen.");
    } finally {
      setBusyId(null);
    }
  }

  const offen = orders.filter((o) => o.status === "offen").length;

  return (
    <View style={st.flex}>
      <View style={st.leiste}>
        <View style={[st.punkt, { backgroundColor: verbunden ? C.leaf : C.rot }]} />
        <Text style={st.leisteText}>
          {verbunden ? "Verbunden" : fehler ? "Keine Verbindung" : "Verbinde …"}
          {offen > 0 ? ` · ${offen} neu` : ""}
        </Text>
        <View style={st.tonBox}>
          <Text style={st.tonText}>Ton</Text>
          <Switch
            value={tonAn}
            onValueChange={(v) => {
              setTonAn(v);
              if (v) klingeln();
            }}
            trackColor={{ false: C.line, true: C.acaiDark }}
            thumbColor={tonAn ? C.acai : C.muted}
          />
        </View>
      </View>

      <ScrollView
        style={st.flex}
        contentContainerStyle={st.inhalt}
        refreshControl={<RefreshControl refreshing={zieht} onRefresh={() => laden(true)} tintColor={C.acai} />}
      >
        {fehler && orders.length === 0 ? (
          <View style={st.fehlerBox}>
            <Text style={st.fehlerTitel}>Keine Verbindung zum Laden-Bestellpostfach</Text>
            <Text style={st.fehlerText}>{fehler}</Text>
            <Text style={st.fehlerText}>Läuft das Cockpit und sind Tablet und Rechner im gleichen WLAN?</Text>
          </View>
        ) : null}

        <View style={st.spalten}>
          {GRUPPEN.map((g) => {
            const liste = orders.filter((o) => o.status === g.status);
            return (
              <View key={g.status} style={[st.spalte, g.status === "offen" && st.spalteNeu]}>
                <View style={st.spaltenKopf}>
                  <Text style={[st.spaltenTitel, g.status === "offen" && { color: "#F0C3E6" }]}>{g.titel}</Text>
                  <View style={st.zahl}>
                    <Text style={st.zahlText}>{liste.length}</Text>
                  </View>
                </View>
                {liste.length === 0 ? (
                  <Text style={st.leer}>{g.status === "offen" ? "Noch keine neuen Bestellungen." : "Nichts offen."}</Text>
                ) : (
                  liste.map((o) => (
                    <BestellKarte
                      key={o.id}
                      o={o}
                      frisch={frischIds.has(o.id)}
                      busy={busyId === o.id}
                      onStatus={(status) => statusWechseln(o, status)}
                    />
                  ))
                )}
              </View>
            );
          })}
        </View>
        <Text style={st.fuss}>Bezahlt wird am Tresen / Flatpay-Terminal – keine Online-Abbuchung.</Text>
      </ScrollView>
    </View>
  );
}

function vonWem(o: Bestellung): string {
  const app = o.app_items || {};
  const teile: string[] = [];
  if (app.member_name) teile.push(app.member_name);
  if (app.member_email && app.member_email !== app.member_name) teile.push(app.member_email);
  if (!teile.length && o.customer_name && o.customer_name !== "Laufkund:in") teile.push(o.customer_name);
  return teile.length ? teile.join(" · ") : "Gast (nicht angemeldet)";
}

function BestellKarte({ o, frisch, busy, onStatus }: { o: Bestellung; frisch: boolean; busy: boolean; onStatus: (status: string) => void }) {
  const app = o.app_items || {};
  const extras = app.extras || [];
  const posten = app.size
    ? `${app.size.name} · ${app.size.volume_ml} ml`
    : o.items_summary || "Bestellung";

  return (
    <View style={[st.karte, frisch && st.karteFrisch]}>
      <View style={st.karteKopf}>
        <Text style={st.nr}>{o.order_no}</Text>
        <Text style={st.eingang}>Eingang {uhr(o.created_at)} Uhr</Text>
      </View>
      <Text style={[st.abholung, o.pickup_at ? { color: C.goldSoft } : { color: C.greenSoft }]}>
        {o.pickup_at ? `Abholung um ${uhr(o.pickup_at)} Uhr` : "Abholung: so schnell wie möglich"}
      </Text>
      <Text style={st.gast}>
        Von: <Text style={st.gastFett}>{vonWem(o)}</Text>
      </Text>
      <View style={st.posten}>
        <View style={st.postenZeile}>
          <Text style={st.groesse}>{posten}</Text>
          {app.size ? <Text style={st.preis}>{eur(app.size.price_cents)}</Text> : null}
        </View>
        {extras.length > 0 ? (
          <View style={st.extras}>
            {extras.map((e) => (
              <View key={e.slug} style={st.extra}>
                <Text style={st.extraText}>
                  {e.name}
                  {e.price_cents > 0 ? ` +${eur(e.price_cents)}` : ""}
                </Text>
              </View>
            ))}
          </View>
        ) : app.size ? (
          <Text style={st.ohneExtras}>Ohne Extras</Text>
        ) : null}
        {app.promo ? <Text style={st.promo}>Aktion: {app.promo}</Text> : null}
      </View>
      {o.note ? <Text style={st.notiz}>Notiz: {o.note}</Text> : null}
      <View style={st.summe}>
        <Text style={st.summeLabel}>Am Tresen zu zahlen</Text>
        <Text style={st.summeWert}>{eur(o.total_cents)}</Text>
      </View>
      <View style={st.aktionen}>
        {o.status === "offen" ? (
          <Knopf titel="Annehmen" art="primary" busy={busy} onPress={() => onStatus("in_zubereitung")} />
        ) : null}
        {o.status === "in_zubereitung" ? (
          <Knopf titel="Abholbereit" art="primary" busy={busy} onPress={() => onStatus("abholbereit")} />
        ) : null}
        {o.status === "abholbereit" ? (
          <Knopf titel="Abgeholt · Fertig" art="fertig" busy={busy} onPress={() => onStatus("abgeschlossen")} />
        ) : null}
        <Knopf titel="Stornieren" art="leise" busy={busy} onPress={() => onStatus("storniert")} />
      </View>
    </View>
  );
}

function Knopf({ titel, art, busy, onPress }: { titel: string; art: "primary" | "fertig" | "leise"; busy: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      style={({ pressed }) => [
        st.knopf,
        art === "primary" && st.knopfPrimary,
        art === "fertig" && st.knopfFertig,
        art === "leise" && st.knopfLeise,
        (pressed || busy) && { opacity: 0.6 },
      ]}
    >
      <Text style={[st.knopfText, art === "fertig" && { color: "#10240C" }, art === "leise" && st.knopfLeiseText]}>{busy ? "…" : titel}</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  flex: { flex: 1 },
  leiste: { flexDirection: "row", alignItems: "center", paddingHorizontal: S.xl, paddingVertical: S.sm, borderBottomWidth: 1, borderBottomColor: C.line, backgroundColor: C.bg },
  punkt: { width: 10, height: 10, borderRadius: 5, marginRight: S.sm },
  leisteText: { color: C.muted, fontSize: 15, fontWeight: "700", flex: 1 },
  tonBox: { flexDirection: "row", alignItems: "center" },
  tonText: { color: C.muted, fontSize: 14, fontWeight: "700", marginRight: S.sm },
  inhalt: { padding: S.lg, paddingBottom: S.xxl },
  spalten: { flexDirection: "row", gap: S.lg, alignItems: "flex-start" },
  spalte: { flex: 1, backgroundColor: "rgba(36,16,29,0.65)", borderWidth: 1, borderColor: C.line, borderRadius: 18, padding: S.md },
  spalteNeu: { borderColor: "rgba(176,85,159,0.75)" },
  spaltenKopf: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: S.md, paddingHorizontal: S.xs },
  spaltenTitel: { color: C.muted, fontSize: 14, fontWeight: "800", letterSpacing: 1.4, textTransform: "uppercase" },
  zahl: { backgroundColor: C.card2, borderWidth: 1, borderColor: C.line, borderRadius: 999, minWidth: 30, paddingHorizontal: 10, paddingVertical: 2, alignItems: "center" },
  zahlText: { color: C.text, fontWeight: "800", fontSize: 14 },
  leer: { color: C.muted, fontSize: 15, paddingVertical: S.lg, paddingHorizontal: S.xs },
  karte: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 16, padding: S.lg, marginBottom: S.md },
  karteFrisch: { borderColor: C.acai, borderWidth: 2, backgroundColor: "#2E1427" },
  karteKopf: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginBottom: S.xs },
  nr: { color: C.text, fontSize: 28, fontWeight: "900", letterSpacing: -0.4 },
  eingang: { color: C.muted, fontSize: 14 },
  abholung: { fontSize: 17, fontWeight: "800", marginBottom: S.sm },
  gast: { color: C.muted, fontSize: 15, marginBottom: S.sm },
  gastFett: { color: C.text, fontWeight: "800" },
  posten: { borderTopWidth: 1, borderTopColor: C.line, borderStyle: "dashed", paddingTop: S.md },
  postenZeile: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: S.sm },
  groesse: { color: C.text, fontSize: 20, fontWeight: "900", flex: 1 },
  preis: { color: C.text, fontSize: 18, fontWeight: "800" },
  extras: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: S.sm },
  extra: { backgroundColor: C.card2, borderWidth: 1, borderColor: C.line, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  extraText: { color: C.goldSoft, fontSize: 15, fontWeight: "700" },
  ohneExtras: { color: C.muted, fontSize: 15, marginTop: S.sm },
  promo: { color: C.greenSoft, fontSize: 15, fontWeight: "700", marginTop: S.sm },
  notiz: { color: C.text, fontSize: 16, backgroundColor: "rgba(224,163,60,0.12)", borderLeftWidth: 3, borderLeftColor: C.warn, borderRadius: 8, padding: S.sm, marginTop: S.md },
  summe: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", borderTopWidth: 1, borderTopColor: C.line, marginTop: S.md, paddingTop: S.sm },
  summeLabel: { color: C.muted, fontSize: 14 },
  summeWert: { color: C.text, fontSize: 26, fontWeight: "900" },
  aktionen: { flexDirection: "row", flexWrap: "wrap", gap: S.sm, marginTop: S.md },
  knopf: { flexGrow: 1, minHeight: 58, borderRadius: 14, alignItems: "center", justifyContent: "center", paddingHorizontal: S.lg, backgroundColor: C.card2, borderWidth: 1, borderColor: C.line },
  knopfPrimary: { backgroundColor: C.acai, borderColor: "transparent" },
  knopfFertig: { backgroundColor: C.leaf, borderColor: "transparent" },
  knopfLeise: { flexGrow: 0, minHeight: 50, backgroundColor: "transparent", paddingHorizontal: S.md },
  knopfText: { color: C.white, fontSize: 18, fontWeight: "900" },
  knopfLeiseText: { color: C.muted, fontSize: 15, fontWeight: "700" },
  fehlerBox: { backgroundColor: C.card, borderWidth: 1, borderColor: C.rot, borderRadius: 16, padding: S.lg, marginBottom: S.lg },
  fehlerTitel: { color: C.text, fontSize: 18, fontWeight: "800", marginBottom: S.xs },
  fehlerText: { color: C.muted, fontSize: 15, marginTop: 2 },
  fuss: { color: C.muted, fontSize: 14, textAlign: "center", marginTop: S.xl },
});
