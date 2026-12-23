import * as SecureStore from "expo-secure-store";

export const API_BASE = "https://ola-acai.de";

// Laden-Bestellpostfach (Cockpit/Brücke): Wenn gesetzt, geht jede Vorbestellung
// zusätzlich (und zuerst) direkt an den Laden und klingelt dort auf dem Tablet.
// Build-Zeit-Konfiguration über .env: EXPO_PUBLIC_BESTELL_URL / EXPO_PUBLIC_BESTELL_TOKEN
export const BESTELL_URL = (process.env.EXPO_PUBLIC_BESTELL_URL || "").replace(/\/+$/, "");
export const BESTELL_TOKEN = process.env.EXPO_PUBLIC_BESTELL_TOKEN || "";
export const LADEN_AKTIV = BESTELL_URL.length > 0 && BESTELL_TOKEN.length > 0;

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function api<T>(
  path: string,
  opts: { method?: string; body?: unknown; token?: string | null } = {},
): Promise<T> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  if (opts.token) headers["authorization"] = "Bearer " + opts.token;
  let res: Response;
  try {
    res = await fetch(API_BASE + path, {
      method: opts.method || "GET",
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "netzwerk", "Keine Verbindung. Bitte prüfe deine Internetverbindung.");
  }
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    // keine JSON-Antwort
  }
  if (!res.ok || !data || data.ok === false) {
    throw new ApiError(
      res.status,
      (data && data.error) || "fehler",
      (data && data.message) || "Das hat nicht geklappt. Bitte versuche es noch einmal.",
    );
  }
  return data as T;
}

export type VerlaufEintrag = { art: "punkte" | "eingeloest"; punkte: number; grund: string; zeit: string };

export type Coupon = { id: number; titel: string; text: string; seit: string; gueltig_bis: string | null };

export type Member = {
  id: string;
  email: string | null;
  phone: string | null;
  mitglied_seit: string;
  punkte: number;
  punkte_gesamt: number;
  punkte_eingeloest: number;
  belohnung: string;
  belohnung_punkte: number;
  belohnung_offen: boolean;
  punkte_pro_euro: number;
  doppelpunkte_heute: boolean;
  doppelpunkte_tag: number | null;
  guthaben_cents: number;
  mein_code: string;
  wallet_verfuegbar: boolean;
  wallet_url: string | null;
  coupons: Coupon[];
  einwilligung: { marketing: boolean; standort: boolean; push: boolean };
  verlauf: VerlaufEintrag[];
};

export type QrAntwort = { payload: string; code: string; sekunden: number; punkte: number; belohnung_punkte: number; belohnung_offen: boolean };

export type BestellAntwort = {
  id: number;
  nummer: number;
  total_cents: number;
  payable_cents: number;
  pickup_at: string | null;
  payment_method: string;
  payment_status: string;
  mail: boolean;
  message: string;
};

export type GutscheinAntwort = { id: number; code: string; amount_cents: number; status: string; mail: boolean; message: string };

export type BestellWunsch = {
  size: string;
  ingredients: string[];
  pickup_at: string | null;
  payment_method: "applepay" | "tresen";
  note: string;
};

// Schickt die Vorbestellung an das Laden-Bestellpostfach (Cockpit-Brücke).
export async function bestellungAnLaden(wunsch: BestellWunsch, mitglied?: { name?: string | null; email?: string | null }): Promise<BestellAntwort> {
  let res: Response;
  try {
    res = await fetch(BESTELL_URL + "/api/bridge/order", {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json", "x-bridge-token": BESTELL_TOKEN },
      body: JSON.stringify({ ...wunsch, member: { name: mitglied?.name || "", email: mitglied?.email || "" } }),
    });
  } catch {
    throw new ApiError(0, "netzwerk", "Der Laden ist gerade nicht erreichbar. Bitte versuche es noch einmal.");
  }
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    // keine JSON-Antwort
  }
  if (!res.ok || !data || data.ok === false) {
    throw new ApiError(res.status, (data && data.error) || "fehler", (data && data.message) || "Die Bestellung konnte nicht an den Laden gesendet werden.");
  }
  return data as BestellAntwort;
}

export type Menue = {
  sizes: { slug: string; name: string; volume_ml: number; price_cents: number }[];
  categories: {
    slug: string;
    name: string;
    note: string;
    max_choices: number;
    ingredients: { slug: string; name: string; price_cents: number; allergens: string | null }[];
  }[];
};

export type Seite = {
  name: string;
  adresse: { strasse: string; plz: string; ort: string; hinweis: string };
  zeiten: { day: number; open: string; close: string }[];
  status: { open: boolean; text: string; bis?: string };
  instagram: string;
  promo: { titel: string; text: string; endet: string | null } | null;
};

const TOKEN_KEY = "ola_acai_token";

export async function tokenLaden(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    return null;
  }
}
export async function tokenSpeichern(token: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(TOKEN_KEY, token);
  } catch {
    // ohne sicheren Speicher bleibt die Sitzung nur für diesen Start
  }
}
export async function tokenLoeschen(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  } catch {
    // nichts zu tun
  }
}
