import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, BrainCircuit, FileText, Globe, Link2, LoaderCircle, Lock, MessageSquare, Pencil, Share2, Sparkles, Trash2 } from "lucide-react";
import type { MuseArtifact } from "../server/artifacts";
import type { MuseItem, MuseItemAnnotation } from "../server/items";
import type { MuseRoom } from "../server/rooms";
import type { MuseThread } from "../server/threads";
import { readDemoArray, toDemoItem } from "../utils/demo-storage";
import { fetchWithOfflineQueue } from "../utils/sync-queue";

interface RoomWorkspace {
  room: MuseRoom;
  artifacts: MuseArtifact[];
  items: MuseItem[];
  threads: MuseThread[];
  isDemo: boolean;
}

interface Blueprint {
  theme: string;
  summary: string;
  questions: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function loadRoomWorkspace(roomId: string): Promise<RoomWorkspace> {
  const encodedId = encodeURIComponent(roomId);
  const sessionResponse = await fetch("/api/auth/session", {
    credentials: "same-origin",
  });
  if (sessionResponse.status === 401) {
    globalThis.location.replace("/");
    throw new Error("Your session has expired.");
  }
  if (!sessionResponse.ok) {
    throw new Error(await sessionResponse.text() || "Unable to verify your session.");
  }
  const session = await sessionResponse.json() as { isDemo?: boolean };
  if (session.isDemo) {
    const localWorkspace = readLocalDemoWorkspace(roomId);
    if (localWorkspace) return localWorkspace;
  }

  const [roomResponse, artifactsResponse, itemsResponse, threadsResponse] = await Promise.all([
    fetch(`/api/rooms/${encodedId}`, { credentials: "same-origin" }),
    fetch(`/api/artifacts?roomId=${encodedId}`, { credentials: "same-origin" }),
    fetch("/api/items", { credentials: "same-origin" }),
    fetch(`/api/threads?roomId=${encodedId}`, { credentials: "same-origin" }),
  ]);

  if ([roomResponse, artifactsResponse, itemsResponse, threadsResponse].some((response) =>
    response.status === 401
  )) {
    globalThis.location.replace("/");
    throw new Error("Your session has expired.");
  }

  for (const [response, label] of [
    [roomResponse, "room"],
    [artifactsResponse, "artifacts"],
    [itemsResponse, "room items"],
    [threadsResponse, "threads"],
  ] as const) {
    if (!response.ok) {
      throw new Error(
        await response.text() || `Unable to load ${label}.`,
      );
    }
  }

  const [room, artifacts, itemRecords, threads] = await Promise.all([
    roomResponse.json() as Promise<MuseRoom>,
    artifactsResponse.json() as Promise<MuseArtifact[]>,
    itemsResponse.json() as Promise<unknown>,
    threadsResponse.json() as Promise<MuseThread[]>,
  ]);
  if (!Array.isArray(itemRecords)) {
    throw new Error("The room item service returned an invalid response.");
  }
  const items = itemRecords.flatMap((record) => {
    const item = toDemoItem(record);
    return item?.roomId === roomId ? [item] : [];
  });
  return { room, artifacts, items, threads, isDemo: session.isDemo === true };
}

function readLocalArray(key: string): Record<string, unknown>[] {
  return readDemoArray(key);
}

function readLocalDemoWorkspace(roomId: string): RoomWorkspace | null {
  const roomRecord = readLocalArray("muse_rooms_v2").find((value) =>
    isRecord(value) && value.id === roomId
  );
  if (!isRecord(roomRecord) || typeof roomRecord.name !== "string") {
    return null;
  }

  const room: MuseRoom = {
    id: roomId,
    name: roomRecord.name,
    description: typeof roomRecord.description === "string"
      ? roomRecord.description
      : null,
    emoji: typeof roomRecord.emoji === "string" ? roomRecord.emoji : null,
    category: typeof roomRecord.category === "string"
      ? roomRecord.category
      : null,
    size: typeof roomRecord.size === "string" ? roomRecord.size : "medium",
    mood: typeof roomRecord.mood === "string" ? roomRecord.mood : null,
    themeColor: typeof roomRecord.themeColor === "string"
      ? roomRecord.themeColor
      : "indigo",
    customThemeHex: typeof roomRecord.customThemeHex === "string"
      ? roomRecord.customThemeHex
      : null,
    coverImage: typeof roomRecord.coverImage === "string"
      ? roomRecord.coverImage
      : null,
    isPublic: roomRecord.isPublic === true,
    tags: Array.isArray(roomRecord.tags)
      ? roomRecord.tags.filter((tag): tag is string => typeof tag === "string")
      : [],
    notificationsEnabled: roomRecord.notificationsEnabled !== false,
    updatedAt: typeof roomRecord.updatedAt === "string"
      ? roomRecord.updatedAt
      : null,
    semanticTags: Array.isArray(roomRecord.semanticTags)
      ? roomRecord.semanticTags.filter(
        (tag): tag is string => typeof tag === "string",
      )
      : [],
    resonanceMetrics: isRecord(roomRecord.resonanceMetrics)
      ? roomRecord.resonanceMetrics
      : { views: 0, wovenCount: 0 },
    customStyling: isRecord(roomRecord.customStyling)
      ? roomRecord.customStyling
      : null,
    isVault: roomRecord.isVault === true,
    count: 0,
  };

  const localItems = readLocalArray("muse_items_v2").filter((value) =>
    isRecord(value) && value.roomId === roomId
  );
  const items: MuseItem[] = localItems.flatMap((value) => {
    const item = toDemoItem(value);
    return item?.roomId === roomId ? [item] : [];
  });
  const artifacts: MuseArtifact[] = [];

  const localThreads = readLocalArray("muse_threads_v2").filter((value) =>
    isRecord(value) &&
    (value.roomId === roomId ||
      (Array.isArray(value.sourceRoomIds) &&
        value.sourceRoomIds.includes(roomId)))
  );
  const threads: MuseThread[] = localThreads.flatMap((value) => {
    if (!isRecord(value) || typeof value.id !== "string") return [];
    return [{
      id: value.id,
      roomId: typeof value.roomId === "string" ? value.roomId : roomId,
      title: typeof value.title === "string" ? value.title : "Untitled Thread",
      description: typeof value.description === "string" ? value.description : "",
      mood: typeof value.mood === "string" ? value.mood : "focus",
      format: typeof value.format === "string" ? value.format : null,
      depth: typeof value.depth === "string" ? value.depth : null,
      theme: typeof value.theme === "string" ? value.theme : null,
      thesis: typeof value.thesis === "string" ? value.thesis : null,
      coverImage: typeof value.coverImage === "string"
        ? value.coverImage
        : null,
      isPublic: value.isPublic === true,
      isFavorited: value.isFavorited === true,
      isPinned: value.isPinned === true,
      isArchived: value.isArchived === true,
      isVault: value.isVault === true,
      synthesisScore: typeof value.synthesisScore === "number"
        ? value.synthesisScore
        : 0,
      itemIds: Array.isArray(value.itemIds)
        ? value.itemIds.filter((id): id is string => typeof id === "string")
        : [],
      aiBlueprint: value.aiBlueprint ?? null,
      sourceRoomIds: Array.isArray(value.sourceRoomIds)
        ? value.sourceRoomIds.filter(
          (id): id is string => typeof id === "string",
        )
        : [],
      dialogueLayers: Array.isArray(value.dialogueLayers)
        ? value.dialogueLayers
        : [],
      resonanceMetrics: isRecord(value.resonanceMetrics)
        ? value.resonanceMetrics
        : { views: 0, connections: 0 },
      synthesis: value.synthesis ?? null,
      updatedAt: typeof value.updatedAt === "string" ||
          value.updatedAt instanceof Date
        ? value.updatedAt
        : null,
    }];
  });

  room.count = items.length;
  return { room, artifacts, items, threads, isDemo: true };
}

function readBlueprint(value: unknown): Blueprint | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  const blueprint = value as Record<string, unknown>;
  const questions = Array.isArray(blueprint.socratic_questions)
    ? blueprint.socratic_questions.filter(
      (question): question is string => typeof question === "string",
    )
    : [];
  return {
    theme: typeof blueprint.theme === "string" ? blueprint.theme : "Synthesis",
    summary: typeof blueprint.summary === "string" ? blueprint.summary : "",
    questions,
  };
}

