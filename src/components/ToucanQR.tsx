import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import qrcode from "qrcode-generator";
import Toucan from "./Toucan";
import { C } from "../theme";

// „Tukan-QR“: seriös scanbarer QR-Code (Fehlerkorrektur H) mit runden Punkten im Markenverlauf,
// eigenen runden Suchmustern und dem Tukan-Medaillon in der Mitte. Der QR-Rahmen bleibt einfarbig
// auf hellem Papier, damit Kameras ihn zuverlässig lesen.
export default function ToucanQR({ value, size = 250 }: { value: string; size?: number }) {
  const qr = useMemo(() => {
    const q = qrcode(0, "H");
    q.addData(value);
    q.make();
    return q;
  }, [value]);

  const n = qr.getModuleCount();
  const quiet = 2;
  const total = n + quiet * 2;
  const c = total / 2;
  const holeRadius = Math.max(2.6, n * 0.112);
  const isFinder = (r: number, col: number) =>
    (r < 7 && col < 7) || (r < 7 && col >= n - 7) || (r >= n - 7 && col < 7);

  const dots: { x: number; y: number }[] = [];
  for (let r = 0; r < n; r++) {
    for (let col = 0; col < n; col++) {
      if (!qr.isDark(r, col) || isFinder(r, col)) continue;
      const x = quiet + col + 0.5;
      const y = quiet + r + 0.5;
      if (Math.hypot(x - c, y - c) < holeRadius + 0.3) continue;
      dots.push({ x, y });
    }
  }

  const finder = (r0: number, c0: number) => (
    <>
      <Rect x={c0 + 0.5} y={r0 + 0.5} width={6} height={6} rx={1.9} fill="url(#qrg)" />
      <Rect x={c0 + 1.45} y={r0 + 1.45} width={4.1} height={4.1} rx={1.35} fill="#F5EEE2" />
      <Rect x={c0 + 2.05} y={r0 + 2.05} width={2.9} height={2.9} rx={1} fill="url(#qra)" />
    </>
  );

  return (
    <View style={[st.rahmen, { width: size, height: size, borderRadius: size * 0.09 }]}>
      <Svg width={size} height={size} viewBox={`0 0 ${total} ${total}`}>
        <Defs>
          <LinearGradient id="qrg" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#261031" />
            <Stop offset="0.55" stopColor="#4C2060" />
            <Stop offset="1" stopColor="#6C3184" />
          </LinearGradient>
          <LinearGradient id="qra" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#D4A040" />
            <Stop offset="1" stopColor="#6C3184" />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={total} height={total} rx={1.4} fill="#F5EEE2" />
        {dots.map((d, i) => (
          <Circle key={i} cx={d.x} cy={d.y} r={0.43} fill="url(#qrg)" />
        ))}
        {finder(quiet, quiet)}
        {finder(quiet, quiet + n - 7)}
        {finder(quiet + n - 7, quiet)}
        <Circle cx={c} cy={c} r={holeRadius + 0.35} fill="url(#qrg)" />
        <Circle cx={c} cy={c} r={holeRadius} fill="#F5EEE2" />
      </Svg>
      <View
        style={[
          st.medaillon,
          {
            width: size * (holeRadius * 2 - 0.5) / total,
            height: size * (holeRadius * 2 - 0.5) / total,
            borderRadius: size,
          },
        ]}
      >
        <Toucan size={size * ((holeRadius * 2 - 0.9) / total)} />
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  rahmen: {
    backgroundColor: "#F5EEE2",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: C.gold,
    overflow: "hidden",
  },
  medaillon: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
});
