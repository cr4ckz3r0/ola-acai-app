import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { api, ApiError } from "../api";
import { pushEinrichten, standortBerechtigungAnfragen, startBerechtigungenMerken } from "../notify";
import Logo from "../components/Logo";
import { C, S } from "../theme";

// Einmaliger Schritt nach dem Start/Login: Berechtigungen kurz und ehrlich erklären,
// Push und Standort („Beim Verwenden“) nur auf ausdrückliche Auswahl anfragen.
export default function BerechtigungenScreen({ token, onFertig }: { token: string; onFertig: () => void }) {
  const [push, setPush] = useState(false);
  const [standort, setStandort] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fehler, setFehler] = useState("");

  async function fertig(erlauben: boolean) {
    if (busy) return;
    setFehler("");
    setBusy(true);
    try {
      if (erlauben) {
        if (push) {
          const pushToken = await pushEinrichten(token);
          if (pushToken) await api("/api/app/consent", { method: "POST", body: { push: true }, token });
        }
        if (standort) await standortBerechtigungAnfragen();
      }
      await startBerechtigungenMerken();
      onFertig();
    } catch (e) {
      setFehler(e instanceof ApiError ? e.message : "Das hat nicht geklappt. Du kannst es später unter Konto aktivieren.");
    } finally {
      setBusy(false);
    }
  }

  const etwasGewaehlt = push || standort;

  return (
    <ScrollView style={st.flex} contentContainerStyle={st.wrap}>
      <View style={{ marginBottom: S.md }}>
        <Logo height={22} farbe={C.acai} />
      </View>
      <Text style={st.kicker}>BERECHTIGUNGEN</Text>
      <Text style={st.titel}>Was die App nutzen darf</Text>
      <Text style={st.unter}>Wähle, was du erlauben möchtest. Beides ist freiwillig.</Text>

      <View style={st.box}>
        <View style={st.zeile}>
          <View style={{ flex: 1 }}>
            <Text style={st.zeileTitel}>Push-Nachrichten</Text>
            <Text style={st.zeileText}>Angebote und Neuigkeiten aus dem Laden.</Text>
          </View>
          <Switch
            value={push}
            onValueChange={setPush}
            disabled={busy}
            trackColor={{ true: C.acai, false: C.paperDeep }}
            thumbColor={C.white}
          />
        </View>
        <View style={st.zeile}>
          <View style={{ flex: 1 }}>
            <Text style={st.zeileTitel}>Standort</Text>
            <Text style={st.zeileText}>Zeigt dir, ob du gerade im Laden bist – nur während die App offen ist.</Text>
          </View>
          <Switch
            value={standort}
            onValueChange={setStandort}
            disabled={busy}
            trackColor={{ true: C.acai, false: C.paperDeep }}
            thumbColor={C.white}
          />
        </View>
      </View>

      {fehler ? <Text style={st.fehler}>{fehler}</Text> : null}

      <Pressable
        style={({ pressed }) => [st.knopf, pressed && st.knopfGedrueckt, busy && st.knopfAus]}
        onPress={() => fertig(true)}
        disabled={busy}
      >
        {busy ? <ActivityIndicator color={C.white} /> : <Text style={st.knopfText}>{etwasGewaehlt ? "Auswahl erlauben" : "Weiter"}</Text>}
      </Pressable>
      {etwasGewaehlt ? (
        <Pressable style={st.zweit} onPress={() => fertig(false)} disabled={busy}>
          <Text style={[st.zweitText, busy && st.zweitAus]}>Ohne Berechtigungen weiter</Text>
        </Pressable>
      ) : null}

      <Text style={st.klein}>
        Jederzeit änderbar: Push und Standort-Hinweise unter Konto, den Standortzugriff zusätzlich in den Geräte-Einstellungen.
      </Text>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  flex: { flex: 1, backgroundColor: C.paper },
  wrap: { flexGrow: 1, justifyContent: "center", padding: S.xl },
  kicker: { fontSize: 12, letterSpacing: 2.4, fontWeight: "800", color: C.acai },
  titel: { fontSize: 28, lineHeight: 33, fontWeight: "800", color: C.ink, marginTop: 6, letterSpacing: -0.4 },
  unter: { fontSize: 15, lineHeight: 22, color: C.inkSoft, marginTop: S.sm },
  box: { backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.line, paddingHorizontal: S.lg, paddingVertical: S.sm, marginTop: S.lg },
  zeile: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderTopWidth: 1, borderTopColor: C.paperDeep },
  zeileTitel: { fontSize: 15, fontWeight: "700", color: C.ink },
  zeileText: { fontSize: 13, lineHeight: 18, color: C.inkSoft, marginTop: 2 },
  fehler: { color: "#A33A2A", fontSize: 14, marginTop: S.sm, lineHeight: 20 },
  knopf: {
    backgroundColor: C.acai,
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: "center",
    marginTop: S.lg,
    minHeight: 52,
    justifyContent: "center",
  },
  knopfGedrueckt: { backgroundColor: C.acaiDark },
  knopfAus: { opacity: 0.7 },
  knopfText: { color: C.white, fontSize: 17, fontWeight: "700" },
  zweit: { alignItems: "center", paddingVertical: 12, marginTop: S.xs },
  zweitText: { color: C.acai, fontSize: 15, fontWeight: "600" },
  zweitAus: { color: "#A8969C" },
  klein: { textAlign: "center", color: C.inkSoft, fontSize: 12, lineHeight: 18, marginTop: S.xl },
});
