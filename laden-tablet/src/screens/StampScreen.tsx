import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as Haptics from "expo-haptics";
import { StempelAntwort, StempelMember, stempelAnfrage, type StempelAktion } from "../api";
import { C, S, eur } from "../theme";

type Props = { adminKey: string; onOpenSettings: () => void };

type Meldung = { text: string; art: "ok" | "fehler" } | null;

function euroZuCent(text: string): number | null {
  const wert = Number(text.replace(",", ".").trim());
  if (!Number.isFinite(wert) || wert < 0) return null;
  return Math.round(wert * 100);
}

export default function StampScreen({ adminKey, onOpenSettings }: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanAktiv, setScanAktiv] = useState(true);
  const [code, setCode] = useState("");
  const [member, setMember] = useState<StempelMember | null>(null);
  const [meldung, setMeldung] = useState<Meldung>(null);
  const [busy, setBusy] = useState(false);
  const [einkauf, setEinkauf] = useState("");
  const [guthaben, setGuthaben] = useState("");
  const scanLock = useRef(false);

  const hatAdminKey = adminKey.trim().length > 0;

  const anfrage = useCallback(
    async (payload: string, aktion: StempelAktion, extra: Record<string, unknown> = {}) => {
      const wert = payload.trim();
      if (!wert) return;
      setBusy(true);
      setMeldung(null);
      try {
        const d: StempelAntwort = await stempelAnfrage(adminKey, wert, aktion, extra);
        if (d.member) setMember(d.member);
        if (aktion === "info") {
          setMeldung({ text: "Code gültig.", art: "ok" });
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        } else if (aktion === "punkte") {
          setMeldung({ text: `${d.gegeben ?? 0} Punkte gutgeschrieben${d.doppelt ? " (Doppelpunkte-Tag!)" : "."}`, art: "ok" });
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          setEinkauf("");
        } else if (aktion === "redeem") {
          setMeldung({ text: `Belohnung eingelöst – ${d.punkte ?? 0} Punkte abgezogen.`, art: "ok" });
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        } else if (aktion === "credit") {
          setMeldung({ text: `Guthaben eingelöst – ${eur(d.abgezogen_cents ?? 0)} abgezogen.`, art: "ok" });
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          setGuthaben("");
        } else if (aktion === "undo") {
          setMeldung({ text: "Letzter Eintrag zurückgenommen.", art: "ok" });
        } else if (aktion === "coupon") {
          setMeldung({ text: `Coupon eingelöst.${d.gegeben ? ` ${d.gegeben} Stempel gutgeschrieben.` : ""}`, art: "ok" });
        }
      } catch (e: any) {
        setMeldung({ text: e?.message || "Das hat nicht geklappt.", art: "fehler" });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      } finally {
        setBusy(false);
      }
    },
    [adminKey]
  );

  function gescannt(roh: string) {
    if (scanLock.current) return;
    scanLock.current = true;
    const wert = roh.trim();
    setCode(wert);
    setScanAktiv(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    anfrage(wert, "info").finally(() => {
      setTimeout(() => {
        scanLock.current = false;
      }, 600);
    });
  }

  function neuScannen() {
    setMember(null);
    setMeldung(null);
    setCode("");
    setEinkauf("");
    setGuthaben("");
    setScanAktiv(true);
  }

  async function punkteGeben() {
    const cents = euroZuCent(einkauf);
    if (cents === null || cents <= 0) {
      setMeldung({ text: "Bitte den Einkauf in Euro eintragen (z. B. 12,90).", art: "fehler" });
      return;
    }
    await anfrage(code, "punkte", { euro: cents / 100 });
  }

  async function guthabenEinloesen() {
    const cents = euroZuCent(guthaben);
    if (cents === null || cents <= 0) {
      setMeldung({ text: "Bitte den Guthaben-Betrag in Euro eintragen (z. B. 5,00).", art: "fehler" });
      return;
    }
    await anfrage(code, "credit", { amount_cents: cents });
  }

  if (!hatAdminKey) {
    return (
      <View style={st.zentriert}>
        <Text style={st.grossTitel}>Stempelkarte</Text>
        <Text style={st.text}>
          Für das Scannen der Stempel-QR-Codes braucht das Tablet den Admin-Schlüssel von ola-acai.de. Er wird in den Einstellungen
          eingetragen (liegt auf dem Server in /root/acai/creds/ola-admin.txt).
        </Text>
        <Pressable style={st.knopfPrimary} onPress={onOpenSettings}>
          <Text style={st.knopfText}>Einstellungen öffnen</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView style={st.flex} contentContainerStyle={st.inhalt} keyboardShouldPersistTaps="handled">
      <View style={st.spalten}>
        <View style={st.links}>
          <View style={st.kameraBox}>
            {permission?.granted ? (
              <CameraView
                style={StyleSheet.absoluteFill}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                onBarcodeScanned={scanAktiv ? (r) => gescannt(r.data) : undefined}
              />
            ) : (
              <View style={st.kameraHinweis}>
                <Text style={st.kameraHinweisText}>Kamera-Zugriff wird für den QR-Scan gebraucht.</Text>
                <Pressable style={st.knopfPrimary} onPress={() => requestPermission()}>
                  <Text style={st.knopfText}>Kamera erlauben</Text>
                </Pressable>
              </View>
            )}
            {permission?.granted && !scanAktiv ? <View style={st.scanMaske} pointerEvents="none" /> : null}
          </View>
          <Text style={st.scanHinweis}>
            {scanAktiv ? "QR-Code aus der App oder dem Apple-Wallet-Pass vor die Kamera halten." : "Code gelesen – für den nächsten Gast „Neu scannen“ tippen."}
          </Text>
          {!scanAktiv ? (
            <Pressable style={st.knopfPrimary} onPress={neuScannen}>
              <Text style={st.knopfText}>Neu scannen</Text>
            </Pressable>
          ) : null}

          <View style={st.manuellBox}>
            <Text style={st.feldLabel}>Code oder Kartennummer (OLA-XXXX-XXXX)</Text>
            <View style={st.manuellZeile}>
              <TextInput
                style={st.input}
                value={code}
                onChangeText={setCode}
                placeholder="OLA1.… oder OLA-XXXX-XXXX"
                placeholderTextColor={C.muted}
                autoCapitalize="characters"
                autoCorrect={false}
                spellCheck={false}
                onSubmitEditing={() => {
                  setScanAktiv(false);
                  anfrage(code, "info");
                }}
              />
              <Pressable
                style={[st.knopfPrimary, st.knopfSchmal, busy && { opacity: 0.6 }]}
                disabled={busy || !code.trim()}
                onPress={() => {
                  setScanAktiv(false);
                  anfrage(code, "info");
                }}
              >
                <Text style={st.knopfText}>Prüfen</Text>
              </Pressable>
            </View>
          </View>
        </View>

        <View style={st.rechts}>
          {meldung ? (
            <View style={[st.meldung, { borderColor: meldung.art === "ok" ? C.leaf : C.rot, backgroundColor: meldung.art === "ok" ? "rgba(125,168,98,0.14)" : "rgba(226,96,79,0.14)" }]}>
              <Text style={[st.meldungText, { color: meldung.art === "ok" ? C.greenSoft : "#FFC7BE" }]}>{meldung.text}</Text>
            </View>
          ) : null}

          {busy && !member ? (
            <View style={st.ladeBox}>
              <ActivityIndicator color={C.acai} />
              <Text style={st.text}>Prüfe Code …</Text>
            </View>
          ) : null}

          {member ? (
            <View style={st.kunde}>
              <Text style={st.kundeName}>{member.email || member.phone || `Mitglied #${member.id}`}</Text>
              <Text style={st.kundeCode}>{member.mein_code}</Text>

              <View style={st.punkteBox}>
                <Text style={st.punkteWert}>{member.punkte}</Text>
                <Text style={st.punkteLabel}>Punkte</Text>
              </View>
              <Text style={st.text}>
                Belohnung ab {member.belohnung_punkte} Punkten: {member.belohnung}
                {member.belohnung_offen ? " – einlösebereit" : ""}
              </Text>
              <Text style={st.text}>
                Guthaben: {eur(member.guthaben_cents ?? 0)}
                {member.punkte_eingeloest ? ` · bisher ${member.punkte_eingeloest} Punkte eingelöst` : ""}
              </Text>

              {member.belohnung_offen ? (
                <Pressable style={[st.knopfFertig, busy && { opacity: 0.6 }]} disabled={busy} onPress={() => anfrage(code, "redeem")}>
                  <Text style={[st.knopfText, { color: "#10240C" }]}>Belohnung einlösen ({member.belohnung})</Text>
                </Pressable>
              ) : (
                <View style={st.aktionBox}>
                  <Text style={st.feldLabel}>Einkauf in € (daraus werden Punkte)</Text>
                  <View style={st.manuellZeile}>
                    <TextInput
                      style={st.input}
                      value={einkauf}
                      onChangeText={setEinkauf}
                      placeholder="z. B. 12,90"
                      placeholderTextColor={C.muted}
                      keyboardType="decimal-pad"
                    />
                    <Pressable style={[st.knopfPrimary, st.knopfSchmal, busy && { opacity: 0.6 }]} disabled={busy} onPress={punkteGeben}>
                      <Text style={st.knopfText}>Punkte vergeben</Text>
                    </Pressable>
                  </View>
                </View>
              )}

              <View style={st.aktionBox}>
                <Text style={st.feldLabel}>Guthaben in € abziehen</Text>
                <View style={st.manuellZeile}>
                  <TextInput
                    style={st.input}
                    value={guthaben}
                    onChangeText={setGuthaben}
                    placeholder="z. B. 5,00"
                    placeholderTextColor={C.muted}
                    keyboardType="decimal-pad"
                  />
                  <Pressable style={[st.knopf, st.knopfSchmal, busy && { opacity: 0.6 }]} disabled={busy} onPress={guthabenEinloesen}>
                    <Text style={st.knopfText}>Guthaben einlösen</Text>
                  </Pressable>
                </View>
              </View>

              {(member.coupons || []).map((cp) => (
                <View key={cp.id} style={st.coupon}>
                  <Text style={st.couponText}>{cp.titel}</Text>
                  <Pressable style={[st.knopf, st.knopfSchmal, busy && { opacity: 0.6 }]} disabled={busy} onPress={() => anfrage(code, "coupon", { coupon_id: cp.id })}>
                    <Text style={st.knopfText}>Coupon einlösen</Text>
                  </Pressable>
                </View>
              ))}

              <Pressable style={[st.knopfLeise, busy && { opacity: 0.6 }]} disabled={busy} onPress={() => anfrage(code, "undo")}>
                <Text style={st.knopfLeiseText}>Letzten Eintrag zurücknehmen</Text>
              </Pressable>
            </View>
          ) : !busy ? (
            <View style={st.ladeBox}>
              <Text style={st.grossTitel}>Code scannen</Text>
              <Text style={st.text}>Danach erscheinen Punkte, Belohnung und Guthaben des Gastes – und du kannst Punkte vergeben oder einlösen.</Text>
            </View>
          ) : null}
        </View>
      </View>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  flex: { flex: 1 },
  inhalt: { padding: S.lg, paddingBottom: S.xxl },
  zentriert: { flex: 1, alignItems: "center", justifyContent: "center", padding: S.xxl, gap: S.md },
  spalten: { flexDirection: "row", gap: S.xl, alignItems: "flex-start" },
  links: { flex: 1, maxWidth: 520 },
  rechts: { flex: 1, gap: S.md },
  kameraBox: { width: "100%", aspectRatio: 4 / 3, borderRadius: 18, overflow: "hidden", borderWidth: 1, borderColor: C.line, backgroundColor: "#0D0509" },
  kameraHinweis: { flex: 1, alignItems: "center", justifyContent: "center", padding: S.xl, gap: S.md },
  kameraHinweisText: { color: C.muted, fontSize: 16, textAlign: "center" },
  scanMaske: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(23,9,18,0.55)" },
  scanHinweis: { color: C.muted, fontSize: 15, marginTop: S.sm, marginBottom: S.sm, textAlign: "center" },
  manuellBox: { marginTop: S.lg },
  feldLabel: { color: C.muted, fontSize: 14, fontWeight: "700", marginBottom: 6 },
  manuellZeile: { flexDirection: "row", gap: S.sm, alignItems: "center" },
  input: { flex: 1, minHeight: 54, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.bg, color: C.text, paddingHorizontal: S.md, fontSize: 18 },
  meldung: { borderWidth: 1, borderRadius: 12, padding: S.md },
  meldungText: { fontSize: 17, fontWeight: "800" },
  ladeBox: { backgroundColor: "rgba(36,16,29,0.65)", borderWidth: 1, borderColor: C.line, borderRadius: 18, padding: S.xl, alignItems: "center", gap: S.sm },
  grossTitel: { color: C.text, fontSize: 24, fontWeight: "900" },
  text: { color: C.muted, fontSize: 16, lineHeight: 22 },
  kunde: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 18, padding: S.lg, gap: S.sm },
  kundeName: { color: C.text, fontSize: 24, fontWeight: "900" },
  kundeCode: { color: C.muted, fontSize: 16, fontWeight: "700", letterSpacing: 1.5 },
  punkteBox: { flexDirection: "row", alignItems: "baseline", gap: S.sm, marginTop: S.xs },
  punkteWert: { color: C.goldSoft, fontSize: 46, fontWeight: "900" },
  punkteLabel: { color: C.muted, fontSize: 18, fontWeight: "700" },
  aktionBox: { marginTop: S.sm },
  knopf: { minHeight: 54, borderRadius: 13, alignItems: "center", justifyContent: "center", paddingHorizontal: S.md, backgroundColor: C.card2, borderWidth: 1, borderColor: C.line },
  knopfPrimary: { minHeight: 54, borderRadius: 13, alignItems: "center", justifyContent: "center", paddingHorizontal: S.lg, backgroundColor: C.acai },
  knopfFertig: { minHeight: 54, borderRadius: 13, alignItems: "center", justifyContent: "center", paddingHorizontal: S.lg, backgroundColor: C.leaf, marginTop: S.xs },
  knopfSchmal: { flexShrink: 0 },
  knopfText: { color: C.white, fontSize: 17, fontWeight: "900" },
  knopfLeise: { minHeight: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: S.md },
  knopfLeiseText: { color: C.muted, fontSize: 15, fontWeight: "700" },
  coupon: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: S.sm, backgroundColor: C.card2, borderRadius: 12, padding: S.sm, marginTop: S.xs },
  couponText: { color: C.text, fontSize: 16, fontWeight: "800", flex: 1 },
});
