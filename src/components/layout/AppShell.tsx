import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "@tanstack/react-router";
import * as Icons from "lucide-react";
import MuseLogoAnimation from "../ui/MuseLogoAnimation";
import SetupBanner from "./SetupBanner";
import CaptureModal from "./CaptureModal";
import SynthesisEngine from "./SynthesisEngine";
import ProfileOverlay from "./ProfileOverlay";
import NotificationsPanel, { type AppNotification } from "./NotificationsPanel";
import SyncStatusBadge from "./SyncStatusBadge";
import { SoloModeContext } from "./solo-mode-context";
import {
  APP_NOTIFICATION_EVENT,
  isAppNotificationEvent,
} from "../../utils/app-notifications";
import {
  OfflineWriteQueuedError,
  fetchWithOfflineQueue,
  flushSyncQueue,
  setActiveSyncUser,
  startSyncListener,
} from "../../utils/sync-queue";

type Theme = "dark" | "dim" | "tint" | "light";
type Accent =
  | "cyan"
  | "blue"
  | "purple"
  | "pink"
  | "green"
  | "yellow"
  | "red"
  | "white";

type PublicSetting =
  | "showProfile"
  | "showLocation"
  | "showRooms"
  | "showThreads"
  | "showInsights";

interface AppUser {
  id: string;
  name: string;
  username: string;
  email?: string;
  avatarUrl?: string;
  bio?: string;
  location?: string;
  cognitiveStreak?: number;
  resonanceScore?: number;
  publicSettings: Record<PublicSetting, boolean>;
}

interface SessionResponse {
  id?: string;
  name?: string;
  username?: string;
  email?: string;
  isDemo?: boolean;
}

interface ProfileResponse extends SessionResponse {
  avatar_url?: string;
  avatarUrl?: string;
  bio?: string;
  current_streak?: number;
  resonance_score?: number;
  preferences?: {
    profile?: { location?: string };
    privacySecurity?: { accountVisibility?: string };
  };
}

interface SettingsResponse {
  name?: string;
  bio?: string;
  avatarUrl?: string;
  preferences?: {
    profile?: { location?: string };
    privacySecurity?: { accountVisibility?: string };
    publicSettings?: Partial<Record<PublicSetting, boolean>>;
    appearance?: {
      theme?: Theme;
      accentColor?: Accent;
      customAccentHex?: string;
    };
  };
  appearance?: {
    theme?: Theme;
    accentColor?: Accent;
    customAccentHex?: string;
  };
}

interface AppearanceChange {
  theme: Theme;
  accent: Accent;
  customAccent: string;
}

function isAppearanceChange(value: unknown): value is AppearanceChange {
  if (typeof value !== "object" || value === null) return false;
  const detail = value as Record<string, unknown>;
  return (detail.theme === "dark" || detail.theme === "dim" ||
      detail.theme === "tint" || detail.theme === "light") &&
    typeof detail.accent === "string" && detail.accent in accentRgb &&
    typeof detail.customAccent === "string";
}

const cycleNav = [
  { label: "Home", path: "/dashboard", icon: Icons.Home },
  { label: "Rooms", path: "/rooms", icon: Icons.Layout },
  { label: "Threads", path: "/threads", icon: Icons.GitCommit },
  { label: "Journal", path: "/journal", icon: Icons.BookOpen },
  { label: "Community", path: "/connections", icon: Icons.Users },
];

const accentRgb: Record<Accent, string> = {
  cyan: "34 211 238",
  blue: "96 165 250",
  purple: "192 132 252",
  pink: "244 114 182",
  green: "74 222 128",
  yellow: "250 204 21",
  red: "248 113 113",
  white: "241 245 249",
};

const lightAccentRgb: Record<Accent, string> = {
  cyan: "8 145 178",
  blue: "37 99 235",
  purple: "147 51 234",
  pink: "219 39 119",
  green: "22 163 74",
  yellow: "202 138 4",
  red: "220 38 38",
  white: "15 23 42",
};

