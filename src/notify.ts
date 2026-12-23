import * as Notifications from "expo-notifications";
import * as Location from "expo-location";
import * as SecureStore from "expo-secure-store";
import * as TaskManager from "expo-task-manager";
import Constants from "expo-constants";
import { Platform } from "react-native";
import { api } from "./api";

// ── Orte für die Nähe-Benachrichtigung ────────────────────────────────────────
// Koordinaten bitte einmal vor dem Store-Start kontrollieren (Google Maps, Rechtsklick).
export const ORTE = [
  {
    id: "laden",
    titel: "OLA AÇAÍ",
    text: "Du bist in der Nähe vom Laden – schau rein, dein Stempel wartet.",
    lat: 51.5627,
    lng: 6.7358,
    radius: 150,
  },
  {
    id: "bahnhof",
    titel: "Bahnhof Dinslaken",
    text: "Du bist am Bahnhof Dinslaken – der Laden ist nur ein paar Minuten entfernt.",
    lat: 51.5616,
    lng: 6.7409,
    radius: 150,
  },
];

const GEOFENCE_TASK = "ola-acai-geofence";

// Auch bei geöffneter App als Banner anzeigen (z. B. Nähe-Hinweis am Bahnhof).
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

TaskManager.defineTask(GEOFENCE_TASK, async ({ data, error }: any) => {
  if (error || !data) return;
  const event = data.eventType === "enter" ? "enter" : "exit";
  const region = data.region;
  if (event !== "enter") return;
  const ort = ORTE.find((o) => o.id === region?.identifier) || ORTE[0];
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title: ort.titel, body: ort.text, sound: "default", data: { art: "geofence", ort: ort.id } },
      trigger: null,
    });
  } catch {
    // Benachrichtigungen nicht verfügbar (z. B. Web)
  }
});

export function notificationsBereit(): boolean {
  return Platform.OS !== "web";
}

export async function pushEinrichten(authToken: string | null): Promise<string | null> {
  if (Platform.OS === "web") return null;
  try {
    if (Platform.OS === "android") {
      // Der Kanal muss vor der Berechtigungsabfrage angelegt sein, sonst erscheint der Dialog unter Android 13+ nicht.
      await Notifications.setNotificationChannelAsync("default", {
        name: "OLA AÇAÍ",
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    const { status } = await Notifications.getPermissionsAsync();
    let granted = status === "granted";
    if (!granted) {
      const req = await Notifications.requestPermissionsAsync();
      granted = req.status === "granted";
    }
    if (!granted) return null;
    const projectId = (Constants as any).expoConfig?.extra?.eas?.projectId ?? (Constants as any).easConfig?.projectId;
    if (!projectId) return null;
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    if (token) {
      await api("/api/app/push-token", { method: "POST", body: { token, platform: Platform.OS }, token: authToken });
    }
    return token;
  } catch {
    return null;
  }
}

// Standort nur während der Nutzung der App (für „Du bist im Laden“). „Immer“ wird erst bei den Standort-Hinweisen gefragt.
export async function standortBerechtigungAnfragen(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  try {
    const r = await Location.requestForegroundPermissionsAsync();
    return r.status === "granted";
  } catch {
    return false;
  }
}

const BERECHTIGUNGEN_KEY = "ola_acai_berechtigungen_erledigt";

export async function startBerechtigungenErledigt(): Promise<boolean> {
  try {
    return (await SecureStore.getItemAsync(BERECHTIGUNGEN_KEY)) === "1";
  } catch {
    return false;
  }
}

export async function startBerechtigungenMerken(): Promise<void> {
  try {
    await SecureStore.setItemAsync(BERECHTIGUNGEN_KEY, "1");
  } catch {
    // Dann erscheint der Schritt beim nächsten Start noch einmal.
  }
}

export async function geofencesEinrichten(): Promise<"ok" | "keine_berechtigung" | "nicht_verfuegbar"> {
  if (Platform.OS === "web") return "nicht_verfuegbar";
  try {
    const fg = await Location.requestForegroundPermissionsAsync();
    if (fg.status !== "granted") return "keine_berechtigung";
    const bg = await Location.requestBackgroundPermissionsAsync();
    if (bg.status !== "granted") return "keine_berechtigung";
    const running = await TaskManager.isTaskRegisteredAsync(GEOFENCE_TASK);
    if (running) await Location.stopGeofencingAsync(GEOFENCE_TASK).catch(() => {});
    await Location.startGeofencingAsync(
      GEOFENCE_TASK,
      ORTE.map((o) => ({ identifier: o.id, latitude: o.lat, longitude: o.lng, radius: o.radius, notifyOnEnter: true, notifyOnExit: false })),
    );
    return "ok";
  } catch {
    return "nicht_verfuegbar";
  }
}

export async function geofencesStoppen(): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    if (await TaskManager.isTaskRegisteredAsync(GEOFENCE_TASK)) await Location.stopGeofencingAsync(GEOFENCE_TASK);
  } catch {
    // nichts zu stoppen
  }
}

// Prüft, ob der Gast gerade im Umkreis des Ladens ist (für die Anzeige „Du bist im Laden“).
export async function imLadenBereich(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  try {
    const { status } = await Location.getForegroundPermissionsAsync();
    if (status !== "granted") return false;
    const pos = await Location.getLastKnownPositionAsync({ maxAge: 15 * 60 * 1000 });
    if (!pos) return false;
    const laden = ORTE[0];
    const dLat = (pos.coords.latitude - laden.lat) * 111320;
    const dLng = (pos.coords.longitude - laden.lng) * 111320 * Math.cos((laden.lat * Math.PI) / 180);
    return Math.sqrt(dLat * dLat + dLng * dLng) < 90;
  } catch {
    return false;
  }
}
