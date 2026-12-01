import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Camera, Mic, Plus, Video } from "lucide-react";
import { fetchWithOfflineQueue } from "../utils/sync-queue";

interface StreakSnapshot {
  streak: {
    current_streak: number;
    longest_streak: number;
    total_journal_days: number;
    last_entry_date: string | null;
    streak_level: string;
    freeze_count: number;
    permissions: StreakPermissions;
  };
  feed: Array<{ type: string; created_at: string; content: string }>;
  sparks: Array<{ summary: string; destination: string; created_at: string }>;
  streak_preferences: string[];
}

interface StreakCirclePartner {
  partner_id: string;
  partner_name: string;
  partner_handle: string | null;
  partner_streak: number;
}

interface StreakRequest {
  id: string;
  requester_id: string;
  name: string;
  username: string;
  request_message: string | null;
}

interface CaptureRoom {
  id: string;
  name: string;
}

interface CaptureThread {
  id: string;
  title: string;
}

interface PartnerSpark {
  id: string;
  content: string;
  type: string;
  created_at: string;
  my_reaction: string | null;
}

type StreakSocialView = "momentum" | "circle" | "requests";
type CaptureMode = "text" | "voice" | "camera";
type AttachmentType = "file" | "photo" | "video" | "voice";

interface StreakAttachment {
  id: string;
  type: AttachmentType;
  name: string;
}

const SPARK_REACTIONS = ["❤️", "🤯", "🔥", "💡", "🫀"];

interface StreakPermissions {
  show_active: boolean;
  show_mood: boolean;
  show_room_titles: boolean;
  show_journal_previews: boolean;
}

const PERMISSION_OPTIONS: Array<{
  key: keyof StreakPermissions;
  label: string;
  description: string;
}> = [
  {
    key: "show_active",
    label: "Show active status",
    description: "Let partners see when you have contributed today.",
  },
  {
    key: "show_mood",
    label: "Show mood aura",
    description: "Share a signal representing your current mood.",
  },
  {
    key: "show_room_titles",
    label: "Show room titles",
    description: "Display the names of rooms you create.",
  },
  {
    key: "show_journal_previews",
    label: "Show journal previews",
    description: "Allow short snippets from your journal to be shared.",
  },
];

const STREAKABLE_OPTIONS = [
  { key: "artifact", label: "Artifacts" },
  { key: "room", label: "Rooms" },
  { key: "thread", label: "Threads" },
  { key: "synthesis", label: "Syntheses" },
  { key: "idea", label: "Ideas" },
  { key: "journal", label: "Journal" },
];

export const Route = createFileRoute("/streaks")({
  component: StreaksPage,
});

function getCaptureDestinationLabel(
  destination: string,
  rooms: CaptureRoom[],
  threads: CaptureThread[],
): string {
  if (destination === "network") return "Private item";
  if (destination === "journal") return "Private journal";
  if (destination === "new_room") return "New room";
  if (destination.startsWith("partner:")) return "Partner-only";
  if (destination.startsWith("thread:")) {
    const threadId = destination.slice("thread:".length);
    return threads.find((thread) => thread.id === threadId)?.title ?? "Thread";
  }
  const roomId = destination.startsWith("room:")
    ? destination.slice("room:".length)
    : destination;
  return rooms.find((room) => room.id === roomId)?.name ?? destination;
}

