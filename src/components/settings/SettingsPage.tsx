import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import * as Icons from "lucide-react";
import TwoFactorModal from "./TwoFactorModal";
import {
  fetchWithOfflineQueue,
  OfflineWriteQueuedError,
} from "../../utils/sync-queue";
import { uploadMediaFile } from "../../utils/media-upload";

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
type Tab = "profile" | "appearance" | "notifications" | "privacy" | "data";
type SaveState = "loading" | "saving" | "saved" | "error";
type Link = { title: string; url: string };
type Profile = {
  name: string;
  username: string;
  email: string;
  bio: string;
  location: string;
  gender: string;
  pronouns: string;
  birthDate: string;
  occupation: string;
  timezone: string;
  website: string;
  avatarUrl: string;
  links: Link[];
};
type Appearance = {
  theme: Theme;
  accentColor: Accent;
  fontSize: "small" | "medium" | "large";
  compactMode: boolean;
  animations: boolean;
  reduceMotion: boolean;
  customAccentHex: string;
};
type Notifications = {
  emailNotifications: boolean;
  pushNotifications: boolean;
  inAppNotifications: boolean;
  notifyOnReply: boolean;
  notifyOnLike: boolean;
  notifyOnFollow: boolean;
  notifyOnAchievement: boolean;
  weeklyDigest: boolean;
  productUpdates: boolean;
};
type Privacy = {
  accountVisibility: "public" | "private" | "connections";
  showEmailInProfile: boolean;
  allowSearchIndexing: boolean;
  twoFactorEnabled: boolean;
};
type PublicSettings = {
  showProfile: boolean;
  showLocation: boolean;
  showRooms: boolean;
  showThreads: boolean;
  showInsights: boolean;
};
type DataSettings = { exportFormat: "json" | "csv"; lastExport: string | null };
type RecordValue = Record<string, unknown>;

const STORAGE_KEY = "muse-fresh-settings";
const DEFAULT_PROFILE: Profile = {
  name: "",
  username: "",
  email: "",
  bio: "",
  location: "",
  gender: "",
  pronouns: "",
  birthDate: "",
  occupation: "",
  timezone: "",
  website: "",
  avatarUrl: "",
  links: [],
};
const DEFAULT_APPEARANCE: Appearance = {
  theme: "dark",
  accentColor: "cyan",
  fontSize: "medium",
  compactMode: false,
  animations: true,
  reduceMotion: false,
  customAccentHex: "",
};
const DEFAULT_NOTIFICATIONS: Notifications = {
  emailNotifications: true,
  pushNotifications: true,
  inAppNotifications: true,
  notifyOnReply: true,
  notifyOnLike: true,
  notifyOnFollow: true,
  notifyOnAchievement: true,
  weeklyDigest: true,
  productUpdates: false,
};
const DEFAULT_PRIVACY: Privacy = {
  accountVisibility: "public",
  showEmailInProfile: false,
  allowSearchIndexing: true,
  twoFactorEnabled: false,
};
const DEFAULT_PUBLIC_SETTINGS: PublicSettings = {
  showProfile: true,
  showLocation: false,
  showRooms: true,
  showThreads: true,
  showInsights: true,
};
const DEFAULT_DATA: DataSettings = { exportFormat: "json", lastExport: null };
const ACCENTS: Accent[] = [
  "cyan",
  "blue",
  "purple",
  "pink",
  "green",
  "yellow",
  "red",
  "white",
];
const THEMES: Array<{ value: Theme; label: string; icon: typeof Icons.Moon }> = [
  { value: "dark", label: "Midnight", icon: Icons.Moon },
  { value: "dim", label: "Slate", icon: Icons.CloudMoon },
  { value: "tint", label: "Glow", icon: Icons.Sparkles },
  { value: "light", label: "Solar", icon: Icons.Sun },
];
const TAB_OPTIONS: Array<{ id: Tab; label: string; icon: typeof Icons.User }> = [
  { id: "profile", label: "Profile", icon: Icons.User },
  { id: "appearance", label: "Appearance", icon: Icons.Palette },
  { id: "notifications", label: "Notifications", icon: Icons.Bell },
  { id: "privacy", label: "Privacy", icon: Icons.Shield },
  { id: "data", label: "Data", icon: Icons.Database },
];
const GENDER_OPTIONS = [
  "Woman",
  "Man",
  "Non-binary",
  "Genderqueer",
  "Genderfluid",
  "Agender",
  "Bigender",
  "Two-Spirit",
  "Transgender Man",
  "Transgender Woman",
  "Cisgender Woman",
  "Cisgender Man",
  "Prefer not to answer",
];
const PRONOUN_OPTIONS = [
  "she/her",
  "he/him",
  "they/them",
  "xe/xem",
  "ze/zir",
  "per/per",
  "sie/hir",
  "em/emself",
  "ey/em",
  "hu/hum",
  "she/they",
  "he/they",
  "any pronouns",
  "ask me",
  "prefer not to answer",
];
const TIMEZONES = (() => {
  try {
    return Intl.supportedValuesOf("timeZone");
  } catch {
    return [
      "Africa/Accra",
      "Africa/Cairo",
      "Africa/Johannesburg",
      "Africa/Lagos",
      "Africa/Nairobi",
      "America/Chicago",
      "America/Los_Angeles",
      "America/New_York",
      "Asia/Dubai",
      "Asia/Kolkata",
      "Asia/Tokyo",
      "Australia/Sydney",
      "Europe/London",
      "Europe/Paris",
    ];
  }
})();

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function record(value: unknown): RecordValue {
  return isRecord(value) ? value : {};
}

