import { useEffect, useRef, useState, type ComponentRef } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, ApiError, Member, tokenSpeichern } from "../api";
import Logo from "../components/Logo";
import { C, S } from "../theme";

type Kanal = "email" | "phone";

export default function AuthScreen({ onLogin }: { onLogin: (token: string, member: Member) => void }) {
  const [kanal, setKanal] = useState<Kanal>("email");
  const [step, setStep] = useState<"kontakt" | "code">("kontakt");
  const [kontakt, setKontakt] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [fehler, setFehler] = useState("");
  const [info, setInfo] = useState("");
  const [warten, setWarten] = useState(0);
  const codeRef = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (warten <= 0) return;
    const t = setTimeout(() => setWarten((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [warten]);

  function kontaktGueltig(): string | null {
    const v = kontakt.trim();
    if (kanal === "email") {
      if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v)) return "Bitte gib eine gültige E-Mail-Adresse ein.";
      return null;
    }
    const ziffern = v.replace(/[\s\-/().]/g, "");
    if (!/^(\+49|0049|0)[1-9]\d{6,12}$/.test(ziffern)) return "Bitte gib eine gültige Handynummer ein, z. B. 0176 12345678.";
    return null;
  }

  async function codeAnfordern() {
    setFehler("");
    const problem = kontaktGueltig();
    if (problem) {
      setFehler(problem);
      return;
    }
    setBusy(true);
    try {
      const r = await api<{ message?: string }>("/api/app/login", { method: "POST", body: { contact: kontakt.trim() } });
      setInfo(r.message || "Wir haben dir einen Code geschickt.");
      setStep("code");
      setWarten(60);
      setTimeout(() => codeRef.current?.focus(), 350);
    } catch (err) {
      setFehler(err instanceof ApiError ? err.message : "Das hat nicht geklappt.");
    } finally {
      setBusy(false);
    }
  }

  async function anmelden() {
    setFehler("");
    const c = code.replace(/\D/g, "");
    if (c.length !== 6) {
      setFehler("Bitte gib den 6-stelligen Code ein.");
      return;
    }
    setBusy(true);
    try {
      const r = await api<{ token: string; member: Member }>("/api/app/login/verify", {
        method: "POST",
        body: { contact: kontakt.trim(), code: c },
      });
      await tokenSpeichern(r.token);
      onLogin(r.token, r.member);
    } catch (err) {
      setFehler(err instanceof ApiError ? err.message : "Das hat nicht geklappt.");
    } finally {
      setBusy(false);
    }
  }

  function kanalWechseln(k: Kanal) {
    setKanal(k);
    setKontakt("");
    setFehler("");
  }

  return (
    <SafeAreaView style={st.safe}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={st.wrap} keyboardShouldPersistTaps="handled">
          <View style={st.kopf}>
            <Logo height={52} farbe={C.acai} />
            <View style={st.strich} />
            <Text style={st.titel}>Deine Stempelkarte.</Text>
            <Text style={st.unter}>
              {step === "kontakt"
                ? "Melde dich mit E-Mail oder Handynummer an. Du bekommst einen 6-stelligen Code – kein Passwort nötig."
                : "Gib den Code ein, den wir an " + kontakt.trim() + " geschickt haben."}
            </Text>
          </View>

          <View style={st.karte}>
            {step === "kontakt" ? (
              <>
                <View style={st.umschalter}>
                  <Pressable onPress={() => kanalWechseln("email")} style={[st.umschalt, kanal === "email" && st.umschaltAktiv]}>
                    <Text style={[st.umschaltText, kanal === "email" && st.umschaltTextAktiv]}>E-Mail</Text>
                  </Pressable>
                  <Pressable onPress={() => kanalWechseln("phone")} style={[st.umschalt, kanal === "phone" && st.umschaltAktiv]}>
                    <Text style={[st.umschaltText, kanal === "phone" && st.umschaltTextAktiv]}>Handynummer</Text>
                  </Pressable>
                </View>
                <Text style={st.label}>{kanal === "email" ? "E-Mail" : "Handynummer"}</Text>
                <TextInput
                  key={kanal}
                  style={st.input}
                  value={kontakt}
                  onChangeText={setKontakt}
                  placeholder={kanal === "email" ? "du@beispiel.de" : "0176 12345678"}
                  placeholderTextColor="#A8969C"
                  keyboardType={kanal === "email" ? "email-address" : "phone-pad"}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete={kanal === "email" ? "email" : "tel"}
                  textContentType={kanal === "email" ? "emailAddress" : "telephoneNumber"}
                  onSubmitEditing={codeAnfordern}
                  returnKeyType="send"
                  editable={!busy}
                />
                {fehler ? <Text style={st.fehler}>{fehler}</Text> : null}
                <Pressable style={({ pressed }) => [st.knopf, pressed && st.knopfGedrueckt, busy && st.knopfAus]} onPress={codeAnfordern} disabled={busy}>
                  {busy ? <ActivityIndicator color={C.white} /> : <Text style={st.knopfText}>{kanal === "email" ? "Code per E-Mail schicken" : "Code per SMS schicken"}</Text>}
                </Pressable>
              </>
            ) : (
              <>
                {info ? <Text style={st.info}>{info}</Text> : null}
                <Text style={st.label}>Code</Text>
                <TextInput
                  ref={codeRef}
                  style={[st.input, st.codeInput]}
                  value={code}
                  onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))}
                  placeholder="••••••"
                  placeholderTextColor="#A8969C"
                  keyboardType="number-pad"
                  maxLength={6}
                  textContentType="oneTimeCode"
                  autoComplete="one-time-code"
                  onSubmitEditing={anmelden}
                  editable={!busy}
                />
                {fehler ? <Text style={st.fehler}>{fehler}</Text> : null}
                <Pressable style={({ pressed }) => [st.knopf, pressed && st.knopfGedrueckt, busy && st.knopfAus]} onPress={anmelden} disabled={busy}>
                  {busy ? <ActivityIndicator color={C.white} /> : <Text style={st.knopfText}>Anmelden</Text>}
                </Pressable>
                <Pressable
                  onPress={warten > 0 ? undefined : codeAnfordern}
                  disabled={warten > 0 || busy}
                  style={st.zweit}
                >
                  <Text style={[st.zweitText, warten > 0 && st.zweitAus]}>
                    {warten > 0 ? "Neuen Code schicken (" + warten + " s)" : "Neuen Code schicken"}
                  </Text>
                </Pressable>
                <Pressable onPress={() => { setStep("kontakt"); setCode(""); setFehler(""); setInfo(""); }} style={st.zweit}>
                  <Text style={st.zweitText}>Andere {kanal === "email" ? "E-Mail-Adresse" : "Handynummer"}</Text>
                </Pressable>
              </>
            )}
          </View>

          <Text style={st.recht}>
            Mit dem Anmelden stimmst du der{" "}
            <Text style={st.link} onPress={() => Linking.openURL("https://ola-acai.de/datenschutz")}>Datenschutzerklärung</Text> zu.
            {"\n"}
            <Text style={st.link} onPress={() => Linking.openURL("https://ola-acai.de/impressum")}>Impressum</Text>
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.paper },
  wrap: { flexGrow: 1, justifyContent: "center", padding: S.xl },
  kopf: { marginBottom: S.xl },
  strich: { width: 44, height: 3, backgroundColor: C.gold, marginVertical: S.md, borderRadius: 2 },
  titel: { fontSize: 34, lineHeight: 38, fontWeight: "800", color: C.ink, letterSpacing: -0.5 },
  unter: { fontSize: 16, lineHeight: 23, color: C.inkSoft, marginTop: S.sm },
  karte: { backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.line, padding: S.lg + 4 },
  umschalter: { flexDirection: "row", backgroundColor: C.paper, borderRadius: 12, padding: 3, marginBottom: S.lg, borderWidth: 1, borderColor: C.line },
  umschalt: { flex: 1, paddingVertical: 9, alignItems: "center", borderRadius: 9 },
  umschaltAktiv: { backgroundColor: C.acai },
  umschaltText: { fontSize: 14, fontWeight: "700", color: C.inkSoft },
  umschaltTextAktiv: { color: C.white },
  label: { fontSize: 13, fontWeight: "700", color: C.inkSoft, marginBottom: 6, letterSpacing: 0.4 },
  input: {
    backgroundColor: C.paper,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 17,
    color: C.ink,
  },
  codeInput: { fontSize: 30, letterSpacing: 10, textAlign: "center", fontWeight: "700" },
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
  fehler: { color: "#A33A2A", fontSize: 14, marginTop: S.sm, lineHeight: 20 },
  info: { color: C.leaf, fontSize: 14, lineHeight: 20, marginBottom: S.md, fontWeight: "600" },
  zweit: { alignItems: "center", paddingVertical: 12, marginTop: S.xs },
  zweitText: { color: C.acai, fontSize: 15, fontWeight: "600" },
  zweitAus: { color: "#A8969C" },
  recht: { textAlign: "center", color: C.inkSoft, fontSize: 13, lineHeight: 20, marginTop: S.xl },
  link: { color: C.acai, textDecorationLine: "underline", fontWeight: "600" },
});