function readAnnotation(value: unknown): MuseItemAnnotation | null {
  if (!isRecord(value) || typeof value.id !== "string" ||
    typeof value.annotation !== "string") return null;
  return {
    id: value.id,
    annotation: value.annotation,
    createdAt: typeof value.createdAt === "string" ||
        value.createdAt instanceof Date
      ? value.createdAt
      : null,
    authorId: typeof value.authorId === "string" ? value.authorId : "unknown",
    authorName: typeof value.authorName === "string"
      ? value.authorName
      : "Unknown",
    authorAvatar: typeof value.authorAvatar === "string"
      ? value.authorAvatar
      : undefined,
  };
}

export const Route = createFileRoute("/rooms/$id")({
  component: DashboardRoomPage,
});

function DashboardRoomPage() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const isEditPage = pathname.endsWith("/edit");
  const { id } = Route.useParams();
  const [workspace, setWorkspace] = useState<RoomWorkspace | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isIngesting, setIsIngesting] = useState(false);
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [question, setQuestion] = useState<{ threadId: string; text: string } | null>(null);
  const [thought, setThought] = useState("");
  const [isSavingThought, setIsSavingThought] = useState(false);
  const [capturedHash, setCapturedHash] = useState("");
  const [isUpdatingVisibility, setIsUpdatingVisibility] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [annotationItemId, setAnnotationItemId] = useState<string | null>(null);
  const [annotationDraft, setAnnotationDraft] = useState("");
  const [isSubmittingAnnotation, setIsSubmittingAnnotation] = useState(false);

  const refresh = async () => {
    const loaded = await loadRoomWorkspace(id);
    setWorkspace(loaded);
  };

  useEffect(() => {
    if (isEditPage) return;
    let active = true;
    setIsLoading(true);
    setWorkspace(null);
    setError("");
    void loadRoomWorkspace(id)
      .then((loaded) => {
        if (active) setWorkspace(loaded);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(
            loadError instanceof Error ? loadError.message : "Unable to load room.",
          );
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, isEditPage]);

  if (isEditPage) return <Outlet />;

  const ingestUrl = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setIsIngesting(true);
    try {
      if (workspace?.isDemo) {
        const parsed = new URL(url);
        const createdAt = new Date().toISOString();
        const item = {
          id: `demo-item-${globalThis.crypto?.randomUUID?.() ?? Date.now()}`,
          roomId: id,
          title: parsed.hostname,
          sourceUrl: url,
          note: "",
          isPublic: false,
          createdAt,
          dataProvenance: {
            platform: parsed.hostname.includes("youtube") ? "YouTube" : "Web",
            extractedAt: createdAt,
            integrityHash: "local-demo",
          },
        };
        const items = readLocalArray("muse_items_v2");
        globalThis.localStorage.setItem(
          "muse_items_v2",
          JSON.stringify([item, ...items]),
        );
        setUrl("");
        await refresh();
        setNotice("Signal added to this room.");
        return;
      }

      const response = await fetch("/api/artifacts/ingest-url", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, roomId: id }),
      });
      if (!response.ok) throw new Error(await response.text());
      setUrl("");
      await refresh();
      setNotice("Signal added to this room.");
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "Unable to ingest URL.",
      );
    } finally {
      setIsIngesting(false);
    }
  };

  const uploadDocument = async (file: File) => {
    setError("");
    setNotice("");
    setIsIngesting(true);
    try {
      const form = new FormData();
      form.append("roomId", id);
      form.append("file", file);
      const response = await fetch("/api/artifacts/upload-document", {
        method: "POST",
        credentials: "same-origin",
        body: form,
      });
      if (!response.ok) throw new Error(await response.text());
      await refresh();
      setNotice("Document added to this room.");
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "Unable to upload document.",
      );
    } finally {
      setIsIngesting(false);
    }
  };

  const synthesize = async () => {
    setError("");
    setNotice("");
    setIsSynthesizing(true);
    try {
      if (workspace?.isDemo) {
        const signalCount = workspace.artifacts.length + workspace.items.length;
        if (signalCount === 0) {
          throw new Error("No artifacts found to synthesize.");
        }
        const threadId = `demo-thread-${globalThis.crypto?.randomUUID?.() ?? Date.now()}`;
        const updatedAt = new Date().toISOString();
        const thread = {
          id: threadId,
          roomId: id,
          title: `Synthesis: ${workspace.room.name}`,
          description: `A synthesis of ${signalCount} artifacts in ${workspace.room.name}.`,
          mood: workspace.room.mood ?? "focus",
          format: "Essay",
          depth: "50",
          theme: workspace.room.name,
          thesis: "",
          coverImage: null,
          isPublic: false,
          isFavorited: false,
          isPinned: false,
          isArchived: false,
          isVault: workspace.room.isVault,
          synthesisScore: 60,
          itemIds: workspace.items.map((item) => item.id),
          sourceRoomIds: [id],
          dialogueLayers: [],
          resonanceMetrics: { views: 0, connections: 0 },
          synthesis: {
            summary: `Collected signals from ${workspace.room.name}.`,
            updatedAt,
          },
          updatedAt,
        };
        const threads = readLocalArray("muse_threads_v2");
        globalThis.localStorage.setItem(
          "muse_threads_v2",
          JSON.stringify([thread, ...threads]),
        );
        await refresh();
        setNotice("Synthesis complete.");
        return;
      }

      const response = await fetch("/api/threads/synthesize", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomId: id }),
      });
      if (!response.ok) throw new Error(await response.text());
      const result = await response.json() as { message?: string };
      await refresh();
      setNotice(result.message || "Synthesis complete.");
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "Synthesis failed.",
      );
    } finally {
      setIsSynthesizing(false);
    }
  };

  const captureThought = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!question || !thought.trim()) return;
    setError("");
    setIsSavingThought(true);
    try {
      if (workspace?.isDemo) {
        const timestamp = Date.now();
        const entryId = `demo-journal-${globalThis.crypto?.randomUUID?.() ?? timestamp}`;
        const entry = {
          id: entryId,
          body: thought.trim(),
          mood: "reflective",
          tags: [],
          linkedItemIds: [],
          isFavorited: false,
          isPinned: false,
          isArchived: false,
          isPublic: false,
          createdAt: timestamp,
          updatedAt: timestamp,
          wordCount: thought.trim().split(/\s+/).filter(Boolean).length,
          synthesizedContext: { question: question.text },
        };
        const entries = readLocalArray("muse_journal_v2");
        globalThis.localStorage.setItem(
          "muse_journal_v2",
          JSON.stringify([entry, ...entries]),
        );
        setCapturedHash("saved locally");
        setThought("");
        return;
      }

      const response = await fetchWithOfflineQueue("/api/journal", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawThought: thought.trim(),
          threadId: question.threadId,
          synthesizedContext: { question: question.text },
        }),
      }, "journal");
      if (!response.ok) throw new Error(await response.text());
      const result = await response.json() as {
        entry?: { blockchainHash?: string };
      };
      setCapturedHash(result.entry?.blockchainHash ?? "");
      setThought("");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to capture reflection.",
      );
    } finally {
      setIsSavingThought(false);
    }
  };

  const toggleRoomVisibility = async () => {
    if (!workspace) return;
    setError("");
    setNotice("");
    setIsUpdatingVisibility(true);
    try {
      const isPublic = !workspace.room.isPublic;
      if (workspace.isDemo) {
        const rooms = readLocalArray("muse_rooms_v2");
        let found = false;
        const updatedRooms = rooms.map((room) => {
          if (room.id !== id) return room;
          found = true;
          return { ...room, isPublic, updatedAt: new Date().toISOString() };
        });
        if (!found) throw new Error("Room not found in your demo collection.");
        globalThis.localStorage.setItem("muse_rooms_v2", JSON.stringify(updatedRooms));
      } else {
        const response = await fetchWithOfflineQueue(
          `/api/rooms/${encodeURIComponent(id)}`,
          {
          method: "PUT",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isPublic }),
          },
          "room",
        );
        if (!response.ok) {
          throw new Error(await response.text() || "Unable to update room visibility.");
        }
      }
      await refresh();
      setNotice(`Room is now ${isPublic ? "public" : "private"}.`);
    } catch (visibilityError) {
      setError(
        visibilityError instanceof Error
          ? visibilityError.message
          : "Unable to update room visibility.",
      );
    } finally {
      setIsUpdatingVisibility(false);
    }
  };

  const copyRoomLink = async () => {
    try {
      await navigator.clipboard.writeText(globalThis.location.href);
      setShareCopied(true);
      globalThis.setTimeout(() => setShareCopied(false), 2000);
    } catch (copyError) {
      setError(
        copyError instanceof Error ? copyError.message : "Unable to copy the room link.",
      );
    }
  };

  const updateWorkspaceItem = (
    itemId: string,
    update: (item: MuseItem) => MuseItem,
  ) => {
    setWorkspace((current) => current
      ? {
        ...current,
        items: current.items.map((item) =>
          item.id === itemId ? update(item) : item
        ),
      }
      : current);
  };

  const toggleAnnotations = async (item: MuseItem) => {
    if (annotationItemId === item.id) {
      setAnnotationItemId(null);
      setAnnotationDraft("");
      return;
    }
    setAnnotationItemId(item.id);
    setAnnotationDraft("");
    if (item.annotations !== undefined) return;
    if (workspace?.isDemo) {
      updateWorkspaceItem(item.id, (current) => ({
        ...current,
        annotations: [],
      }));
      return;
    }

    try {
      const response = await fetch(
        `/api/items/${encodeURIComponent(item.id)}/annotate`,
        { credentials: "same-origin" },
      );
      if (!response.ok) {
        throw new Error(await response.text() || "Unable to load annotations.");
      }
      const result: unknown = await response.json();
      if (!isRecord(result) || !Array.isArray(result.annotations)) {
        throw new Error("The annotation service returned an invalid response.");
      }
      const annotations = result.annotations.flatMap((value) => {
        const annotation = readAnnotation(value);
        return annotation ? [annotation] : [];
      });
      updateWorkspaceItem(item.id, (current) => ({
        ...current,
        annotations,
      }));
    } catch (annotationError) {
      setError(
        annotationError instanceof Error
          ? annotationError.message
          : "Unable to load annotations.",
      );
    }
  };

  const submitAnnotation = async (
    event: FormEvent<HTMLFormElement>,
    item: MuseItem,
  ) => {
    event.preventDefault();
    const text = annotationDraft.trim();
    if (!text || !workspace) return;
    setIsSubmittingAnnotation(true);
    setError("");
    try {
      let annotation: MuseItemAnnotation | null = null;
      if (workspace.isDemo) {
        annotation = {
          id: `demo-annotation-${globalThis.crypto?.randomUUID?.() ?? Date.now()}`,
          annotation: text,
          createdAt: new Date().toISOString(),
          authorId: "__demo__",
          authorName: "Demo User",
        };
        const records = readLocalArray("muse_items_v2");
        let found = false;
        const nextRecords = records.map((record) => {
          if (record.id !== item.id) return record;
          found = true;
          const previous = Array.isArray(record.annotations)
            ? record.annotations
            : [];
          return { ...record, annotations: [...previous, annotation] };
        });
        if (!found) throw new Error("The item is no longer in this room.");
        globalThis.localStorage.setItem("muse_items_v2", JSON.stringify(nextRecords));
      } else {
        const response = await fetchWithOfflineQueue(
          `/api/items/${encodeURIComponent(item.id)}/annotate`,
          {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ annotation: text }),
          },
          "item",
        );
        if (!response.ok) {
          throw new Error(await response.text() || "Unable to post annotation.");
        }
        const result: unknown = await response.json();
        annotation = isRecord(result) ? readAnnotation(result.annotation) : null;
        if (!annotation) {
          throw new Error("The annotation service returned an invalid response.");
        }
      }
      if (!annotation) throw new Error("The annotation could not be saved.");
      updateWorkspaceItem(item.id, (current) => ({
        ...current,
        annotations: [...(current.annotations ?? []), annotation],
      }));
      setAnnotationDraft("");
    } catch (annotationError) {
      setError(
        annotationError instanceof Error
          ? annotationError.message
          : "Unable to post annotation.",
      );
    } finally {
      setIsSubmittingAnnotation(false);
    }
  };

  const deleteWorkspaceItem = async (item: MuseItem) => {
    if (!workspace) return;
    setError("");
    try {
      if (workspace.isDemo) {
        const records = readLocalArray("muse_items_v2");
        const nextRecords = records.filter((record) => record.id !== item.id);
        if (nextRecords.length === records.length) {
          throw new Error("The item is no longer in this room.");
        }
        globalThis.localStorage.setItem("muse_items_v2", JSON.stringify(nextRecords));
        const threads = readLocalArray("muse_threads_v2").map((record) => {
          if (!Array.isArray(record.itemIds)) return record;
          return {
            ...record,
            itemIds: record.itemIds.filter(
              (itemId): itemId is string =>
                typeof itemId === "string" && itemId !== item.id,
            ),
          };
        });
        globalThis.localStorage.setItem("muse_threads_v2", JSON.stringify(threads));
      } else {
        const response = await fetchWithOfflineQueue(
          `/api/items/${encodeURIComponent(item.id)}`,
          {
            method: "DELETE",
            credentials: "same-origin",
          },
          "item",
        );
        if (!response.ok) {
          throw new Error(await response.text() || "Unable to delete item.");
        }
      }
      setWorkspace((current) => current
        ? {
          ...current,
          items: current.items.filter((currentItem) => currentItem.id !== item.id),
        }
        : current);
      if (annotationItemId === item.id) setAnnotationItemId(null);
      setNotice("Artifact removed from this room.");
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : "Unable to delete item.",
      );
    }
  };

  const deleteWorkspaceArtifact = async (artifact: MuseArtifact) => {
    if (!workspace) return;
    setError("");
    try {
      const response = await fetch(
        `/api/artifacts/${encodeURIComponent(artifact.id)}`,
        { method: "DELETE", credentials: "same-origin" },
      );
      if (!response.ok) {
        throw new Error(await response.text() || "Unable to delete artifact.");
      }
      setWorkspace((current) => current
        ? {
          ...current,
          artifacts: current.artifacts.filter((item) => item.id !== artifact.id),
        }
        : current);
      setNotice("Artifact removed from this room.");
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Unable to delete artifact.",
      );
    }
  };

  return (
    <main className="min-h-screen bg-[var(--muse-bg)] px-5 py-8 text-[var(--muse-text)] md:px-10 md:py-12">
      <div className="mx-auto max-w-6xl">
        <a
          href="/rooms"
          className="mb-8 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)] hover:text-[var(--muse-text)]"
        >
          <ArrowLeft size={15} aria-hidden="true" />
          Back to rooms
        </a>
        {workspace && (
          <a
            href={`/rooms/${encodeURIComponent(id)}/edit`}
            className="mb-8 ml-5 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)] hover:text-[var(--muse-text)]"
          >
            <Pencil size={14} aria-hidden="true" />
            Edit room
          </a>
        )}

        {error && (
          <p role="alert" className="mb-6 rounded-2xl border border-red-400/30 bg-red-950/30 px-4 py-3 text-sm text-red-200">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="mb-6 rounded-2xl border border-emerald-400/30 bg-emerald-950/20 px-4 py-3 text-sm text-emerald-200">
            {notice}
          </p>
        )}

        {isLoading ? (
          <p className="rounded-3xl border border-[var(--muse-border)] p-8 text-[var(--muse-muted)]">
            Loading room…
          </p>
        ) : !workspace ? (
          <p className="rounded-3xl border border-[var(--muse-border)] p-8 text-[var(--muse-muted)]">
            Room not found.
          </p>
        ) : (
          <>
            <header className="relative mb-10 overflow-hidden rounded-[2rem] border border-[var(--muse-border)] bg-[var(--muse-surface)]">
              {workspace.room.coverImage && (
                <img
                  src={workspace.room.coverImage}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[var(--muse-bg)] via-[var(--muse-bg)]/75 to-[var(--muse-bg)]/20" />
              <div className="relative z-10 flex min-h-[340px] flex-col justify-between gap-10 p-6 md:p-10">
                <div className="flex items-center justify-between gap-3">
                  <span className="rounded-full border border-[var(--muse-border)] bg-black/30 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.25em] text-canvas-primary backdrop-blur">
                    {workspace.room.category || "Room"}
                  </span>
                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => void toggleRoomVisibility()}
                      disabled={isUpdatingVisibility}
                      aria-label={`Make room ${workspace.room.isPublic ? "private" : "public"}`}
                      className="inline-flex items-center gap-2 rounded-full border border-[var(--muse-border)] bg-black/30 px-4 py-2 text-[10px] font-bold uppercase tracking-widest backdrop-blur disabled:opacity-50"
                    >
                      {workspace.room.isPublic
                        ? <Globe size={13} aria-hidden="true" />
                        : <Lock size={13} aria-hidden="true" />}
                      {workspace.room.isPublic ? "Public" : "Private"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyRoomLink()}
                      className="inline-flex items-center gap-2 rounded-full bg-[var(--muse-text)] px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-[var(--muse-bg)]"
                    >
                      <Share2 size={13} aria-hidden="true" />
                      {shareCopied ? "Copied" : "Share"}
                    </button>
                  </div>
                </div>
                <div>
                  <h1 className="text-4xl font-semibold tracking-tight md:text-6xl">
                    {workspace.room.emoji ? `${workspace.room.emoji} ` : ""}
                    {workspace.room.name}
                  </h1>
                  <p className="mt-4 max-w-3xl font-serif text-lg italic text-[var(--muse-muted)]">
                    {workspace.room.description || "A space for collecting and connecting signals."}
                  </p>
                  {workspace.room.tags.length > 0 && (
                    <ul className="mt-5 flex flex-wrap gap-2" aria-label="Room tags">
                      {workspace.room.tags.map((tag) => (
                        <li key={tag} className="rounded-lg border border-[var(--muse-border)] bg-black/20 px-3 py-1 text-xs uppercase tracking-wider text-[var(--muse-muted)]">
                          {tag}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </header>

            <div className="grid gap-10 lg:grid-cols-[minmax(16rem,1fr)_minmax(0,2fr)]">
              <section className="space-y-8">
                <div className="rounded-3xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-6">
                  <h2 className="mb-5 text-sm font-bold uppercase tracking-widest">
                    Add a signal
                  </h2>
                  <form onSubmit={ingestUrl} className="space-y-3">
                    <label htmlFor="room-signal-url" className="sr-only">
                      Signal URL
                    </label>
                    <input
                      id="room-signal-url"
                      type="url"
                      required
                      value={url}
                      onChange={(event) => setUrl(event.currentTarget.value)}
                      placeholder="Paste an article or video URL"
                      disabled={isIngesting}
                      className="w-full rounded-xl border border-[var(--muse-border)] bg-[var(--muse-bg)] px-4 py-3 text-sm outline-none focus:border-canvas-primary disabled:opacity-60"
                    />
                    <button
                      type="submit"
                      disabled={isIngesting || !url.trim()}
                      className="flex w-full items-center justify-center gap-2 rounded-full bg-[var(--muse-text)] px-4 py-3 text-xs font-bold uppercase tracking-widest text-[var(--muse-bg)] disabled:opacity-50"
                    >
                      {isIngesting ? <LoaderCircle size={15} className="animate-spin" /> : <Link2 size={15} />}
                      Ingest URL
                    </button>
                  </form>
                  <label className="mt-4 flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--muse-border)] px-4 py-5 text-sm text-[var(--muse-muted)] hover:text-[var(--muse-text)]">
                    {isIngesting ? <LoaderCircle size={16} className="animate-spin" /> : <FileText size={16} />}
                    Upload a document
                    <input
                      type="file"
                      className="sr-only"
                      accept="image/*,video/*,audio/*,.pdf,.docx,.xlsx,.csv,.txt"
                      disabled={isIngesting}
                      onChange={(event) => {
                        const file = event.currentTarget.files?.[0];
                        if (file) void uploadDocument(file);
                        event.currentTarget.value = "";
                      }}
                    />
                  </label>
                </div>

                {(workspace.artifacts.length > 0 ||
                  (workspace.isDemo && workspace.items.length > 0)) && (
                  <button
                    type="button"
                    onClick={() => void synthesize()}
                    disabled={isSynthesizing}
                    className="flex w-full items-center justify-center gap-3 rounded-2xl border border-[var(--muse-border)] bg-[var(--muse-surface)] px-5 py-4 text-xs font-bold uppercase tracking-widest hover:border-canvas-primary disabled:opacity-50"
                  >
                    {isSynthesizing ? <LoaderCircle size={17} className="animate-spin" /> : <BrainCircuit size={17} />}
                    {isSynthesizing ? "Synthesizing…" : "Synthesize artifacts"}
                  </button>
                )}
              </section>

              <div className="space-y-10">
                <section aria-labelledby="room-threads-heading">
                  <h2 id="room-threads-heading" className="mb-5 flex items-center gap-2 text-xl font-semibold">
                    <Sparkles size={19} aria-hidden="true" />
                    Synthesized threads
                  </h2>
                  {workspace.threads.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-[var(--muse-border)] p-8 text-center text-sm text-[var(--muse-muted)]">
                      Add artifacts and synthesize this room to discover connections.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {workspace.threads.map((thread) => {
                        const blueprint = readBlueprint(thread.aiBlueprint);
                        return (
                          <article key={thread.id} className="rounded-3xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-6">
                            <h3 className="text-lg font-semibold">
                              {blueprint?.theme || thread.title}
                            </h3>
                            {blueprint?.summary && (
                              <p className="mt-3 font-serif italic leading-relaxed text-[var(--muse-muted)]">
                                {blueprint.summary}
                              </p>
                            )}
                            {blueprint && blueprint.questions.length > 0 && (
                              <div className="mt-5 space-y-2">
                                <h4 className="text-[10px] font-bold uppercase tracking-widest text-[var(--muse-muted)]">
                                  Reflection prompts
                                </h4>
                                {blueprint.questions.map((prompt, index) => (
                                  <button
                                    key={`${thread.id}-${index}`}
                                    type="button"
                                    onClick={() => {
                                      setQuestion({ threadId: thread.id, text: prompt });
                                      setCapturedHash("");
                                      setThought("");
                                    }}
                                    className="block w-full rounded-xl border border-[var(--muse-border)] bg-[var(--muse-bg)] p-3 text-left text-sm hover:border-canvas-primary"
                                  >
                                    {prompt}
                                  </button>
                                ))}
                              </div>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>

                <section aria-labelledby="room-items-heading">
                  <div className="mb-5 flex items-center justify-between gap-3">
                    <h2 id="room-items-heading" className="flex items-center gap-2 text-xl font-semibold">
                      <FileText size={18} aria-hidden="true" />
                      Curated artifacts
                    </h2>
                    <span className="rounded-md border border-[var(--muse-border)] px-2 py-1 text-xs text-[var(--muse-muted)]">
                      {workspace.items.length} items
                    </span>
                  </div>
                  {workspace.items.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-[var(--muse-border)] p-8 text-center text-sm text-[var(--muse-muted)]">
                      No collected items yet. Add a URL or capture an artifact to begin.
                    </p>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-2">
                      {workspace.items.map((item) => (
                        <article key={item.id} className="rounded-3xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-5">
                          <div className="flex items-start justify-between gap-3">
                            <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-canvas-primary">
                              {typeof item.dataProvenance.platform === "string"
                                ? item.dataProvenance.platform
                                : "Artifact"}
                            </span>
                            <button
                              type="button"
                              aria-label={`Delete ${item.title}`}
                              onClick={() => void deleteWorkspaceItem(item)}
                              className="rounded-full p-2 text-[var(--muse-muted)] hover:bg-red-500/10 hover:text-red-300"
                            >
                              <Trash2 size={14} aria-hidden="true" />
                            </button>
                          </div>
                          <h3 className="mt-3 line-clamp-2 text-lg font-semibold">{item.title}</h3>
                          {item.note && (
                            <p className="mt-3 line-clamp-3 border-l-2 border-[var(--muse-border)] pl-3 font-serif text-sm italic text-[var(--muse-muted)]">
                              {item.note}
                            </p>
                          )}
                          {item.sourceUrl && (
                            <a
                              href={item.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-4 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)] hover:text-[var(--muse-text)]"
                            >
                              <Link2 size={13} aria-hidden="true" />
                              Open source
                            </a>
                          )}
                          <button
                            type="button"
                            aria-expanded={annotationItemId === item.id}
                            aria-controls={`annotations-${item.id}`}
                            onClick={() => void toggleAnnotations(item)}
                            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--muse-border)] px-3 py-2.5 text-[10px] font-bold uppercase tracking-widest text-[var(--muse-muted)] hover:text-[var(--muse-text)]"
                          >
                            <MessageSquare size={13} aria-hidden="true" />
                            {annotationItemId === item.id ? "Hide annotations" : `Parallel annotations (${item.annotations?.length ?? 0})`}
                          </button>
                          {annotationItemId === item.id && (
                            <div id={`annotations-${item.id}`} className="mt-4 space-y-3">
                              {item.annotations?.map((annotation) => (
                                <div key={annotation.id} className="rounded-xl bg-[var(--muse-bg)] p-3">
                                  <p className="text-[9px] font-bold uppercase tracking-widest text-[var(--muse-muted)]">{annotation.authorName}</p>
                                  <p className="mt-1 font-serif text-sm italic">{annotation.annotation}</p>
                                </div>
                              ))}
                              <form onSubmit={(event) => void submitAnnotation(event, item)} className="space-y-2">
                                <label htmlFor={`annotation-input-${item.id}`} className="sr-only">Add a parallel annotation</label>
                                <textarea
                                  id={`annotation-input-${item.id}`}
                                  value={annotationDraft}
                                  onChange={(event) => setAnnotationDraft(event.currentTarget.value)}
                                  rows={3}
                                  maxLength={2000}
                                  placeholder="Add your parallel insight…"
                                  disabled={isSubmittingAnnotation}
                                  className="w-full resize-y rounded-xl border border-[var(--muse-border)] bg-[var(--muse-bg)] p-3 text-sm outline-none focus:border-canvas-primary disabled:opacity-50"
                                />
                                <button
                                  type="submit"
                                  disabled={isSubmittingAnnotation || !annotationDraft.trim()}
                                  className="rounded-full bg-[var(--muse-text)] px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-[var(--muse-bg)] disabled:opacity-50"
                                >
                                  {isSubmittingAnnotation ? "Posting…" : "Post annotation"}
                                </button>
                              </form>
                            </div>
                          )}
                        </article>
                      ))}
                    </div>
                  )}
                </section>

                <section aria-labelledby="room-artifacts-heading">
                  <div className="mb-4 flex items-center justify-between">
                    <h2 id="room-artifacts-heading" className="text-sm font-bold uppercase tracking-widest">
                      Cognitive ledger
                    </h2>
                    <span className="rounded-md border border-[var(--muse-border)] px-2 py-1 text-xs text-[var(--muse-muted)]">
                      {workspace.artifacts.length} artifacts
                    </span>
                  </div>
                  {workspace.artifacts.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-[var(--muse-border)] p-8 text-center text-sm text-[var(--muse-muted)]">
                      This ledger is empty. Add a URL or upload a document to begin.
                    </p>
                  ) : (
                    <ul className="space-y-3">
                      {workspace.artifacts.map((artifact) => (
                        <li key={artifact.id} className="flex items-center gap-3 rounded-2xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-4">
                          <FileText size={17} className="shrink-0 text-[var(--muse-muted)]" aria-hidden="true" />
                          <div className="min-w-0">
                            <p className="truncate text-sm">{artifact.sourceUrl || "Untitled artifact"}</p>
                            <p className="mt-1 text-[10px] uppercase tracking-widest text-[var(--muse-muted)]">
                              {artifact.type}
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-label={`Delete ${artifact.sourceUrl || "artifact"}`}
                            onClick={() => void deleteWorkspaceArtifact(artifact)}
                            className="ml-auto rounded-full p-2 text-[var(--muse-muted)] hover:bg-red-500/10 hover:text-red-300"
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </div>
          </>
        )}
      </div>

      {question && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" role="presentation">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="capture-thought-title"
            className="w-full max-w-2xl rounded-3xl border border-[var(--muse-border)] bg-[var(--muse-bg)] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="capture-thought-title" className="text-lg font-semibold">Capture a reflection</h2>
                <p className="mt-3 font-serif italic text-[var(--muse-muted)]">{question.text}</p>
              </div>
              <button
                type="button"
                onClick={() => setQuestion(null)}
                className="rounded-full border border-[var(--muse-border)] px-3 py-1 text-sm"
              >
                Close
              </button>
            </div>
            {capturedHash ? (
              <p role="status" className="mt-6 break-all text-sm text-emerald-300">
                {workspace?.isDemo
                  ? "Thought captured locally in this demo session."
                  : `Thought captured. Verification hash: ${capturedHash}`}
              </p>
            ) : (
              <form onSubmit={captureThought} className="mt-6 space-y-4">
                <label htmlFor="room-reflection" className="sr-only">Your reflection</label>
                <textarea
                  id="room-reflection"
                  autoFocus
                  required
                  rows={7}
                  value={thought}
                  onChange={(event) => setThought(event.currentTarget.value)}
                  disabled={isSavingThought}
                  className="w-full resize-y rounded-2xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-4 text-sm outline-none focus:border-canvas-primary"
                  placeholder="Begin writing…"
                />
                <button
                  type="submit"
                  disabled={isSavingThought || !thought.trim()}
                  className="rounded-full bg-[var(--muse-text)] px-5 py-3 text-xs font-bold uppercase tracking-widest text-[var(--muse-bg)] disabled:opacity-50"
                >
                  {isSavingThought ? "Saving…" : "Save reflection"}
                </button>
              </form>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