function string(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function boolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function isAccent(value: unknown): value is Accent {
  return typeof value === "string" && ACCENTS.some((accent) => accent === value);
}

function parseLinks(value: unknown): Link[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): Link[] => {
    if (!isRecord(item) || typeof item.title !== "string" ||
      typeof item.url !== "string") return [];
    return [{ title: item.title, url: item.url }];
  });
}

function readProfile(value: unknown, base: Profile): Profile {
  const source = record(value);
  return {
    name: string(source.name, base.name),
    username: string(source.username, base.username),
    email: string(source.email, base.email),
    bio: string(source.bio, base.bio),
    location: string(source.location, base.location),
    gender: string(source.gender, base.gender),
    pronouns: string(source.pronouns, base.pronouns),
    birthDate: string(source.birthDate, base.birthDate),
    occupation: string(source.occupation, base.occupation),
    timezone: string(source.timezone, base.timezone),
    website: string(source.website, base.website),
    avatarUrl: string(source.avatarUrl, base.avatarUrl),
    links: Array.isArray(source.links) ? parseLinks(source.links) : base.links,
  };
}

function readAppearance(value: unknown, base: Appearance): Appearance {
  const source = record(value);
  const theme = source.theme;
  const accentColor = source.accentColor;
  const fontSize = source.fontSize;
  return {
    theme: theme === "dark" || theme === "dim" || theme === "tint" ||
        theme === "light" ? theme : base.theme,
    accentColor: isAccent(accentColor) ? accentColor : base.accentColor,
    fontSize: fontSize === "small" || fontSize === "medium" ||
        fontSize === "large" ? fontSize : base.fontSize,
    compactMode: boolean(source.compactMode, base.compactMode),
    animations: boolean(source.animations, base.animations),
    reduceMotion: boolean(source.reduceMotion, base.reduceMotion),
    customAccentHex: string(source.customAccentHex, base.customAccentHex),
  };
}

function readNotifications(value: unknown, base: Notifications): Notifications {
  const source = record(value);
  return {
    emailNotifications: boolean(source.emailNotifications, base.emailNotifications),
    pushNotifications: boolean(source.pushNotifications, base.pushNotifications),
    inAppNotifications: boolean(source.inAppNotifications, base.inAppNotifications),
    notifyOnReply: boolean(source.notifyOnReply, base.notifyOnReply),
    notifyOnLike: boolean(source.notifyOnLike, base.notifyOnLike),
    notifyOnFollow: boolean(source.notifyOnFollow, base.notifyOnFollow),
    notifyOnAchievement: boolean(source.notifyOnAchievement, base.notifyOnAchievement),
    weeklyDigest: boolean(source.weeklyDigest, base.weeklyDigest),
    productUpdates: boolean(source.productUpdates, base.productUpdates),
  };
}

function readPrivacy(value: unknown, base: Privacy): Privacy {
  const source = record(value);
  const visibility = source.accountVisibility;
  return {
    accountVisibility: visibility === "public" || visibility === "private" ||
        visibility === "connections" ? visibility : base.accountVisibility,
    showEmailInProfile: boolean(source.showEmailInProfile, base.showEmailInProfile),
    allowSearchIndexing: boolean(source.allowSearchIndexing, base.allowSearchIndexing),
    twoFactorEnabled: boolean(source.twoFactorEnabled, base.twoFactorEnabled),
  };
}

function readPublicSettings(value: unknown, base: PublicSettings): PublicSettings {
  const source = record(value);
  return {
    showProfile: boolean(source.showProfile, base.showProfile),
    showLocation: boolean(source.showLocation, base.showLocation),
    showRooms: boolean(source.showRooms, base.showRooms),
    showThreads: boolean(source.showThreads, base.showThreads),
    showInsights: boolean(source.showInsights, base.showInsights),
  };
}

function readDataSettings(value: unknown, base: DataSettings): DataSettings {
  const source = record(value);
  return {
    exportFormat: source.exportFormat === "csv" || source.exportFormat === "json"
      ? source.exportFormat
      : base.exportFormat,
    lastExport: typeof source.lastExport === "string" ? source.lastExport : base.lastExport,
  };
}

function accentRgb(color: Accent): string {
  const values: Record<Accent, string> = {
    cyan: "34 211 238",
    blue: "96 165 250",
    purple: "192 132 252",
    pink: "244 114 182",
    green: "74 222 128",
    yellow: "250 204 21",
    red: "248 113 113",
    white: "241 245 249",
  };
  return values[color];
}