function StreaksPage() {
  const [snapshot, setSnapshot] = useState<StreakSnapshot | null>(null);
  const [contributionType, setContributionType] = useState("");
  const [content, setContent] = useState("");
  const [destination, setDestination] = useState("network");
  const [newRoomName, setNewRoomName] = useState("");
  const [captureRooms, setCaptureRooms] = useState<CaptureRoom[]>([]);
  const [captureThreads, setCaptureThreads] = useState<CaptureThread[]>([]);
  const [captureMode, setCaptureMode] = useState<CaptureMode>("text");
  const [attachments, setAttachments] = useState<StreakAttachment[]>([]);
  const [isRecordingPlaceholder, setIsRecordingPlaceholder] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isUsingFreeze, setIsUsingFreeze] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [socialView, setSocialView] = useState<StreakSocialView>("momentum");
  const [circlePartners, setCirclePartners] = useState<StreakCirclePartner[]>(
    [],
  );
  const [requests, setRequests] = useState<StreakRequest[]>([]);
  const [isLoadingSocial, setIsLoadingSocial] = useState(false);
  const [respondingRequestId, setRespondingRequestId] = useState<string | null>(
    null,
  );
  const [parallelPartner, setParallelPartner] = useState<
    StreakCirclePartner | null
  >(null);
  const [selectedPartner, setSelectedPartner] = useState<
    StreakCirclePartner | null
  >(null);
  const [partnerSparks, setPartnerSparks] = useState<PartnerSpark[]>([]);
  const [sparkIndex, setSparkIndex] = useState(0);
  const [isLoadingPartnerSparks, setIsLoadingPartnerSparks] = useState(false);
  const [isSendingSparkAction, setIsSendingSparkAction] = useState(false);
  const [sparkError, setSparkError] = useState("");
  const [comment, setComment] = useState("");
  const partnerViewerRef = useRef<HTMLElement | null>(null);
  const closePartnerViewerRef = useRef<HTMLButtonElement | null>(null);
  const momentumFormRef = useRef<HTMLFormElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isCaptureRoom = (value: unknown): value is CaptureRoom =>
    typeof value === "object" && value !== null &&
    "id" in value && typeof value.id === "string" &&
    "name" in value && typeof value.name === "string";
  const isCaptureThread = (value: unknown): value is CaptureThread =>
    typeof value === "object" && value !== null &&
    "id" in value && typeof value.id === "string" &&
    "title" in value && typeof value.title === "string";

  const loadSnapshot = async (signal?: AbortSignal) => {
    const response = await fetch("/api/user/streaks", {
      credentials: "same-origin",
      signal,
    });
    if (response.status === 401) {
      globalThis.location.replace("/");
      throw new Error("Your session has expired.");
    }
    if (!response.ok) {
      throw new Error(await response.text() || "Unable to load streak data.");
    }
    const result = await response.json() as StreakSnapshot;
    setSnapshot(result);
    setContributionType((current) =>
      result.streak_preferences.includes(current)
        ? current
        : result.streak_preferences[0] ?? ""
    );
  };

  useEffect(() => {
    const controller = new AbortController();
    void loadSnapshot(controller.signal)
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load streak data.",
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const loadCaptureDestinations = async () => {
      try {
        const [roomsResponse, threadsResponse] = await Promise.all([
          fetch("/api/rooms", {
            credentials: "same-origin",
            signal: controller.signal,
          }),
          fetch("/api/threads", {
            credentials: "same-origin",
            signal: controller.signal,
          }),
        ]);
        if (
          roomsResponse.status === 401 || threadsResponse.status === 401
        ) {
          globalThis.location.replace("/");
          throw new Error("Your session has expired.");
        }
        if (!roomsResponse.ok || !threadsResponse.ok) {
          throw new Error("Unable to load room and thread destinations.");
        }

        const [roomsData, threadsData]: [unknown, unknown] = await Promise.all([
          roomsResponse.json(),
          threadsResponse.json(),
        ]);
        if (!Array.isArray(roomsData) || !Array.isArray(threadsData)) {
          throw new Error("Room and thread destination responses were invalid.");
        }
        const rooms = roomsData.filter(isCaptureRoom);
        const threads = threadsData.filter(isCaptureThread);
        if (
          rooms.length !== roomsData.length ||
          threads.length !== threadsData.length
        ) {
          throw new Error("Room and thread destination responses were invalid.");
        }
        setCaptureRooms(rooms);
        setCaptureThreads(threads);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load room and thread destinations.",
          );
        }
      }
    };

    void loadCaptureDestinations();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (socialView === "momentum") return;
    const controller = new AbortController();
    const action = socialView === "circle" ? "entanglements" : "requests";

    const loadSocialView = async () => {
      setIsLoadingSocial(true);
      setError("");
      try {
        const response = await fetch(
          `/api/user/social?action=${action}`,
          { credentials: "same-origin", signal: controller.signal },
        );
        if (!response.ok) {
          throw new Error(
            await response.text() || "Unable to load streak social data.",
          );
        }
        if (socialView === "circle") {
          const result = await response.json() as {
            entanglements?: StreakCirclePartner[];
          };
          if (!Array.isArray(result.entanglements)) {
            throw new Error("The streak circle response was invalid.");
          }
          setCirclePartners(result.entanglements);
        } else {
          const result = await response.json() as {
            requests?: StreakRequest[];
          };
          if (!Array.isArray(result.requests)) {
            throw new Error("The streak requests response was invalid.");
          }
          setRequests(result.requests);
        }
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load streak social data.",
          );
        }
      } finally {
        if (!controller.signal.aborted) setIsLoadingSocial(false);
      }
    };

    void loadSocialView();
    return () => controller.abort();
  }, [socialView]);

  useEffect(() => {
    if (!selectedPartner) return;
    closePartnerViewerRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedPartner(null);
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = Array.from(
        partnerViewerRef.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled])',
        ) ?? [],
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    globalThis.addEventListener("keydown", handleKeyDown);
    return () => globalThis.removeEventListener("keydown", handleKeyDown);
  }, [selectedPartner]);

  useEffect(() => {
    if (parallelPartner) {
      momentumFormRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, [parallelPartner]);

  const captureMomentum = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      !snapshot || !contributionType ||
      (captureMode === "text" && !content.trim())
    ) return;

    setIsCapturing(true);
    setError("");
    setNotice("");
    try {
      const captureContent = captureMode === "text"
        ? content.trim()
        : `[Captured ${captureMode} artifact]`;
      const attachmentCount = attachments.length +
        (isRecordingPlaceholder ? 1 : 0);
      const contentWithAttachments = attachmentCount > 0
        ? `${captureContent} + ${attachmentCount} attachment${
          attachmentCount === 1 ? "" : "s"
        }`
        : captureContent;
      const response = await fetchWithOfflineQueue("/api/user/streaks", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "capture_momentum",
          type: contributionType,
          content: contentWithAttachments,
          destination,
          ...(destination === "new_room" && {
            roomName: newRoomName.trim(),
          }),
          enabledStreakTypes: snapshot.streak_preferences,
          skipAI: true,
        }),
      }, "streak");
      if (!response.ok) {
        throw new Error(await response.text() || "Unable to capture momentum.");
      }
      const result = await response.json() as {
        skipped?: boolean;
        summary?: string;
      };
      if (result.skipped) {
        throw new Error("This contribution type is not enabled for your streak.");
      }
      await loadSnapshot();
      setContent("");
      setAttachments([]);
      setNewRoomName("");
      setCaptureMode("text");
      setIsRecordingPlaceholder(false);
      if (destination.startsWith("partner:")) {
        setDestination("network");
        setParallelPartner(null);
      }
      setNotice(result.summary || "Momentum captured.");
    } catch (captureError) {
      setError(
        captureError instanceof Error
          ? captureError.message
          : "Unable to capture momentum.",
      );
    } finally {
      setIsCapturing(false);
    }
  };

  const addAttachment = (type: AttachmentType, name: string) => {
    setAttachments((current) => [
      { id: crypto.randomUUID(), type, name },
      ...current,
    ]);
  };

  const handleSelectFiles = (files: FileList | null) => {
    if (!files) return;
    const added = Array.from(files, (file) => ({
      id: crypto.randomUUID(),
      type: "file" as const,
      name: file.name,
    }));
    setAttachments((current) => [...added, ...current]);
  };

  const toggleVoicePlaceholder = () => {
    if (isRecordingPlaceholder) {
      setIsRecordingPlaceholder(false);
      addAttachment("voice", "Recorded voice note (placeholder)");
    } else {
      setIsRecordingPlaceholder(true);
    }
  };

  const updatePermissions = async (key: keyof StreakPermissions) => {
    if (!snapshot) return;
    const permissions = {
      ...snapshot.streak.permissions,
      [key]: !snapshot.streak.permissions[key],
    };
    setIsSavingSettings(true);
    setError("");
    setNotice("");
    try {
      const response = await fetchWithOfflineQueue("/api/user/streaks", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_permissions", permissions }),
      }, "streak");
      if (!response.ok) {
        throw new Error(await response.text() || "Unable to update permissions.");
      }
      const result = await response.json() as { permissions: StreakPermissions };
      setSnapshot((current) => current
        ? {
          ...current,
          streak: { ...current.streak, permissions: result.permissions },
        }
        : current);
      setNotice("Privacy permissions saved.");
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to update permissions.",
      );
    } finally {
      setIsSavingSettings(false);
    }
  };

  const toggleStreakType = async (type: string) => {
    if (!snapshot) return;
    const enabledStreakTypes = snapshot.streak_preferences.includes(type)
      ? snapshot.streak_preferences.filter((current) => current !== type)
      : [...snapshot.streak_preferences, type];
    setIsSavingSettings(true);
    setError("");
    setNotice("");
    try {
      const response = await fetchWithOfflineQueue("/api/user/streaks", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set_streak_preferences",
          enabledStreakTypes,
        }),
      }, "streak");
      if (!response.ok) {
        throw new Error(await response.text() || "Unable to save streak actions.");
      }
      const result = await response.json() as {
        enabledStreakTypes: string[];
      };
      setSnapshot((current) => current
        ? { ...current, streak_preferences: result.enabledStreakTypes }
        : current);
      setContributionType((current) =>
        result.enabledStreakTypes.includes(current)
          ? current
          : result.enabledStreakTypes[0] ?? ""
      );
      setNotice("Streak actions saved.");
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save streak actions.",
      );
    } finally {
      setIsSavingSettings(false);
    }
  };

  const useFreeze = async () => {
    if (!snapshot || snapshot.streak.freeze_count <= 0) return;
    setIsUsingFreeze(true);
    setError("");
    setNotice("");
    try {
      const response = await fetchWithOfflineQueue("/api/user/streaks", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "use_freeze" }),
      }, "streak");
      if (!response.ok) {
        throw new Error(await response.text() || "Unable to use a streak freeze.");
      }
      const result = await response.json() as { freezeCount: number };
      setSnapshot((current) => current
        ? {
          ...current,
          streak: { ...current.streak, freeze_count: result.freezeCount },
        }
        : current);
      setNotice("Streak freeze applied.");
    } catch (freezeError) {
      setError(
        freezeError instanceof Error
          ? freezeError.message
          : "Unable to use a streak freeze.",
      );
    } finally {
      setIsUsingFreeze(false);
    }
  };

  const respondToRequest = async (requestId: string, accept: boolean) => {
    setRespondingRequestId(requestId);
    setError("");
    try {
      const response = await fetch("/api/user/social", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "respond_request",
          requestId,
          accept,
        }),
      });
      if (!response.ok) {
        throw new Error(
          await response.text() || "Unable to respond to the streak request.",
        );
      }
      setRequests((current) =>
        current.filter((request) => request.id !== requestId)
      );
      setNotice(accept ? "Streak request accepted." : "Streak request ignored.");
    } catch (responseError) {
      setError(
        responseError instanceof Error
          ? responseError.message
          : "Unable to respond to the streak request.",
      );
    } finally {
      setRespondingRequestId(null);
    }
  };

  const openPartner = async (partner: StreakCirclePartner) => {
    setSelectedPartner(partner);
    setPartnerSparks([]);
    setSparkIndex(0);
    setComment("");
    setSparkError("");
    setIsLoadingPartnerSparks(true);
    try {
      const response = await fetch(
        `/api/user/social?action=partner_sparks&partnerId=${
          encodeURIComponent(partner.partner_id)
        }`,
        { credentials: "same-origin" },
      );
      if (!response.ok) {
        throw new Error(
          await response.text() || "Unable to load partner sparks.",
        );
      }
      const result = await response.json() as { sparks?: PartnerSpark[] };
      if (!Array.isArray(result.sparks)) {
        throw new Error("The partner sparks response was invalid.");
      }
      setPartnerSparks(result.sparks);
    } catch (loadError) {
      setSparkError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to load partner sparks.",
      );
    } finally {
      setIsLoadingPartnerSparks(false);
    }
  };

  const startParallelSpark = () => {
    if (!selectedPartner) return;
    setParallelPartner(selectedPartner);
    setDestination(`partner:${selectedPartner.partner_id}`);
    setSocialView("momentum");
    setContent("");
    setNotice(
      `Write a parallel spark to share only with ${selectedPartner.partner_name}.`,
    );
    setSelectedPartner(null);
  };

  const reactToSpark = async (emoji: string) => {
    const spark = partnerSparks[sparkIndex];
    if (!spark || isSendingSparkAction) return;
    setIsSendingSparkAction(true);
    setSparkError("");
    try {
      const response = await fetch("/api/user/social", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "react", itemId: spark.id, emoji }),
      });
      if (!response.ok) {
        throw new Error(await response.text() || "Unable to react to this spark.");
      }
      const myReaction = spark.my_reaction === emoji ? null : emoji;
      setPartnerSparks((current) =>
        current.map((item, index) =>
          index === sparkIndex ? { ...item, my_reaction: myReaction } : item
        )
      );
    } catch (actionError) {
      setSparkError(
        actionError instanceof Error
          ? actionError.message
          : "Unable to react to this spark.",
      );
    } finally {
      setIsSendingSparkAction(false);
    }
  };

  const commentOnSpark = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const spark = partnerSparks[sparkIndex];
    if (!spark || !comment.trim() || isSendingSparkAction) return;
    setIsSendingSparkAction(true);
    setSparkError("");
    try {
      const response = await fetch("/api/user/social", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "comment",
          itemId: spark.id,
          content: comment.trim(),
        }),
      });
      if (!response.ok) {
        throw new Error(await response.text() || "Unable to send your comment.");
      }
      setComment("");
      setNotice("Comment sent.");
    } catch (actionError) {
      setSparkError(
        actionError instanceof Error
          ? actionError.message
          : "Unable to send your comment.",
      );
    } finally {
      setIsSendingSparkAction(false);
    }
  };

  return (
    <main className="min-h-screen bg-[var(--muse-bg)] px-5 py-8 text-[var(--muse-text)] md:px-10 md:py-12">
      <div className="mx-auto max-w-5xl">
        <header className="flex items-center justify-between border-b border-[var(--muse-border)] pb-6">
          <a href="/dashboard" className="text-xl font-bold tracking-tight">
            MUSE
          </a>
          <nav aria-label="Main navigation">
            <a
              href="/dashboard"
              className="text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)] hover:text-[var(--muse-text)]"
            >
              Dashboard
            </a>
          </nav>
        </header>

        <section className="py-10">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-canvas-primary">
            Momentum
          </p>
          <h1 className="text-4xl font-semibold tracking-tight md:text-6xl">
            Keep your signal alive.
          </h1>
          <p className="mt-4 max-w-2xl font-serif text-lg italic text-[var(--muse-muted)]">
            Mark meaningful work, build a daily rhythm, and see what you have
            contributed.
          </p>
        </section>

        {error && (
          <p
            role="alert"
            className="mb-6 rounded-2xl border border-red-400/30 bg-red-950/30 px-4 py-3 text-sm text-red-200"
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="mb-6 rounded-2xl border border-emerald-400/30 bg-emerald-950/20 px-4 py-3 text-sm text-emerald-200"
          >
            {notice}
          </p>
        )}

        {isLoading ? (
          <p className="rounded-3xl border border-[var(--muse-border)] p-8 text-[var(--muse-muted)]">
            Loading streak…
          </p>
        ) : snapshot ? (
          <>
            <nav
              aria-label="Streak views"
              className="mb-8 flex flex-wrap gap-2 border-b border-[var(--muse-border)] pb-4"
            >
              {([
                ["momentum", "Momentum"],
                ["circle", "Streak circle"],
                ["requests", "Requests"],
              ] as const).map(([view, label]) => (
                <button
                  key={view}
                  type="button"
                  aria-pressed={socialView === view}
                  onClick={() => setSocialView(view)}
                  className={`rounded-full px-4 py-2 text-xs font-bold uppercase tracking-widest ${
                    socialView === view
                      ? "bg-[var(--muse-text)] text-[var(--muse-bg)]"
                      : "text-[var(--muse-muted)] hover:text-[var(--muse-text)]"
                  }`}
                >
                  {label}
                  {view === "requests" && requests.length > 0
                    ? ` (${requests.length})`
                    : ""}
                </button>
              ))}
            </nav>

            <section
              hidden={socialView !== "momentum"}
              style={{ display: socialView === "momentum" ? undefined : "none" }}
              aria-label="Streak summary"
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              <StreakStat label="Current streak" value={snapshot.streak.current_streak} />
              <StreakStat label="Longest streak" value={snapshot.streak.longest_streak} />
              <StreakStat label="Journal days" value={snapshot.streak.total_journal_days} />
              <StreakStat label="Freeze days" value={snapshot.streak.freeze_count} />
            </section>

            <section
              hidden={socialView !== "momentum"}
              style={{ display: socialView === "momentum" ? undefined : "none" }}
              className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
            >
              <form
                ref={momentumFormRef}
                onSubmit={captureMomentum}
                className="h-fit rounded-3xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-6"
              >
                <h2 className="text-xl font-semibold">Capture momentum</h2>
                <p className="mt-2 text-sm text-[var(--muse-muted)]">
                  Choose a streakable action and describe what you completed.
                </p>
                <p className="mt-2 text-xs text-[var(--muse-muted)]">
                  File, voice, and camera options are placeholders: files are
                  not uploaded and media is not recorded.
                </p>

                <label
                  htmlFor="contribution-type"
                  className="mt-6 block text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]"
                >
                  Contribution
                </label>
                <select
                  id="contribution-type"
                  value={contributionType}
                  onChange={(event) => setContributionType(event.currentTarget.value)}
                  disabled={snapshot.streak_preferences.length === 0 || isCapturing}
                  className="mt-2 w-full rounded-xl border border-[var(--muse-border)] bg-[var(--muse-bg)] px-4 py-3 text-sm outline-none focus:border-canvas-primary disabled:opacity-60"
                >
                  {snapshot.streak_preferences.length === 0 ? (
                    <option value="">No streakable actions enabled</option>
                  ) : (
                    snapshot.streak_preferences.map((type) => (
                      <option key={type} value={type}>
                        {type[0]?.toUpperCase()}{type.slice(1)}
                      </option>
                    ))
                  )}
                </select>

                <div
                  role="group"
                  aria-label="Capture mode"
                  className="mt-5 flex flex-wrap gap-2"
                >
                  {([
                    ["text", "Text"],
                    ["voice", "Voice"],
                    ["camera", "Camera"],
                  ] as const).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={captureMode === mode}
                      disabled={isCapturing}
                      onClick={() => setCaptureMode(mode)}
                      className={`rounded-full border px-4 py-2 text-xs font-bold ${
                        captureMode === mode
                          ? "border-[var(--muse-text)] bg-[var(--muse-text)] text-[var(--muse-bg)]"
                          : "border-[var(--muse-border)] text-[var(--muse-muted)]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {captureMode === "text" ? (
                  <>
                    <label
                      htmlFor="momentum-content"
                      className="mt-5 block text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]"
                    >
                      What did you do?
                    </label>
                    <textarea
                      id="momentum-content"
                      required
                      maxLength={4000}
                      rows={4}
                      value={content}
                      onChange={(event) => setContent(event.currentTarget.value)}
                      disabled={isCapturing}
                      placeholder={parallelPartner
                        ? `Write a response for ${parallelPartner.partner_name}.`
                        : "Describe the work or insight you want to remember."}
                      className="mt-2 w-full resize-y rounded-xl border border-[var(--muse-border)] bg-[var(--muse-bg)] px-4 py-3 text-sm outline-none focus:border-canvas-primary disabled:opacity-60"
                    />
                  </>
                  ) : captureMode === "voice" ? (
                    <div className="mt-5 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[var(--muse-border)] p-6 text-center">
                      <Mic aria-hidden="true" size={24} />
                      <p className="text-sm font-semibold">
                        Voice capture placeholder
                      </p>
                      <p className="text-xs text-[var(--muse-muted)]">
                        This does not access your microphone or create a
                        recording.
                      </p>
                      <button
                        type="button"
                        aria-pressed={isRecordingPlaceholder}
                        disabled={isCapturing}
                        onClick={toggleVoicePlaceholder}
                        className="rounded-full border border-[var(--muse-border)] px-4 py-2 text-xs font-bold"
                      >
                        {isRecordingPlaceholder
                          ? "Stop placeholder"
                          : "Add voice-note placeholder"}
                      </button>
                    </div>
                  ) : (
                    <div className="mt-5 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[var(--muse-border)] p-6 text-center">
                      <Camera aria-hidden="true" size={24} />
                      <p className="text-sm font-semibold">
                        Camera viewfinder placeholder
                      </p>
                      <p className="text-xs text-[var(--muse-muted)]">
                        This does not access your camera or save a photo/video.
                      </p>
                      <button
                        type="button"
                        disabled={isCapturing}
                        onClick={() =>
                          addAttachment("photo", "Captured photo (placeholder)")}
                        className="rounded-full border border-[var(--muse-border)] px-4 py-2 text-xs font-bold"
                      >
                        Add photo placeholder
                      </button>
                    </div>
                  )}

                <div className="mt-5">
                  <span className="block text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]">
                    Attachments
                  </span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={isCapturing}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 rounded-xl border border-[var(--muse-border)] px-3 py-2 text-xs"
                    >
                      <Plus aria-hidden="true" size={14} /> Attach file
                    </button>
                    <button
                      type="button"
                      disabled={isCapturing}
                      onClick={() =>
                        addAttachment("photo", "Captured photo (placeholder)")}
                      className="inline-flex items-center gap-2 rounded-xl border border-[var(--muse-border)] px-3 py-2 text-xs"
                    >
                      <Camera aria-hidden="true" size={14} /> Photo
                    </button>
                    <button
                      type="button"
                      disabled={isCapturing}
                      onClick={() =>
                        addAttachment("video", "Captured video (placeholder)")}
                      className="inline-flex items-center gap-2 rounded-xl border border-[var(--muse-border)] px-3 py-2 text-xs"
                    >
                      <Video aria-hidden="true" size={14} /> Video
                    </button>
                    <button
                      type="button"
                      aria-pressed={isRecordingPlaceholder}
                      disabled={isCapturing}
                      onClick={toggleVoicePlaceholder}
                      className="inline-flex items-center gap-2 rounded-xl border border-[var(--muse-border)] px-3 py-2 text-xs"
                    >
                      <Mic aria-hidden="true" size={14} />{" "}
                      {isRecordingPlaceholder ? "Stop voice" : "Voice"}
                    </button>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={(event) => {
                      handleSelectFiles(event.currentTarget.files);
                      event.currentTarget.value = "";
                    }}
                  />
                  {attachments.length > 0 && (
                    <ul
                      aria-label="Selected attachment placeholders"
                      className="mt-3 flex flex-wrap gap-2"
                    >
                      {attachments.map((attachment) => (
                        <li
                          key={attachment.id}
                          className="rounded-full border border-[var(--muse-border)] px-3 py-2 text-xs text-[var(--muse-muted)]"
                        >
                          {attachment.type}: {attachment.name}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <label
                  htmlFor="momentum-destination"
                  className="mt-5 block text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]"
                >
                  Save to
                </label>
                <select
                  id="momentum-destination"
                  value={destination}
                  onChange={(event) => {
                    const nextDestination = event.currentTarget.value;
                    setDestination(nextDestination);
                    setError("");
                    setNotice("");
                    if (!nextDestination.startsWith("partner:")) {
                      setParallelPartner(null);
                    }
                    if (nextDestination !== "new_room") setNewRoomName("");
                  }}
                  disabled={isCapturing}
                  className="mt-2 w-full rounded-xl border border-[var(--muse-border)] bg-[var(--muse-bg)] px-4 py-3 text-sm outline-none focus:border-canvas-primary disabled:opacity-60"
                >
                  <option value="network">Private item</option>
                  <option value="journal">Private journal spark</option>
                  <option value="new_room">Create a new room</option>
                  {captureRooms.length > 0 && (
                    <optgroup label="Add to room">
                      {captureRooms.map((room) => (
                        <option key={room.id} value={`room:${room.id}`}>
                          {room.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {captureThreads.length > 0 && (
                    <optgroup label="Add to thread">
                      {captureThreads.map((thread) => (
                        <option key={thread.id} value={`thread:${thread.id}`}>
                          {thread.title}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {parallelPartner && (
                    <option value={`partner:${parallelPartner.partner_id}`}>
                      Share only with {parallelPartner.partner_name}
                    </option>
                  )}
                </select>
                {destination === "new_room" && (
                  <label
                    htmlFor="new-room-name"
                    className="mt-4 block text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]"
                  >
                    New room name
                    <input
                      id="new-room-name"
                      required
                      maxLength={255}
                      value={newRoomName}
                      onChange={(event) =>
                        setNewRoomName(event.currentTarget.value)}
                      disabled={isCapturing}
                      className="mt-2 w-full rounded-xl border border-[var(--muse-border)] bg-[var(--muse-bg)] px-4 py-3 text-sm font-normal normal-case tracking-normal text-[var(--muse-text)] outline-none focus:border-canvas-primary disabled:opacity-60"
                    />
                  </label>
                )}
                {destination === "network" && (
                  <p className="mt-2 text-xs text-[var(--muse-muted)]">
                    Private items are saved to your account and are not shared
                    publicly.
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isCapturing ||
                    (captureMode === "text" && !content.trim()) ||
                    (destination === "new_room" && !newRoomName.trim()) ||
                    snapshot.streak_preferences.length === 0}
                  className="mt-6 w-full rounded-full bg-[var(--muse-text)] px-5 py-3 text-xs font-bold uppercase tracking-widest text-[var(--muse-bg)] disabled:opacity-50"
                >
                  {isCapturing ? "Saving…" : "Capture momentum"}
                </button>
                <button
                  type="button"
                  onClick={() => void useFreeze()}
                  disabled={isUsingFreeze || snapshot.streak.freeze_count <= 0}
                  className="mt-3 w-full rounded-full border border-[var(--muse-border)] px-5 py-3 text-xs font-bold uppercase tracking-widest text-[var(--muse-text)] disabled:opacity-50"
                >
                  {isUsingFreeze
                    ? "Applying freeze…"
                    : `Use a freeze (${snapshot.streak.freeze_count} left)`}
                </button>
              </form>

              <div className="space-y-8">
                <section aria-labelledby="streak-feed-heading">
                  <h2 id="streak-feed-heading" className="text-xl font-semibold">
                    Today’s activity
                  </h2>
                  {snapshot.feed.length === 0 ? (
                    <p className="mt-4 rounded-2xl border border-dashed border-[var(--muse-border)] p-6 text-sm text-[var(--muse-muted)]">
                      No activity yet today. Capture a contribution to start
                      your momentum.
                    </p>
                  ) : (
                    <ul className="mt-4 space-y-3">
                      {snapshot.feed.map((item, index) => (
                        <li
                          key={`${item.created_at}-${index}`}
                          className="rounded-2xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-4"
                        >
                          <p className="text-[10px] font-bold uppercase tracking-widest text-canvas-primary">
                            {item.type === "network" ? "Private item" : item.type}
                          </p>
                          <p className="mt-2 text-sm">{item.content}</p>
                          <time className="mt-2 block text-xs text-[var(--muse-muted)]">
                            {new Date(item.created_at).toLocaleString()}
                          </time>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section aria-labelledby="streak-sparks-heading">
                  <h2 id="streak-sparks-heading" className="text-xl font-semibold">
                    Recent sparks
                  </h2>
                  {snapshot.sparks.length === 0 ? (
                    <p className="mt-4 rounded-2xl border border-dashed border-[var(--muse-border)] p-6 text-sm text-[var(--muse-muted)]">
                      Your captured summaries will appear here.
                    </p>
                  ) : (
                    <ul className="mt-4 space-y-3">
                      {snapshot.sparks.map((spark, index) => (
                        <li
                          key={`${spark.created_at}-${index}`}
                          className="rounded-2xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-4"
                        >
                          <p className="text-sm">{spark.summary}</p>
                          <p className="mt-2 text-xs text-[var(--muse-muted)]">
                            {getCaptureDestinationLabel(
                              spark.destination,
                              captureRooms,
                              captureThreads,
                            )}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </section>

            <section
              hidden={socialView !== "momentum"}
              style={{ display: socialView === "momentum" ? undefined : "none" }}
              aria-labelledby="streak-settings-heading"
              className="mt-10 rounded-3xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-6"
            >
              <h2 id="streak-settings-heading" className="text-xl font-semibold">
                Manage your momentum
              </h2>
              <p className="mt-2 text-sm text-[var(--muse-muted)]">
                Choose what counts toward your streak and what partners can see.
              </p>

              <div className="mt-8 grid gap-8 lg:grid-cols-2">
                <section aria-labelledby="streak-actions-heading">
                  <h3
                    id="streak-actions-heading"
                    className="text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]"
                  >
                    Streakable actions
                  </h3>
                  <ul className="mt-3 divide-y divide-[var(--muse-border)]">
                    {STREAKABLE_OPTIONS.map((option) => {
                      const enabled = snapshot.streak_preferences.includes(
                        option.key,
                      );
                      return (
                        <li
                          key={option.key}
                          className="flex items-center justify-between gap-4 py-3"
                        >
                          <span className="text-sm">{option.label}</span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={enabled}
                            aria-label={`${option.label} count toward my streak`}
                            disabled={isSavingSettings}
                            onClick={() => void toggleStreakType(option.key)}
                            className={`h-7 w-12 rounded-full p-1 transition-colors disabled:opacity-60 ${
                              enabled ? "bg-emerald-500" : "bg-gray-700"
                            }`}
                          >
                            <span
                              className={`block h-5 w-5 rounded-full bg-white transition-transform ${
                                enabled ? "translate-x-5" : "translate-x-0"
                              }`}
                            />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>

                <section aria-labelledby="streak-permissions-heading">
                  <h3
                    id="streak-permissions-heading"
                    className="text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]"
                  >
                    Privacy permissions
                  </h3>
                  <ul className="mt-3 divide-y divide-[var(--muse-border)]">
                    {PERMISSION_OPTIONS.map((option) => {
                      const enabled = snapshot.streak.permissions[option.key];
                      return (
                        <li
                          key={option.key}
                          className="flex items-center justify-between gap-4 py-3"
                        >
                          <div>
                            <p className="text-sm font-medium">{option.label}</p>
                            <p className="mt-1 text-xs text-[var(--muse-muted)]">
                              {option.description}
                            </p>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={enabled}
                            aria-label={option.label}
                            disabled={isSavingSettings}
                            onClick={() => void updatePermissions(option.key)}
                            className={`h-7 w-12 shrink-0 rounded-full p-1 transition-colors disabled:opacity-60 ${
                              enabled ? "bg-emerald-500" : "bg-gray-700"
                            }`}
                          >
                            <span
                              className={`block h-5 w-5 rounded-full bg-white transition-transform ${
                                enabled ? "translate-x-5" : "translate-x-0"
                              }`}
                            />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              </div>
            </section>

            {socialView === "circle" ? (
              <section
                aria-label="Streak circle"
                className="rounded-3xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]">
                      Streak circle
                    </p>
                    <h2 className="mt-2 text-2xl font-semibold">
                      Your people, your rhythm
                    </h2>
                    <p className="mt-2 max-w-2xl text-sm text-[var(--muse-muted)]">
                      Accepted streak partners and their current momentum.
                    </p>
                  </div>
                  <p className="rounded-full border border-[var(--muse-border)] px-3 py-1 text-xs text-[var(--muse-muted)]">
                    {isLoadingSocial
                      ? "Loading…"
                      : `${circlePartners.length} active`}
                  </p>
                </div>
                {isLoadingSocial ? (
                  <p className="mt-6 rounded-2xl border border-dashed border-[var(--muse-border)] p-6 text-sm text-[var(--muse-muted)]">
                    Loading your streak circle…
                  </p>
                ) : circlePartners.length === 0 ? (
                  <p className="mt-6 rounded-2xl border border-dashed border-[var(--muse-border)] p-6 text-sm text-[var(--muse-muted)]">
                    Your circle is empty. Accepted streak requests will appear
                    here.
                  </p>
                ) : (
                  <ul className="mt-6 grid gap-3 md:grid-cols-2">
                    {circlePartners.map((partner) => (
                      <li
                        key={partner.partner_id}
                        className="rounded-2xl border border-[var(--muse-border)]"
                      >
                        <button
                          type="button"
                          aria-label={`Open ${partner.partner_name}'s public sparks`}
                          onClick={() => void openPartner(partner)}
                          className="flex w-full items-center gap-4 rounded-2xl p-4 text-left hover:bg-[var(--muse-bg)]"
                        >
                          <span
                            aria-hidden="true"
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--muse-bg)] text-sm font-bold"
                          >
                            {partner.partner_name.charAt(0)}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">
                              {partner.partner_name}
                            </span>
                            {partner.partner_handle && (
                              <span className="block text-xs text-[var(--muse-muted)]">
                                @{partner.partner_handle}
                              </span>
                            )}
                          </span>
                          <span className="shrink-0 text-xs text-[var(--muse-muted)]">
                            {partner.partner_streak} day streak
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ) : socialView === "requests" ? (
              <section
                aria-label="Streak requests"
                className="rounded-3xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]">
                      Requests
                    </p>
                    <h2 className="mt-2 text-2xl font-semibold">
                      People who want to streak with you
                    </h2>
                  </div>
                  <p className="text-xs text-[var(--muse-muted)]">
                    {isLoadingSocial ? "Loading…" : `${requests.length} pending`}
                  </p>
                </div>
                {isLoadingSocial ? (
                  <p className="mt-6 rounded-2xl border border-dashed border-[var(--muse-border)] p-6 text-sm text-[var(--muse-muted)]">
                    Loading requests…
                  </p>
                ) : requests.length === 0 ? (
                  <p className="mt-6 rounded-2xl border border-dashed border-[var(--muse-border)] p-6 text-sm text-[var(--muse-muted)]">
                    No one is asking to streak with you yet. New requests will
                    appear here.
                  </p>
                ) : (
                  <ul className="mt-6 space-y-3">
                    {requests.map((request) => (
                      <li
                        key={request.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--muse-border)] p-4"
                      >
                        <div>
                          <p className="font-medium">{request.name}</p>
                          <p className="text-xs text-[var(--muse-muted)]">
                            @{request.username}
                          </p>
                          {request.request_message && (
                            <p className="mt-2 max-w-xl text-sm text-[var(--muse-muted)]">
                              {request.request_message}
                            </p>
                          )}
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={respondingRequestId !== null}
                            onClick={() =>
                              void respondToRequest(request.id, true)}
                            className="rounded-full bg-[var(--muse-text)] px-4 py-2 text-xs font-bold uppercase tracking-widest text-[var(--muse-bg)] disabled:opacity-50"
                          >
                            {respondingRequestId === request.id
                              ? "Saving…"
                              : "Accept"}
                          </button>
                          <button
                            type="button"
                            disabled={respondingRequestId !== null}
                            onClick={() =>
                              void respondToRequest(request.id, false)}
                            className="rounded-full border border-[var(--muse-border)] px-4 py-2 text-xs font-bold uppercase tracking-widest disabled:opacity-50"
                          >
                            Ignore
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ) : null}

            {selectedPartner && (
              <section
                ref={partnerViewerRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="partner-spark-heading"
                className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[var(--muse-bg)] p-5 md:p-8"
              >
                <header className="flex items-center justify-between gap-4 border-b border-[var(--muse-border)] pb-4">
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]">
                      {selectedPartner.partner_streak} day streak
                    </p>
                    <h2
                      id="partner-spark-heading"
                      className="mt-1 truncate text-xl font-semibold"
                    >
                      {selectedPartner.partner_name}&apos;s public sparks
                    </h2>
                  </div>
                  <button
                    ref={closePartnerViewerRef}
                    type="button"
                    onClick={() => setSelectedPartner(null)}
                    className="shrink-0 rounded-full border border-[var(--muse-border)] px-4 py-2 text-xs font-bold uppercase tracking-widest"
                  >
                    Back to circle
                  </button>
                </header>

                {sparkError && (
                  <p
                    role="alert"
                    className="mt-4 rounded-xl border border-red-400/30 bg-red-950/30 px-4 py-3 text-sm text-red-200"
                  >
                    {sparkError}
                  </p>
                )}
                {isLoadingPartnerSparks ? (
                  <p className="flex flex-1 items-center justify-center text-sm text-[var(--muse-muted)]">
                    Loading public sparks…
                  </p>
                ) : partnerSparks.length === 0 ? (
                  <p className="flex flex-1 items-center justify-center text-sm text-[var(--muse-muted)]">
                    No public sparks yet.
                  </p>
                ) : (
                  <>
                    <div
                      aria-label={`Spark ${sparkIndex + 1} of ${partnerSparks.length}`}
                      className="mt-6 flex gap-1.5"
                    >
                      {partnerSparks.map((spark, index) => (
                        <span
                          key={spark.id}
                          className={`h-1 flex-1 rounded-full ${
                            index === sparkIndex
                              ? "bg-[var(--muse-text)]"
                              : "bg-[var(--muse-border)]"
                          }`}
                        />
                      ))}
                    </div>
                    <article className="flex flex-1 flex-col justify-center py-10">
                      <p className="text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]">
                        {partnerSparks[sparkIndex]?.type === "network"
                          ? "Public spark"
                          : "Artifact"}
                        {" · "}
                        {partnerSparks[sparkIndex]
                          ? new Date(
                            partnerSparks[sparkIndex].created_at,
                          ).toLocaleString()
                          : ""}
                      </p>
                      <p className="mt-5 text-2xl font-semibold leading-snug md:text-4xl">
                        {partnerSparks[sparkIndex]?.content}
                      </p>
                    </article>
                    <div className="flex justify-between border-t border-[var(--muse-border)] py-4">
                      <button
                        type="button"
                        disabled={sparkIndex === 0}
                        onClick={() => setSparkIndex((index) => index - 1)}
                        className="rounded-full border border-[var(--muse-border)] px-4 py-2 text-xs font-bold uppercase tracking-widest disabled:opacity-40"
                      >
                        Previous spark
                      </button>
                      <button
                        type="button"
                        disabled={sparkIndex >= partnerSparks.length - 1}
                        onClick={() => setSparkIndex((index) => index + 1)}
                        className="rounded-full border border-[var(--muse-border)] px-4 py-2 text-xs font-bold uppercase tracking-widest disabled:opacity-40"
                      >
                        Next spark
                      </button>
                    </div>
                    <div className="border-t border-[var(--muse-border)] pt-5">
                      <div className="flex flex-wrap justify-center gap-2">
                        {SPARK_REACTIONS.map((emoji) => {
                          const active =
                            partnerSparks[sparkIndex]?.my_reaction === emoji;
                          return (
                            <button
                              key={emoji}
                              type="button"
                              aria-label={`React with ${emoji}`}
                              aria-pressed={active}
                              disabled={isSendingSparkAction}
                              onClick={() => void reactToSpark(emoji)}
                              className={`h-11 w-11 rounded-full text-xl disabled:opacity-50 ${
                                active
                                  ? "bg-[var(--muse-text)]/20"
                                  : "bg-[var(--muse-surface)] hover:bg-[var(--muse-border)]"
                              }`}
                            >
                              {emoji}
                            </button>
                          );
                        })}
                      </div>
                      <form onSubmit={commentOnSpark} className="mt-4 flex gap-2">
                        <label className="sr-only" htmlFor="spark-comment">
                          Reply with a thought
                        </label>
                        <input
                          id="spark-comment"
                          value={comment}
                          onChange={(event) =>
                            setComment(event.currentTarget.value)}
                          maxLength={2000}
                          placeholder="Reply with a thought…"
                          disabled={isSendingSparkAction}
                          className="min-w-0 flex-1 rounded-xl border border-[var(--muse-border)] bg-[var(--muse-surface)] px-4 py-3 text-sm outline-none focus:border-canvas-primary disabled:opacity-60"
                        />
                        <button
                          type="submit"
                          disabled={!comment.trim() || isSendingSparkAction}
                          className="rounded-xl bg-[var(--muse-text)] px-4 py-3 text-xs font-bold uppercase tracking-widest text-[var(--muse-bg)] disabled:opacity-50"
                        >
                          {isSendingSparkAction ? "Sending…" : "Send"}
                        </button>
                      </form>
                      <p className="mt-5 text-center text-xs text-[var(--muse-muted)]">
                        A parallel spark is shared only with this accepted
                        partner.
                      </p>
                      <button
                        type="button"
                        onClick={startParallelSpark}
                        className="mt-3 w-full rounded-xl bg-[var(--muse-text)] px-4 py-3 text-xs font-bold uppercase tracking-widest text-[var(--muse-bg)]"
                      >
                        Write a parallel spark
                      </button>
                    </div>
                  </>
                )}
              </section>
            )}
          </>
        ) : (
          <p className="rounded-3xl border border-[var(--muse-border)] p-8 text-[var(--muse-muted)]">
            Streak data is unavailable.
          </p>
        )}
      </div>
    </main>
  );
}

function StreakStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-3xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-5">
      <p className="text-xs uppercase tracking-widest text-[var(--muse-muted)]">
        {label}
      </p>
      <p className="mt-3 text-4xl font-semibold">{value}</p>
    </div>
  );
}