function hslToHex(h: number, s: number, l: number): string {
  const a = (s * Math.min(l, 100 - l)) / 100;
  const channel = (n: number) => {
    const k = (n + h / 30) % 12;
    const color = (l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1)) / 100;
    return Math.round(255 * color).toString(16).padStart(2, "0");
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

function hexToRgb(hex: string): string | null {
  if (!/^#[\da-f]{6}$/i.test(hex)) return null;
  const value = hex.slice(1);
  return `${parseInt(value.slice(0, 2), 16)} ${
    parseInt(value.slice(2, 4), 16)
  } ${parseInt(value.slice(4, 6), 16)}`;
}

function isActive(path: string, pathname: string): boolean {
  return pathname.startsWith(path);
}

function isRoomSummary(
  value: unknown,
): value is { name: string; count?: number } {
  return typeof value === "object" && value !== null &&
    "name" in value && typeof value.name === "string" &&
    (!("count" in value) || typeof value.count === "number");
}

function readAppearance() {
  try {
    const settings = globalThis.localStorage.getItem("muse-fresh-settings");
    return settings ? JSON.parse(settings) as SettingsResponse : {};
  } catch (error) {
    console.error("Unable to read saved appearance settings.", error);
    return {};
  }
}

function persistAppearance(
  appearance: { theme?: Theme; accentColor?: Accent; customAccentHex?: string },
) {
  try {
    const raw = globalThis.localStorage.getItem("muse-fresh-settings");
    const settings = raw ? JSON.parse(raw) as Record<string, unknown> : {};
    const currentAppearance =
      typeof settings.appearance === "object" && settings.appearance
        ? settings.appearance as Record<string, unknown>
        : {};
    globalThis.localStorage.setItem(
      "muse-fresh-settings",
      JSON.stringify({
        ...settings,
        appearance: { ...currentAppearance, ...appearance },
      }),
    );
  } catch (error) {
    console.error("Unable to persist appearance settings.", error);
  }
}

function AppLink({
  href,
  active,
  children,
  onClick,
}: {
  href: string;
  active: boolean;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <a
      href={href}
      onClick={onClick}
      className="flex items-center gap-4 rounded-2xl p-3 text-[var(--muse-muted)] transition-colors hover:bg-[var(--muse-surface-soft)] hover:text-[var(--muse-text)]"
      aria-current={active ? "page" : undefined}
    >
      {children}
    </a>
  );
}

export default function AppShell({
  pathname,
  children,
}: {
  pathname: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [user, setUser] = useState<AppUser | null>(null);
  const [isDemo, setIsDemo] = useState(false);
  const [soloMode, setSoloMode] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileRooms, setProfileRooms] = useState<string[]>([]);
  const [profileError, setProfileError] = useState("");
  const [logoutPending, setLogoutPending] = useState(false);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [captureMessage, setCaptureMessage] = useState("");
  const [showLogo, setShowLogo] = useState(false);
  const [theme, setTheme] = useState<Theme>("dark");
  const [accent, setAccent] = useState<Accent>("cyan");
  const [customAccent, setCustomAccent] = useState("");
  const [showCustomPicker, setShowCustomPicker] = useState(false);
  const [customHue, setCustomHue] = useState(200);
  const [customSaturation, setCustomSaturation] = useState(100);
  const [customLightness, setCustomLightness] = useState(60);
  const [errorMessage, setErrorMessage] = useState("");
  const notificationsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const savedSettings = readAppearance();
    const appearance = savedSettings.preferences?.appearance ??
      savedSettings.appearance;
    const storedTheme = globalThis.localStorage.getItem("muse-theme");
    const resolvedTheme: Theme = storedTheme === "dim" || storedTheme === "tint" ||
        storedTheme === "light"
      ? storedTheme
      : appearance?.theme === "light"
      ? "light"
      : "dark";
    const storedAccent = appearance?.accentColor;
    const resolvedAccent = storedAccent && storedAccent in accentRgb
      ? storedAccent
      : "cyan";
    const customHex = appearance?.customAccentHex ?? "";
    setTheme(resolvedTheme);
    setAccent(resolvedAccent);
    setCustomAccent(customHex);
    document.documentElement.dataset.theme = resolvedTheme;
    const rgb = customHex
      ? hexToRgb(customHex)
      : (resolvedTheme === "light" || resolvedTheme === "tint"
        ? lightAccentRgb[resolvedAccent]
        : accentRgb[resolvedAccent]);
    if (rgb) {
      document.documentElement.style.setProperty("--muse-accent-rgb", rgb);
      document.documentElement.style.setProperty(
        "--muse-accent",
        `rgb(${rgb.replaceAll(" ", ", ")})`,
      );
    }
  }, []);

  useEffect(() => {
    const handleAppearanceChange = (event: Event) => {
      if (!(event instanceof CustomEvent) || !isAppearanceChange(event.detail)) return;
      const { theme: nextTheme, accent: nextAccent, customAccent: nextCustomAccent } =
        event.detail;
      setTheme(nextTheme);
      setAccent(nextAccent);
      setCustomAccent(nextCustomAccent);
      document.documentElement.dataset.theme = nextTheme;
      const rgb = nextCustomAccent
        ? hexToRgb(nextCustomAccent)
        : (nextTheme === "light" || nextTheme === "tint"
          ? lightAccentRgb[nextAccent]
          : accentRgb[nextAccent]);
      if (rgb) {
        document.documentElement.style.setProperty("--muse-accent-rgb", rgb);
        document.documentElement.style.setProperty(
          "--muse-accent",
          `rgb(${rgb.replaceAll(" ", ", ")})`,
        );
      }
    };
    globalThis.addEventListener("muse:appearance-change", handleAppearanceChange);
    return () =>
      globalThis.removeEventListener("muse:appearance-change", handleAppearanceChange);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const loadUser = async () => {
      try {
        const [sessionResponse, profileResponse, settingsResponse] = await Promise
          .all([
            fetch("/api/auth/session", { signal: controller.signal }),
            fetch("/api/profile", { signal: controller.signal }),
            fetch("/api/user/settings", { signal: controller.signal }),
          ]);
        if (sessionResponse.status === 401) {
            try {
              setActiveSyncUser(null);
            } catch (storageError) {
              console.error("Unable to clear the offline sync account.", storageError);
            }
          setUser({
            id: "guest",
            name: "Guest",
            username: "guest",
            publicSettings: {
              showProfile: true,
              showLocation: false,
              showRooms: true,
              showThreads: true,
              showInsights: true,
            },
          });
          return;
        }
        if (!sessionResponse.ok) {
          throw new Error(`Session request failed (${sessionResponse.status}).`);
        }
        const session = await sessionResponse.json() as SessionResponse;
        const syncUserId = session.isDemo ? null : session.id ?? null;
        try {
          setActiveSyncUser(syncUserId);
          startSyncListener();
          if (syncUserId) {
            void flushSyncQueue().catch((syncError) =>
              console.error("Unable to replay offline writes.", syncError)
            );
          }
        } catch (syncError) {
          console.error("Unable to initialize offline sync.", syncError);
          setErrorMessage(
            syncError instanceof Error
              ? syncError.message
              : "Unable to initialize offline sync.",
          );
        }
        const profile = profileResponse.ok
          ? await profileResponse.json() as ProfileResponse
          : {};
        const settings = settingsResponse.ok
          ? await settingsResponse.json() as SettingsResponse
          : {};
        if (!profileResponse.ok && profileResponse.status !== 401) {
          throw new Error(`Profile request failed (${profileResponse.status}).`);
        }
        if (!settingsResponse.ok && settingsResponse.status !== 401) {
          throw new Error(`Settings request failed (${settingsResponse.status}).`);
        }
        const username = profile.username ?? session.username ?? "guest";
        setUser({
          id: profile.id ?? session.id ?? "guest",
          name: settings.name ?? profile.name ?? session.name ?? username,
          username,
          email: profile.email ?? session.email,
          avatarUrl: settings.avatarUrl ?? profile.avatarUrl ??
            profile.avatar_url,
          bio: settings.bio ?? profile.bio,
          location: settings.preferences?.profile?.location ??
            profile.preferences?.profile?.location,
          cognitiveStreak: profile.current_streak,
          resonanceScore: profile.resonance_score,
          publicSettings: {
            showProfile: settings.preferences?.publicSettings?.showProfile ?? true,
            showLocation: settings.preferences?.publicSettings?.showLocation ?? false,
            showRooms: settings.preferences?.publicSettings?.showRooms ?? true,
            showThreads: settings.preferences?.publicSettings?.showThreads ?? true,
            showInsights: settings.preferences?.publicSettings?.showInsights ?? true,
          },
        });
        const visibility = settings.preferences?.privacySecurity
          ?.accountVisibility ??
          profile.preferences?.privacySecurity?.accountVisibility;
        setSoloMode(visibility !== undefined && visibility !== "public");
        setIsDemo(Boolean(session.isDemo));
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        console.error("Unable to hydrate the authenticated app shell.", error);
        setErrorMessage(
          error instanceof Error ? error.message : "Unable to load your profile.",
        );
      }
    };
    void loadUser();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!profileOpen || !user || user.id === "guest") return;
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch("/api/rooms", {
          credentials: "same-origin",
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(await response.text() || "Unable to load your active rooms.");
        }
        const value: unknown = await response.json();
        if (!Array.isArray(value) || !value.every(isRoomSummary)) {
          throw new Error("The room list returned an invalid response.");
        }
        const rooms = value
          .map((room) => ({
            name: room.name,
            count: room.count ?? 0,
          }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 3)
          .map((room) => room.name);
        if (!controller.signal.aborted) {
          setProfileRooms(rooms);
          setProfileError("");
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        console.error("Unable to load profile rooms.", error);
        if (!controller.signal.aborted) {
          setProfileError(
            error instanceof Error ? error.message : "Unable to load profile rooms.",
          );
        }
      }
    })();
    return () => controller.abort();
  }, [profileOpen, user?.id]);

  useEffect(() => {
    if (!notificationsOpen) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!notificationsRef.current?.contains(event.target as Node)) {
        setNotificationsOpen(false);
      }
    };
    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeOnOutsideClick);
  }, [notificationsOpen]);

  const setThemeAndPersist = (nextTheme: Theme) => {
    setTheme(nextTheme);
    document.documentElement.dataset.theme = nextTheme;
    const rgb = customAccent
      ? hexToRgb(customAccent)
      : (nextTheme === "light" || nextTheme === "tint"
        ? lightAccentRgb[accent]
        : accentRgb[accent]);
    if (rgb) document.documentElement.style.setProperty("--muse-accent-rgb", rgb);
    try {
      globalThis.localStorage.setItem("muse-theme", nextTheme);
    } catch (error) {
      console.error("Unable to save theme preference.", error);
    }
    persistAppearance({ theme: nextTheme });
  };

  const cycleTheme = () => {
    const themes: Theme[] = ["dark", "dim", "tint", "light"];
    setThemeAndPersist(themes[(themes.indexOf(theme) + 1) % themes.length]);
  };

  const setAccentColor = (nextAccent: Accent) => {
    setAccent(nextAccent);
    setCustomAccent("");
    setShowCustomPicker(false);
    const rgb = theme === "light" || theme === "tint"
      ? lightAccentRgb[nextAccent]
      : accentRgb[nextAccent];
    document.documentElement.style.setProperty("--muse-accent-rgb", rgb);
    document.documentElement.style.setProperty(
      "--muse-accent",
      `rgb(${rgb.replaceAll(" ", ", ")})`,
    );
    persistAppearance({ accentColor: nextAccent, customAccentHex: "" });
  };

  const setCustomAccentHex = (hex: string) => {
    const rgb = hexToRgb(hex);
    if (!rgb) return;
    setCustomAccent(hex);
    document.documentElement.style.setProperty("--muse-accent-rgb", rgb);
    document.documentElement.style.setProperty(
      "--muse-accent",
      `rgb(${rgb.replaceAll(" ", ", ")})`,
    );
    persistAppearance({ customAccentHex: hex });
  };

  const toggleSoloMode = async () => {
    const previous = soloMode;
    const next = !previous;
    setSoloMode(next);
    setErrorMessage("");
    try {
      const response = await fetchWithOfflineQueue("/api/user/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          preferences: {
            privacySecurity: {
              accountVisibility: next ? "connections" : "public",
            },
          },
        }),
      }, "settings");
      if (!response.ok) {
        throw new Error(`Network mode update failed (${response.status}).`);
      }
    } catch (error) {
      if (error instanceof OfflineWriteQueuedError) return;
      console.error("Unable to update network mode.", error);
      setSoloMode(previous);
      setErrorMessage(
        error instanceof Error ? error.message : "Unable to update network mode.",
      );
    }
  };

  const updatePublicSetting = async (
    key: PublicSetting,
    enabled: boolean,
  ) => {
    if (!user) return;
    const previous = user.publicSettings[key];
    setUser({
      ...user,
      publicSettings: { ...user.publicSettings, [key]: enabled },
    });
    setProfileError("");
    try {
      const response = await fetchWithOfflineQueue("/api/user/settings", {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferences: { publicSettings: { [key]: enabled } } }),
      }, "settings");
      if (!response.ok) {
        throw new Error(await response.text() || "Unable to update community permissions.");
      }
    } catch (error) {
      if (error instanceof OfflineWriteQueuedError) return;
      console.error("Unable to update community permissions.", error);
      setUser((current) => current
        ? {
          ...current,
          publicSettings: { ...current.publicSettings, [key]: previous },
        }
        : current);
      setProfileError(
        error instanceof Error ? error.message : "Unable to update community permissions.",
      );
    }
  };

  const addNotification = useCallback((title: string, message: string) => {
    const notification: AppNotification = {
      id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
      title,
      message,
      timestamp: Date.now(),
      read: false,
    };
    setNotifications((current) => [notification, ...current]);
    globalThis.setTimeout(() => {
      setNotifications((current) =>
        current.filter((item) => item.id !== notification.id)
      );
    }, 6000);
  }, []);

  useEffect(() => {
    const handleNotification = (event: Event) => {
      if (
        !(event instanceof CustomEvent) ||
        !isAppNotificationEvent(event.detail)
      ) return;
      addNotification(event.detail.title, event.detail.message);
    };
    const handleSyncComplete = () => {
      addNotification("Sync Complete", "Your saved changes are now up to date.");
      void router.invalidate().catch((error) => {
        console.error("Unable to refresh the page after sync.", error);
        setErrorMessage("Changes synced, but this view could not refresh.");
      });
    };
    globalThis.addEventListener(APP_NOTIFICATION_EVENT, handleNotification);
    globalThis.addEventListener("muse:sync-complete", handleSyncComplete);
    return () => {
      globalThis.removeEventListener(APP_NOTIFICATION_EVENT, handleNotification);
      globalThis.removeEventListener("muse:sync-complete", handleSyncComplete);
    };
  }, [addNotification, router]);

  const markNotificationRead = (id: string) => {
    setNotifications((current) =>
      current.map((item) => item.id === id ? { ...item, read: true } : item)
    );
  };

  const dismissNotification = (id: string) => {
    setNotifications((current) => current.filter((item) => item.id !== id));
  };

  const logout = async () => {
    setLogoutPending(true);
    setProfileError("");
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
      if (!response.ok) {
        throw new Error(await response.text() || "Unable to end this session.");
      }
      try {
        setActiveSyncUser(null);
      } catch (syncError) {
        console.error("Unable to clear the offline sync account.", syncError);
      }
      globalThis.location.assign("/auth");
    } catch (error) {
      console.error("Unable to log out.", error);
      setProfileError(
        error instanceof Error ? error.message : "Unable to end this session.",
      );
    } finally {
      setLogoutPending(false);
    }
  };

  const isHidden = false;
  const demo = isDemo || user?.id === "guest" ||
    user?.email === "demo@muse.app" || user?.email === "demo@muse.local";
  const liveCustomHex = hslToHex(
    customHue,
    customSaturation,
    customLightness,
  );
  return (
    <div
      className={`flex min-h-screen w-full flex-col overflow-hidden bg-[var(--muse-bg)] pb-safe text-[var(--muse-text)] transition-all duration-300 ${
        soloMode
          ? "border-[6px] border-canvas-primary/20 shadow-[inset_0_0_50px_rgba(99,102,241,0.1)]"
          : "border-0"
      }`}
    >
      {soloMode && (
        <div className="pointer-events-none fixed inset-0 z-[100] border border-canvas-primary/10 shadow-[inset_0_0_100px_rgba(99,102,241,0.05)]" />
      )}
      <div className="relative z-10 flex min-h-screen w-full flex-col">
        <header
          className={`fixed left-0 top-0 z-50 w-full border-b border-[var(--muse-border)] bg-[var(--muse-overlay)] backdrop-blur-3xl transition-all duration-700 ${
            demo ? "pt-8" : ""
          } ${
            isHidden
              ? "-translate-y-full pointer-events-none opacity-0"
              : "translate-y-0 opacity-100"
          }`}
        >
          {demo && (
            <div className="absolute left-0 top-0 flex h-8 w-full items-center justify-center gap-4 overflow-hidden border-b border-canvas-primary/20 bg-canvas-primary/10 px-6">
              <p className="animate-pulse text-[9px] font-bold uppercase tracking-[0.4em] text-canvas-primary">
                Observer Mode: Limited Persistence
              </p>
              <div className="h-3 w-px bg-canvas-primary/20" />
              <button
                type="button"
                onClick={() => globalThis.location.assign("/")}
                className="text-[9px] font-bold uppercase tracking-widest text-[var(--muse-text)] hover:text-canvas-primary"
              >
                Register to Establish Soul Link
              </button>
            </div>
          )}
          <div className="flex h-20 items-center justify-between px-6 md:px-10">
            <button
              type="button"
              onClick={() => setShowLogo(true)}
              className="group flex cursor-pointer items-center gap-3 text-left"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--muse-text)] text-[var(--muse-bg)] shadow-2xl transition-all duration-500 group-hover:rotate-12">
                <Icons.Infinity className="h-[22px] w-[22px] stroke-[2.5]" />
              </span>
              <span className="text-xl font-bold leading-none tracking-tight text-[var(--muse-text)]">
                Muse
              </span>
            </button>

            <div className="flex items-center gap-3 md:gap-5">
              <button
                type="button"
                onClick={() => void toggleSoloMode()}
                className={`hidden cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 transition-all duration-300 md:flex ${
                  soloMode
                    ? "border-[var(--muse-border)] bg-[var(--muse-surface-soft)] text-[var(--muse-muted)] hover:text-[var(--muse-text)]"
                    : "border-canvas-primary/30 bg-canvas-primary/10 text-[var(--muse-text)] drop-shadow-[0_0_8px_rgba(var(--muse-accent-rgb),0.5)] hover:bg-canvas-primary/20"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    soloMode ? "bg-[var(--muse-muted)]" : "animate-pulse bg-canvas-primary"
                  }`}
                />
                <span className="text-[9px] font-bold uppercase tracking-widest">
                  {soloMode ? "Solo Mode" : "Community"}
                </span>
              </button>

              <button
                type="button"
                onClick={cycleTheme}
                title={`Switch to next theme (Current: ${theme})`}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--muse-border)] bg-[var(--muse-surface)] text-[var(--muse-muted)] transition-all hover:border-[var(--muse-text)]/20 hover:text-[var(--muse-text)]"
              >
                {theme === "dark" && <Icons.Moon className="h-4 w-4" />}
                {theme === "dim" && <Icons.Circle className="h-4 w-4 fill-current" />}
                {theme === "tint" && <Icons.CloudSun className="h-4 w-4" />}
                {theme === "light" && <Icons.Sun className="h-4 w-4 fill-current" />}
              </button>

              <div className="relative" ref={notificationsRef}>
                <button
                  type="button"
                  onClick={() => setNotificationsOpen((open) => !open)}
                  aria-label={`Notifications${
                    notifications.filter((notification) => !notification.read).length
                      ? `, ${notifications.filter((notification) => !notification.read).length} unread`
                      : ""
                  }`}
                  aria-expanded={notificationsOpen}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--muse-border)] bg-[var(--muse-surface)] transition-all hover:border-[var(--muse-text)]/20"
                >
                  <Icons.Bell className="h-4 w-4 text-[var(--muse-muted)]" />
                  {notifications.some((notification) => !notification.read) && (
                    <span className="absolute right-0 top-0 h-2 w-2 rounded-full bg-canvas-primary ring-2 ring-[var(--muse-surface)]" />
                  )}
                </button>
                {notificationsOpen && (
                  <NotificationsPanel
                    notifications={notifications}
                    onMarkRead={markNotificationRead}
                    onDismiss={dismissNotification}
                    onDismissAll={() =>
                      setNotifications((current) =>
                        current.map((notification) => ({
                          ...notification,
                          read: true,
                        }))
                      )
                    }
                  />
                )}
              </div>

              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                aria-label="Open system menu"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--muse-border)] bg-[var(--muse-surface)] text-[var(--muse-muted)] shadow-lg transition-all duration-300 hover:border-canvas-primary hover:text-[var(--muse-text)] active:scale-95"
              >
                <Icons.Menu className="h-[18px] w-[18px]" />
              </button>
            </div>
          </div>
        </header>

        <SetupBanner user={user ?? { id: "guest", name: "Guest" }} />

        <nav
          className={`fixed bottom-0 left-0 z-[60] flex h-20 w-full items-center justify-around border-t border-[var(--muse-border)] bg-[var(--muse-surface)]/90 px-4 pb-safe backdrop-blur-3xl transition-all duration-700 md:px-32 ${
            isHidden
              ? "pointer-events-none translate-y-full opacity-0"
              : "translate-y-0 opacity-100"
          }`}
          aria-label="Primary navigation"
        >
          {cycleNav.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.path, pathname);
            return (
              <a
                key={item.path}
                href={item.path}
                aria-current={active ? "page" : undefined}
                className="group relative flex h-full w-16 flex-col items-center justify-center transition-all duration-300"
              >
                {active && (
                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <span className="h-12 w-12 animate-pulse rounded-full bg-canvas-primary/20 blur-md" />
                    <span className="absolute h-8 w-8 rounded-full bg-canvas-primary/40 blur-sm" />
                  </span>
                )}
                <span
                  className={`relative z-10 flex flex-col items-center gap-1 transition-all duration-300 ${
                    active
                      ? "-translate-y-1 scale-110 text-canvas-primary"
                      : "text-[var(--muse-muted)] group-hover:text-[var(--muse-text)]"
                  }`}
                >
                  <Icon
                    size={24}
                    className={active
                      ? "drop-shadow-[0_0_8px_rgba(var(--muse-accent-rgb),0.8)]"
                      : "group-hover:drop-shadow-[0_0_8px_rgba(var(--muse-accent-rgb),0.4)]"}
                  />
                  <span
                    className={`text-[9px] font-bold uppercase tracking-widest transition-all duration-300 ${
                      active
                        ? "opacity-100"
                        : "absolute -bottom-4 translate-y-1 opacity-0 group-hover:translate-y-0 group-hover:opacity-100"
                    }`}
                  >
                    {item.label}
                  </span>
                </span>
              </a>
            );
          })}
        </nav>

        <div
          className={`fixed inset-0 z-[70] flex justify-end transition-opacity duration-300 ${
            menuOpen
              ? "pointer-events-auto opacity-100"
              : "pointer-events-none opacity-0"
          }`}
          aria-hidden={!menuOpen}
        >
          <button
            type="button"
            onClick={() => setMenuOpen(false)}
            aria-label="Close system menu"
            className="absolute inset-0 cursor-pointer bg-[var(--muse-bg)]/60 backdrop-blur-md"
          />
          <aside
            className={`relative flex h-full w-full max-w-[320px] flex-col overflow-y-auto border-l border-[var(--muse-border)] bg-[var(--muse-surface)] p-8 shadow-2xl transition-transform duration-500 ease-[cubic-bezier(0.25,1,0.5,1)] ${
              menuOpen ? "translate-x-0" : "translate-x-full"
            }`}
          >
            <div className="mb-8 flex items-center justify-between">
              <h2 className="text-[10px] font-bold uppercase tracking-[0.3em] text-canvas-primary">
                System Menu
              </h2>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close system menu"
                className="rounded-xl bg-[var(--muse-surface-soft)] p-2 text-[var(--muse-muted)] transition-all hover:text-[var(--muse-text)]"
              >
                <Icons.X size={20} />
              </button>
            </div>

            <div className="flex flex-1 flex-col">
              <div className="mb-8 flex flex-col items-center gap-3">
                <div className="group relative">
                  <div className="h-24 w-24 overflow-hidden rounded-2xl border-2 border-[var(--muse-border)] bg-gradient-to-br from-white/20 to-white/5 shadow-xl transition-transform duration-300 group-hover:scale-105 md:h-32 md:w-32">
                    {user?.avatarUrl
                      ? (
                        <img
                          src={user.avatarUrl}
                          alt={user.name}
                          className="h-full w-full object-cover"
                        />
                      )
                      : (
                        <div className="flex h-full w-full items-center justify-center text-4xl font-bold text-[var(--muse-text)] md:text-5xl">
                          {user?.name?.charAt(0) || "M"}
                        </div>
                      )}
                  </div>
                  <div className="absolute -inset-1 -z-10 rounded-2xl bg-gradient-to-br from-canvas-primary/20 to-transparent opacity-0 blur-sm transition-opacity duration-500 group-hover:opacity-100" />
                </div>
                <h3 className="text-center text-sm font-bold tracking-tight text-[var(--muse-text)]">
                  {user?.name ?? "Guest"}
                </h3>
              </div>

              <div className="flex flex-col gap-1">
                {demo
                  ? (
                    <AppLink
                      href="/"
                      active={false}
                      onClick={() => setMenuOpen(false)}
                    >
                      <Icons.User size={20} />
                      <span className="text-xs font-bold uppercase tracking-widest">
                        Establish Soul Link
                      </span>
                    </AppLink>
                  )
                  : (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setProfileError("");
                        setProfileOpen(true);
                      }}
                      className="flex items-center gap-4 rounded-2xl p-3 text-[var(--muse-muted)] transition-colors hover:bg-[var(--muse-surface-soft)] hover:text-[var(--muse-text)]"
                    >
                      <Icons.User size={20} />
                      <span className="text-xs font-bold uppercase tracking-widest">Profile</span>
                    </button>
                  )}
                <AppLink
                  href={demo ? "/" : "/settings"}
                  active={isActive("/settings", pathname)}
                  onClick={() => setMenuOpen(false)}
                >
                  <Icons.Settings size={20} />
                  <span className="text-xs font-bold uppercase tracking-widest">
                    Settings
                  </span>
                  {demo && (
                    <Icons.Lock size={12} className="ml-auto opacity-50" />
                  )}
                </AppLink>
              </div>

              <div className="mt-8 px-3">
                <span className="mb-3 block px-1 text-[9px] font-bold uppercase tracking-[0.2em] text-[var(--muse-muted)]">
                  System Resonance
                </span>
                <div className="mb-3 flex flex-wrap gap-2">
                  {(Object.keys(accentRgb) as Accent[]).map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setAccentColor(color)}
                      aria-label={`${color} accent`}
                      aria-pressed={accent === color && !customAccent}
                      className={`h-5 w-5 cursor-pointer rounded-full border transition-all hover:scale-110 active:scale-90 ${
                        accent === color && !customAccent
                          ? "scale-110 border-[var(--muse-text)] shadow-md"
                          : "border-transparent"
                      }`}
                      style={{
                        backgroundColor: color === "white" ? "#f1f5f9" : color,
                      }}
                    />
                  ))}
                  <button
                    type="button"
                    onClick={() => setShowCustomPicker((visible) => !visible)}
                    aria-label="Choose custom accent color"
                    aria-expanded={showCustomPicker}
                    className={`h-5 w-5 cursor-pointer rounded-full border bg-[conic-gradient(from_0deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)] transition-all hover:scale-110 active:scale-90 ${
                      showCustomPicker || customAccent
                        ? "scale-110 border-[var(--muse-text)] shadow-md"
                        : "border-[var(--muse-muted)]"
                    }`}
                  />
                </div>

                {showCustomPicker && (
                  <div className="animate-in slide-in-from-top-2 space-y-3 rounded-xl border border-[var(--muse-border)] bg-[var(--muse-surface-soft)] p-4 duration-200">
                    <div>
                      <div className="mb-2 h-5 w-full overflow-hidden rounded-lg border border-[var(--muse-border)] bg-[linear-gradient(to_right,hsl(0,100%,60%),hsl(60,100%,60%),hsl(120,100%,60%),hsl(180,100%,60%),hsl(240,100%,60%),hsl(300,100%,60%),hsl(360,100%,60%))]" />
                      <input
                        type="range"
                        min="0"
                        max="360"
                        value={customHue}
                        aria-label="Accent hue"
                        onChange={(event) => {
                          const value = Number(event.currentTarget.value);
                          setCustomHue(value);
                          setCustomAccentHex(
                            hslToHex(value, customSaturation, customLightness),
                          );
                        }}
                        className="h-1.5 w-full cursor-pointer accent-canvas-primary"
                      />
                    </div>
                    {[
                      {
                        label: "Saturation",
                        value: customSaturation,
                        max: 100,
                        change: (value: number) => setCustomSaturation(value),
                      },
                      {
                        label: "Lightness",
                        value: customLightness,
                        max: 90,
                        change: (value: number) => setCustomLightness(value),
                      },
                    ].map((slider) => (
                      <div key={slider.label}>
                        <div className="mb-1 flex items-center justify-between">
                          <span className="text-[8px] font-bold uppercase tracking-widest text-[var(--muse-muted)]">
                            {slider.label}
                          </span>
                          <span className="text-[8px] font-bold text-canvas-primary">
                            {slider.value}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={slider.label === "Lightness" ? 10 : 0}
                          max={slider.max}
                          value={slider.value}
                          aria-label={`Accent ${slider.label.toLowerCase()}`}
                          onChange={(event) => {
                            const value = Number(event.currentTarget.value);
                            slider.change(value);
                            setCustomAccentHex(
                              hslToHex(
                                customHue,
                                slider.label === "Saturation"
                                  ? value
                                  : customSaturation,
                                slider.label === "Lightness"
                                  ? value
                                  : customLightness,
                              ),
                            );
                          }}
                          className="h-1.5 w-full cursor-pointer accent-canvas-primary"
                        />
                      </div>
                    ))}
                    <div className="flex items-center gap-2">
                      <div
                        className="h-8 w-8 rounded-lg border border-[var(--muse-border)] shadow-lg"
                        style={{ backgroundColor: liveCustomHex }}
                      />
                      <span className="font-mono text-[10px] text-[var(--muse-muted)]">
                        {liveCustomHex}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {errorMessage && (
                <p role="alert" className="mt-4 text-xs text-rose-400">
                  {errorMessage}
                </p>
              )}

              <div className="mt-auto px-2 pb-4 pt-8">
                <p className="text-center text-[8px] font-bold uppercase tracking-[0.4em] text-[var(--muse-muted)] opacity-50">
                  Muse v2.0 • Phase Alpha
                </p>
              </div>
            </div>
          </aside>
        </div>

        <main className="relative flex-1 w-full scroll-smooth bg-[var(--muse-bg)] pt-32 text-[var(--muse-text)] transition-colors duration-300 md:pt-36">
          {errorMessage && !menuOpen && (
            <div
              role="alert"
              className="fixed right-4 top-24 z-[80] max-w-sm rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-sm text-rose-300"
            >
              {errorMessage}
            </div>
          )}
          <SoloModeContext.Provider
            value={{ enabled: soloMode, toggle: toggleSoloMode }}
          >
            {children}
          </SoloModeContext.Provider>
        </main>
      </div>

      <SynthesisEngine onCapture={() => setCaptureOpen(true)} />
      <CaptureModal
        open={captureOpen}
        isDemo={demo}
        onClose={() => setCaptureOpen(false)}
        onCaptured={(message) => {
          setCaptureMessage(message);
          addNotification("Synthesis Captured", message);
          globalThis.setTimeout(() => setCaptureMessage(""), 4000);
        }}
      />
      {captureMessage && (
        <p
          role="status"
          className="fixed right-4 top-24 z-[110] max-w-sm rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300 shadow-xl"
        >
          {captureMessage}
        </p>
      )}
      <SyncStatusBadge />
      {profileOpen && !demo && (
        <ProfileOverlay
          user={user ?? { name: "Guest", username: "guest" }}
          activeRooms={profileRooms}
          soloMode={soloMode}
          communitySettings={user?.publicSettings ?? {
            showProfile: true,
            showLocation: false,
            showRooms: true,
            showThreads: true,
            showInsights: true,
          }}
          error={profileError}
          logoutPending={logoutPending}
          onClose={() => setProfileOpen(false)}
          onToggleSolo={() => void toggleSoloMode()}
          onTogglePublicSetting={(key, enabled) =>
            void updatePublicSetting(key, enabled)}
          onLogout={() => void logout()}
        />
      )}
      {showLogo && <MuseLogoAnimation onClose={() => setShowLogo(false)} />}
    </div>
  );
}
