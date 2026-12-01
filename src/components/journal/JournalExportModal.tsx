import { useState } from "react";
import { Download, FileCode, FileText, X } from "lucide-react";
import type { MuseJournalEntry } from "../../server/journal";

type ExportFormat = "markdown" | "pdf" | "docx";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function journalMarkdown(entry: MuseJournalEntry): string {
  const date = entry.createdAt ? new Date(entry.createdAt) : new Date();
  const context = isRecord(entry.synthesizedContext) ? entry.synthesizedContext : null;
  const synthesis = context && isRecord(context.synthesis)
    ? context.synthesis
    : context;
  const lines = [
    "# Journal Export",
    "",
    `Exported: ${new Date().toLocaleString()}`,
    "Total Entries: 1",
    "",
    "---",
    "",
    `## 1. Entry #${entry.id}`,
    "",
    `**Date:** ${date.toLocaleString()} | **Mood:** ${
      entry.mood ?? "reflective"
    } | **Visibility:** ${entry.isPublic ? "Public" : "Private"}`,
  ];

  if (entry.tags.length > 0) {
    lines.push(`**Tags:** ${entry.tags.map((tag) => `#${tag}`).join(" ")}`);
  }
  if (synthesis) {
    const sourceRoomIds = stringArray(synthesis.sourceRoomIds);
    const sourceThreadIds = stringArray(synthesis.sourceThreadIds);
    const keyInsights = stringArray(synthesis.keyInsights);
    const patterns = stringArray(synthesis.patterns);
    if (sourceRoomIds.length || sourceThreadIds.length || keyInsights.length || patterns.length) {
      lines.push("", "### Synthesis Details");
      if (sourceRoomIds.length) lines.push(`- **Source Rooms:** ${sourceRoomIds.length}`);
      if (sourceThreadIds.length) lines.push(`- **Source Threads:** ${sourceThreadIds.length}`);
      if (keyInsights.length) {
        lines.push("", "**Key Insights:**", ...keyInsights.map((insight) => `- ${insight}`));
      }
      if (patterns.length) {
        lines.push("", "**Patterns:**", ...patterns.map((pattern) => `- ${pattern}`));
      }
    }
  }
  lines.push("", entry.rawThought, "", "---", "");
  return lines.join("\n");
}

export function JournalExportModal({
  entry,
  onClose,
}: {
  entry: MuseJournalEntry;
  onClose: () => void;
}) {
  const [format, setFormat] = useState<ExportFormat>("markdown");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const wordCount = entry.rawThought.trim().split(/\s+/).filter(Boolean).length;

  const exportEntry = () => {
    setLoading(true);
    setError("");
    try {
      const date = new Date().toISOString().split("T")[0];
      const content = journalMarkdown(entry);
      const extension = format === "markdown" ? "md" : format;
      const mimeType = format === "markdown"
        ? "text/markdown"
        : format === "pdf"
        ? "application/pdf"
        : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
      const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `journal-export-${date}.${extension}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      globalThis.setTimeout(() => URL.revokeObjectURL(url), 0);
      onClose();
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : String(exportError));
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="journal-export-title"
        className="w-full max-w-md rounded-3xl border border-white/20 bg-[#141414] p-8 shadow-2xl"
      >
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-green-500 to-emerald-600">
              <Download size={20} className="text-white" />
            </div>
            <div>
              <h2 id="journal-export-title" className="text-xl font-bold text-white">Export Entry</h2>
              <p className="text-sm text-white/60">Save this entry to your device</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close export dialog"
            onClick={onClose}
            className="rounded-full p-2 transition-all hover:bg-white/10"
          >
            <X size={20} className="text-white" />
          </button>
        </div>

        <div className="mb-6">
          <p className="mb-3 text-sm font-semibold text-white">Export Format</p>
          <div className="space-y-2">
            {([
              { value: "markdown", label: "Markdown", description: "Plain text format", Icon: FileCode },
              { value: "pdf", label: "PDF Document", description: "Standard portable format", Icon: FileText },
              { value: "docx", label: "Word (DOCX)", description: "Rich text document", Icon: FileText },
            ] as const).map(({ value, label, description, Icon }) => (
              <button
                key={value}
                type="button"
                aria-pressed={format === value}
                onClick={() => setFormat(value)}
                className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-all ${
                  format === value
                    ? "border-green-500/50 bg-green-500/20"
                    : "border-white/10 bg-white/5 hover:border-white/20"
                }`}
              >
                <Icon size={20} className={format === value ? "text-green-400" : "text-white/60"} />
                <span>
                  <span className={`block font-semibold ${format === value ? "text-green-300" : "text-white"}`}>
                    {label}
                  </span>
                  <span className="block text-xs text-white/50">{description}</span>
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="mb-6 space-y-2 rounded-xl border border-white/10 bg-white/5 p-4">
          <p className="text-xs font-semibold text-white/60">EXPORT PREVIEW</p>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div>
              <p className="text-white/80">Words</p>
              <p className="text-xl font-bold text-white">{wordCount.toLocaleString()}</p>
            </div>
            <div>
              <p className="text-white/80">Visibility</p>
              <p className="text-xl font-bold text-white">{entry.isPublic ? "Public" : "Private"}</p>
            </div>
          </div>
        </div>

        {error && <p role="alert" className="mb-4 text-sm text-rose-400">{error}</p>}
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="flex-1 rounded-xl bg-white/10 px-4 py-2 text-white transition-all hover:bg-white/20 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={exportEntry}
            disabled={loading}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-green-500 to-emerald-600 px-4 py-2 font-semibold text-white transition-all hover:from-green-400 hover:to-emerald-500 disabled:opacity-50"
          >
            <Download size={16} />
            {loading ? "Exporting..." : "Export"}
          </button>
        </div>
      </section>
    </div>
  );
}
