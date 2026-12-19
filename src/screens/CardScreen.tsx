import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { api, ApiError, GutscheinAntwort, Member, QrAntwort } from "../api";
import Logo from "../components/Logo";
import ToucanQR from "../components/ToucanQR";
import { C, datumKurz, eur, S } from "../theme";

const BETRAEGE = [1000, 2000, 2500, 5000, 10000];

// Gutschein-Code: „OLA-“ ist fest vorgegeben, der Nutzer tippt nur die 12 Zeichen dahinter.
// Erlaubt sind Ziffern 2–9 und Buchstaben außer I und O (wie beim Erzeugen im Backend).
const GUTSCHEIN_ERLAUBT = /[^2-9A-HJ-NP-Z]/g;

function gutscheinTeil(text: string) {
  return text
    .toUpperCase()
    .replace(/^OLA[\s-]*/, "")
    .replace(GUTSCHEIN_ERLAUBT, "")
    .slice(0, 12);
}

function gutscheinFormatiert(teil: string) {
  return teil.replace(/(.{4})(?=.)/g, "$1-");
}

export default function CardScreen({
  member,
  token,
  onRefresh,
  imLaden,
}: {
  member: Member;
  token: string;
  onRefresh: () => Promise<void>;
  imLaden?: boolean;
}) {
  const [qr, setQr] = useState<QrAntwort | null>(null);
  const [rest, setRest] = useState(0);
  const [fehler, setFehler] = useState("");
  const [zieht, setZieht] = useState(false);
  const [gross, setGross] = useState(false);
  const [giftOffen, setGiftOffen] = useState(false);
  const [giftBetrag, setGiftBetrag] = useState(2500);
  const [giftName, setGiftName] = useState("");
  const [giftVon, setGiftVon] = useState(member.email || "");
  const [giftAn, setGiftAn] = useState("");
  const [giftText, setGiftText] = useState("");
  const [giftBusy, setGiftBusy] = useState(false);
  const [giftMeldung, setGiftMeldung] = useState("");
  const [giftCode, setGiftCode] = useState("");
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeMeldung, setCodeMeldung] = useState("");
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);

  const ladeQr = useCallback(async () => {
    try {
      const r = await api<QrAntwort>("/api/app/qr", { token });
      setQr(r);
      setRest(r.sekunden);
      setFehler("");
    } catch (e) {
      setFehler(e instanceof ApiError ? e.message : "Code konnte nicht geladen werden.");
    }
  }, [token]);

  useEffect(() => {
    ladeQr();
    tick.current = setInterval(() => {
      setRest((r) => {
        if (r <= 1) {
          ladeQr();
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => {
      if (tick.current) clearInterval(tick.current);
    };
  }, [ladeQr]);

  async function ziehen() {
    setZieht(true);
    await onRefresh();
    await ladeQr();
    setZieht(false);
  }

  const fortschritt = Math.max(0, Math.min(100, (member.punkte / Math.max(1, member.belohnung_punkte)) * 100));
  const fehlen = Math.max(0, member.belohnung_punkte - member.punkte);

  async function gutscheinVerschenken() {
    setGiftMeldung("");
    setGiftBusy(true);
    try {
      const r = await api<GutscheinAntwort>("/api/app/giftcard", {
        method: "POST",
        body: { amount_cents: giftBetrag, sender_name: giftName.trim(), sender_email: giftVon.trim(), recipient_email: giftAn.trim(), message: giftText.trim() },
      });
      setGiftMeldung(r.message);
      setGiftAn("");
      setGiftText("");
    } catch (e) {
      setGiftMeldung(e instanceof ApiError ? e.message : "Das hat nicht geklappt.");
    } finally {
      setGiftBusy(false);
    }
  }

  async function gutscheinEinloesen() {
    setCodeMeldung("");
    setCodeBusy(true);
    try {
      const r = await api<{ message: string; member: Member }>("/api/app/giftcard/redeem", { method: "POST", body: { code: "OLA-" + gutscheinFormatiert(giftCode) }, token });
      setCodeMeldung(r.message);
      setGiftCode("");
      await onRefresh();
    } catch (e) {
      setCodeMeldung(e instanceof ApiError ? e.message : "Das hat nicht geklappt.");
    } finally {
      setCodeBusy(false);
    }
  }

  function qrGross() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setGross(true);
  }

  const payload = qr?.payload || "";

  return (
    <ScrollView
      style={st.flex}
      contentContainerStyle={st.wrap}
      refreshControl={<RefreshControl refreshing={zieht} onRefresh={ziehen} tintColor={C.acai} />}
    >
      <View style={{ marginBottom: S.md }}>
        <Logo height={22} farbe={C.acai} />
      </View>
      <Text style={st.kicker}>MY CARD</Text>

      {imLaden ? (
        <View style={st.imLaden}>
          <View style={st.imLadenPunkt} />
          <Text style={st.imLadenText}>Du bist im Laden – zeig deine Karte am Tresen.</Text>
        </View>
      ) : null}

      {member.doppelpunkte_heute ? (
        <View style={st.doppel}>
          <Text style={st.doppelTitel}>Heute gibt's doppelte Punkte</Text>
          <Text style={st.doppelText}>Jeder Einkauf zählt heute doppelt – nur heute.</Text>
        </View>
      ) : null}

      {/* Punkte */}
      <View style={st.punkteBox}>
        <Text style={st.punkteLabel}>DEINE PUNKTE</Text>
        <Text style={st.punkteWert}>{member.punkte}</Text>
        <View style={st.balken}>
          <View style={[st.balkenFull, { width: Math.max(2, fortschritt) + "%" }]} />
        </View>
        <Text style={st.punkteUnter}>
          {member.belohnung_offen
            ? "Belohnung bereit: " + member.belohnung + " – löse sie am Tresen ein."
            : "Noch " + fehlen + " Punkte bis: " + member.belohnung}
        </Text>
        <Text style={st.punkteKlein}>{member.punkte_pro_euro} Punkte pro 1 € Einkauf · {member.belohnung_punkte} Punkte = {member.belohnung}</Text>
      </View>

      {/* My Card mit Tukan-QR */}
      <LinearGradient colors={["#261031", "#4C2060", "#371744"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.card}>
        <View style={st.cardKopf}>
          <Text style={st.cardMarke}>OLA AÇAÍ</Text>
          <Text style={st.cardTyp}>MY CARD</Text>
        </View>
        <Pressable onPress={qrGross} style={st.qrWrap}>
          {payload ? (
            <ToucanQR value={payload} size={232} />
          ) : fehler ? (
            <View style={st.qrFehlerBox}>
              <Text style={st.qrFehler}>{fehler}</Text>
            </View>
          ) : (
            <View style={st.qrFehlerBox}>
              <ActivityIndicator color={C.goldSoft} />
            </View>
          )}
        </Pressable>
        <Text style={st.cardCode}>{qr ? qr.code.slice(0, 3) + " " + qr.code.slice(3) : "• • •   • • •"}</Text>
        <Text style={st.cardHinweis}>Am Tresen scannen · Code wechselt in {rest} s · zum Vergrößern tippen</Text>
        <View style={st.cardTrenn} />
        <Text style={st.cardNrLabel}>KARTENNUMMER (FALLS DER SCAN NICHT GEHT)</Text>
        <Text style={st.cardNr}>{member.mein_code}</Text>
      </LinearGradient>

      <View style={st.aktionen}>
        {Platform.OS === "ios" && member.wallet_verfuegbar && member.wallet_url ? (
          <Pressable style={({ pressed }) => [st.wallet, pressed && st.gedrueckt]} onPress={() => Linking.openURL(member.wallet_url as string).catch(() => {})}>
            <Text style={st.walletText}>Zu Apple Wallet hinzufügen</Text>
          </Pressable>
        ) : null}
      </View>

      {/* Guthaben & Gutscheine */}
      <View style={st.creditBox}>
        <View style={{ flex: 1 }}>
          <Text style={st.creditLabel}>GUTHABEN</Text>
          <Text style={st.creditWert}>{eur(member.guthaben_cents)}</Text>
          <Text style={st.creditKlein}>Einlösbar am Tresen · aufladbar mit Geschenk-Gutscheinen</Text>
        </View>
        <Pressable style={st.giftBtn} onPress={() => setGiftOffen(true)}>
          <Text style={st.giftBtnText}>Verschenken</Text>
        </Pressable>
      </View>

      <View style={st.codeBox}>
        <Text style={st.codeTitel}>Gutschein einlösen</Text>
        <View style={st.codeZeile}>
          <View style={st.codeFeld}>
            <Text style={st.codePraefix}>OLA-</Text>
            <TextInput
              style={st.codeInput}
              value={gutscheinFormatiert(giftCode)}
              onChangeText={(v) => setGiftCode(gutscheinTeil(v))}
              placeholder="XXXX-XXXX-XXXX"
              placeholderTextColor="#A8969C"
              autoCapitalize="characters"
              autoCorrect={false}
              autoComplete="off"
              editable={!codeBusy}
            />
          </View>
          <Pressable style={({ pressed }) => [st.codeBtn, pressed && st.gedrueckt]} onPress={gutscheinEinloesen} disabled={codeBusy || giftCode.length < 12}>
            {codeBusy ? <ActivityIndicator color={C.white} /> : <Text style={st.codeBtnText}>Einlösen</Text>}
          </Pressable>
        </View>
        <Text style={st.codeHinweis}>Einfach den Code nach „OLA-“ eintippen – die Bindestriche kommen automatisch.</Text>
        {codeMeldung ? <Text style={st.meldung}>{codeMeldung}</Text> : null}
      </View>

      {member.coupons.length > 0 ? (
        <View style={st.coupons}>
          <Text style={st.couponsTitel}>Deine Coupons</Text>
          {member.coupons.map((c) => (
            <View key={c.id} style={st.coupon}>
              <Text style={st.couponTitel}>{c.titel}</Text>
              <Text style={st.couponText}>{c.text}</Text>
              <Text style={st.couponZeit}>Gültig bis {datumKurz(c.gueltig_bis || "")} · beim Vorzeigen am Tresen einlösen</Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={st.hilfe}>
        <Text style={st.hilfeTitel}>So funktioniert's</Text>
        {[
          "Bei jedem Einkauf sammelst du Punkte – " + member.punkte_pro_euro + " Punkte je 1 €.",
          member.belohnung_punkte + " Punkte = " + member.belohnung + ".",
          "My Card am Tresen vorzeigen – der Tukan-Code wird gescannt oder die Kartennummer getippt.",
          "Guthaben und Gutscheine lassen sich verschenken oder selbst einlösen.",
        ].map((t, i) => (
          <View key={i} style={st.hilfeZeile}>
            <Text style={st.hilfeNr}>{i + 1}</Text>
            <Text style={st.hilfeText}>{t}</Text>
          </View>
        ))}
      </View>

      {/* Großer QR */}
      <Modal visible={gross} animationType="fade" transparent onRequestClose={() => setGross(false)}>
        <View style={st.dim}>
          <View style={st.grossBox}>
            <Text style={st.grossTitel}>My Card</Text>
            {payload ? <ToucanQR value={payload} size={310} /> : null}
            <Text style={st.grossCode}>{qr ? qr.code.slice(0, 3) + " " + qr.code.slice(3) : ""}</Text>
            <Text style={st.grossNr}>Kartennummer: {member.mein_code}</Text>
            <Text style={st.grossRest}>Code wechselt in {rest} s</Text>
            <Pressable style={st.schliessen} onPress={() => setGross(false)}>
              <Text style={st.schliessenText}>Schließen</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Gutschein verschenken */}
      <Modal visible={giftOffen} animationType="slide" transparent onRequestClose={() => setGiftOffen(false)}>
        <View style={st.dim}>
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ justifyContent: "flex-end", flex: 1 }}>
            <View style={st.giftSheet}>
              <View style={st.giftKopf}>
                <Text style={st.giftTitel}>Guthaben verschenken</Text>
                <Pressable onPress={() => { setGiftOffen(false); setGiftMeldung(""); }} hitSlop={12}>
                  <Text style={st.schliessenText}>Schließen</Text>
                </Pressable>
              </View>
              <ScrollView keyboardShouldPersistTaps="handled">
                <Text style={st.giftUnten}>Betrag wählen</Text>
                <View style={st.chips}>
                  {BETRAEGE.map((b) => (
                    <Pressable key={b} onPress={() => setGiftBetrag(b)} style={[st.chip, giftBetrag === b && st.chipAktiv]}>
                      <Text style={[st.chipText, giftBetrag === b && st.chipTextAktiv]}>{eur(b)}</Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={st.giftUnten}>Dein Name</Text>
                <TextInput style={st.input} value={giftName} onChangeText={setGiftName} placeholder="Vor- und Nachname" placeholderTextColor="#A8969C" />
                <Text style={st.giftUnten}>Deine E-Mail</Text>
                <TextInput style={st.input} value={giftVon} onChangeText={setGiftVon} placeholder="du@beispiel.de" placeholderTextColor="#A8969C" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
                <Text style={st.giftUnten}>E-Mail des Beschenkten</Text>
                <TextInput style={st.input} value={giftAn} onChangeText={setGiftAn} placeholder="freund@beispiel.de" placeholderTextColor="#A8969C" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
                <Text style={st.giftUnten}>Nachricht (optional)</Text>
                <TextInput style={st.input} value={giftText} onChangeText={setGiftText} placeholder="z. B. Viel Spaß bei OLA AÇAÍ!" placeholderTextColor="#A8969C" maxLength={200} />
                <Text style={st.giftHinweis}>Der Gutschein-Code geht per E-Mail an den Beschenkten. Aktiv wird er, sobald die Zahlung am Tresen bestätigt ist – bezahlt wird noch nichts in der App.</Text>
                {giftMeldung ? <Text style={st.meldung}>{giftMeldung}</Text> : null}
                <Pressable style={[st.knopf, giftBusy && st.gedrueckt]} onPress={gutscheinVerschenken} disabled={giftBusy}>
                  {giftBusy ? <ActivityIndicator color={C.white} /> : <Text style={st.knopfText}>Gutschein erstellen · {eur(giftBetrag)}</Text>}
                </Pressable>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  flex: { flex: 1, backgroundColor: C.paper },
  wrap: { padding: S.lg, paddingBottom: S.xxl },
  kicker: { fontSize: 12, letterSpacing: 2.4, fontWeight: "800", color: C.acai },
  imLaden: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: C.leafSoft, borderRadius: 12, paddingVertical: 10, paddingHorizontal: S.md, marginTop: S.md },
  imLadenPunkt: { width: 9, height: 9, borderRadius: 5, backgroundColor: C.leaf },
  imLadenText: { flex: 1, fontSize: 14, fontWeight: "700", color: C.leaf },
  doppel: { backgroundColor: C.acaiDeep, borderRadius: 16, padding: S.lg, marginTop: S.md },
  doppelTitel: { color: C.goldSoft, fontSize: 17, fontWeight: "800" },
  doppelText: { color: C.paper, fontSize: 14, lineHeight: 20, marginTop: 4 },
  punkteBox: { backgroundColor: C.card, borderRadius: 20, borderWidth: 1, borderColor: C.line, padding: S.lg + 2, marginTop: S.md },
  punkteLabel: { fontSize: 11, letterSpacing: 2, fontWeight: "800", color: C.inkSoft },
  punkteWert: { fontSize: 44, lineHeight: 48, fontWeight: "800", color: C.acai, marginTop: 2 },
  balken: { height: 8, backgroundColor: C.paperDeep, borderRadius: 4, marginTop: S.sm, overflow: "hidden" },
  balkenFull: { height: 8, backgroundColor: C.acai, borderRadius: 4 },
  punkteUnter: { fontSize: 15, fontWeight: "700", color: C.ink, marginTop: S.sm },
  punkteKlein: { fontSize: 12, color: C.inkSoft, marginTop: 4 },
  card: { borderRadius: 22, padding: S.lg, marginTop: S.md, alignItems: "center" },
  cardKopf: { flexDirection: "row", justifyContent: "space-between", width: "100%", marginBottom: S.md },
  cardMarke: { color: C.goldSoft, fontSize: 12, letterSpacing: 2.4, fontWeight: "800" },
  cardTyp: { color: C.paper, fontSize: 12, letterSpacing: 2.4, fontWeight: "800" },
  qrWrap: { borderRadius: 22, overflow: "hidden" },
  qrFehlerBox: { width: 232, height: 232, borderRadius: 20, backgroundColor: "rgba(245,238,226,0.12)", alignItems: "center", justifyContent: "center", padding: S.lg },
  qrFehler: { color: C.paper, fontSize: 14, textAlign: "center" },
  cardCode: { color: C.paper, fontSize: 30, fontWeight: "800", letterSpacing: 5, marginTop: S.md },
  cardHinweis: { color: C.goldSoft, fontSize: 12, marginTop: 4, textAlign: "center" },
  cardTrenn: { height: 1, width: "100%", backgroundColor: "rgba(232,190,112,0.35)", marginVertical: S.md },
  cardNrLabel: { color: C.goldSoft, fontSize: 10, letterSpacing: 1.6, fontWeight: "800" },
  cardNr: { color: C.paper, fontSize: 20, fontWeight: "800", letterSpacing: 2, marginTop: 2 },
  aktionen: { marginTop: S.sm },
  wallet: { backgroundColor: C.ink, borderRadius: 14, paddingVertical: 15, alignItems: "center", marginTop: S.sm },
  walletText: { color: C.white, fontSize: 16, fontWeight: "700" },
  gedrueckt: { opacity: 0.85 },
  creditBox: { flexDirection: "row", alignItems: "center", backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.line, padding: S.lg, marginTop: S.md, gap: S.md },
  creditLabel: { fontSize: 11, letterSpacing: 2, fontWeight: "800", color: C.inkSoft },
  creditWert: { fontSize: 26, fontWeight: "800", color: C.ink, marginTop: 2 },
  creditKlein: { fontSize: 12, color: C.inkSoft, marginTop: 2 },
  giftBtn: { backgroundColor: C.acai, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 16 },
  giftBtnText: { color: C.white, fontWeight: "800", fontSize: 14 },
  codeBox: { backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.line, padding: S.lg, marginTop: S.md },
  codeTitel: { fontSize: 16, fontWeight: "800", color: C.ink, marginBottom: S.sm },
  codeZeile: { flexDirection: "row", gap: 8 },
  codeFeld: { flex: 1, flexDirection: "row", alignItems: "center", backgroundColor: C.paper, borderWidth: 1, borderColor: C.line, borderRadius: 10, paddingHorizontal: 12 },
  codePraefix: { fontSize: 15, fontWeight: "800", color: C.inkSoft, letterSpacing: 1 },
  codeInput: { flex: 1, paddingVertical: 11, paddingLeft: 2, fontSize: 15, color: C.ink, letterSpacing: 1 },
  codeHinweis: { fontSize: 12, lineHeight: 17, color: C.inkSoft, marginTop: 6 },
  codeBtn: { backgroundColor: C.acai, borderRadius: 10, paddingHorizontal: 16, justifyContent: "center", alignItems: "center", minWidth: 84 },
  codeBtnText: { color: C.white, fontWeight: "800", fontSize: 14 },
  meldung: { fontSize: 13, lineHeight: 19, color: C.inkSoft, marginTop: S.sm },
  coupons: { marginTop: S.lg },
  couponsTitel: { fontSize: 13, letterSpacing: 2, fontWeight: "800", color: C.inkSoft, marginBottom: S.sm },
  coupon: { backgroundColor: "#FFF8EA", borderWidth: 1, borderColor: C.gold, borderRadius: 16, padding: S.lg, marginBottom: S.sm },
  couponTitel: { fontSize: 17, fontWeight: "800", color: C.ink },
  couponText: { fontSize: 14, lineHeight: 20, color: C.ink, marginTop: 4 },
  couponZeit: { fontSize: 12, color: C.inkSoft, marginTop: S.sm },
  hilfe: { marginTop: S.xl, backgroundColor: C.paperWarm, borderRadius: 16, padding: S.lg },
  hilfeTitel: { fontSize: 15, fontWeight: "800", color: C.ink, marginBottom: S.sm },
  hilfeZeile: { flexDirection: "row", alignItems: "flex-start", marginTop: 8, gap: 10 },
  hilfeNr: { width: 22, height: 22, borderRadius: 11, backgroundColor: C.acaiSoft, color: C.acai, textAlign: "center", lineHeight: 22, fontSize: 12, fontWeight: "800", overflow: "hidden" },
  hilfeText: { flex: 1, fontSize: 14, lineHeight: 20, color: C.inkSoft },
  dim: { flex: 1, backgroundColor: "rgba(28,11,38,0.65)", justifyContent: "flex-end" },
  grossBox: { alignSelf: "center", alignItems: "center", backgroundColor: C.acaiDeep, borderRadius: 26, padding: S.xl, marginHorizontal: S.lg, marginBottom: 90 },
  grossTitel: { color: C.goldSoft, fontSize: 14, letterSpacing: 2, fontWeight: "800", marginBottom: S.md },
  grossCode: { color: C.paper, fontSize: 34, fontWeight: "800", letterSpacing: 5, marginTop: S.lg },
  grossNr: { color: C.goldSoft, fontSize: 14, marginTop: 6 },
  grossRest: { color: C.goldSoft, fontSize: 12, marginTop: 4, opacity: 0.8 },
  schliessen: { alignSelf: "center", paddingVertical: 10, paddingHorizontal: 18, marginTop: S.md },
  schliessenText: { color: C.acai, fontWeight: "700", fontSize: 15 },
  giftSheet: { backgroundColor: C.paper, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: S.xl, paddingBottom: S.xxl, maxHeight: "88%" },
  giftKopf: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: S.md },
  giftTitel: { fontSize: 22, fontWeight: "800", color: C.ink },
  giftUnten: { fontSize: 13, fontWeight: "700", color: C.inkSoft, marginTop: S.md, marginBottom: 6 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderWidth: 1, borderColor: C.line, backgroundColor: C.card, borderRadius: 10, paddingVertical: 9, paddingHorizontal: 14 },
  chipAktiv: { backgroundColor: C.acai, borderColor: C.acai },
  chipText: { fontSize: 14, fontWeight: "700", color: C.ink },
  chipTextAktiv: { color: C.white },
  input: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, fontSize: 15, color: C.ink },
  giftHinweis: { fontSize: 12, lineHeight: 18, color: C.inkSoft, marginTop: S.md },
  knopf: { backgroundColor: C.acai, borderRadius: 14, paddingVertical: 15, alignItems: "center", marginTop: S.lg },
  knopfText: { color: C.white, fontSize: 16, fontWeight: "800" },
});
