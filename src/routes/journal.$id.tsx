import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import {
  Activity,
  Archive,
  ArrowLeft,
  ArrowUp,
  BrainCircuit,
  Cpu,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Hash,
  Lock,
  Paperclip,
  Pin,
  Radar,
  Save,
  Sparkles,
  Star,
  Trash2,
  User,
  X,
} from "lucide-react";
import { JournalArtifactLinks, type JournalArtifactOption } from "../components/journal/JournalArtifactLinks";
import { JournalExportModal } from "../components/journal/JournalExportModal";
import type {
  JournalAttachment,
  LinkedJournalArtifact,
  MuseJournalEntry,
} from "../server/journal";
import type { MuseItem } from "../server/items";
import { readDemoArray, toDemoItem, toDemoJournalEntry, toDemoThread } from "../utils/demo-storage";
import { fetchWithOfflineQueue } from "../utils/sync-queue";
import { uploadMediaFile } from "../utils/media-upload";

export const Route = createFileRoute("/journal/$id")({ component: JournalDetail });

const moods = ["reflective", "grounded", "charged", "anxious", "custom"];

interface JournalRoomOption extends JournalArtifactOption {
  id: string;
}

interface JournalContext {
  rooms: JournalRoomOption[];
  threads: JournalArtifactOption[];
  items: MuseItem[];
}

