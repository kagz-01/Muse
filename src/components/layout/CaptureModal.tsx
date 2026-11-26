import { useEffect, useRef, useState } from "react";
import * as Icons from "lucide-react";

type CaptureMode = "url" | "document" | "photo" | "video" | "audio";
type CaptureStep = "input" | "context" | "contemplation";

interface Room {
  id: string;
  name: string;
  customThemeHex?: string | null;
}

interface CaptureModalProps {
  open: boolean;
  isDemo: boolean;
  onClose: () => void;
  onCaptured: (message: string) => void;
}

const modes: { id: CaptureMode; label: string }[] = [
  { id: "url", label: "Link" },
  { id: "document", label: "Document" },
  { id: "photo", label: "Photo" },
  { id: "video", label: "Video" },
  { id: "audio", label: "Audio" },
];

function readLocalRooms(): Room[] {
  const raw = globalThis.localStorage.getItem("muse_rooms_v2");
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error("Saved demo rooms have an invalid format.");
  }
  return parsed.filter((room): room is Room =>
    typeof room === "object" && room !== null &&
    typeof room.id === "string" && typeof room.name === "string"
  );
}

function saveLocalRoom(room: Room & Record<string, unknown>) {
  const rooms = readLocalRooms();
  globalThis.localStorage.setItem(
    "muse_rooms_v2",
    JSON.stringify([...rooms, room]),
  );
}

function saveLocalItem(item: Record<string, unknown>) {
  const raw = globalThis.localStorage.getItem("muse_items_v2");
  const parsed: unknown = raw ? JSON.parse(raw) : [];
  if (!Array.isArray(parsed)) {
    throw new Error("Saved demo items have an invalid format.");
  }
  globalThis.localStorage.setItem(
    "muse_items_v2",
    JSON.stringify([item, ...parsed]),
  );
}

function sourceForUrl(value: string): { title: string; sourceUrl: string } {
  const trimmed = value.trim();
  try {
    const url = new URL(trimmed);
    if (url.protocol === "http:" || url.protocol === "https:") {
      return { title: url.hostname, sourceUrl: trimmed };
    }
  } catch {
    // Non-URL thoughts are stored as searchable links, matching Fresh.
  }
  return {
    title: "Personal Thought",
    sourceUrl: `https://google.com/search?q=${encodeURIComponent(trimmed)}`,
  };
}

