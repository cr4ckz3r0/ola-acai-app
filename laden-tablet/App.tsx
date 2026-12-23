import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useKeepAwake } from "expo-keep-awake";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { LadenEinstellungen, holeBestellungen, ladeEinstellungen, speichereEinstellungen } from "./src/api";
import OrdersScreen from "./src/screens/OrdersScreen";
import StampScreen from "./src/screens/StampScreen";
import { C, S } from "./src/theme";

type Tab = "bestellungen" | "stempel";

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Shell />
    </SafeAreaProvider>
  );
}

function Shell() {
  useKeepAwake();
  const [settings, setSettings] = useState<LadenEinstellungen | null>(null);
  const [tab, setTab] = useState<Tab>("bestellungen");
  const [einstellungenOffen, setEinstellungenOffen] = useState(false);
  const [verbunden, setVerbunden] = useState<boolean | null>(null);
  const [offenCount, setOffenCount] = useState(0);

  useEffect(() => {
    ladeEinstellungen().then(setSettings);
  }, []);

  const pruefen = useCallback(async (s: LadenEinstellungen) => {
    try {
      const liste = await holeBestellungen(s.cockpitUrl, s.bridgeToken);
      setVerbunden(true);
      setOffenCount(liste.filter((o) => o.status === "offen").length);
    } catch {
      setVerbunden(false);
    }
  }, []);

  useEffect(() => {
    if (!settings || !settings.cockpitUrl || !settings.bridgeToken) return;
    setVerbunden(null);
    pruefen(settings);
    const t = setInterval(() => pruefen(settings), 8000);
    return () => clearInterval(t);
  }, [settings, pruefen]);

  if (settings === null) {
    return (
      <SafeAreaView style={st.flex}>
        <View style={st.zentriert}>
          <ActivityIndicator color={C.acai} size="large" />
        </View>
      </SafeAreaView>
    );
  }

  const eingerichtet = settings.cockpitUrl.trim().length > 0 && settings.bridgeToken.trim().length > 0;

  if (!eingerichtet) {
    return (
      <SafeAreaView style={st.flex}>
        <Einrichtung
          start={settings}
          titel="OLA Laden einrichten"
          text="Dieses Tablet zeigt neue App-Bestellungen mit Ton an und scannt die Stempelkarte der Gäste. Adresse und Laden-Schlüssel stehen im Cockpit unter Einstellungen → Laden-Bestellpostfach."
          onSave={async (e) => {
            await speichereEinstellungen(e);
            setSettings({ ...e, cockpitUrl: e.cockpitUrl.trim().replace(/\/+$/, ""), bridgeToken: e.bridgeToken.trim(), adminKey: e.adminKey.trim() });
          }}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={st.flex} edges={["top", "left", "right", "bottom"]}>
      <View style={st.kopf}>
        <View style={st.marke}>
          <View style={st.logo}>
            <Text style={st.logoText}>O</Text>
          </View>
          <View>
            <Text style={st.titel}>OLA AÇAÍ · Laden</Text>
            <Text style={st.unter}>Bestellungen · Stempelkarte</Text>
          </View>
        </View>

        <View style={st.tabs}>
          <Pressable style={[st.tab, tab === "bestellungen" && st.tabAktiv]} onPress={() => setTab("bestellungen")}>
            <Text style={[st.tabText, tab === "bestellungen" && st.tabTextAktiv]}>Bestellungen{offenCount > 0 ? ` (${offenCount})` : ""}</Text>
          </Pressable>
          <Pressable style={[st.tab, tab === "stempel" && st.tabAktiv]} onPress={() => setTab("stempel")}>
            <Text style={[st.tabText, tab === "stempel" && st.tabTextAktiv]}>Code scannen</Text>
          </Pressable>
        </View>

        <View style={[st.status, verbunden === false && { borderColor: C.rot }]}>
          <View style={[st.statusPunkt, { backgroundColor: verbunden === true ? C.leaf : verbunden === false ? C.rot : C.muted }]} />
          <Text style={st.statusText}>{verbunden === true ? "Verbunden" : verbunden === false ? "Offline" : "Verbinde …"}</Text>
        </View>
        <Pressable style={st.zahnrad} onPress={() => setEinstellungenOffen(true)} accessibilityLabel="Einstellungen">
          <Text style={st.zahnradText}>⚙</Text>
        </Pressable>
      </View>

      {tab === "bestellungen" ? (
        <OrdersScreen cockpitUrl={settings.cockpitUrl} bridgeToken={settings.bridgeToken} />
      ) : (
        <StampScreen adminKey={settings.adminKey} onOpenSettings={() => setEinstellungenOffen(true)} />
      )}

      <Modal visible={einstellungenOffen} animationType="slide" transparent onRequestClose={() => setEinstellungenOffen(false)}>
        <View style={st.modalHintergrund}>
          <View style={st.modalKarte}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={st.modalTitel}>Einstellungen</Text>
              <Einrichtung
                start={settings}
                titel=""
                text="Der Laden-Schlüssel verbindet das Tablet mit dem Bestellpostfach im Cockpit. Der Admin-Schlüssel (von ola-acai.de) wird nur für die Stempelkarte gebraucht."
                knopfText="Speichern"
                onAbbrechen={() => setEinstellungenOffen(false)}
                onSave={async (e) => {
                  await speichereEinstellungen(e);
                  setSettings({ ...e, cockpitUrl: e.cockpitUrl.trim().replace(/\/+$/, ""), bridgeToken: e.bridgeToken.trim(), adminKey: e.adminKey.trim() });
                  setEinstellungenOffen(false);
                }}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function Einrichtung({
  start,
  titel,
  text,
  knopfText = "Verbinden",
  onSave,
  onAbbrechen,
}: {
  start: LadenEinstellungen;
  titel: string;
  text: string;
  knopfText?: string;
  onSave: (e: LadenEinstellungen) => Promise<void>;
  onAbbrechen?: () => void;
}) {
  const [cockpitUrl, setCockpitUrl] = useState(start.cockpitUrl);
  const [bridgeToken, setBridgeToken] = useState(start.bridgeToken);
  const [adminKey, setAdminKey] = useState(start.adminKey);
  const [fehler, setFehler] = useState("");
  const [busy, setBusy] = useState(false);

  async function speichern() {
    if (!cockpitUrl.trim() || !bridgeToken.trim()) {
      setFehler("Bitte Laden-Adresse und Laden-Schlüssel eintragen.");
      return;
    }
    setBusy(true);
    setFehler("");
    try {
      await onSave({ cockpitUrl, bridgeToken, adminKey });
    } catch {
      setFehler("Speichern hat nicht geklappt.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={st.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={st.einrichtWrap} keyboardShouldPersistTaps="handled">
        {titel ? <Text style={st.einrichtTitel}>{titel}</Text> : null}
        {text ? <Text style={st.einrichtText}>{text}</Text> : null}

        <Text style={st.feldLabel}>Laden-Adresse (Cockpit)</Text>
        <TextInput
          style={st.input}
          value={cockpitUrl}
          onChangeText={setCockpitUrl}
          placeholder="http://192.168.8.9:8787"
          placeholderTextColor={C.muted}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          keyboardType="url"
        />
        <Text style={st.hinweis}>Steht im Cockpit unter Einstellungen → Laden-Bestellpostfach (Knopf „Laden-Tablet öffnen“ → Adresse vor /laden).</Text>

        <Text style={st.feldLabel}>Laden-Schlüssel</Text>
        <TextInput
          style={st.input}
          value={bridgeToken}
          onChangeText={setBridgeToken}
          placeholder="Schlüssel aus dem Cockpit"
          placeholderTextColor={C.muted}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
        />

        <Text style={st.feldLabel}>Admin-Schlüssel (für Stempelkarte, optional)</Text>
        <TextInput
          style={st.input}
          value={adminKey}
          onChangeText={setAdminKey}
          placeholder="Schlüssel von ola-acai.de"
          placeholderTextColor={C.muted}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          secureTextEntry
        />
        <Text style={st.hinweis}>Liegt auf dem Server in /root/acai/creds/ola-admin.txt – derselbe Schlüssel wie für die Admin-Seite im Browser.</Text>

        {fehler ? <Text style={st.fehler}>{fehler}</Text> : null}

        <Pressable style={[st.knopfPrimary, busy && { opacity: 0.6 }]} disabled={busy} onPress={speichern}>
          <Text style={st.knopfText}>{busy ? "Speichere …" : knopfText}</Text>
        </Pressable>
        {onAbbrechen ? (
          <Pressable style={st.knopfLeise} onPress={onAbbrechen}>
            <Text style={st.knopfLeiseText}>Abbrechen</Text>
          </Pressable>
        ) : null}
        <Text style={st.klein}>Bezahlt wird am Tresen / Flatpay-Terminal – keine Online-Abbuchung.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  flex: { flex: 1, backgroundColor: C.bg },
  zentriert: { flex: 1, alignItems: "center", justifyContent: "center" },
  kopf: { flexDirection: "row", alignItems: "center", gap: S.md, paddingHorizontal: S.lg, paddingVertical: S.sm, borderBottomWidth: 1, borderBottomColor: C.line, backgroundColor: "rgba(23,9,18,0.92)", flexWrap: "wrap" },
  marke: { flexDirection: "row", alignItems: "center", gap: S.sm, marginRight: "auto" },
  logo: { width: 42, height: 42, borderRadius: 12, backgroundColor: C.acaiDark, alignItems: "center", justifyContent: "center" },
  logoText: { color: C.white, fontSize: 24, fontWeight: "900" },
  titel: { color: C.text, fontSize: 18, fontWeight: "900", letterSpacing: 0.4 },
  unter: { color: C.muted, fontSize: 13, fontWeight: "600" },
  tabs: { flexDirection: "row", backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.line, padding: 4, gap: 4 },
  tab: { paddingHorizontal: S.lg, paddingVertical: S.sm, borderRadius: 10 },
  tabAktiv: { backgroundColor: C.acai },
  tabText: { color: C.muted, fontSize: 16, fontWeight: "800" },
  tabTextAktiv: { color: C.white },
  status: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderColor: C.line, borderRadius: 999, paddingHorizontal: S.md, paddingVertical: 8, backgroundColor: C.card },
  statusPunkt: { width: 10, height: 10, borderRadius: 5 },
  statusText: { color: C.text, fontSize: 14, fontWeight: "800" },
  zahnrad: { width: 46, height: 46, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, alignItems: "center", justifyContent: "center" },
  zahnradText: { color: C.text, fontSize: 22 },
  einrichtWrap: { width: "100%", maxWidth: 620, alignSelf: "center", padding: S.xl, gap: 6 },
  einrichtTitel: { color: C.text, fontSize: 28, fontWeight: "900", marginBottom: S.sm },
  einrichtText: { color: C.muted, fontSize: 16, lineHeight: 23, marginBottom: S.md },
  feldLabel: { color: C.muted, fontSize: 14, fontWeight: "800", marginTop: S.md, marginBottom: 6 },
  input: { minHeight: 56, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, color: C.text, paddingHorizontal: S.md, fontSize: 18 },
  hinweis: { color: C.muted, fontSize: 13.5, lineHeight: 19, marginTop: 4 },
  fehler: { color: C.rot, fontSize: 15, fontWeight: "700", marginTop: S.sm },
  knopfPrimary: { minHeight: 58, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: C.acai, marginTop: S.lg, paddingHorizontal: S.lg },
  knopfText: { color: C.white, fontSize: 18, fontWeight: "900" },
  knopfLeise: { minHeight: 48, alignItems: "center", justifyContent: "center", marginTop: S.xs },
  knopfLeiseText: { color: C.muted, fontSize: 16, fontWeight: "700" },
  klein: { color: C.muted, fontSize: 13, textAlign: "center", marginTop: S.lg },
  modalHintergrund: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "center", alignItems: "center", padding: S.lg },
  modalKarte: { width: "100%", maxWidth: 640, maxHeight: "90%", backgroundColor: C.bg, borderRadius: 20, borderWidth: 1, borderColor: C.line, padding: S.lg },
  modalTitel: { color: C.text, fontSize: 24, fontWeight: "900", marginBottom: S.xs, paddingHorizontal: S.xl, paddingTop: S.sm },
});
