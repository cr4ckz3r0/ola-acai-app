import * as SecureStore from "expo-secure-store";

export const ADMIN_BASE = "https://ola-acai.de";

export type LadenEinstellungen = {
  /** Adresse des Cockpits (Laden-Bestellpostfach), z. B. http://192.168.8.9:8787 */
  cockpitUrl: string;
  /** Laden-Schlüssel aus dem Cockpit (Brücke für Bestellungen) */
  bridgeToken: string;
  /** Admin-Schlüssel von ola-acai.de (für die Stempelkarte); optional */
  adminKey: string;
};

const KEY_URL = "ola_laden_cockpit_url";
const KEY_BRIDGE = "ola_laden_bridge_token";
const KEY_ADMIN = "ola_laden_admin_key";

export class LadenFehler extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function ladeEinstellungen(): Promise<LadenEinstellungen> {
  const [cockpitUrl, bridgeToken, adminKey] = await Promise.all([
    SecureStore.getItemAsync(KEY_URL),
    SecureStore.getItemAsync(KEY_BRIDGE),
    SecureStore.getItemAsync(KEY_ADMIN),
  ]);
  return { cockpitUrl: cockpitUrl || "", bridgeToken: bridgeToken || "", adminKey: adminKey || "" };
}

export async function speichereEinstellungen(e: LadenEinstellungen): Promise<void> {
  await Promise.all([
    SecureStore.setItemAsync(KEY_URL, e.cockpitUrl.trim().replace(/\/+$/, "")),
    SecureStore.setItemAsync(KEY_BRIDGE, e.bridgeToken.trim()),
    SecureStore.setItemAsync(KEY_ADMIN, e.adminKey.trim()),
  ]);
}

export type AppGroesse = { slug: string; name: string; volume_ml: number; price_cents: number };
export type AppExtra = { slug: string; name: string; price_cents: number };

export type Bestellung = {
  id: number;
  order_no: string;
  channel: string;
  channel_label: string;
  status: string;
  created_at: string;
  pickup_at: string | null;
  note: string | null;
  total_cents: number;
  payable_cents?: number;
  items_summary?: string | null;
  customer_name?: string | null;
  app_items?: {
    size?: AppGroesse;
    extras?: AppExtra[];
    promo?: string | null;
    member_name?: string | null;
    member_email?: string | null;
  };
};

type FetchOptions = { method?: string; body?: unknown; headers?: Record<string, string>; timeoutMs?: number };

async function fetchJson<T>(url: string, opts: FetchOptions = {}): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 12000);
  let res: Response;
  try {
    res = await fetch(url, {
      method: opts.method || "GET",
      headers: { accept: "application/json", ...(opts.body !== undefined ? { "content-type": "application/json" } : {}), ...(opts.headers || {}) },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: controller.signal,
    });
  } catch {
    clearTimeout(timer);
    throw new LadenFehler(0, "netzwerk", "Keine Verbindung – bitte WLAN und Adresse prüfen.");
  }
  clearTimeout(timer);
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    // keine JSON-Antwort
  }
  if (!res.ok || (data && data.ok === false)) {
    throw new LadenFehler(res.status, (data && data.error) || "fehler", (data && data.message) || "Das hat nicht geklappt.");
  }
  return data as T;
}

// ---- Laden-Bestellpostfach (Cockpit) --------------------------------------

export async function holeBestellungen(cockpitUrl: string, bridgeToken: string): Promise<Bestellung[]> {
  const data = await fetchJson<{ ok: boolean; orders: Bestellung[] }>(cockpitUrl.replace(/\/+$/, "") + "/api/bridge/orders", {
    headers: { "x-bridge-token": bridgeToken },
  });
  return Array.isArray(data.orders) ? data.orders : [];
}

export async function setzeBestellStatus(cockpitUrl: string, bridgeToken: string, id: number, status: string): Promise<void> {
  await fetchJson(cockpitUrl.replace(/\/+$/, "") + `/api/bridge/order/${id}/status`, {
    method: "POST",
    headers: { "x-bridge-token": bridgeToken },
    body: { status },
  });
}

// ---- Stempelkarte (Admin-API auf ola-acai.de) ------------------------------

export type StempelCoupon = { id: number; titel: string };
export type StempelMember = {
  id: number | string;
  email?: string | null;
  phone?: string | null;
  mein_code: string;
  punkte: number;
  punkte_gesamt?: number;
  punkte_eingeloest?: number;
  belohnung: string;
  belohnung_punkte: number;
  belohnung_offen: boolean;
  guthaben_cents?: number;
  coupons?: StempelCoupon[];
};

export type StempelAntwort = {
  ok: boolean;
  member?: StempelMember;
  message?: string;
  gegeben?: number;
  doppelt?: boolean;
  punkte?: number;
  abgezogen_cents?: number;
};

export type StempelAktion = "info" | "punkte" | "redeem" | "credit" | "undo" | "coupon";

export async function stempelAnfrage(adminKey: string, payload: string, aktion: StempelAktion, extra: Record<string, unknown> = {}): Promise<StempelAntwort> {
  const key = adminKey.trim();
  if (!key) throw new LadenFehler(401, "kein_schluessel", "Bitte zuerst den Admin-Schlüssel in den Einstellungen eintragen.");
  const pfad = aktion === "info" ? "/api/admin/stempel/info" : "/api/admin/stempel";
  const data = await fetchJson<StempelAntwort>(ADMIN_BASE + pfad, {
    method: "POST",
    headers: { authorization: "Bearer " + key },
    body: { payload, action: aktion, ...extra },
  });
  if (data && data.ok === false) {
    throw new LadenFehler(400, "abgelehnt", data.message || "Das hat nicht geklappt.");
  }
  return data;
}
