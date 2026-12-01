import { useEffect, useMemo, useState } from "react";
import * as Icons from "lucide-react";
import type { MuseJournalEntry } from "../../server/journal";
import type { MuseThread } from "../../server/threads";
import { readDemoArray, toDemoJournalEntry, toDemoThread } from "../../utils/demo-storage";

type ProfileTab = "overview" | "achievements" | "activity";

type ProfileLink = { title: string; url: string };

type ProfileUser = {
  id: string;
  name: string;
  username: string;
  email: string;
  bio: string;
  avatarUrl: string;
  location: string;
  occupation: string;
  pronouns: string;
  gender: string;
  links: ProfileLink[];
  currentStreak: number;
};

type ProfileRoom = {
  id: string;
  name: string;
  category: string;
  mood: string;
  semanticTags: string[];
};

type ProfileData = {
  user: ProfileUser;
  rooms: ProfileRoom[];
  items: Record<string, unknown>[];
  threads: MuseThread[];
  journals: MuseJournalEntry[];
};

type ProfileActivity = {
  id: string;
  title: string;
  detail: string;
  timestamp: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asRecord(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asRows(value: unknown, label: string): Record<string, unknown>[] {
  if (!Array.isArray(value) || !value.every(isRecord)) {
    throw new Error(`The ${label} list is invalid.`);
  }
  return value;
}

async function requestJson(path: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(path, { credentials: "same-origin", signal });
  if (!response.ok) {
    throw new Error(await response.text() || `Request failed (${response.status}).`);
  }
  return response.json();
}

function readProfileLinks(value: unknown): ProfileLink[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((link): ProfileLink[] => {
    if (!isRecord(link) || typeof link.title !== "string" ||
      typeof link.url !== "string") return [];
    try {
      const url = new URL(link.url);
      if (url.protocol !== "http:" && url.protocol !== "https:") return [];
    } catch {
      return [];
    }
    return [{ title: link.title, url: link.url }];
  });
}

function readProfileRoom(value: Record<string, unknown>): ProfileRoom | null {
  if (typeof value.id !== "string") return null;
  const tags = Array.isArray(value.semanticTags)
    ? value.semanticTags.filter((tag): tag is string => typeof tag === "string")
    : [];
  return {
    id: value.id,
    name: asString(value.name, asString(value.title)),
    category: asString(value.category),
    mood: asString(value.mood),
    semanticTags: tags,
  };
}

function mergeRows(primary: Record<string, unknown>[], extra: Record<string, unknown>[]) {
  const rows = new Map<string, Record<string, unknown>>();
  for (const row of [...primary, ...extra]) {
    if (typeof row.id === "string") rows.set(row.id, row);
  }
  return [...rows.values()];
}

function toProfileData(
  profileValue: unknown,
  settingsValue: unknown,
  roomValues: unknown,
  itemValues: unknown,
  threadValues: unknown,
  journalValues: unknown,
  isDemo: boolean,
): ProfileData {
  const profile = asRecord(profileValue);
  const settings = asRecord(settingsValue);
  const preferences = asRecord(settings.preferences);
  const savedSettingsRaw = isDemo
    ? globalThis.localStorage.getItem("muse-fresh-settings")
    : null;
  const savedSettings = savedSettingsRaw
    ? JSON.parse(savedSettingsRaw) as unknown
    : {};
  if (savedSettingsRaw && !isRecord(savedSettings)) {
    throw new Error("Saved profile settings have an invalid format.");
  }
  const savedProfile = asRecord(asRecord(savedSettings).profileDraft);
  const preferenceProfile = asRecord(preferences.profile);
  const field = (key: string, fallback = "") =>
    asString(savedProfile[key], asString(preferenceProfile[key], fallback));

  const remoteRooms = asRows(roomValues, "room")
    .map(readProfileRoom)
    .filter((room): room is ProfileRoom => room !== null);
  const localRooms = isDemo
    ? readDemoArray("muse_rooms_v2")
      .map(readProfileRoom)
      .filter((room): room is ProfileRoom => room !== null)
    : [];
  const galleryInitialized = globalThis.localStorage.getItem(
    "muse_rooms_gallery_initialized_v1",
  ) === "true";
  const rooms = (isDemo && galleryInitialized
    ? localRooms
    : [...new Map([...remoteRooms, ...localRooms].map((room) => [room.id, room])).values()]);

  const apiItems = asRows(itemValues, "artifact");
  const localItems = isDemo ? readDemoArray("muse_items_v2") : [];
  const items = mergeRows(localItems, apiItems);
  const apiThreads = asRows(threadValues, "thread")
    .map(toDemoThread)
    .filter((thread): thread is MuseThread => thread !== null);
  const localThreads = isDemo
    ? readDemoArray("muse_threads_v2")
      .map(toDemoThread)
      .filter((thread): thread is MuseThread => thread !== null)
    : [];
  const threadsById = new Map<string, MuseThread>();
  for (const thread of [...apiThreads, ...localThreads]) {
    threadsById.set(thread.id, thread);
  }
  const apiJournals = asRows(journalValues, "journal")
    .map((entry) => toDemoJournalEntry(entry, ""))
    .filter((entry): entry is MuseJournalEntry => entry !== null);
  const localJournals = isDemo
    ? readDemoArray("muse_journal_v2")
      .map((entry) => toDemoJournalEntry(entry, "demo-user"))
      .filter((entry): entry is MuseJournalEntry => entry !== null)
    : [];
  const journalsById = new Map<string, MuseJournalEntry>();
  for (const entry of [...apiJournals, ...localJournals]) {
    journalsById.set(entry.id, entry);
  }

  return {
    user: {
      id: asString(profile.id),
      name: asString(savedProfile.name, asString(settings.name, asString(profile.name, "Muse"))),
      username: asString(savedProfile.username, asString(profile.username)),
      email: asString(savedProfile.email, asString(profile.email)),
      bio: asString(savedProfile.bio, asString(settings.bio, asString(profile.bio))),
      avatarUrl: asString(
        savedProfile.avatarUrl,
        asString(settings.avatarUrl, asString(profile.avatarUrl, asString(profile.avatar_url))),
      ),
      location: field("location"),
      occupation: field("occupation"),
      pronouns: field("pronouns"),
      gender: field("gender"),
      links: readProfileLinks(savedProfile.links ?? preferenceProfile.links),
      currentStreak: typeof profile.current_streak === "number"
        ? profile.current_streak
        : typeof profile.currentStreak === "number" ? profile.currentStreak : 0,
    },
    rooms,
    items,
    threads: [...threadsById.values()],
    journals: [...journalsById.values()],
  };
}

function timestamp(value: unknown): number {
  if (value instanceof Date) return value.getTime();
  if (typeof value !== "string" && typeof value !== "number") return 0;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

function journalTitle(entry: MuseJournalEntry): string {
  const firstLine = entry.rawThought.split("\n")[0].trim();
  const title = firstLine.startsWith("#") ? firstLine.replace(/^#+\s*/, "") : firstLine;
  return title.length > 40 ? `${title.slice(0, 40)}...` : title || "Untitled entry";
}

function buildRecentActivity(data: ProfileData): ProfileActivity[] {
  const fromItems = data.items.flatMap((item): ProfileActivity[] => {
    if (typeof item.id !== "string" || typeof item.title !== "string") return [];
    return [{
      id: `item-${item.id}`,
      title: `Added artifact: ${item.title}`,
      detail: item.isPublic === true ? "Public artifact" : "Private artifact",
      timestamp: timestamp(item.createdAt ?? item.created_at),
    }];
  });
  const fromThreads = data.threads.map((thread) => ({
    id: `thread-${thread.id}`,
    title: `Updated thread: ${thread.title}`,
    detail: thread.isPublic ? "Public thread" : "Private thread",
    timestamp: timestamp(thread.updatedAt),
  }));
  const fromJournals = data.journals.map((entry) => ({
    id: `journal-${entry.id}`,
    title: `Journaled: ${journalTitle(entry)}`,
    detail: `${entry.rawThought.trim().split(/\s+/).filter(Boolean).length} words`,
    timestamp: timestamp(entry.updatedAt ?? entry.createdAt),
  }));
  return [...fromItems, ...fromThreads, ...fromJournals]
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, 12);
}

function journalStreak(entries: MuseJournalEntry[]): number {
  const dayTimes = new Set(
    entries.map((entry) => {
      const time = timestamp(entry.createdAt);
      if (!time) return "";
      const date = new Date(time);
      return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
    }).filter(Boolean),
  );
  const today = new Date();
  const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (!dayTimes.has(`${cursor.getFullYear()}-${cursor.getMonth()}-${cursor.getDate()}`)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  let count = 0;
  while (dayTimes.has(`${cursor.getFullYear()}-${cursor.getMonth()}-${cursor.getDate()}`)) {
    count += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}

export default function ProfilePage() {
  const [data, setData] = useState<ProfileData | null>(null);
  const [activeTab, setActiveTab] = useState<ProfileTab>("overview");
  const [isLoading, setIsLoading] = useState(true);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const sessionResponse = await fetch("/api/auth/session", {
          credentials: "same-origin",
          signal: controller.signal,
        });
        if (sessionResponse.status === 401) {
          globalThis.location.replace("/auth?mode=login");
          return;
        }
        if (!sessionResponse.ok) {
          throw new Error(await sessionResponse.text() || "Unable to load your session.");
        }
        const session: unknown = await sessionResponse.json();
        const isDemo = isRecord(session) && session.isDemo === true;
        const [profile, settings, rooms, items, threads, journals] = await Promise.all([
          requestJson("/api/profile", controller.signal),
          requestJson("/api/user/settings", controller.signal),
          requestJson("/api/rooms", controller.signal),
          requestJson("/api/items", controller.signal),
          requestJson("/api/threads", controller.signal),
          requestJson("/api/journal", controller.signal),
        ]);
        if (!controller.signal.aborted) {
          setData(toProfileData(profile, settings, rooms, items, threads, journals, isDemo));
        }
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : String(loadError));
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    })();
    return () => controller.abort();
  }, []);

  const recentActivity = useMemo(
    () => data ? buildRecentActivity(data) : [],
    [data],
  );
  const themes = useMemo(() => {
    if (!data) return [];
    return [...new Set([
      ...data.rooms.flatMap((room) => [room.category, room.mood, ...room.semanticTags]),
      ...data.threads.flatMap((thread) => [thread.theme ?? "", thread.mood]),
      ...data.journals.flatMap((entry) => entry.tags),
    ].map((theme) => theme.trim()).filter(Boolean))].slice(0, 8);
  }, [data]);

  const handleLogout = async () => {
    setError("");
    setIsLoggingOut(true);
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
      if (!response.ok) {
        throw new Error(await response.text() || "Unable to log out.");
      }
      globalThis.location.assign("/auth?mode=login");
    } catch (logoutError) {
      setError(logoutError instanceof Error ? logoutError.message : String(logoutError));
      setIsLoggingOut(false);
    }
  };

  if (isLoading) {
    return (
      <main className="flex min-h-[70vh] items-center justify-center text-[var(--muse-muted)]">
        <Icons.LoaderCircle size={18} className="mr-2 animate-spin" />
        Loading profile...
      </main>
    );
  }

  if (!data) {
    return (
      <main className="mx-auto min-h-[70vh] max-w-3xl px-6 py-12 text-[var(--muse-text)]">
        <a href="/dashboard" className="text-xs uppercase tracking-widest text-[var(--muse-muted)]">← Muse</a>
        <p role="alert" className="mt-8 rounded-2xl border border-red-500/30 bg-red-500/10 p-5 text-sm text-red-200">
          {error || "Your profile could not be loaded."}
        </p>
        <a href="/profile" className="mt-4 inline-block text-sm underline">Try again</a>
      </main>
    );
  }

  const publicItems = data.items.filter((item) => item.isPublic === true).length;
  const streak = journalStreak(data.journals);
  const stats = [
    { label: "Rooms", value: data.rooms.length },
    { label: "Artifacts", value: data.items.length },
    { label: "Threads", value: data.threads.length },
    { label: "Journal Entries", value: data.journals.length },
  ];
  const achievements = [
    { id: "first-room", title: "First Room", description: "Created at least one room", unlocked: data.rooms.length >= 1 },
    { id: "pattern-builder", title: "Pattern Builder", description: "Built three thematic threads", unlocked: data.threads.length >= 3 },
    { id: "reflective-flow", title: "Reflective Flow", description: "Maintained a 3+ day journal streak", unlocked: streak >= 3 },
    { id: "public-curator", title: "Public Curator", description: "Shared five public artifacts", unlocked: publicItems >= 5 },
  ];
  const tabs: { id: ProfileTab; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "achievements", label: "Achievements" },
    { id: "activity", label: "Activity" },
  ];

  return (
    <main className="mx-auto min-h-screen max-w-6xl bg-[var(--muse-bg)] px-6 py-8 pb-24 text-[var(--muse-text)] md:px-10">
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-3xl font-bold tracking-tight">Profile</h1>
        <div className="flex gap-2">
          <a
            href="/settings"
            aria-label="Edit settings"
            className="rounded-xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-2 transition hover:bg-[var(--muse-surface-soft)]"
          >
            <Icons.Settings size={18} className="text-[var(--muse-muted)]" />
          </a>
          <button
            type="button"
            onClick={() => void handleLogout()}
            disabled={isLoggingOut}
            aria-label="Log out"
            className="rounded-xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-2 transition hover:border-rose-500/30 hover:bg-rose-500/10 disabled:opacity-60"
          >
            {isLoggingOut
              ? <Icons.LoaderCircle size={18} className="animate-spin text-rose-400" />
              : <Icons.LogOut size={18} className="text-rose-400" />}
          </button>
        </div>
      </div>

      {error && <p role="alert" className="mb-5 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">{error}</p>}

      <section className="mb-6 rounded-3xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-6">
        <div className="flex items-center gap-5">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[var(--muse-border)] bg-[var(--muse-surface-soft)] text-2xl text-[var(--muse-text)]">
            {data.user.avatarUrl
              ? <img src={data.user.avatarUrl} alt={data.user.name} className="h-full w-full object-cover" />
              : data.user.name.charAt(0)}
          </div>
          <div className="min-w-0">
            <h2 className="text-2xl font-bold tracking-tight">{data.user.name}</h2>
            {data.user.username && <p className="text-sm text-[var(--muse-muted)]">@{data.user.username}</p>}
            <p className="mt-2 max-w-2xl font-serif text-sm italic text-[var(--muse-muted)]">{data.user.bio || "No bio yet."}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {[data.user.location, data.user.occupation, data.user.pronouns, data.user.gender]
                .filter(Boolean)
                .map((value) => (
                  <span key={value} className="rounded-full bg-[var(--muse-surface-soft)] px-2 py-1 text-[10px] text-[var(--muse-muted)]">{value}</span>
                ))}
            </div>
          </div>
        </div>
        {data.user.links.length > 0 && (
          <div className="mt-5 flex flex-wrap gap-2 border-t border-[var(--muse-border)] pt-4">
            {data.user.links.slice(0, 6).map((link) => (
              <a key={`${link.title}-${link.url}`} href={link.url} target="_blank" rel="noreferrer" className="rounded-full border border-[var(--muse-border)] bg-[var(--muse-surface-soft)] px-2 py-1 text-[10px] text-[var(--muse-muted)] transition hover:text-[var(--muse-text)]">
                {link.title}
              </a>
            ))}
          </div>
        )}
      </section>

      <div className="mb-6 flex gap-2 overflow-x-auto border-b border-[var(--muse-border)]">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-pressed={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`whitespace-nowrap px-4 py-2 text-sm font-medium transition ${activeTab === tab.id ? "border-b-2 border-[var(--muse-text)] text-[var(--muse-text)]" : "text-[var(--muse-muted)] hover:text-[var(--muse-text)]"}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "overview" && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
            {stats.map((stat) => (
              <div key={stat.label} className="rounded-2xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-4">
                <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--muse-muted)]">{stat.label}</p>
                <p className="mt-2 text-3xl font-bold">{stat.value}</p>
              </div>
            ))}
          </div>
          <div className="grid gap-6 md:grid-cols-2">
            <section className="rounded-2xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-6">
              <h3 className="mb-4 flex items-center gap-2 text-sm font-bold uppercase tracking-widest">
                <Icons.Aperture size={14} className="text-canvas-primary" /> Creative Signature
              </h3>
              {themes.length > 0
                ? <div className="flex flex-wrap gap-2">{themes.map((theme) => <span key={theme} className="rounded-full border border-[var(--muse-border)] bg-[var(--muse-surface-soft)] px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-widest text-[var(--muse-muted)]">{theme}</span>)}</div>
                : <p className="text-sm text-[var(--muse-muted)]">Themes will appear as you shape rooms, threads, and journal entries.</p>}
            </section>
            <section className="rounded-2xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-6">
              <h3 className="mb-4 flex items-center gap-2 text-sm font-bold uppercase tracking-widest">
                <Icons.Activity size={14} className="text-canvas-primary" /> Recent Activity
              </h3>
              {recentActivity.length > 0
                ? <div className="space-y-3">{recentActivity.slice(0, 5).map((activity) => <div key={activity.id} className="rounded-xl border border-[var(--muse-border)] bg-[var(--muse-bg)] p-3"><p className="text-sm font-medium">{activity.title}</p><p className="mt-1 text-[11px] text-[var(--muse-muted)]">{activity.detail}</p></div>)}</div>
                : <p className="text-sm text-[var(--muse-muted)]">Your recent creative activity will appear here.</p>}
            </section>
          </div>
        </div>
      )}

      {activeTab === "achievements" && (
        <div className="grid gap-4 md:grid-cols-2">
          {achievements.map((achievement) => (
            <section key={achievement.id} className={`rounded-2xl border p-5 ${achievement.unlocked ? "border-emerald-500/20 bg-emerald-500/10" : "border-[var(--muse-border)] bg-[var(--muse-surface)]"}`}>
              <h3 className="flex items-center gap-2 text-sm font-bold">
                <Icons.Trophy size={14} className={achievement.unlocked ? "text-emerald-400" : "text-[var(--muse-muted)]"} />
                {achievement.title}
              </h3>
              <p className="mt-2 text-[11px] text-[var(--muse-muted)]">{achievement.description}</p>
              <p className={`mt-3 text-[10px] font-bold uppercase tracking-widest ${achievement.unlocked ? "text-emerald-400" : "text-[var(--muse-muted)]"}`}>
                {achievement.unlocked ? "Unlocked" : "Locked"}
              </p>
            </section>
          ))}
        </div>
      )}

      {activeTab === "activity" && (
        <div className="space-y-3">
          {recentActivity.length > 0
            ? recentActivity.map((activity) => (
              <article key={activity.id} className="rounded-2xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-4">
                <p className="text-sm font-semibold">{activity.title}</p>
                <p className="mt-1 text-[11px] text-[var(--muse-muted)]">{activity.detail}</p>
              </article>
            ))
            : <p className="rounded-2xl border border-dashed border-[var(--muse-border)] p-8 text-sm text-[var(--muse-muted)]">Your activity will appear here as you use Muse.</p>}
        </div>
      )}
    </main>
  );
}