export default function CaptureModal({
  open,
  isDemo,
  onClose,
  onCaptured,
}: CaptureModalProps) {
  const [step, setStep] = useState<CaptureStep>("input");
  const [mode, setMode] = useState<CaptureMode>("url");
  const [url, setUrl] = useState("");
  const [roomId, setRoomId] = useState("");
  const [rooms, setRooms] = useState<Room[]>([]);
  const [note, setNote] = useState("");
  const [isScanning, setIsScanning] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [isAddingRoom, setIsAddingRoom] = useState(false);
  const [newRoomName, setNewRoomName] = useState("");
  const [newRoomIsPublic, setNewRoomIsPublic] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const scanTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const loadRooms = async () => {
      setFileError("");
      try {
        const response = await fetch("/api/rooms", {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(await response.text() || `Rooms failed (${response.status}).`);
        }
        const result = await response.json() as Room[];
        const localRooms = isDemo ? readLocalRooms() : [];
        const merged = [
          ...localRooms,
          ...result.filter((room) =>
            !localRooms.some((localRoom) => localRoom.id === room.id)
          ),
        ];
        setRooms(merged);
        setRoomId((current) =>
          current && merged.some((room) => room.id === current)
            ? current
            : merged[0]?.id ?? ""
        );
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        console.error("Unable to load rooms for capture.", error);
        setFileError(
          error instanceof Error ? error.message : "Unable to load rooms.",
        );
      }
    };
    void loadRooms();
    return () => controller.abort();
  }, [isDemo, open]);

  useEffect(() => () => {
    if (scanTimer.current) globalThis.clearTimeout(scanTimer.current);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose, open]);

  if (!open) return null;

  const close = () => {
    setStep("input");
    setMode("url");
    setUrl("");
    setNote("");
    setSelectedFile(null);
    setFileError("");
    setIsAddingRoom(false);
    onClose();
  };

  const next = () => {
    if (step === "input") {
      if (mode === "url" ? !url.trim() : !selectedFile) return;
      setIsScanning(true);
      scanTimer.current = globalThis.setTimeout(() => {
        setIsScanning(false);
        setStep("context");
      }, 1200);
    } else if (step === "context") {
      if (roomId) setStep("contemplation");
    }
  };

  const createRoom = async () => {
    const name = newRoomName.trim();
    if (!name) return;
    setFileError("");
    try {
      let room: Room;
      if (isDemo) {
        room = {
          id: `demo-room-${globalThis.crypto?.randomUUID?.() ?? Date.now()}`,
          name,
          customThemeHex: null,
        };
        saveLocalRoom({
          ...room,
          description: "",
          themeColor: "indigo",
          coverImage: "",
          isPublic: newRoomIsPublic,
          tags: [],
          notificationsEnabled: true,
        });
      } else {
        const response = await fetch("/api/rooms", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            themeColor: "indigo",
            isPublic: newRoomIsPublic,
            tags: [],
            notificationsEnabled: true,
          }),
        });
        if (!response.ok) {
          throw new Error(await response.text() || `Room creation failed (${response.status}).`);
        }
        const result = await response.json() as { room: Room };
        room = result.room;
      }
      setRooms((current) => [room, ...current]);
      setRoomId(room.id);
      setIsAddingRoom(false);
      setNewRoomName("");
      setNewRoomIsPublic(false);
      setStep("contemplation");
    } catch (error) {
      console.error("Unable to create a room for capture.", error);
      setFileError(
        error instanceof Error ? error.message : "Unable to create a room.",
      );
    }
  };

  const commit = async () => {
    if (!roomId) return;
    setIsUploading(true);
    setFileError("");
    try {
      if (mode === "url") {
        const { title, sourceUrl } = sourceForUrl(url);
        if (isDemo) {
          const createdAt = new Date().toISOString();
          saveLocalItem({
            id: `demo-item-${globalThis.crypto?.randomUUID?.() ?? Date.now()}`,
            roomId,
            title,
            sourceUrl,
            note,
            isPublic: false,
            createdAt,
            dataProvenance: {
              platform: new URL(sourceUrl).hostname.includes("youtube")
                ? "YouTube"
                : "Web",
              extractedAt: createdAt,
              integrityHash: "local-demo",
            },
          });
        } else {
          const response = await fetch("/api/items", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              roomId,
              title,
              sourceUrl,
              note,
              isPublic: false,
            }),
          });
          if (!response.ok) {
            throw new Error(await response.text() || `Capture failed (${response.status}).`);
          }
        }
        onCaptured(`"${title}" was committed to the vault.`);
      } else {
        if (!selectedFile) {
          throw new Error("Select a file before continuing.");
        }
        const formData = new FormData();
        formData.append("file", selectedFile);
        formData.append("roomId", roomId);
        formData.append("note", note);
        formData.append("captureMode", mode);
        const response = await fetch("/api/artifacts/upload-document", {
          method: "POST",
          body: formData,
        });
        if (!response.ok) {
          throw new Error(await response.text() || `Upload failed (${response.status}).`);
        }
        onCaptured(`Your ${mode} was submitted to the room.`);
      }
      close();
    } catch (error) {
      console.error("Capture submission failed.", error);
      setFileError(
        error instanceof Error ? error.message : "Unable to capture this item.",
      );
    } finally {
      setIsUploading(false);
    }
  };

  const steps: CaptureStep[] = ["input", "context", "contemplation"];
  const currentStep = steps.indexOf(step);
  const selectedRoom = rooms.find((room) => room.id === roomId);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Capture an artifact"
    >
      <button
        type="button"
        aria-label="Close capture dialog"
        onClick={close}
        className="absolute inset-0 cursor-pointer bg-[var(--muse-bg)]/95 backdrop-blur-3xl"
      />
      <div className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-[2.5rem] border border-[var(--muse-border)] bg-[var(--muse-surface)] p-6 shadow-2xl sm:rounded-[3rem] sm:p-12 md:p-16">
        {isScanning && (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-1 animate-pulse bg-canvas-primary blur-md" />
        )}
        <button
          type="button"
          onClick={close}
          aria-label="Close capture dialog"
          className="absolute right-5 top-5 z-20 rounded-2xl p-3 text-[var(--muse-muted)] transition-all hover:bg-[var(--muse-surface-soft)] hover:text-[var(--muse-text)] sm:right-8 sm:top-8"
        >
          <Icons.X size={24} />
        </button>
        {step !== "input" && (
          <button
            type="button"
            onClick={() => setStep(step === "context" ? "input" : "context")}
            aria-label="Go to previous capture step"
            className="absolute left-5 top-5 z-20 flex items-center gap-2 rounded-2xl p-3 text-[var(--muse-muted)] transition-all hover:bg-[var(--muse-surface-soft)] hover:text-[var(--muse-text)] sm:left-8 sm:top-8"
          >
            <Icons.ArrowLeft size={20} />
            <span className="hidden text-[10px] font-bold uppercase tracking-widest sm:inline">
              Back
            </span>
          </button>
        )}

        <div className="mb-8 flex justify-center gap-3 sm:mb-10">
          {steps.map((_, index) => (
            <span
              key={index}
              className={`h-1 w-12 rounded-full transition-all duration-700 ${
                index <= currentStep
                  ? "bg-canvas-primary"
                  : "bg-[var(--muse-border)]"
              }`}
            />
          ))}
        </div>

        <div className="flex min-h-[300px] flex-col justify-center">
          {step === "input" && (
            <div className="space-y-8 animate-in fade-in duration-300 sm:space-y-10">
              <div className="space-y-4 text-center">
                <h2
                  className="text-4xl font-bold leading-tight tracking-tight text-[var(--muse-text)] md:text-5xl"
                >
                  Capture the <span className="text-canvas-primary">Essence.</span>
                </h2>
                <p className="font-serif text-lg italic leading-relaxed text-[var(--muse-muted)]">
                  What artifact has entered your field of vision?
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {modes.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => {
                      setMode(option.id);
                      setSelectedFile(null);
                      setFileError("");
                    }}
                    aria-pressed={mode === option.id}
                    className={`rounded-3xl border px-4 py-2 text-xs font-bold uppercase tracking-widest transition-all ${
                      mode === option.id
                        ? "border-transparent bg-canvas-primary text-black"
                        : "border-[var(--muse-border)] bg-[var(--muse-surface)] text-[var(--muse-muted)] hover:border-white/20"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <div className="group relative mx-auto max-w-lg">
                {mode === "url"
                  ? (
                    <>
                      <div className="absolute inset-x-0 bottom-0 h-0.5 bg-[var(--muse-border)] transition-colors group-focus-within:bg-canvas-primary" />
                      <input
                        ref={inputRef}
                        type="text"
                        autoFocus
                        value={url}
                        placeholder="Paste a URL or a deep thought..."
                        onChange={(event) => setUrl(event.currentTarget.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") next();
                        }}
                        className="w-full border-0 bg-transparent p-6 text-center font-sans text-2xl text-[var(--muse-text)] outline-none placeholder-[var(--muse-border)]"
                      />
                      <Icons.Link2
                        size={18}
                        className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--muse-muted)]"
                      />
                    </>
                  )
                  : (
                    <>
                      <button
                        type="button"
                        onClick={() => inputRef.current?.click()}
                        className="w-full rounded-3xl border border-[var(--muse-border)] bg-[var(--muse-surface)] px-6 py-6 text-left text-[var(--muse-text)] transition-all hover:border-white/20"
                      >
                        <span className="flex items-center justify-between gap-4">
                          <span className="space-y-2">
                            <span className="block text-sm font-bold">
                              {selectedFile?.name ?? `Select a ${mode}`}
                            </span>
                            <span className="block text-xs text-[var(--muse-muted)]">
                              {selectedFile?.type || `Choose a ${mode} file to upload`}
                            </span>
                          </span>
                          <Icons.Upload size={20} className="text-[var(--muse-muted)]" />
                        </span>
                      </button>
                      <input
                        ref={inputRef}
                        type="file"
                        accept={mode === "document"
                          ? ".pdf,.doc,.docx,.xlsx,.csv,.txt"
                          : mode === "photo"
                          ? "image/*"
                          : mode === "video"
                          ? "video/*"
                          : "audio/*"}
                        capture={mode === "photo" || mode === "video"
                          ? "environment"
                          : mode === "audio"
                          ? "user"
                          : undefined}
                        className="hidden"
                        onChange={(event) =>
                          setSelectedFile(event.currentTarget.files?.[0] ?? null)}
                      />
                    </>
                  )}
              </div>
              {fileError && (
                <p role="alert" className="text-center text-sm text-rose-400">
                  {fileError}
                </p>
              )}
              <div className="flex justify-center pt-2 sm:pt-8">
                <button
                  type="button"
                  onClick={next}
                  disabled={isScanning || isUploading ||
                    (mode === "url" ? !url.trim() : !selectedFile)}
                  className="flex items-center gap-3 rounded-3xl bg-[var(--muse-text)] px-8 py-5 text-[11px] font-bold uppercase tracking-widest text-[var(--muse-bg)] shadow-[0_20px_40px_rgba(0,0,0,0.15)] transition-all hover:-translate-y-1 active:scale-95 disabled:translate-y-0 disabled:opacity-30 sm:px-10"
                >
                  {isScanning ? "Scanning Artifact..." : "Analyze Resonance"}
                  {!isScanning && <Icons.Aperture size={16} className="text-canvas-primary" />}
                </button>
              </div>
            </div>
          )}

          {step === "context" && (
            <div className="space-y-8 animate-in fade-in duration-300 sm:space-y-10">
              <div className="space-y-4 text-center">
                <div className="mb-6 flex justify-center">
                  <span className="flex items-center gap-3 rounded-full border border-canvas-primary/20 bg-canvas-primary/10 px-5 py-2 text-[10px] font-bold uppercase tracking-widest text-canvas-primary">
                    <Icons.Check size={14} /> Resonance Verified
                  </span>
                </div>
                <h2 className="text-3xl font-bold leading-tight tracking-tight text-[var(--muse-text)] sm:text-4xl">
                  Where does this{" "}
                  <span className="font-serif italic text-[var(--muse-muted)]">belong?</span>
                </h2>
                <p className="font-serif text-lg italic leading-relaxed text-[var(--muse-muted)]">
                  Choose a Room or create a new thematic anchor.
                </p>
              </div>
              {!isAddingRoom
                ? (
                  <div className="flex h-[220px] gap-4 overflow-x-auto px-2 py-2 sm:px-4">
                    {rooms.map((room) => (
                      <button
                        key={room.id}
                        type="button"
                        onClick={() => setRoomId(room.id)}
                        aria-pressed={roomId === room.id}
                        className={`group flex w-40 shrink-0 cursor-pointer flex-col items-center gap-4 rounded-4xl border p-6 transition-all sm:w-44 ${
                          roomId === room.id
                            ? "border-canvas-primary bg-canvas-primary/10 shadow-[0_0_30px_rgba(99,102,241,0.2)]"
                            : "border-[var(--muse-border)] bg-[var(--muse-surface-soft)] hover:border-[var(--muse-text)]/20"
                        }`}
                      >
                        <span
                          className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
                            roomId === room.id
                              ? "text-white"
                              : "text-[var(--muse-muted)] group-hover:text-[var(--muse-text)]"
                          }`}
                          style={{ backgroundColor: room.customThemeHex ?? undefined }}
                        >
                          <Icons.Layout size={18} />
                        </span>
                        <span className="text-center text-[10px] font-bold uppercase leading-tight tracking-widest text-[var(--muse-text)]">
                          {room.name}
                        </span>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setIsAddingRoom(true)}
                      className="flex w-40 shrink-0 cursor-pointer flex-col items-center justify-center gap-4 rounded-4xl border border-dashed border-[var(--muse-border)] p-6 transition-all hover:border-canvas-primary/40 hover:bg-canvas-primary/5 sm:w-44"
                    >
                      <span className="flex h-10 w-10 items-center justify-center rounded-full border border-dashed border-[var(--muse-border)]">
                        <Icons.Plus size={18} className="text-[var(--muse-muted)]" />
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--muse-muted)]">
                        New Room
                      </span>
                    </button>
                  </div>
                )
                : (
                  <div className="mx-auto max-w-md space-y-6 rounded-[2.5rem] border border-[var(--muse-border)] bg-[var(--muse-surface-soft)] p-6 sm:p-8">
                    <div className="space-y-2">
                      <label
                        htmlFor="capture-room-name"
                        className="ml-4 text-[10px] font-bold uppercase tracking-widest text-[var(--muse-muted)]"
                      >
                        Room Identity
                      </label>
                      <input
                        id="capture-room-name"
                        autoFocus
                        value={newRoomName}
                        onChange={(event) => setNewRoomName(event.currentTarget.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") void createRoom();
                        }}
                        placeholder="e.g. Digital Ephemera"
                        className="w-full rounded-3xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-5 text-lg text-[var(--muse-text)] outline-none transition-all placeholder-[var(--muse-muted)] focus:border-canvas-primary"
                      />
                    </div>
                    <div className="flex gap-2 rounded-3xl bg-[var(--muse-surface)] p-1">
                      {[false, true].map((isPublic) => (
                        <button
                          key={String(isPublic)}
                          type="button"
                          onClick={() => setNewRoomIsPublic(isPublic)}
                          aria-pressed={newRoomIsPublic === isPublic}
                          className={`flex flex-1 items-center justify-center gap-2 rounded-2xl py-3 transition-all ${
                            newRoomIsPublic === isPublic
                              ? "bg-[var(--muse-surface-soft)] text-[var(--muse-text)] shadow-lg"
                              : "text-[var(--muse-muted)]"
                          }`}
                        >
                          {isPublic ? <Icons.Globe size={14} /> : <Icons.Lock size={14} />}
                          <span className="text-[9px] font-bold uppercase tracking-widest">
                            {isPublic ? "Public Hub" : "Solo Vault"}
                          </span>
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => setIsAddingRoom(false)}
                        className="flex-1 rounded-2xl border border-[var(--muse-border)] py-4 text-[10px] font-bold uppercase tracking-widest text-[var(--muse-muted)] transition-all hover:text-[var(--muse-text)]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void createRoom()}
                        disabled={!newRoomName.trim()}
                        className="flex-[2] rounded-2xl bg-canvas-primary py-4 text-[10px] font-bold uppercase tracking-widest text-white shadow-lg shadow-canvas-primary/20 transition-all hover:-translate-y-0.5 disabled:opacity-30"
                      >
                        Establish Room
                      </button>
                    </div>
                  </div>
                )}
              {fileError && (
                <p role="alert" className="text-center text-sm text-rose-400">
                  {fileError}
                </p>
              )}
              <div className="flex justify-center pt-2 sm:pt-8">
                <button
                  type="button"
                  onClick={next}
                  disabled={!roomId}
                  className="group flex items-center gap-3 rounded-3xl bg-[var(--muse-text)] px-8 py-5 text-[11px] font-bold uppercase tracking-widest text-[var(--muse-bg)] shadow-[0_20px_40px_rgba(0,0,0,0.15)] transition-all hover:-translate-y-1 active:scale-95 disabled:opacity-30 sm:px-10"
                >
                  Anchor Context
                  <Icons.ChevronRight size={16} className="transition-transform group-hover:translate-x-1" />
                </button>
              </div>
            </div>
          )}

          {step === "contemplation" && (
            <div className="space-y-8 animate-in fade-in duration-300 sm:space-y-10">
              <div className="space-y-4 text-center">
                <h2 className="text-3xl font-bold leading-tight tracking-tight text-[var(--muse-text)] sm:text-4xl">
                  A Breath for{" "}
                  <span className="text-canvas-accent">Contemplation.</span>
                </h2>
                <p className="font-serif text-lg italic leading-relaxed text-[var(--muse-muted)]">
                  {selectedRoom
                    ? `Why does this resonance belong in ${selectedRoom.name}?`
                    : "Why did this resonance matter to you?"}
                </p>
              </div>
              <div className="group relative mx-auto max-w-lg">
                <textarea
                  autoFocus
                  value={note}
                  onChange={(event) => setNote(event.currentTarget.value)}
                  placeholder="Your silent thoughts go here..."
                  className="min-h-[140px] w-full rounded-[2rem] border border-[var(--muse-border)] bg-[var(--muse-surface-soft)] p-8 font-serif text-lg italic text-[var(--muse-text)] outline-none transition-all placeholder-[var(--muse-muted)] focus:border-canvas-accent/40"
                />
              </div>
              {fileError && (
                <p role="alert" className="text-center text-sm text-rose-400">
                  {fileError}
                </p>
              )}
              <div className="flex justify-center pt-2 sm:pt-8">
                <button
                  type="button"
                  onClick={() => void commit()}
                  disabled={isUploading}
                  className="group flex items-center gap-4 rounded-[2rem] bg-canvas-primary px-10 py-6 text-[11px] font-bold uppercase tracking-widest text-white shadow-[0_25px_50px_rgba(99,102,241,0.3)] transition-all hover:-translate-y-1 active:scale-95 disabled:opacity-50 sm:px-12"
                >
                  <Icons.Zap size={18} className="fill-white" />
                  {isUploading ? "Committing..." : "Commit to Muse"}
                </button>
              </div>
            </div>
          )}
        </div>
        <span className="pointer-events-none absolute -bottom-10 -left-10 h-40 w-40 rounded-full bg-canvas-primary/10 blur-[60px]" />
        <span className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-canvas-accent/10 blur-[60px]" />
      </div>
    </div>
  );
}