function Toggle({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`flex h-6 w-11 shrink-0 items-center rounded-full px-1 transition-colors ${checked ? "bg-white" : "bg-white/20"}`}
    >
      <span className={`h-4 w-4 rounded-full bg-black transition-transform ${checked ? "translate-x-5" : "translate-x-0"}`} />
    </button>
  );
}

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<Tab>("profile");
  const [profile, setProfile] = useState(DEFAULT_PROFILE);
  const [appearance, setAppearance] = useState(DEFAULT_APPEARANCE);
  const [notifications, setNotifications] = useState(DEFAULT_NOTIFICATIONS);
  const [privacy, setPrivacy] = useState(DEFAULT_PRIVACY);
  const [publicSettings, setPublicSettings] = useState(DEFAULT_PUBLIC_SETTINGS);
  const [dataSettings, setDataSettings] = useState(DEFAULT_DATA);
  const [isDemo, setIsDemo] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("loading");
  const [error, setError] = useState("");
  const [linkTitle, setLinkTitle] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [customGender, setCustomGender] = useState("");
  const [customPronouns, setCustomPronouns] = useState("");
  const [detectingLocation, setDetectingLocation] = useState(false);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [twoFactorModalOpen, setTwoFactorModalOpen] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const loaded = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const [sessionResponse, settingsResponse, profileResponse] = await Promise.all([
          fetch("/api/auth/session", { credentials: "same-origin", signal: controller.signal }),
          fetch("/api/user/settings", { credentials: "same-origin", signal: controller.signal }),
          fetch("/api/profile", { credentials: "same-origin", signal: controller.signal }),
        ]);
        if ([sessionResponse, settingsResponse, profileResponse].some((response) =>
          response.status === 401
        )) {
          globalThis.location.replace("/auth?mode=login");
          return;
        }
        for (const response of [sessionResponse, settingsResponse, profileResponse]) {
          if (!response.ok) {
            throw new Error(await response.text() || `Settings request failed (${response.status}).`);
          }
        }
        const session = record(await sessionResponse.json());
        const settings = record(await settingsResponse.json());
        const profileResponseData = record(await profileResponse.json());
        const serverProfile = {
          ...profileResponseData,
          avatarUrl: profileResponseData.avatarUrl ?? profileResponseData.avatar_url,
        };
        const preferences = record(settings.preferences);
        const savedRaw = globalThis.localStorage.getItem(STORAGE_KEY);
        let saved: RecordValue = {};
        if (savedRaw) {
          const parsed: unknown = JSON.parse(savedRaw);
          if (!isRecord(parsed)) throw new Error("Saved settings have an invalid format.");
          saved = parsed;
        }
        const profileBase = readProfile(serverProfile, DEFAULT_PROFILE);
        const serverProfileFields = readProfile(preferences.profile, profileBase);
        const localProfile = record(saved.profileDraft);
        setProfile(readProfile(localProfile, {
          ...serverProfileFields,
          name: string(settings.name, serverProfileFields.name),
          bio: string(settings.bio, serverProfileFields.bio),
          avatarUrl: string(settings.avatarUrl, serverProfileFields.avatarUrl),
        }));
        setAppearance(readAppearance(
          preferences.appearance,
          readAppearance(saved.appearance, DEFAULT_APPEARANCE),
        ));
        setNotifications(readNotifications(
          preferences.notifications,
          readNotifications(saved.notifications, DEFAULT_NOTIFICATIONS),
        ));
        setPrivacy(readPrivacy(
          preferences.privacySecurity,
          readPrivacy(saved.privacySecurity, DEFAULT_PRIVACY),
        ));
        setPublicSettings(readPublicSettings(
          preferences.publicSettings,
          readPublicSettings(saved.publicSettings, DEFAULT_PUBLIC_SETTINGS),
        ));
        setDataSettings(readDataSettings(
          preferences.dataSettings,
          readDataSettings(saved.dataSettings, DEFAULT_DATA),
        ));
        setIsDemo(session.isDemo === true);
        loaded.current = true;
        setSaveState("saved");
      } catch (loadError) {
        if (loadError instanceof DOMException && loadError.name === "AbortError") return;
        console.error("Unable to load settings.", loadError);
        setError(loadError instanceof Error ? loadError.message : "Unable to load settings.");
        setSaveState("error");
      }
    })();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!loaded.current) return;
    document.documentElement.dataset.theme = appearance.theme;
    document.documentElement.dataset.compact = String(appearance.compactMode);
    document.documentElement.dataset.animations = String(appearance.animations);
    document.documentElement.dataset.reduceMotion = String(appearance.reduceMotion);
    document.documentElement.style.fontSize = appearance.fontSize === "small"
      ? "15px"
      : appearance.fontSize === "large" ? "18px" : "16px";
    try {
      globalThis.localStorage.setItem("muse-theme", appearance.theme);
    } catch (storageError) {
      console.error("Unable to save the selected theme.", storageError);
      setError("The selected theme could not be saved in this browser.");
    }
    const rgb = appearance.customAccentHex.match(/^#[\da-f]{6}$/i)
      ? `${parseInt(appearance.customAccentHex.slice(1, 3), 16)} ${parseInt(appearance.customAccentHex.slice(3, 5), 16)} ${parseInt(appearance.customAccentHex.slice(5, 7), 16)}`
      : accentRgb(appearance.accentColor);
    document.documentElement.style.setProperty("--muse-accent-rgb", rgb);
    document.documentElement.style.setProperty(
      "--muse-accent",
      `rgb(${rgb.replaceAll(" ", ", ")})`,
    );
    globalThis.dispatchEvent(new CustomEvent("muse:appearance-change", {
      detail: {
        theme: appearance.theme,
        accent: appearance.accentColor,
        customAccent: appearance.customAccentHex,
      },
    }));
  }, [appearance]);

  useEffect(() => {
    if (!loaded.current) return;
    const timer = globalThis.setTimeout(() => {
      void (async () => {
        setSaveState("saving");
        setError("");
        const storage = {
          appearance,
          notifications,
          dataSettings,
          profileDraft: profile,
          publicSettings,
          privacySecurity: privacy,
        };
        let storageWarning = "";
        try {
          globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(storage));
        } catch (storageError) {
          console.error("Unable to save settings to this browser.", storageError);
          storageWarning = "Settings were sent to your account, but could not be cached in this browser.";
        }
        try {
          const response = await fetchWithOfflineQueue("/api/user/settings", {
            method: "PUT",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: profile.name,
              bio: profile.bio,
              avatarUrl: profile.avatarUrl,
              username: profile.username,
              email: profile.email,
              preferences: {
                appearance,
                notifications,
                dataSettings,
                profile: {
                  location: profile.location,
                  gender: profile.gender,
                  pronouns: profile.pronouns,
                  birthDate: profile.birthDate,
                  occupation: profile.occupation,
                  timezone: profile.timezone,
                  website: profile.website,
                  links: profile.links,
                },
                publicSettings,
                privacySecurity: privacy,
              },
            }),
          }, "settings");
          if (response.status === 401) {
            globalThis.location.replace("/auth?mode=login");
            return;
          }
          if (!response.ok) {
            throw new Error(await response.text() || `Settings save failed (${response.status}).`);
          }
          setError(storageWarning);
          setSaveState("saved");
        } catch (saveError) {
          if (!(saveError instanceof OfflineWriteQueuedError)) {
            console.error("Unable to save settings.", saveError);
          }
          setError(saveError instanceof Error ? saveError.message : "Unable to save settings.");
          setSaveState(
            saveError instanceof OfflineWriteQueuedError ? "saved" : "error",
          );
        }
      })();
    }, 450);
    return () => globalThis.clearTimeout(timer);
  }, [profile, appearance, notifications, dataSettings, publicSettings, privacy]);

  const patchProfile = <K extends keyof Profile>(key: K, value: Profile[K]) => {
    setProfile((current) => ({ ...current, [key]: value }));
  };

  const detectLocation = async () => {
    if (!globalThis.navigator.geolocation) {
      setError("Location detection is not available in this browser.");
      return;
    }
    setDetectingLocation(true);
    setError("");
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        globalThis.navigator.geolocation.getCurrentPosition(resolve, reject, {
          timeout: 8000,
          enableHighAccuracy: false,
        });
      });
      const { latitude, longitude } = position.coords;
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`,
      );
      if (!response.ok) throw new Error("Unable to resolve your location.");
      const result: unknown = await response.json();
      const address = record(record(result).address);
      const city = address.city ?? address.town ?? address.county ??
        address.municipality ?? address.country;
      if (typeof city !== "string" || !city) {
        throw new Error("Location could not be determined. Enter it manually.");
      }
      patchProfile("location", city);
    } catch (locationError) {
      console.error("Unable to detect location.", locationError);
      setError(locationError instanceof Error && locationError.name === "GeolocationPositionError"
        ? "Location permission was denied or unavailable. You can enter your location manually."
        : locationError instanceof Error
        ? locationError.message
        : "Unable to detect location. Enter it manually.");
    } finally {
      setDetectingLocation(false);
    }
  };

  const handleAvatar = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 2 * 1024 * 1024) {
      setError("Choose an image smaller than 2 MB.");
      return;
    }
    if (!isDemo) {
      try {
        const uploaded = await uploadMediaFile(file, "avatar");
        patchProfile("avatarUrl", uploaded.url);
        setError("");
      } catch (uploadError) {
        setError(
          uploadError instanceof Error
            ? uploadError.message
            : "Unable to upload the selected image.",
        );
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        patchProfile("avatarUrl", reader.result);
        setError("");
      }
    };
    reader.onerror = () => setError("Unable to read the selected image.");
    reader.readAsDataURL(file);
  };

  const addLink = (event: FormEvent) => {
    event.preventDefault();
    const title = linkTitle.trim();
    let url: URL;
    try {
      url = new URL(/^https?:\/\//i.test(linkUrl) ? linkUrl : `https://${linkUrl}`);
    } catch {
      setError("Enter a valid website URL.");
      return;
    }
    if (!title || (url.protocol !== "http:" && url.protocol !== "https:")) {
      setError("Enter a title and a valid HTTP or HTTPS URL.");
      return;
    }
    setProfile((current) => ({ ...current, links: [...current.links, { title, url: url.href }] }));
    setLinkTitle("");
    setLinkUrl("");
    setError("");
  };

  const changePassword = async (event: FormEvent) => {
    event.preventDefault();
    setPasswordBusy(true);
    setPasswordMessage("");
    try {
      const response = await fetch("/api/user/change-password", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ oldPassword, newPassword }),
      });
      if (!response.ok) throw new Error(await response.text() || "Unable to update password.");
      setOldPassword("");
      setNewPassword("");
      setPasswordMessage("Password updated successfully.");
    } catch (passwordError) {
      setPasswordMessage(passwordError instanceof Error ? passwordError.message : "Unable to update password.");
    } finally {
      setPasswordBusy(false);
    }
  };

  const exportData = () => {
    const timestamp = new Date().toISOString();
    const updated = { ...dataSettings, lastExport: timestamp };
    setDataSettings(updated);
    try {
      const raw = globalThis.localStorage.getItem(STORAGE_KEY);
      const saved = raw ? record(JSON.parse(raw)) : {};
      globalThis.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ ...saved, dataSettings: updated }),
      );
    } catch (exportError) {
      console.error("Unable to save export metadata.", exportError);
      setError("The export will proceed, but its timestamp could not be saved.");
    }
    globalThis.location.assign(`/api/user/export?format=${dataSettings.exportFormat}`);
  };

  const clearLocalData = async () => {
    if (!globalThis.confirm("Delete all local Muse data? This removes profile preferences, rooms, threads, items, and journal entries from this browser.")) return;
    setError("");
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
      if (!response.ok) {
        throw new Error(await response.text() || "Unable to log out before clearing local data.");
      }
      for (const key of [
        STORAGE_KEY,
        "muse_items_v2",
        "muse_rooms_v2",
        "muse_threads_v2",
        "muse_journal_v2",
        "muse_rooms_gallery_initialized_v1",
        "muse_room_draft",
        "muse_thread_draft",
        "muse_sync_active_user",
        "muse_sync_queue",
      ]) globalThis.localStorage.removeItem(key);
      globalThis.location.assign("/auth?mode=login");
    } catch (clearError) {
      setError(clearError instanceof Error ? clearError.message : "Unable to clear local data.");
    }
  };

  const deleteAccount = async () => {
    if (isDemo) {
      setError("Demo accounts cannot be deleted. Create an account to use this action.");
      return;
    }
    setError("");
    if (!globalThis.confirm("Permanently delete your account and its data? This cannot be undone.")) return;
    setError("");
    try {
      const response = await fetch("/api/user/delete", {
        method: "DELETE",
        credentials: "same-origin",
      });
      if (!response.ok) throw new Error(await response.text() || "Unable to delete account.");
      globalThis.localStorage.removeItem(STORAGE_KEY);
      globalThis.location.assign("/auth?mode=login");
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Unable to delete account.");
    }
  };

  const resetPreferences = () => {
    if (!globalThis.confirm("Reset appearance, notifications, and privacy preferences?")) return;
    setAppearance(DEFAULT_APPEARANCE);
    setNotifications(DEFAULT_NOTIFICATIONS);
    setPrivacy({
      ...DEFAULT_PRIVACY,
      twoFactorEnabled: privacy.twoFactorEnabled,
    });
    setDataSettings(DEFAULT_DATA);
  };

  const approxDataSize = new TextEncoder().encode(JSON.stringify({
    profile,
    appearance,
    notifications,
    privacy,
    data: dataSettings,
  })).length;
  const formattedDataSize = approxDataSize < 1024
    ? `${approxDataSize} B`
    : approxDataSize < 1024 * 1024
    ? `${(approxDataSize / 1024).toFixed(1)} KB`
    : `${(approxDataSize / (1024 * 1024)).toFixed(1)} MB`;

  const card = "rounded-2xl border border-white/10 bg-white/5 p-5 md:p-6";
  const input = "mt-1 w-full rounded-xl border border-white/15 bg-black/20 px-3 py-2.5 text-sm text-white outline-none focus:border-white/40";
  const fieldLabel = "block text-xs text-gray-400";
  const setNotification = (key: keyof Notifications) =>
    setNotifications((current) => ({ ...current, [key]: !current[key] }));

  return (
    <div className="mx-auto min-h-[calc(100vh-9rem)] max-w-6xl px-5 py-8 pb-32 md:px-10">
      <a href="/dashboard" className="mb-6 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)] hover:text-[var(--muse-text)]">
        <Icons.ArrowLeft size={15} /> Back
      </a>
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
          <p className="mt-1 font-serif italic text-[var(--muse-muted)]">Manage your account and platform preferences.</p>
        </div>
        <p role="status" aria-live="polite" className="flex items-center gap-2 text-sm text-[var(--muse-muted)]">
          {saveState === "loading" && "Loading settings…"}
          {saveState === "saving" && <><Icons.LoaderCircle size={15} className="animate-spin" /> Saving…</>}
          {saveState === "saved" && <><Icons.CheckCircle size={15} className="text-emerald-400" /> Saved</>}
          {saveState === "error" && <><Icons.AlertCircle size={15} className="text-rose-400" /> Not saved</>}
        </p>
      </header>
      <nav className="mb-7 flex gap-1 overflow-x-auto border-b border-white/10" aria-label="Settings sections">
        {TAB_OPTIONS.map((tab) => {
          const Icon = tab.icon;
          return (
            <button key={tab.id} type="button" aria-current={activeTab === tab.id ? "page" : undefined} onClick={() => setActiveTab(tab.id)} className={`flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm transition-colors ${activeTab === tab.id ? "border-white text-white" : "border-transparent text-gray-400 hover:text-white"}`}>
              <Icon size={15} /> {tab.label}
            </button>
          );
        })}
      </nav>
      {error && <p role="alert" className="mb-5 rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">{error}</p>}

      {activeTab === "profile" && (
        <section className={`${card} space-y-5`}>
          <h2 className="text-sm font-bold uppercase tracking-widest">Profile Information</h2>
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => fileInput.current?.click()} aria-label="Upload profile picture" className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-white/20 to-white/5 text-2xl text-white">
              {profile.avatarUrl ? <img src={profile.avatarUrl} alt="" className="h-full w-full object-cover" /> : profile.name.charAt(0) || <Icons.Camera size={20} />}
            </button>
            <div><p className="text-xs text-gray-300">Profile Picture</p><p className="text-[10px] text-gray-500">Choose an image up to 2 MB</p></div>
            <input ref={fileInput} type="file" accept="image/*" onChange={handleAvatar} className="sr-only" />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {([
              ["Full Name(s)", "name", "text"],
              ["Username", "username", "text"],
              ["Email", "email", "email"],
              ["Birth Date", "birthDate", "date"],
              ["Occupation", "occupation", "text"],
              ["Website", "website", "url"],
            ] as const).map(([label, key, type]) => (
              <label key={key} className={fieldLabel}>
                {label}
                <input type={type} value={profile[key]} onChange={(event) => patchProfile(key, event.currentTarget.value)} className={input} />
              </label>
            ))}
            <label className={fieldLabel}>
              Location
              <span className="mt-1 flex gap-2">
                <input value={profile.location} onChange={(event) => patchProfile("location", event.currentTarget.value)} placeholder="e.g. Nairobi, Kenya" className={`${input} mt-0`} />
                <button type="button" onClick={() => void detectLocation()} disabled={detectingLocation} className="shrink-0 rounded-xl border border-white/15 bg-white/10 px-3 text-xs text-white disabled:opacity-50">{detectingLocation ? "Detecting…" : "Detect"}</button>
              </span>
              <span className="mt-1 block text-[10px] text-gray-500">Requires location permission. Your coordinates are used to look up a nearby place.</span>
            </label>
            <label className={fieldLabel}>
              Gender
              <select value={GENDER_OPTIONS.includes(profile.gender) ? profile.gender : profile.gender ? "other" : ""} onChange={(event) => patchProfile("gender", event.currentTarget.value === "other" ? "" : event.currentTarget.value)} className={`${input} cursor-pointer bg-[#181818]`}>
                <option value="">Select a gender identity...</option>
                {GENDER_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
                <option value="other">Other (specify below)</option>
              </select>
              {(!GENDER_OPTIONS.includes(profile.gender) || profile.gender === "") && (
                <input value={customGender || profile.gender} onChange={(event) => { setCustomGender(event.currentTarget.value); patchProfile("gender", event.currentTarget.value); }} placeholder="Enter your gender identity..." className={input} />
              )}
            </label>
            <label className={fieldLabel}>
              Pronouns
              <select value={PRONOUN_OPTIONS.includes(profile.pronouns) ? profile.pronouns : profile.pronouns ? "other" : ""} onChange={(event) => patchProfile("pronouns", event.currentTarget.value === "other" ? "" : event.currentTarget.value)} className={`${input} cursor-pointer bg-[#181818]`}>
                <option value="">Select pronouns...</option>
                {PRONOUN_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
                <option value="other">Other (specify below)</option>
              </select>
              {(!PRONOUN_OPTIONS.includes(profile.pronouns) || profile.pronouns === "") && (
                <input value={customPronouns || profile.pronouns} onChange={(event) => { setCustomPronouns(event.currentTarget.value); patchProfile("pronouns", event.currentTarget.value); }} placeholder="Enter your pronouns..." className={input} />
              )}
            </label>
            <label className={fieldLabel}>
              Timezone
              <span className="mt-1 flex gap-2">
                <select value={profile.timezone} onChange={(event) => patchProfile("timezone", event.currentTarget.value)} className={`${input} mt-0 bg-[#181818]`}>
                  <option value="">Select timezone...</option>
                  {profile.timezone && !TIMEZONES.includes(profile.timezone) && <option value={profile.timezone}>{profile.timezone}</option>}
                  {TIMEZONES.map((timezone) => <option key={timezone} value={timezone}>{timezone}</option>)}
                </select>
                <button type="button" onClick={() => {
                  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
                  if (timezone) patchProfile("timezone", timezone);
                }} className="shrink-0 rounded-xl border border-white/15 bg-white/10 px-3 text-xs text-white">Auto-detect</button>
              </span>
            </label>
            <label className={`${fieldLabel} md:col-span-2`}>
              Bio
              <textarea value={profile.bio} onChange={(event) => patchProfile("bio", event.currentTarget.value)} rows={4} className={`${input} resize-y`} />
            </label>
          </div>
          <div className="space-y-3 border-t border-white/10 pt-5">
            <div><h3 className="text-xs font-bold uppercase tracking-widest">Social Handles & Links</h3><p className="mt-1 text-[11px] text-gray-500">Add Instagram, X, LinkedIn, GitHub, a portfolio, or another public profile.</p></div>
            {profile.links.map((link, index) => (
              <div key={`${link.url}-${index}`} className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/20 p-3">
                <a href={link.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-sm text-white">{link.title}<span className="ml-2 text-xs text-gray-500">{link.url}</span></a>
                <button type="button" aria-label={`Remove ${link.title}`} onClick={() => setProfile((current) => ({ ...current, links: current.links.filter((_, linkIndex) => linkIndex !== index) }))} className="rounded-lg p-2 text-gray-400 hover:text-rose-300"><Icons.Trash2 size={14} /></button>
              </div>
            ))}
            <form onSubmit={addLink} className="grid gap-2 md:grid-cols-[1fr_1.4fr_auto]">
              <input aria-label="Link title" value={linkTitle} onChange={(event) => setLinkTitle(event.currentTarget.value)} placeholder="Platform" className={input} />
              <input aria-label="Link URL" value={linkUrl} onChange={(event) => setLinkUrl(event.currentTarget.value)} placeholder="profile URL" className={input} />
              <button type="submit" className="inline-flex items-center justify-center gap-1 rounded-xl bg-white px-4 py-2 text-xs font-bold uppercase text-black disabled:opacity-50" disabled={!linkTitle.trim() || !linkUrl.trim()}><Icons.Plus size={14} /> Add</button>
            </form>
          </div>
        </section>
      )}

      {activeTab === "appearance" && (
        <section className={`${card} space-y-7`}>
          <h2 className="text-sm font-bold uppercase tracking-widest">Appearance</h2>
          <div>
            <label className={`${fieldLabel} mb-2`}>Theme</label>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              {THEMES.map(({ value, label, icon: Icon }) => (
                <button key={value} type="button" aria-pressed={appearance.theme === value} onClick={() => setAppearance((current) => ({ ...current, theme: value }))} className={`flex items-center justify-center gap-2 rounded-xl px-3 py-3 text-xs transition ${appearance.theme === value ? "bg-white text-black" : "bg-white/10 text-white hover:bg-white/15"}`}><Icon size={15} />{label}</button>
              ))}
            </div>
          </div>
          <div>
            <p className={`${fieldLabel} mb-2`}>Accent Color</p>
            <div className="flex flex-wrap gap-3">
              {ACCENTS.map((color) => (
                <button key={color} type="button" aria-label={`${color} accent`} aria-pressed={appearance.accentColor === color && !appearance.customAccentHex} onClick={() => setAppearance((current) => ({ ...current, accentColor: color, customAccentHex: "" }))} className={`h-8 w-8 rounded-full border-2 ${appearance.accentColor === color && !appearance.customAccentHex ? "border-white ring-2 ring-white/30" : "border-transparent"}`} style={{ backgroundColor: color }} />
              ))}
              <input aria-label="Custom accent color" type="color" value={appearance.customAccentHex || "#22d3ee"} onChange={(event) => setAppearance((current) => ({ ...current, customAccentHex: event.currentTarget.value }))} className="h-8 w-8 cursor-pointer rounded-full border-0 bg-transparent" />
            </div>
          </div>
          <div>
            <p className={`${fieldLabel} mb-2`}>Font Size</p>
            <div className="flex gap-2">
              {(["small", "medium", "large"] as const).map((size) => (
                <button key={size} type="button" aria-pressed={appearance.fontSize === size} onClick={() => setAppearance((current) => ({ ...current, fontSize: size }))} className={`flex-1 rounded-xl p-2 text-sm capitalize ${appearance.fontSize === size ? "bg-white text-black" : "bg-white/10 text-white"}`}>{size}</button>
              ))}
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {([
              ["compactMode", "Compact Mode", "Tighten spacing across the interface."],
              ["animations", "Animations", "Enable smooth transitions and effects."],
              ["reduceMotion", "Reduce Motion", "Minimize movement for accessibility."],
            ] as const).map(([key, label, description]) => (
              <div key={key} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
                <div><p className="text-sm text-gray-200">{label}</p><p className="mt-0.5 text-[10px] text-gray-500">{description}</p></div>
                <Toggle checked={appearance[key]} label={label} onChange={() => setAppearance((current) => ({ ...current, [key]: !current[key] }))} />
              </div>
            ))}
          </div>
        </section>
      )}

      {activeTab === "notifications" && (
        <section className={`${card} space-y-5`}>
          <h2 className="text-sm font-bold uppercase tracking-widest">Notifications</h2>
          <div className="grid gap-3 md:grid-cols-3">
            {([
              ["emailNotifications", "Email Notifications", true],
              ["pushNotifications", "Push Notifications", true],
              ["inAppNotifications", "In-App Notifications", false],
            ] as const).map(([key, label, comingSoon]) => (
              <div key={key} className={`flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-3 ${comingSoon ? "opacity-60" : ""}`}>
                <span className="text-sm text-gray-300">{label}{comingSoon && <span className="ml-2 rounded bg-white/10 px-1.5 py-0.5 text-[8px] uppercase">Soon</span>}</span>
                <Toggle checked={notifications[key]} label={label} onChange={() => setNotification(key)} />
              </div>
            ))}
          </div>
          <div className="space-y-2 border-t border-white/10 pt-4">
            <p className="text-xs uppercase tracking-widest text-gray-400">Notify me about</p>
            {([
              ["notifyOnReply", "New replies to my threads", "Get notified when someone responds to your threads."],
              ["notifyOnLike", "Likes on my content", "See when people appreciate your work."],
              ["notifyOnFollow", "New followers", "Stay informed when someone starts following you."],
              ["notifyOnAchievement", "Achievement unlocks", "Celebrate progress when you hit milestones."],
              ["weeklyDigest", "Weekly digest", "Receive a weekly summary of activity."],
              ["productUpdates", "Product updates", "Hear about new features and releases."],
            ] as const).map(([key, label, description]) => (
              <div key={key} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
                <div><p className="text-sm text-gray-300">{label}</p><p className="mt-1 text-[10px] text-gray-500">{description}</p></div>
                <Toggle checked={notifications[key]} label={label} onChange={() => setNotification(key)} />
              </div>
            ))}
          </div>
        </section>
      )}

      {activeTab === "privacy" && (
        <section className={`${card} space-y-5`}>
          <h2 className="text-sm font-bold uppercase tracking-widest">Privacy & Security</h2>
          <div className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-white/5 p-3">
            <div><p className="text-sm text-gray-300">Account Visibility</p><p className="mt-1 text-[10px] text-gray-500">Control who can see your profile and content.</p></div>
            <select aria-label="Account Visibility" value={privacy.accountVisibility} onChange={(event) => setPrivacy((current) => ({ ...current, accountVisibility: event.currentTarget.value as Privacy["accountVisibility"] }))} className="rounded-lg border border-white/10 bg-[#181818] px-3 py-2 text-xs text-white"><option value="public">Public</option><option value="connections">Connections</option><option value="private">Private</option></select>
          </div>
          {([
            ["showEmailInProfile", "Show email on profile"],
            ["allowSearchIndexing", "Allow search indexing"],
          ] as const).map(([key, label]) => (
            <div key={key} className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 p-3">
              <span className="text-sm text-gray-300">{label}</span>
              <Toggle checked={privacy[key]} label={label} onChange={() => setPrivacy((current) => ({ ...current, [key]: !current[key] }))} />
            </div>
          ))}
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 p-3">
            <div><p className="text-sm text-gray-300">Solo Mode</p><p className="mt-1 text-[10px] text-gray-500">Limit your account to connections instead of public discovery.</p></div>
            <Toggle checked={privacy.accountVisibility !== "public"} label="Solo Mode" onChange={() => setPrivacy((current) => ({ ...current, accountVisibility: current.accountVisibility === "public" ? "connections" : "public" }))} />
          </div>
          <div className="space-y-2 border-t border-white/10 pt-4">
            <p className="text-xs uppercase tracking-widest text-gray-400">Public profile settings</p>
            {([
              ["showProfile", "Show profile"],
              ["showLocation", "Show location"],
              ["showRooms", "Show rooms"],
              ["showThreads", "Show threads"],
              ["showInsights", "Show insights"],
            ] as const).map(([key, label]) => (
              <div key={key} className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 p-3">
                <span className="text-sm text-gray-300">{label}</span>
                <Toggle checked={publicSettings[key]} label={label} onChange={() => setPublicSettings((current) => ({ ...current, [key]: !current[key] }))} />
              </div>
            ))}
          </div>
          <form onSubmit={changePassword} className="space-y-3 border-t border-white/10 pt-5">
            <div><h3 className="text-sm font-bold">Change Password</h3><p className="mt-1 text-xs text-gray-400">Secure your account by updating your password.</p></div>
            <input type="password" autoComplete="current-password" required value={oldPassword} onChange={(event) => setOldPassword(event.currentTarget.value)} placeholder="Current Password" className={input} />
            <input type="password" autoComplete="new-password" required minLength={8} value={newPassword} onChange={(event) => setNewPassword(event.currentTarget.value)} placeholder="New Password (min 8 chars)" className={input} />
            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" disabled={passwordBusy} className="rounded-xl bg-white px-4 py-2 text-sm font-medium text-black disabled:opacity-50">{passwordBusy ? "Updating…" : "Update Password"}</button>
              {passwordMessage && <p role="status" className="text-xs text-[var(--muse-muted)]">{passwordMessage}</p>}
            </div>
          </form>
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/10 bg-white/5 p-3">
            <div>
              <p className="flex items-center gap-2 text-sm text-gray-300">
                <Icons.KeyRound size={14} className="text-gray-400" />
                Two-Factor Authentication
              </p>
              <p className="mt-1 text-[10px] text-gray-500">
                {isDemo
                  ? "Sign in with a registered account to configure login protection."
                  : privacy.twoFactorEnabled
                  ? "Authenticator verification is required at sign in."
                  : "Add an extra layer of security."}
              </p>
            </div>
            <button
              type="button"
              disabled={isDemo || saveState === "loading"}
              onClick={() => setTwoFactorModalOpen(true)}
              className={`rounded-lg px-3 py-1 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                privacy.twoFactorEnabled
                  ? "bg-emerald-600 text-white"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              {privacy.twoFactorEnabled ? "Enabled" : "Enable"}
            </button>
          </div>
        </section>
      )}

      {activeTab === "data" && (
        <section className={`${card} space-y-5`}>
          <h2 className="text-sm font-bold uppercase tracking-widest">Data Management</h2>
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 p-3">
            <span className="text-sm text-gray-300">Total data stored in this profile</span>
            <span className="text-sm font-medium text-white">{formattedDataSize}</span>
          </div>
          <div>
            <p className="mb-2 text-xs text-gray-400">Export Format</p>
            <div className="flex gap-2">
              {(["json", "csv"] as const).map((format) => (
                <button key={format} type="button" aria-pressed={dataSettings.exportFormat === format} onClick={() => setDataSettings((current) => ({ ...current, exportFormat: format }))} className={`rounded-lg px-3 py-1.5 text-xs uppercase ${dataSettings.exportFormat === format ? "bg-white text-black" : "bg-white/10 text-white"}`}>{format}</button>
              ))}
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <button type="button" onClick={exportData} className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/10 py-3 text-sm text-white hover:bg-white/20"><Icons.Download size={15} /> Export Data</button>
            <button type="button" onClick={resetPreferences} className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/10 py-3 text-sm text-white hover:bg-white/20"><Icons.RotateCcw size={15} /> Reset Preferences</button>
          </div>
          <div className="space-y-3 border-t border-red-500/20 pt-4">
            <p className="text-xs font-medium uppercase tracking-widest text-red-400">Danger Zone</p>
            <div className="grid gap-3 md:grid-cols-2">
              <button type="button" onClick={() => void clearLocalData()} className="rounded-xl border border-red-500/40 py-3 text-sm text-red-300 hover:bg-red-500/10">Clear Local Data</button>
              <button type="button" onClick={() => void deleteAccount()} className="rounded-xl border border-red-500 bg-red-500/10 py-3 text-sm font-bold text-red-400 transition-colors hover:bg-red-500 hover:text-white">Delete Account</button>
            </div>
            <p className="text-center text-[10px] text-gray-500">Clearing local data only removes this browser’s Muse records. Deleting your account permanently erases your platform data.</p>
          </div>
          <p className="text-[11px] text-gray-500">Last export: {dataSettings.lastExport ? new Date(dataSettings.lastExport).toLocaleString() : "Never"}</p>
        </section>
      )}
      <TwoFactorModal
        open={twoFactorModalOpen}
        enabled={privacy.twoFactorEnabled}
        onClose={() => setTwoFactorModalOpen(false)}
        onStatusChange={(enabled) =>
          setPrivacy((current) => ({ ...current, twoFactorEnabled: enabled }))}
        themeColor={appearance.customAccentHex}
      />
    </div>
  );
}
