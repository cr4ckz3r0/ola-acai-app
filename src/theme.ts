export const C = {
  paper: "#F5EEE2",
  paperWarm: "#EFE5D5",
  paperDeep: "#E8D9C4",
  card: "#FFFDF9",
  ink: "#241A1E",
  inkSoft: "#5F4E54",
  acai: "#6C3184",
  acaiDark: "#4C2060",
  acaiDeep: "#261031",
  acaiSoft: "#EADDEB",
  acaiMid: "#9A6BAE",
  gold: "#D4A040",
  goldSoft: "#E8BE70",
  leaf: "#5D8A48",
  leafSoft: "#DDE6D2",
  white: "#FFFFFF",
  line: "#E8D9C4",
};

export const S = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

export function eur(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",") + " €";
}

export function datumKurz(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export const TAGE = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
