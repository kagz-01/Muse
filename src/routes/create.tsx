import { createFileRoute } from "@tanstack/react-router";
import { ArrowRight, Check, Link2, LoaderCircle, Sparkles } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

type RoomOption = { id: string; name: string };
type LinkMetadata = {
  title: string;
  description: string;
  url: string;
  source: string;
  image?: string;
  favicon?: string;
  type?: string;
};
type SavedArtifact = { id: string; title: string; roomId: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isRoomOption(value: unknown): value is RoomOption {
  return isRecord(value) && typeof value.id === "string" &&
    typeof value.name === "string";
}

function parseLinkMetadata(value: unknown): LinkMetadata | null {
  if (
    !isRecord(value) ||
    typeof value.title !== "string" ||
    typeof value.description !== "string" ||
    typeof value.url !== "string" ||
    typeof value.source !== "string"
  ) {
    return null;
  }
  return {
    title: value.title,
    description: value.description,
    url: value.url,
    source: value.source,
    ...(typeof value.image === "string" ? { image: value.image } : {}),
    ...(typeof value.favicon === "string" ? { favicon: value.favicon } : {}),
    ...(typeof value.type === "string" ? { type: value.type } : {}),
  };
}

function responseError(value: unknown, fallback: string): string {
  return isRecord(value) && typeof value.error === "string"
    ? value.error
    : fallback;
}

export const Route = createFileRoute("/create")({
  component: CreatePage,
});

function CreatePage() {
  const [rooms, setRooms] = useState<RoomOption[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState("");
  const [url, setUrl] = useState("");
  const [metadata, setMetadata] = useState<LinkMetadata | null>(null);
  const [savedArtifact, setSavedArtifact] = useState<SavedArtifact | null>(null);
  const [isLoadingRooms, setIsLoadingRooms] = useState(true);
  const [isParsing, setIsParsing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [roomsError, setRoomsError] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const session = await fetch("/api/auth/session", {
          credentials: "same-origin",
          signal: controller.signal,
        });
        if (session.status === 401) {
          globalThis.location.replace("/");
          return;
        }
        if (!session.ok) throw new Error("Unable to verify your session.");

        const response = await fetch("/api/rooms", {
          credentials: "same-origin",
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(await response.text() || "Unable to load rooms.");
        }
        const result: unknown = await response.json();
        if (!Array.isArray(result) || !result.every(isRoomOption)) {
          throw new Error("The room list returned an invalid response.");
        }
        if (!controller.signal.aborted) {
          setRooms(result);
          setSelectedRoomId((current) => current || result[0]?.id || "");
        }
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setRoomsError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load rooms.",
          );
        }
      } finally {
        if (!controller.signal.aborted) setIsLoadingRooms(false);
      }
    })();
    return () => controller.abort();
  }, []);

  const parseLink = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSavedArtifact(null);
    setMetadata(null);
    setIsParsing(true);
    try {
      const response = await fetch("/api/synthesis/parse", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim() }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(responseError(result, "Unable to preview this link."));
      }
      const parsed = parseLinkMetadata(result);
      if (!parsed) throw new Error("The link preview returned invalid metadata.");
      setMetadata(parsed);
    } catch (parseError) {
      setError(
        parseError instanceof Error
          ? parseError.message
          : "Unable to preview this link.",
      );
    } finally {
      setIsParsing(false);
    }
  };

  const saveArtifact = async () => {
    if (!metadata || !selectedRoomId) return;

    setError("");
    setSavedArtifact(null);
    setIsSaving(true);
    try {
      const response = await fetch("/api/synthesis/create-artifact", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ metadata, roomId: selectedRoomId }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(responseError(result, "Unable to save this artifact."));
      }
      if (
        !isRecord(result) ||
        typeof result.id !== "string" ||
        typeof result.title !== "string" ||
        typeof result.roomId !== "string"
      ) {
        throw new Error("The save response was invalid.");
      }
      setSavedArtifact({
        id: result.id,
        title: result.title,
        roomId: result.roomId,
      });
      setMetadata(null);
      setUrl("");
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save this artifact.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <main className="min-h-screen bg-[var(--muse-bg)] px-5 py-8 text-[var(--muse-text)] md:px-10 md:py-12">
      <div className="mx-auto max-w-5xl">
        <a
          href="/dashboard"
          className="text-xs uppercase tracking-widest text-[var(--muse-muted)] hover:text-[var(--muse-text)]"
        >
          ← Muse
        </a>

        <header className="mt-8 border-b border-[var(--muse-border)] pb-8">
          <p className="inline-flex items-center gap-2 rounded-full border border-[var(--muse-border)] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--muse-muted)]">
            <Sparkles size={14} aria-hidden="true" />
            Synthesis Hub
          </p>
          <h1 className="mt-5 text-4xl font-semibold md:text-5xl">
            Create with intention
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muse-muted)] md:text-base">
            Preview a link, then save it as an artifact in one of your rooms.
            Link details use Muse&apos;s current metadata parser.
          </p>
        </header>

        <section
          aria-labelledby="link-capture-title"
          className="mt-8 rounded-3xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-5 md:p-8"
        >
          <h2 id="link-capture-title" className="text-xl font-semibold">
            Capture a link
          </h2>
          <form onSubmit={parseLink} className="mt-5">
            <label
              htmlFor="synthesis-url"
              className="mb-2 block text-sm text-[var(--muse-muted)]"
            >
              Link URL
            </label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl border border-[var(--muse-border)] bg-[var(--muse-bg)] px-4">
                <Link2
                  size={18}
                  className="shrink-0 text-[var(--muse-muted)]"
                  aria-hidden="true"
                />
                <input
                  id="synthesis-url"
                  type="url"
                  required
                  value={url}
                  onChange={(event) => {
                    setUrl(event.currentTarget.value);
                    setMetadata(null);
                    setSavedArtifact(null);
                  }}
                  placeholder="https://example.com/article"
                  className="min-w-0 flex-1 bg-transparent py-4 text-sm outline-none placeholder:text-[var(--muse-muted)]"
                />
              </div>
              <button
                type="submit"
                disabled={!url.trim() || isParsing}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[var(--muse-text)] px-5 text-sm font-semibold text-[var(--muse-bg)] transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isParsing
                  ? <LoaderCircle size={16} className="animate-spin" />
                  : <ArrowRight size={16} />}
                {isParsing ? "Previewing…" : "Preview link"}
              </button>
            </div>
          </form>

          {(error || roomsError) && (
            <p role="alert" className="mt-4 rounded-xl bg-red-500/10 p-3 text-sm text-red-300">
              {error || roomsError}
            </p>
          )}

          {metadata && (
            <div className="mt-6 rounded-2xl border border-[var(--muse-border)] p-5">
              <p className="text-xs font-bold uppercase tracking-widest text-[var(--muse-muted)]">
                Link preview
              </p>
              <h3 className="mt-3 text-xl font-semibold">{metadata.title}</h3>
              <p className="mt-2 text-sm leading-6 text-[var(--muse-muted)]">
                {metadata.description}
              </p>
              <p className="mt-3 break-all text-xs text-[var(--muse-muted)]">
                {metadata.source} · {metadata.url}
              </p>

              <div className="mt-6 grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                <div>
                  <label
                    htmlFor="artifact-room"
                    className="mb-2 block text-sm text-[var(--muse-muted)]"
                  >
                    Save to room
                  </label>
                  {rooms.length > 0
                    ? (
                      <select
                        id="artifact-room"
                        value={selectedRoomId}
                        onChange={(event) =>
                          setSelectedRoomId(event.currentTarget.value)}
                        disabled={isLoadingRooms || isSaving}
                        className="min-h-12 w-full rounded-xl border border-[var(--muse-border)] bg-[var(--muse-bg)] px-3 text-sm"
                      >
                        {rooms.map((room) => (
                          <option key={room.id} value={room.id}>
                            {room.name}
                          </option>
                        ))}
                      </select>
                    )
                    : roomsError
                    ? <p className="text-sm text-red-300">{roomsError}</p>
                    : (
                      <p className="text-sm text-[var(--muse-muted)]">
                        {isLoadingRooms
                          ? "Loading rooms…"
                          : (
                            <>
                              Create a room before saving this artifact.{" "}
                              <a
                                href="/rooms"
                                className="underline underline-offset-4"
                              >
                                Go to rooms
                              </a>
                            </>
                          )}
                      </p>
                    )}
                </div>
                <button
                  type="button"
                  onClick={saveArtifact}
                  disabled={!selectedRoomId || isLoadingRooms || isSaving}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[var(--muse-accent)] px-5 text-sm font-semibold text-white transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSaving
                    ? <LoaderCircle size={16} className="animate-spin" />
                    : <Check size={16} />}
                  {isSaving ? "Saving…" : "Save artifact"}
                </button>
              </div>
            </div>
          )}

          {savedArtifact && (
            <p
              role="status"
              className="mt-4 rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-300"
            >
              Saved “{savedArtifact.title}”.{" "}
              <a
                href={`/rooms/${encodeURIComponent(savedArtifact.roomId)}`}
                className="font-semibold underline underline-offset-4"
              >
                Open room
              </a>
            </p>
          )}
        </section>

        <section aria-label="Other ways to create" className="mt-8">
          <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--muse-muted)]">
            Continue creating
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {[
              {
                href: "/rooms",
                title: "Rooms",
                text: "Gather artifacts and context.",
              },
              {
                href: "/journal",
                title: "Journal",
                text: "Capture a private reflection.",
              },
              {
                href: "/threads",
                title: "Threads",
                text: "Connect ideas into synthesis.",
              },
            ].map((item) => (
              <a
                key={item.title}
                href={item.href}
                className="group rounded-2xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-5 transition-colors hover:border-[var(--muse-accent)]"
              >
                <span className="flex items-center justify-between">
                  <span className="text-lg font-semibold">{item.title}</span>
                  <ArrowRight
                    size={16}
                    className="text-[var(--muse-muted)] transition-transform group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </span>
                <span className="mt-2 block text-sm text-[var(--muse-muted)]">
                  {item.text}
                </span>
              </a>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