interface CommunityJournalEntry {
  id: string;
  authorName: string;
  authorAvatar: string;
  content: string;
  mood: string;
  tags: string[];
  createdAt: string;
  isSynthesis: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function findCommunityEntry(id: string): Promise<CommunityJournalEntry | null> {
  const response = await fetch("/api/community/stream", {
    credentials: "same-origin",
  });
  if (response.status === 401) {
    globalThis.location.replace("/auth?mode=login");
    return null;
  }
  if (!response.ok) {
    throw new Error(await response.text() || "Unable to load the community entry.");
  }
  const payload: unknown = await response.json();
  if (!isRecord(payload) || !Array.isArray(payload.stream)) {
    throw new Error("The community stream returned an invalid response.");
  }
  const value = payload.stream.find((item) =>
    isRecord(item) && item.id === id
  );
  if (!value) return null;
  if (
    !isRecord(value) ||
    typeof value.content !== "string" ||
    typeof value.timestamp !== "string" ||
    !Number.isFinite(new Date(value.timestamp).getTime()) ||
    !Array.isArray(value.tags) ||
    !value.tags.every((tag) => typeof tag === "string") ||
    typeof value.isSynthesis !== "boolean" ||
    !isRecord(value.author) ||
    typeof value.author.name !== "string" ||
    typeof value.author.avatar !== "string" ||
    typeof value.author.aura !== "string"
  ) {
    throw new Error("The community entry has an invalid format.");
  }
  return {
    id,
    authorName: value.author.name,
    authorAvatar: value.author.avatar,
    content: value.content,
    mood: value.author.aura,
    tags: value.tags,
    createdAt: value.timestamp,
    isSynthesis: value.isSynthesis,
  };
}

function toJournalRoomOption(value: unknown): JournalRoomOption | null {
  if (!isRecord(value) || typeof value.id !== "string") return null;
  const title = typeof value.name === "string"
    ? value.name
    : typeof value.title === "string"
    ? value.title
    : null;
  return title ? { id: value.id, title } : null;
}

async function loadJournalContext(isDemo: boolean): Promise<JournalContext> {
  if (isDemo) {
    const rooms = readDemoArray("muse_rooms_v2").flatMap((record) => {
      const room = toJournalRoomOption(record);
      return room ? [room] : [];
    });
    const threads = readDemoArray("muse_threads_v2").flatMap((record) => {
      const thread = toDemoThread(record);
      return thread ? [{ id: thread.id, title: thread.title }] : [];
    });
    const items = readDemoArray("muse_items_v2").flatMap((record) => {
      const item = toDemoItem(record);
      return item ? [item] : [];
    });
    return { rooms, threads, items };
  }

  const [roomsResponse, threadsResponse, itemsResponse] = await Promise.all([
    fetch("/api/rooms", { credentials: "same-origin" }),
    fetch("/api/threads", { credentials: "same-origin" }),
    fetch("/api/items", { credentials: "same-origin" }),
  ]);
  if (
    roomsResponse.status === 401 ||
    threadsResponse.status === 401 ||
    itemsResponse.status === 401
  ) {
    globalThis.location.replace("/");
    throw new Error("Your session has expired.");
  }
  for (const [response, label] of [
    [roomsResponse, "rooms"],
    [threadsResponse, "threads"],
    [itemsResponse, "artifacts"],
  ] as const) {
    if (!response.ok) {
      throw new Error(await response.text() || `Unable to load ${label}.`);
    }
  }
  const [roomRecords, threadRecords, itemRecords]: [unknown, unknown, unknown] =
    await Promise.all([
      roomsResponse.json(),
      threadsResponse.json(),
      itemsResponse.json(),
    ]);
  if (
    !Array.isArray(roomRecords) ||
    !Array.isArray(threadRecords) ||
    !Array.isArray(itemRecords)
  ) {
    throw new Error("The journal context service returned an invalid response.");
  }
  const rooms = roomRecords.flatMap((record) => {
    const room = toJournalRoomOption(record);
    return room ? [room] : [];
  });
  const threads = threadRecords.flatMap((record) => {
    const thread = toDemoThread(record);
    return thread ? [{ id: thread.id, title: thread.title }] : [];
  });
  const items = itemRecords.flatMap((record) => {
    const item = toDemoItem(record);
    return item ? [item] : [];
  });
  return { rooms, threads, items };
}

function JournalDetail() {
  const { id } = Route.useParams();
  const [entry, setEntry] = useState<MuseJournalEntry | null>(null);
  const [communityEntry, setCommunityEntry] = useState<CommunityJournalEntry | null>(null);
  const [body, setBody] = useState("");
  const [mood, setMood] = useState("reflective");
  const [customMood, setCustomMood] = useState("");
  const [tags, setTags] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [isFavorited, setIsFavorited] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [attachments, setAttachments] = useState<JournalAttachment[]>([]);
  const [linkedArtifacts, setLinkedArtifacts] = useState<LinkedJournalArtifact[]>([]);
  const [rooms, setRooms] = useState<JournalRoomOption[]>([]);
  const [threads, setThreads] = useState<JournalArtifactOption[]>([]);
  const [items, setItems] = useState<MuseItem[]>([]);
  const [isDemo, setIsDemo] = useState(false);
  const [isExtractingSpark, setIsExtractingSpark] = useState(false);
  const [saved, setSaved] = useState(true);
  const [error, setError] = useState("");
  const [currentInput, setCurrentInput] = useState("");
  const [isAiTyping, setIsAiTyping] = useState(false);
  const [aiResponses, setAiResponses] = useState<Record<number, string>>({});
  const [showTagInput, setShowTagInput] = useState(false);
  const [newTagText, setNewTagText] = useState("");
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkLabel, setLinkLabel] = useState("");
  const [attachmentError, setAttachmentError] = useState("");
  const [showExportModal, setShowExportModal] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    setEntry(null);
    setCommunityEntry(null);
    setError("");
    void (async () => {
      try {
        const sessionResponse = await fetch("/api/auth/session", { credentials: "same-origin" });
        if (sessionResponse.status === 401) {
          globalThis.location.replace("/auth?mode=login");
          return;
        }
        if (!sessionResponse.ok) throw new Error("Unable to load the session.");
        const session = await sessionResponse.json() as { isDemo?: boolean };
        if (session.isDemo) {
          const local = readDemoArray("muse_journal_v2")
            .map((item) => toDemoJournalEntry(item, "demo-user"))
            .find((item) => item?.id === id) ?? null;
          if (!active) return;
          setIsDemo(true);
          if (!local) {
            const sharedEntry = await findCommunityEntry(id);
            if (!active) return;
            if (sharedEntry) setCommunityEntry(sharedEntry);
            else setError("Journal entry not found in this browser.");
            return;
          }
          setEntry(local);
          setBody(local.rawThought);
          setMood(local.mood ?? "reflective");
          setCustomMood(local.customMood ?? "");
          setTags(local.tags.join(", "));
          setIsPublic(local.isPublic);
          setIsFavorited(local.isFavorited);
          setIsPinned(local.isPinned);
          setAttachments(local.attachments);
          setLinkedArtifacts(local.linkedArtifacts);
          const context = await loadJournalContext(true);
          if (!active) return;
          setRooms(context.rooms);
          setThreads(context.threads);
          setItems(context.items);
          return;
        }
        const response = await fetch(`/api/journal/${encodeURIComponent(id)}`, { credentials: "same-origin" });
        if (response.status === 404) {
          const sharedEntry = await findCommunityEntry(id);
          if (!active) return;
          if (sharedEntry) {
            setCommunityEntry(sharedEntry);
            return;
          }
          throw new Error(await response.text() || "Journal entry not found.");
        } else if (!response.ok) {
          throw new Error(await response.text() || "Unable to load journal entry.");
        }
        const remote = toDemoJournalEntry(await response.json(), "");
        if (!remote) throw new Error("The journal entry response is invalid.");
        if (!active) return;
        setEntry(remote);
        setBody(remote.rawThought);
        setMood(remote.mood ?? "reflective");
        setCustomMood(remote.customMood ?? "");
        setTags(remote.tags.join(", "));
        setIsPublic(remote.isPublic);
        setIsFavorited(remote.isFavorited);
        setIsPinned(remote.isPinned);
        setAttachments(remote.attachments);
        setLinkedArtifacts(remote.linkedArtifacts);
        const context = await loadJournalContext(false);
        if (!active) return;
        setRooms(context.rooms);
        setThreads(context.threads);
        setItems(context.items);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : String(loadError));
      }
    })();
    return () => { active = false; };
  }, [id]);

  useEffect(() => {
    if (!entry) return;
    setSaved(false);
    if (saveTimer.current) globalThis.clearTimeout(saveTimer.current);
    saveTimer.current = globalThis.setTimeout(() => {
      void save(false);
    }, 800);
    return () => {
      if (saveTimer.current) globalThis.clearTimeout(saveTimer.current);
    };
  }, [body, mood, customMood, tags, isPublic, isFavorited, isPinned, attachments, linkedArtifacts]);

  const save = async (notify = true) => {
    if (!entry) return;
    const parsedTags = tags.split(",").map((tag) => tag.trim().replace(/^#/, "")).filter(Boolean);
    const next: MuseJournalEntry = {
      ...entry,
      rawThought: body,
      mood,
      customMood: mood === "custom" ? customMood : undefined,
      tags: parsedTags,
      isPublic,
      isFavorited,
      isPinned,
      attachments,
      linkedArtifacts,
      updatedAt: new Date(),
    };
    try {
      if (isDemo) {
        const records = readDemoArray("muse_journal_v2");
        const updated = records.map((record) =>
          typeof record === "object" && record !== null &&
            "id" in record && record.id === id
            ? {
              ...record,
              id,
              body,
              rawThought: body,
              mood,
              customMood: mood === "custom" ? customMood : undefined,
              tags: parsedTags,
              isPublic,
              isFavorited,
              isPinned,
              attachments,
              linkedArtifacts,
              updatedAt: next.updatedAt instanceof Date
                ? next.updatedAt.getTime()
                : Date.now(),
            }
            : record
        );
        globalThis.localStorage.setItem("muse_journal_v2", JSON.stringify(updated));
      } else {
        const response = await fetchWithOfflineQueue(
          `/api/journal/${encodeURIComponent(id)}`,
          {
          method: "PUT",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rawThought: body,
            mood,
            customMood: mood === "custom" ? customMood : undefined,
            tags: parsedTags,
            isPublic,
            isFavorited,
            isPinned,
            attachments,
            linkedArtifacts,
          }),
          },
          "journal",
        );
        if (!response.ok) throw new Error(await response.text() || "Unable to save journal entry.");
      }
      setEntry(next);
      setSaved(true);
      if (notify) setError("");
    } catch (saveError) {
      setSaved(false);
      setError(saveError instanceof Error ? saveError.message : String(saveError));
    }
  };

  const toggleArchived = async () => {
    if (!entry) return;
    const isArchived = !entry.isArchived;
    try {
      if (isDemo) {
        const records = readDemoArray("muse_journal_v2").map((record) =>
          typeof record === "object" && record !== null &&
            "id" in record && record.id === id
            ? { ...record, isArchived }
            : record
        );
        globalThis.localStorage.setItem("muse_journal_v2", JSON.stringify(records));
      } else {
        const response = await fetchWithOfflineQueue(
          `/api/journal/${encodeURIComponent(id)}`,
          {
          method: "PUT",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isArchived }),
          },
          "journal",
        );
        if (!response.ok) throw new Error(await response.text() || "Unable to archive journal entry.");
      }
      globalThis.location.href = "/journal";
    } catch (archiveError) {
      setError(archiveError instanceof Error ? archiveError.message : String(archiveError));
    }
  };

  const remove = async () => {
    if (!confirm("Delete this journal entry?")) return;
    try {
      if (isDemo) {
        const remaining = readDemoArray("muse_journal_v2").filter((item) =>
          !(typeof item === "object" && item !== null && "id" in item && item.id === id)
        );
        globalThis.localStorage.setItem("muse_journal_v2", JSON.stringify(remaining));
      } else {
        const response = await fetchWithOfflineQueue(
          `/api/journal/${encodeURIComponent(id)}`,
          {
            method: "DELETE",
            credentials: "same-origin",
          },
          "journal",
        );
        if (!response.ok) throw new Error(await response.text() || "Unable to delete journal entry.");
      }
      globalThis.location.href = "/journal";
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : String(deleteError));
    }
  };

  const extractSpark = async () => {
    if (!entry || isDemo || isExtractingSpark) return;
    if (!globalThis.confirm("Extract a non-identifying public spark from this thought? It will be added to your public items for resonance matching.")) {
      return;
    }

    setIsExtractingSpark(true);
    try {
      const response = await fetch(
        `/api/journal/${encodeURIComponent(id)}/extract`,
        { method: "POST", credentials: "same-origin" },
      );
      if (!response.ok) {
        throw new Error(await response.text() || "Failed to extract spark.");
      }
      globalThis.alert("Spark successfully extracted and published!");
    } catch (extractError) {
      setError(
        extractError instanceof Error
          ? extractError.message
          : String(extractError),
      );
    } finally {
      setIsExtractingSpark(false);
    }
  };

  const removeAttachment = (attachmentId: string) => {
    setAttachments((current) =>
      current.filter((attachment) => attachment.id !== attachmentId)
    );
  };

  const addTag = (rawTag: string) => {
    const tag = rawTag.trim().replace(/^#/, "");
    if (!tag) return;
    const currentTags = tags.split(",").map((item) => item.trim()).filter(Boolean);
    if (!currentTags.includes(tag)) setTags([...currentTags, tag].join(", "));
    setNewTagText("");
    setShowTagInput(false);
  };

  const removeTag = (tag: string) => {
    setTags(tags.split(",").map((item) => item.trim()).filter((item) => item && item !== tag).join(", "));
  };

  const addUrlAttachment = () => {
    const url = linkUrl.trim();
    if (!url) return;
    setAttachments((current) => [
      ...current,
      {
        id: `${Date.now()}-${url}`,
        type: "link",
        name: linkLabel.trim() || url,
        url,
        createdAt: Date.now(),
      },
    ]);
    setLinkUrl("");
    setLinkLabel("");
    setShowUrlInput(false);
    setAttachmentError("");
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (file.size > 15_000_000) {
      setAttachmentError("File is too large. Please use a smaller file.");
      return;
    }
    const type = file.type.startsWith("image/")
      ? "image"
      : file.type.startsWith("video/")
      ? "video"
      : file.type.startsWith("audio/")
      ? "audio"
      : "file";

    if (!isDemo) {
      try {
        const uploaded = await uploadMediaFile(file, "journal-attachment");
        setAttachments((current) => [
          ...current,
          {
            id: `${Date.now()}-${file.name}`,
            type,
            name: file.name,
            url: uploaded.storageRef,
            mimeType: file.type,
            createdAt: Date.now(),
          },
        ]);
        setAttachmentError("");
      } catch (uploadError) {
        setAttachmentError(
          uploadError instanceof Error
            ? uploadError.message
            : "Unable to upload the selected file.",
        );
      }
      return;
    }

    setAttachments((current) => [
      ...current,
      {
        id: `${Date.now()}-${file.name}`,
        type,
        name: file.name,
        url: URL.createObjectURL(file),
        mimeType: file.type,
        createdAt: Date.now(),
      },
    ]);
    setAttachmentError("");
  };

  const floatingContext = useMemo(() => {
    if (!currentInput.trim()) return [];
    const words = currentInput.toLowerCase().split(/\s+/).filter((word) =>
      word.length > 3
    );
    if (words.length === 0) return [];
    return items.filter((item) => {
      const text = `${item.title} ${item.storedContent || ""}`.toLowerCase();
      return words.some((word) => text.includes(word));
    }).slice(0, 3);
  }, [currentInput, items]);

  const commitThought = async () => {
    const thought = currentInput.trim();
    if (!thought || isAiTyping) return;
    const nextBody = body.trim() ? `${body.trim()}\n\n${thought}` : thought;
    setBody(nextBody);
    setCurrentInput("");
    setIsAiTyping(true);
    const blockIndex = nextBody.split("\n\n").filter((block) => block.trim()).length - 1;
    try {
      const response = await fetch("/api/ai/socratic", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userName: "Traveler",
          recentText: thought,
          contextItems: floatingContext.map((item) => ({
            title: item.title,
            note: item.note || item.storedContent,
          })),
        }),
      });
      if (!response.ok) throw new Error("Socratic request failed.");
      const payload = await response.json() as { question?: string };
      setAiResponses((current) => ({
        ...current,
        [blockIndex]: payload.question?.trim() ||
          "What is the underlying fear or desire driving this thought?",
      }));
    } catch (analysisError) {
      console.error("Unable to generate a Socratic question.", analysisError);
      setAiResponses((current) => ({
        ...current,
        [blockIndex]: "What is the underlying fear or desire driving this thought?",
      }));
    } finally {
      setIsAiTyping(false);
    }
  };

  const tagList = tags.split(",").map((tag) => tag.trim()).filter(Boolean);

  return (
    <main className="relative flex min-h-screen flex-col overflow-hidden bg-[#0a0a0a] text-white">
      {error && (
        <p role="alert" className="fixed left-1/2 top-20 z-[80] -translate-x-1/2 rounded-xl border border-red-500/20 bg-black/90 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      )}
      {!entry && !communityEntry && !error && <p className="m-auto text-gray-500">Loading reflection...</p>}
      {communityEntry && (
        <>
          <header className="flex items-center gap-4 border-b border-white/5 px-6 py-4 md:px-10">
            <a href="/discover" aria-label="Back to Discovery" className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 text-gray-400 hover:bg-white/5 hover:text-white">
              <ArrowLeft size={18} />
            </a>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-cyan-400">
                {communityEntry.isSynthesis ? "Community Synthesis" : "Community Reflection"}
              </p>
              <p className="font-serif text-sm italic text-white/80">
                {new Date(communityEntry.createdAt).toLocaleDateString("en-US", {
                  weekday: "long",
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                })}
              </p>
            </div>
          </header>
          <article className="mx-auto w-full max-w-3xl flex-1 px-6 py-10 md:px-12">
            <div className="mb-8 flex items-center gap-3">
              {communityEntry.authorAvatar
                ? <img src={communityEntry.authorAvatar} alt="" className="h-10 w-10 rounded-full object-cover" />
                : <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10"><User size={18} /></div>}
              <div>
                <p className="font-medium">{communityEntry.authorName}</p>
                <p className="text-xs text-white/50">Shared with the community</p>
              </div>
            </div>
            <span className="mb-4 inline-flex rounded-full bg-white/10 px-3 py-1 text-xs font-semibold capitalize text-cyan-300">
              {communityEntry.mood}
            </span>
            <h1 className="mb-6 break-words text-2xl font-semibold leading-snug md:text-3xl">
              {communityEntry.content.split("\n")[0]}
            </h1>
            <p className="break-words whitespace-pre-wrap font-serif text-lg leading-[1.8] text-white/80">
              {communityEntry.content}
            </p>
            {communityEntry.tags.length > 0 && (
              <div className="mt-8 flex flex-wrap gap-2">
                {communityEntry.tags.map((tag) => (
                  <span key={tag} className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-white/70">
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </article>
        </>
      )}
      {entry && (
        <>
          <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/5 bg-[#0a0a0a]/80 px-6 py-4 shadow-2xl backdrop-blur-2xl md:px-10">
            <div className="flex items-center gap-4">
              <a href="/journal" aria-label="Back to Journal" className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 text-gray-400 hover:bg-white/5 hover:text-white">
                <ArrowLeft size={18} />
              </a>
              <div className="flex flex-col">
                <span className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-gray-500"><Cpu size={10} /> Active Session</span>
                <span className="font-serif text-sm italic text-white/80">
                  {entry.createdAt ? new Date(entry.createdAt).toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" }) : "Current Session"}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {!isDemo && (
                <button
                  type="button"
                  onClick={() => void extractSpark()}
                  disabled={isExtractingSpark}
                  aria-label="Extract a public spark"
                  title="Extract a non-identifying public spark"
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-indigo-500/20 text-indigo-300 hover:bg-indigo-500/10 disabled:opacity-50"
                >
                  <Sparkles size={16} />
                </button>
              )}
              <button type="button" aria-pressed={isPublic} onClick={() => setIsPublic((value) => !value)} className={`flex h-10 w-10 items-center justify-center rounded-full border ${isPublic ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-500" : "border-white/10 text-gray-600 hover:text-white"}`}>
                {isPublic ? <Globe size={16} /> : <Lock size={16} />}
              </button>
              <button type="button" onClick={() => void save(true)} aria-label="Save journal entry" className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 text-gray-600 hover:text-white"><Save size={16} /></button>
              <button type="button" onClick={() => setShowExportModal(true)} aria-label="Export journal entry" className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 text-gray-600 hover:bg-white/5 hover:text-white"><Download size={16} /></button>
              <span className={`text-[9px] font-bold uppercase tracking-widest ${saved ? "text-emerald-500/80" : "text-amber-500/80"}`}>
                {saved ? "Synced" : "Syncing"}
              </span>
            </div>
          </header>

          <main className="relative z-10 mx-auto flex w-full max-w-[1400px] flex-1">
            <div className="relative flex min-h-[calc(100vh-80px)] flex-1 flex-col border-r border-white/5">
              <div className="flex-1 space-y-12 overflow-y-auto px-6 py-10 pb-48 md:px-12">
                <div className="flex gap-4">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-indigo-500/20 bg-indigo-500/10"><Cpu size={14} className="text-indigo-400" /></div>
                  <div className="flex flex-col gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-indigo-400">Synthesis Engine</span>
                    <p className="font-serif text-lg italic leading-relaxed text-gray-300">The session is open. What's on your mind today? Let's break it down.</p>
                  </div>
                </div>
                {body.split("\n\n").filter((block) => block.trim()).map((block, index) => (
                  <div key={`${index}-${block.slice(0, 20)}`} className="space-y-8">
                    <div className="flex flex-row-reverse gap-4">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-emerald-500/20 bg-emerald-500/10"><User size={14} className="text-emerald-400" /></div>
                      <div className="flex max-w-[85%] flex-col items-end gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">You</span>
                        <div className="rounded-2xl rounded-tr-sm border border-white/5 bg-white/[0.03] px-6 py-4 shadow-xl">
                          <p className="whitespace-pre-wrap font-serif text-lg leading-[1.8] text-white">{block}</p>
                        </div>
                      </div>
                    </div>
                    {aiResponses[index] && (
                      <div className="flex gap-4">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-indigo-500/20 bg-indigo-500/10"><Cpu size={14} className="text-indigo-400" /></div>
                        <div className="flex flex-col gap-2">
                          <span className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-indigo-400">Synthesis Engine <Sparkles size={10} /></span>
                          <div className="relative max-w-[85%] overflow-hidden rounded-2xl rounded-tl-sm border border-indigo-500/10 bg-indigo-500/[0.02] px-6 py-4 shadow-xl">
                            <div className="absolute bottom-0 left-0 top-0 w-1 bg-gradient-to-b from-indigo-500/50 to-transparent" />
                            <p className="font-serif text-lg italic leading-[1.8] text-indigo-100">"{aiResponses[index]}"</p>
                            <div className="mt-4 flex gap-2">
                              <span className="rounded border border-white/5 bg-white/5 px-2 py-1 text-[9px] uppercase tracking-widest text-gray-400">Answer inline</span>
                              <span className="rounded border border-white/5 bg-white/5 px-2 py-1 text-[9px] uppercase tracking-widest text-gray-400">Extract tags</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
                {isAiTyping && (
                  <div className="flex gap-4">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-indigo-500/20 bg-indigo-500/10"><Cpu size={14} className="animate-pulse text-indigo-400" /></div>
                    <div className="flex gap-1.5 rounded-2xl border border-indigo-500/10 bg-indigo-500/[0.02] px-4 py-3">
                      {[0, 150, 300].map((delay) => <span key={delay} className="h-1.5 w-1.5 animate-bounce rounded-full bg-indigo-500/50" style={{ animationDelay: `${delay}ms` }} />)}
                    </div>
                  </div>
                )}
              </div>
              <div className="pointer-events-none absolute bottom-20 left-0 w-full bg-gradient-to-t from-[#0a0a0a] via-[#0a0a0a] to-transparent px-6 pb-6 pt-20 md:px-12">
                <div className="pointer-events-auto flex flex-col rounded-[2rem] border border-white/10 bg-[#111] p-4 shadow-[0_0_50px_rgba(0,0,0,0.5)] focus-within:border-emerald-500/30">
                {(tagList.length > 0 || attachments.length > 0) && (
                  <div className="mb-3 flex flex-wrap gap-2">
                    {tagList.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        aria-label={`Remove tag ${tag}`}
                        onClick={() => removeTag(tag)}
                        className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-gray-200 transition hover:bg-white/10"
                      >
                        #{tag}
                      </button>
                    ))}
                    {attachments.map((attachment) => (
                      <div
                        key={attachment.id}
                        className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-gray-200"
                      >
                        <span>{attachment.name}</span>
                        <button
                          type="button"
                          aria-label={`Remove attachment ${attachment.name}`}
                          onClick={() => removeAttachment(attachment.id)}
                          className="text-gray-400 hover:text-white"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                  {showTagInput && (
                    <div className="mb-3">
                      <input value={newTagText} onChange={(event) => setNewTagText(event.currentTarget.value)} onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                        addTag(newTagText);
                        }
                      }} placeholder="Add a tag and press Enter" className="w-full rounded-2xl border border-white/10 bg-[#0b0b0b] px-3 py-2 text-sm text-white outline-none" />
                    </div>
                  )}
                {showUrlInput && (
                  <div className="mb-3 grid gap-3 md:grid-cols-[1fr_auto]">
                    <input
                      value={linkUrl}
                      onChange={(event) => setLinkUrl(event.currentTarget.value)}
                      placeholder="Paste URL to attach"
                      className="w-full rounded-2xl border border-white/10 bg-[#0b0b0b] px-3 py-2 text-sm text-white outline-none"
                    />
                    <input
                      value={linkLabel}
                      onChange={(event) => setLinkLabel(event.currentTarget.value)}
                      placeholder="Optional label"
                      className="w-full rounded-2xl border border-white/10 bg-[#0b0b0b] px-3 py-2 text-sm text-white outline-none"
                    />
                    <button
                      type="button"
                      onClick={addUrlAttachment}
                      className="rounded-2xl border border-white/10 bg-white/5 px-4 py-2 text-sm text-white transition hover:bg-white/10"
                    >
                      Attach URL
                    </button>
                  </div>
                )}
                  <textarea value={currentInput} onChange={(event) => setCurrentInput(event.currentTarget.value)} onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void commitThought(); }
                  }} placeholder="Type your thought. Press Enter to commit, Shift+Enter for new line..." className="max-h-[200px] min-h-[60px] w-full resize-none bg-transparent px-2 font-serif text-lg leading-relaxed text-white outline-none placeholder:text-gray-600" />
                <JournalArtifactLinks
                  artifacts={linkedArtifacts}
                  rooms={rooms}
                  threads={threads}
                  onChange={setLinkedArtifacts}
                />
                {attachmentError && (
                  <p role="alert" className="mt-3 text-sm text-rose-400">
                    {attachmentError}
                  </p>
                )}
                  <div className="mt-2 flex items-center justify-between border-t border-white/5 px-2 pt-2">
                  <div className="flex items-center gap-3">
                    <button type="button" aria-label="Add tag" onClick={() => setShowTagInput((value) => !value)} className="text-gray-500 hover:text-white"><Hash size={16} /></button>
                    <button type="button" aria-label="Attach URL" onClick={() => setShowUrlInput((value) => !value)} className="text-gray-500 hover:text-white"><ExternalLink size={16} /></button>
                    <button type="button" aria-label="Attach file" onClick={() => fileInputRef.current?.click()} className="text-gray-500 hover:text-white"><Paperclip size={16} /></button>
                  </div>
                  <button type="button" onClick={() => void commitThought()} disabled={!currentInput.trim() || isAiTyping} aria-label="Commit thought" className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 disabled:opacity-30"><ArrowUp size={16} /></button>
                  </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  aria-label="Choose attachment"
                  className="hidden"
                  accept="image/*,video/*,audio/*,.pdf,.txt,.doc,.docx"
                  onChange={handleFileChange}
                />
                </div>
              </div>
            </div>

            <aside className="hidden w-[350px] shrink-0 space-y-8 border-l border-white/5 bg-[#0a0a0a]/50 p-6 lg:block">
              <div>
                <h3 className="mb-6 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.3em] text-canvas-primary"><BrainCircuit size={14} /> Floating Context</h3>
                {floatingContext.length > 0
                  ? (
                    <div className="space-y-4">
                      <p className="mb-4 text-[10px] font-bold uppercase tracking-widest text-gray-500">
                        Resonating with your input:
                      </p>
                      {floatingContext.map((item) => (
                        <article
                          key={item.id}
                          className="animate-in slide-in-from-right-4 rounded-2xl border border-white/5 bg-white/[0.02] p-4 transition-all hover:border-canvas-primary/30"
                        >
                          <div className="mb-2 flex items-center gap-2 text-gray-500">
                            <FileText size={12} />
                            <span className="text-[9px] font-bold uppercase tracking-widest">
                              {rooms.find((room) => room.id === item.roomId)?.title || "Artifact"}
                            </span>
                          </div>
                          <p className="line-clamp-2 font-serif text-sm text-gray-300">
                            {item.title}
                          </p>
                        </article>
                      ))}
                    </div>
                  )
                  : (
                    <div className="flex flex-col items-center justify-center py-12 text-center opacity-50">
                      <Radar size={32} className="mb-4 animate-[spin_10s_linear_infinite] text-gray-600" />
                      <p className="font-serif text-xs italic text-gray-500">
                        Awaiting semantic resonance...<br />Start typing to surface connections.
                      </p>
                    </div>
                  )}
              </div>
              <div className="border-t border-white/5 pt-8">
                <h3 className="mb-6 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.3em] text-gray-500"><Activity size={14} /> Session Telemetry</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="rounded-2xl border border-white/5 bg-white/[0.02] p-4"><p className="mb-1 text-[9px] font-bold uppercase text-gray-500">Words</p><p className="font-mono text-xl">{body.trim().split(/\s+/).filter(Boolean).length}</p></div>
                  <div className="rounded-2xl border border-white/5 bg-white/[0.02] p-4"><p className="mb-1 text-[9px] font-bold uppercase text-gray-500">Blocks</p><p className="font-mono text-xl">{body.split("\n\n").filter((block) => block.trim()).length}</p></div>
                </div>
              </div>
                <div className="border-t border-white/5 pt-8">
                  <h3 className="mb-4 text-[10px] font-bold uppercase tracking-[0.3em] text-gray-500">Mood</h3>
                  <select value={mood} onChange={(event) => setMood(event.currentTarget.value)} className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-3 text-xs uppercase text-gray-300">{moods.map((option) => <option key={option} value={option} className="bg-[#111]">{option}</option>)}</select>
                  {mood === "custom" && (
                    <input
                      value={customMood}
                      onChange={(event) => setCustomMood(event.currentTarget.value)}
                      placeholder="Name this mood"
                      className="mt-3 w-full rounded-xl border border-white/10 bg-white/5 px-3 py-3 text-xs text-gray-300 outline-none"
                    />
                  )}
                </div>
              <div className="border-t border-white/5 pt-8">
                <h3 className="mb-4 text-[10px] font-bold uppercase tracking-[0.3em] text-gray-500">Tags</h3>
                <input value={tags} onChange={(event) => setTags(event.currentTarget.value)} placeholder="identity, systems" className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-3 text-xs text-gray-300 outline-none" />
              </div>
              <div className="flex gap-2 border-t border-white/5 pt-8">
                <button type="button" aria-pressed={isFavorited} onClick={() => setIsFavorited((value) => !value)} className={`flex h-10 w-10 items-center justify-center rounded-full border ${isFavorited ? "border-amber-400/30 text-amber-300" : "border-white/10 text-gray-500"}`}><Star size={16} fill={isFavorited ? "currentColor" : "none"} /></button>
                <button type="button" aria-pressed={isPinned} onClick={() => setIsPinned((value) => !value)} className={`flex h-10 w-10 items-center justify-center rounded-full border ${isPinned ? "border-cyan-400/30 text-cyan-300" : "border-white/10 text-gray-500"}`}><Pin size={16} fill={isPinned ? "currentColor" : "none"} /></button>
                <button type="button" aria-label={entry.isArchived ? "Unarchive entry" : "Archive entry"} aria-pressed={entry.isArchived} onClick={() => void toggleArchived()} className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 text-gray-500"><Archive size={16} /></button>
                <button type="button" onClick={() => void remove()} className="flex h-10 w-10 items-center justify-center rounded-full border border-red-400/30 text-red-300"><Trash2 size={16} /></button>
              </div>
            </aside>
          </main>
        </>
      )}
      {showExportModal && entry && (
        <JournalExportModal
          entry={{
            ...entry,
            rawThought: body,
            tags: tagList,
            isPublic,
          }}
          onClose={() => setShowExportModal(false)}
        />
      )}
    </main>
  );
}
