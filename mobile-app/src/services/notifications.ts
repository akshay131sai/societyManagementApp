import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { Platform } from "react-native";

import { api, apiRequest } from "./api";

// Show incoming push notifications as banners even while the app is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export type PushRegistrationStatus =
  | "granted"
  | "denied"
  | "undetermined"
  | "simulator"
  | "error";

export interface PushRegistrationResult {
  token: string | null;
  status: PushRegistrationStatus;
  message?: string;
}

/**
 * Maps a web/API link (e.g. "/app/visitors", "/app/family?tab=vaccines")
 * to the corresponding mobile drawer screen key.
 */
export function routeKeyFromLink(link?: string | null): string | null {
  if (!link) return null;
  const cleaned = link.split("?")[0].split("#")[0].replace(/\/+$/, "");
  const segments = cleaned.split("/").filter(Boolean);
  const last = segments[segments.length - 1]?.toLowerCase() ?? "";

  switch (last) {
    case "visitors":
    case "visitor":
      return "visitors";
    case "family":
    case "vaccinations":
    case "vaccination":
      return "family";
    case "notices":
    case "notice":
      return "notices";
    case "bills":
    case "bill":
      return "bills";
    case "bills-v2":
      return "bills-v2";
    case "payments":
    case "payment":
      return "payments";
    case "complaints":
    case "complaint":
      return "complaints";
    case "pets":
    case "pet":
      return "pets";
    case "vehicles":
    case "vehicle":
      return "vehicles";
    case "parking":
      return "parking";
    case "amenities":
    case "amenity":
      return "amenities";
    case "water":
      return "water";
    case "electricity":
      return "electricity";
    case "flats":
    case "flat":
      return "flats";
    case "maintenance":
      return "maintenance";
    case "housekeeping":
      return "housekeeping";
    case "security":
      return "security";
    case "profile":
      return "profile";
    case "dashboard":
    case "app":
      return "dashboard";
    default:
      return "dashboard";
  }
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("default", {
    name: "NestFlow Alerts",
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: "#2563EB",
    sound: "default",
  });
}

export async function getPushPermissionStatusAsync(): Promise<PushRegistrationStatus> {
  if (Platform.OS === "web") return "simulator";
  if (!Device.isDevice) return "simulator";
  try {
    const { status } = await Notifications.getPermissionsAsync();
    if (status === "granted") return "granted";
    if (status === "denied") return "denied";
    return "undetermined";
  } catch {
    return "error";
  }
}

/**
 * Requests notification permission, fetches an Expo push token, and registers
 * it with the NestFlow backend so visitor alerts, twice-daily vaccination
 * reminders, notices, and broadcasts reach this device.
 */
export async function registerForPushNotificationsAsync(
  promptIfNeeded = true,
): Promise<PushRegistrationResult> {
  if (Platform.OS === "web") {
    return {
      token: null,
      status: "simulator",
      message: "Use desktop browser notifications on web.",
    };
  }

  try {
    await ensureAndroidChannel();

    if (!Device.isDevice) {
      return {
        token: null,
        status: "simulator",
        message: "Native push tokens require a physical phone or tablet.",
      };
    }

    const existing = await Notifications.getPermissionsAsync();
    let finalStatus = existing.status;

    if (finalStatus !== "granted" && promptIfNeeded) {
      const requested = await Notifications.requestPermissionsAsync();
      finalStatus = requested.status;
    }

    if (finalStatus !== "granted") {
      return {
        token: null,
        status: finalStatus === "denied" ? "denied" : "undetermined",
        message: "Notification permission was not granted.",
      };
    }

    const projectId =
      (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)
        ?.eas?.projectId ?? Constants.easConfig?.projectId;

    let token: string;
    try {
      const tokenRes = projectId
        ? await Notifications.getExpoPushTokenAsync({ projectId })
        : await Notifications.getExpoPushTokenAsync();
      token = tokenRes.data;
    } catch (expoErr) {
      // Fall back to a native FCM / APNs device token when no EAS projectId is configured.
      try {
        const deviceRes = await Notifications.getDevicePushTokenAsync();
        token = String(deviceRes.data);
      } catch {
        return {
          token: null,
          status: "error",
          message:
            expoErr instanceof Error
              ? expoErr.message
              : "Could not obtain Expo/FCM push token (use a development build on Android).",
        };
      }
    }

    await api.post("/notifications/push-tokens", {
      token,
      platform: Platform.OS,
      device_name: Device.modelName ?? undefined,
    });

    return { token, status: "granted" };
  } catch (err) {
    return {
      token: null,
      status: "error",
      message: err instanceof Error ? err.message : "Failed to register push token.",
    };
  }
}

export async function unregisterPushTokenAsync(token: string | null): Promise<void> {
  if (!token) return;
  try {
    await apiRequest("/notifications/push-tokens", {
      method: "DELETE",
      body: { token },
    });
  } catch {
    // Ignore errors during sign-out cleanup.
  }
}
