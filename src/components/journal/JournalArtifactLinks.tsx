import { useMemo, useState } from "react";
import { BookOpen, GitCommit, Link2, Search, Trash2, X } from "lucide-react";
import type { LinkedJournalArtifact } from "../../server/journal";

export interface JournalArtifactOption {
  id: string;
  title: string;
}

interface JournalArtifactLinksProps {
  artifacts: LinkedJournalArtifact[];
  rooms: JournalArtifactOption[];
  threads: JournalArtifactOption[];
  onChange: (artifacts: LinkedJournalArtifact[]) => void;
}

export function JournalArtifactLinks({
  artifacts,
  rooms,
  threads,
  onChange,
}: JournalArtifactLinksProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"rooms" | "threads">("rooms");
  const [search, setSearch] = useState("");
  const options = activeTab === "rooms" ? rooms : threads;
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return query
      ? options.filter((item) => item.title.toLowerCase().includes(query))
      : options;
  }, [options, search]);

  const addArtifact = (option: JournalArtifactOption) => {
    if (artifacts.some((artifact) => artifact.id === option.id)) return;
    onChange([
      ...artifacts,
      {
        id: option.id,
        type: activeTab === "rooms" ? "room" : "thread",
        title: option.title,
        linkedAt: Date.now(),
      },
    ]);
    setIsOpen(false);
    setSearch("");
  };

  return (
    <>
      {artifacts.length > 0 && (
        <div className="mb-3 space-y-3">
          <div className="flex items-center gap-2">
            <Link2 size={16} className="text-canvas-primary" />
            <h3 className="text-sm font-semibold text-white">Connected Artifacts</h3>
            <span className="text-xs text-white/60">{artifacts.length}</span>
          </div>
          <div className="space-y-2">
            {artifacts.map((artifact) => (
              <div
                key={`${artifact.type}:${artifact.id}`}
                className="group flex items-center justify-between rounded-xl border border-white/10 bg-white/5 p-3 transition-all hover:bg-white/10"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                    artifact.type === "room"
                      ? "bg-gradient-to-br from-indigo-500 to-purple-600"
                      : "bg-gradient-to-br from-cyan-500 to-blue-600"
                  }`}>
                    {artifact.type === "room"
                      ? <BookOpen size={18} className="text-white" />
                      : <GitCommit size={18} className="text-white" />}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-medium text-white">{artifact.title}</p>
                    <p className="text-xs text-white/50">
                      {artifact.type === "room" ? "Room" : "Thread"}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${artifact.title} link`}
                  onClick={() =>
                    onChange(artifacts.filter((item) => item.id !== artifact.id))}
                  className="rounded-lg p-2 opacity-100 transition-all hover:bg-red-500/20 md:opacity-0 md:group-hover:opacity-100"
                >
                  <Trash2 size={16} className="text-red-400" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <button
        type="button"
        aria-label="Link artifact"
        onClick={() => setIsOpen(true)}
        className="text-gray-500 transition-colors hover:text-white"
      >
        <Link2 size={16} />
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="journal-artifact-selector-title"
            className="w-full max-w-md rounded-3xl border border-white/20 bg-[#141414] p-6 shadow-2xl"
          >
            <div className="mb-6 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Link2 size={20} className="text-canvas-primary" />
                <h2 id="journal-artifact-selector-title" className="text-xl font-bold text-white">
                  Link Artifact
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close artifact selector"
                onClick={() => setIsOpen(false)}
                className="rounded-full p-2 text-white/70 transition hover:bg-white/10 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mb-4 flex gap-2">
              {(["rooms", "threads"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  aria-pressed={activeTab === tab}
                  onClick={() => setActiveTab(tab)}
                  className={`flex-1 rounded-lg px-4 py-2 font-medium capitalize transition-all ${
                    activeTab === tab
                      ? "bg-canvas-primary text-white"
                      : "bg-white/10 text-white/60 hover:bg-white/20"
                  }`}
                >
                  {tab} ({tab === "rooms" ? rooms.length : threads.length})
                </button>
              ))}
            </div>

            <label className="mb-4 flex items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-3 text-white/50 focus-within:border-canvas-primary/50">
              <Search size={16} />
              <input
                value={search}
                onChange={(event) => setSearch(event.currentTarget.value)}
                placeholder="Search..."
                className="w-full bg-transparent py-2 text-white outline-none placeholder:text-white/40"
              />
            </label>

            <div className="mb-4 max-h-64 space-y-2 overflow-y-auto">
              {filtered.length === 0
                ? <p className="py-4 text-center text-white/60">No {activeTab} found</p>
                : filtered.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => addArtifact(option)}
                    disabled={artifacts.some((artifact) => artifact.id === option.id)}
                    className="w-full rounded-lg px-4 py-2 text-left text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {option.title}
                  </button>
                ))}
            </div>

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="w-full rounded-lg bg-white/10 px-4 py-2 text-white transition hover:bg-white/20"
            >
              Cancel
            </button>
          </section>
        </div>
      )}
    </>
  );
}
