export interface AppNotificationEvent {
  title: string;
  message: string;
}

export const APP_NOTIFICATION_EVENT = "muse:notification";

export function publishAppNotification(
  notification: AppNotificationEvent,
): void {
  if (typeof globalThis.dispatchEvent !== "function") return;
  globalThis.dispatchEvent(
    new CustomEvent(APP_NOTIFICATION_EVENT, { detail: notification }),
  );
}

export function isAppNotificationEvent(
  value: unknown,
): value is AppNotificationEvent {
  return typeof value === "object" && value !== null &&
    "title" in value && typeof value.title === "string" &&
    "message" in value && typeof value.message === "string";
}
