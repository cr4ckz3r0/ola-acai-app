export const C = {
  bg: "#170912",
  card: "#24101D",
  card2: "#2F1626",
  line: "#47243A",
  text: "#F8EFE9",
  muted: "#C9AAB6",
  acai: "#B0559F",
  acaiDark: "#6B2F5F",
  leaf: "#7DA862",
  warn: "#E0A33C",
  rot: "#E2604F",
  goldSoft: "#F4D9A6",
  greenSoft: "#CFE6C0",
  white: "#FFFFFF",
};

export const S = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

export function eur(cents: number): string {
  return (Number(cents || 0) / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });
}

export function uhr(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}
