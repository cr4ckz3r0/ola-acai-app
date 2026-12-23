import { useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { api, ApiError, Member } from "../api";
import { geofencesEinrichten, geofencesStoppen, pushEinrichten } from "../notify";
import Logo from "../components/Logo";
import { C, datumKurz, S } from "../theme";

export default function AccountScreen({
  member,
  token,
  onMember,
  onLogout,
  onDeleted,
}: {
  member: Member;
  token: string;
  onMember: (m: Member) => void;
  onLogout: () => void;
  onDeleted: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [hinweis, setHinweis] = useState("");

  async function setzeEinwilligung(feld: "marketing" | "standort" | "push", wert: boolean) {
    setHinweis("");
    setBusy(feld);
    try {
      if (wert && feld === "standort") {
        const r = await geofencesEinrichten();
        if (r !== "ok") {
          setHinweis("Für Standort-Hinweise braucht die App den Standortzugriff „Immer“. Bitte in den iPhone-/Android-Einstellungen erlauben.");
          setBusy(null);
          return;
        }
      }
      if (!wert && feld === "standort") await geofencesStoppen();
      if (wert && feld === "push") {
        const pushToken = await pushEinrichten(token);
        if (!pushToken) {
          setHinweis("Für Push-Nachrichten braucht die App die Benachrichtigungs-Berechtigung. Bitte in den iPhone-/Android-Einstellungen erlauben.");
          setBusy(null);
          return;
        }
      }
      const r = await api<{ member: Member }>("/api/app/consent", { method: "POST", body: { [feld]: wert }, token });
      onMember(r.member);
    } catch (e) {
      setHinweis(e instanceof ApiError ? e.message : "Das hat nicht geklappt.");
    } finally {
      setBusy(null);
    }
  }

  async function kontoLoeschen() {
    Alert.alert(
      "Konto löschen?",
      "Dein Konto, deine Stempel, Coupons und dein Verlauf werden gelöscht. Das lässt sich nicht rückgängig machen.",
      [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Konto löschen",
          style: "destructive",
          onPress: async () => {
            try {
              await api("/api/app/me", { method: "DELETE", token });
              onDeleted();
            } catch {
              Alert.alert("Das hat nicht geklappt", "Bitte versuche es noch einmal.");
            }
          },
        },
      ],
    );
  }

  const e = member.einwilligung;

  return (
    <ScrollView style={st.flex} contentContainerStyle={st.wrap}>
      <View style={{ marginBottom: S.md }}>
        <Logo height={20} farbe={C.acai} />
      </View>
      <Text style={st.kicker}>KONTO</Text>
      <Text style={st.titel}>Dein Konto</Text>

      <View style={st.box}>
        <Text style={st.label}>{member.email ? "E-Mail" : "Handynummer"}</Text>
        <Text style={st.wert}>{member.email || member.phone || "–"}</Text>
        <Text style={st.label}>Mitglied seit</Text>
        <Text style={st.wert}>{datumKurz(member.mitglied_seit)}</Text>
        <Text style={st.label}>Mitgliedsnummer</Text>
        <Text style={st.wert}>{member.id}</Text>
        <View style={st.trenn} />
        <View style={st.zahlen}>
          <View style={st.zahl}>
            <Text style={st.zahlWert}>{member.punkte_gesamt}</Text>
            <Text style={st.zahlText}>Punkte gesammelt</Text>
          </View>
          <View style={st.zahl}>
            <Text style={st.zahlWert}>{member.punkte_eingeloest}</Text>
            <Text style={st.zahlText}>Punkte eingelöst</Text>
          </View>
          <View style={st.zahl}>
            <Text style={st.zahlWert}>{member.punkte}</Text>
            <Text style={st.zahlText}>Punkte aktuell</Text>
          </View>
        </View>
      </View>

      <View style={st.box}>
        <Text style={st.boxTitel}>Benachrichtigungen & Angebote</Text>
        <Text style={st.boxUnter}>Alles freiwillig – du entscheidest, was du bekommst. Du kannst es jederzeit hier ändern.</Text>

        <View style={st.schalter}>
          <View style={{ flex: 1 }}>
            <Text style={st.schalterTitel}>Push-Nachrichten</Text>
            <Text style={st.schalterText}>Neuigkeiten, Events und Angebote aus dem Laden.</Text>
          </View>
          {busy === "push" ? <ActivityIndicator color={C.acai} /> : (
            <Switch value={e.push} onValueChange={(v) => setzeEinwilligung("push", v)} trackColor={{ true: C.acai, false: C.paperDeep }} thumbColor={C.white} />
          )}
        </View>

        <View style={st.schalter}>
          <View style={{ flex: 1 }}>
            <Text style={st.schalterTitel}>Standort-Hinweise</Text>
            <Text style={st.schalterText}>Wir melden uns, wenn du in der Nähe vom Laden oder am Bahnhof Dinslaken bist. Dafür fragt die App nach dem Standortzugriff „Immer“.</Text>
          </View>
          {busy === "standort" ? <ActivityIndicator color={C.acai} /> : (
            <Switch value={e.standort} onValueChange={(v) => setzeEinwilligung("standort", v)} trackColor={{ true: C.acai, false: C.paperDeep }} thumbColor={C.white} />
          )}
        </View>

        <View style={st.schalter}>
          <View style={{ flex: 1 }}>
            <Text style={st.schalterTitel}>Persönliche Angebote</Text>
            <Text style={st.schalterText}>Auswertung deines Besuchsverhaltens (z. B. Punkte, letzter Besuch), damit wir dir passende Coupons geben können – etwa wenn du länger nicht da warst.</Text>
          </View>
          {busy === "marketing" ? <ActivityIndicator color={C.acai} /> : (
            <Switch value={e.marketing} onValueChange={(v) => setzeEinwilligung("marketing", v)} trackColor={{ true: C.acai, false: C.paperDeep }} thumbColor={C.white} />
          )}
        </View>

        {hinweis ? <Text style={st.hinweis}>{hinweis}</Text> : null}
        <Text style={st.klein}>Gespeichert werden: E-Mail-Adresse, Stempel und Einlösungen, Coupons, Push-Token und – nur mit deiner Einwilligung – Besuche im Ladenbereich. Kein Standortverlauf, keine Werbe-IDs, keine Weitergabe an Dritte. Mehr in der Datenschutzerklärung.</Text>
      </View>

      <View style={st.box}>
        <Text style={st.boxTitel}>Verlauf</Text>
        {member.verlauf.length === 0 ? (
          <Text style={st.leer}>Noch keine Einträge. Deine ersten Punkte warten am Tresen.</Text>
        ) : (
          member.verlauf.map((v, i) => (
            <View key={i} style={st.verlauf}>
              <Text style={[st.art, v.art === "eingeloest" && st.artGold]}>{v.art === "eingeloest" ? "Abzug: " + v.punkte + " Punkte" : "+" + v.punkte + " Punkte"}{v.grund ? " · " + (v.grund === "einkauf" ? "Einkauf" : v.grund === "belohnung" ? "Belohnung" : v.grund === "gutschein" ? "Gutschein" : v.grund === "coupon" ? "Coupon" : v.grund === "umstellung" ? "Übernahme" : v.grund) : ""}</Text>
              <Text style={st.zeit}>{datumKurz(v.zeit)}</Text>
            </View>
          ))
        )}
      </View>

      <Pressable style={st.zweit} onPress={onLogout}>
        <Text style={st.zweitText}>Abmelden</Text>
      </Pressable>
      <Pressable style={st.gefahr} onPress={kontoLoeschen}>
        <Text style={st.gefahrText}>Konto und Daten löschen</Text>
      </Pressable>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  flex: { flex: 1, backgroundColor: C.paper },
  wrap: { padding: S.lg, paddingBottom: S.xxl },
  kicker: { fontSize: 12, letterSpacing: 2.4, fontWeight: "800", color: C.acai },
  titel: { fontSize: 28, lineHeight: 33, fontWeight: "800", color: C.ink, marginTop: 6, letterSpacing: -0.4 },
  box: { backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.line, padding: S.lg, marginTop: S.md },
  boxTitel: { fontSize: 16, fontWeight: "800", color: C.ink, marginBottom: S.sm },
  boxUnter: { fontSize: 13, lineHeight: 19, color: C.inkSoft, marginBottom: S.sm },
  label: { fontSize: 11, letterSpacing: 1.6, fontWeight: "800", color: C.inkSoft, marginTop: S.sm },
  wert: { fontSize: 16, color: C.ink, marginTop: 2 },
  trenn: { height: 1, backgroundColor: C.line, marginVertical: S.md },
  zahlen: { flexDirection: "row", justifyContent: "space-between" },
  zahl: { flex: 1, alignItems: "center" },
  zahlWert: { fontSize: 24, fontWeight: "800", color: C.acai },
  zahlText: { fontSize: 12, color: C.inkSoft, marginTop: 2, textAlign: "center" },
  schalter: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderTopWidth: 1, borderTopColor: C.paperDeep },
  schalterTitel: { fontSize: 15, fontWeight: "700", color: C.ink },
  schalterText: { fontSize: 13, lineHeight: 18, color: C.inkSoft, marginTop: 2 },
  hinweis: { fontSize: 13, lineHeight: 19, color: "#8A5A00", backgroundColor: "#FFF8EA", borderRadius: 10, padding: S.md, marginTop: S.sm },
  klein: { fontSize: 12, lineHeight: 17, color: C.inkSoft, marginTop: S.md },
  verlauf: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 9, borderTopWidth: 1, borderTopColor: C.paperDeep },
  art: { fontSize: 15, color: C.ink, fontWeight: "600" },
  artGold: { color: C.acai, fontWeight: "800" },
  zeit: { fontSize: 13, color: C.inkSoft },
  leer: { fontSize: 14, color: C.inkSoft, lineHeight: 20 },
  zweit: { borderWidth: 1, borderColor: C.line, backgroundColor: C.card, borderRadius: 12, paddingVertical: 14, alignItems: "center", marginTop: S.xl },
  zweitText: { color: C.ink, fontSize: 16, fontWeight: "700" },
  gefahr: { paddingVertical: 14, alignItems: "center", marginTop: S.sm },
  gefahrText: { color: "#A33A2A", fontSize: 15, fontWeight: "600" },
});
