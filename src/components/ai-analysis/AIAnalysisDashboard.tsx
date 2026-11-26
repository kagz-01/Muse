import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  Brain,
  CheckCircle2,
  Info,
  LoaderCircle,
  Play,
  RotateCcw,
  Sparkles,
  Zap,
} from "lucide-react";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export default function AIAnalysisDashboard() {
  const [text, setText] = useState("");
  const [question, setQuestion] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(0);

  const runAnalysis = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const recentText = text.trim();
    if (!recentText || isAnalyzing) return;

    setError("");
    setQuestion("");
    setProgress(0);
    setIsAnalyzing(true);

    try {
      const response = await fetch("/api/ai/socratic", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userName: "Muse",
          recentText,
          contextItems: [],
        }),
      });
      const payload: unknown = await response.json();

      if (!response.ok) {
        let message = `Analysis request failed (${response.status}).`;
        if (isRecord(payload)) {
          if (typeof payload.details === "string") message = payload.details;
          else if (typeof payload.error === "string") message = payload.error;
        }
        throw new Error(message);
      }

      if (
        !isRecord(payload) ||
        typeof payload.question !== "string" ||
        !payload.question.trim()
      ) {
        throw new Error("The AI service returned no Socratic question.");
      }

      setQuestion(payload.question.trim());
      setProgress(100);
    } catch (analysisError) {
      setError(
        analysisError instanceof Error
          ? analysisError.message
          : "Analysis failed. Please try again.",
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const resetAnalysis = () => {
    setQuestion("");
    setError("");
    setProgress(0);
  };

  return (
    <main className="min-h-screen bg-[var(--muse-bg)] pb-28 text-[var(--muse-text)]">
      <div className="mx-auto max-w-4xl px-4 pt-6 sm:px-6 sm:pt-8">
        <div className="mb-10">
          <div className="mb-4 flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[var(--muse-accent)] to-[var(--muse-accent-dark)]">
              <Zap size={32} className="text-white" />
            </div>
            <div>
              <h1 className="text-4xl font-bold sm:text-5xl">AI Analysis</h1>
              <p className="mt-2 text-sm text-[var(--muse-muted)] sm:text-base">
                Explore a reflection with a focused Socratic question
              </p>
            </div>
          </div>
        </div>

        <section
          className="mb-8 rounded-2xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-5 sm:p-6"
          aria-live="polite"
        >
          <div className="mb-5 flex items-center gap-3">
            <div className={`rounded-lg p-3 text-white ${
              isAnalyzing
                ? "bg-gradient-to-br from-blue-500 to-purple-500"
                : question
                ? "bg-gradient-to-br from-green-500 to-emerald-500"
                : "bg-gradient-to-br from-slate-500 to-slate-600"
            }`}>
              {isAnalyzing
                ? <LoaderCircle size={20} className="animate-spin" />
                : question
                ? <CheckCircle2 size={20} />
                : <Brain size={20} />}
            </div>
            <div>
              <h2 className="font-semibold">
                {isAnalyzing
                  ? "Generating a Socratic question..."
                  : question
                  ? "Analysis complete"
                  : "Ready"}
              </h2>
              <p className="text-xs text-[var(--muse-muted)]">
                {isAnalyzing
                  ? "Muse is exploring the reflection you shared"
                  : question
                  ? "A question to help you examine the thought further"
                  : "Share a reflection to begin"}
              </p>
            </div>
          </div>

          {progress > 0 && (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs text-[var(--muse-muted)]">
                  Analysis Progress
                </span>
                <span className="text-xs font-bold text-[var(--muse-accent)]">{progress}%</span>
              </div>
              <div
                className="h-2 w-full overflow-hidden rounded-full bg-[var(--muse-bg)]"
                role="progressbar"
                aria-label="Analysis progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress}
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-500 to-purple-500 transition-all duration-500"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {!isAnalyzing && !question && !error && (
            <p className="py-3 text-center text-sm text-[var(--muse-muted)]">
              Add a reflection below to generate a Socratic question
            </p>
          )}
        </section>

        <form
          onSubmit={runAnalysis}
          className="mb-8 rounded-2xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-5 sm:p-6"
        >
          <label htmlFor="analysis-reflection" className="mb-3 block text-sm font-medium">
            Reflection to explore
          </label>
          <textarea
            id="analysis-reflection"
            value={text}
            onChange={(event) => setText(event.currentTarget.value)}
            rows={6}
            className="w-full resize-y rounded-xl border border-[var(--muse-border)] bg-[var(--muse-bg)] p-4 text-sm outline-none transition focus:border-[var(--muse-accent)]"
            placeholder="Paste a signal or reflection..."
            required
            disabled={isAnalyzing}
          />
          {error && (
            <div
              className="mt-4 flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300"
              role="alert"
            >
              <AlertCircle size={18} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={!text.trim() || isAnalyzing}
              className="flex items-center gap-2 rounded-lg bg-[var(--muse-accent)] px-6 py-3 font-medium text-white transition-colors hover:bg-[var(--muse-accent-bright)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isAnalyzing
                ? <><LoaderCircle size={16} className="animate-spin" /> Analyzing...</>
                : <><Play size={16} /> {question || error ? "Run Again" : "Analyze"}</>}
            </button>
            {(question || error || progress > 0) && (
              <button
                type="button"
                onClick={resetAnalysis}
                disabled={isAnalyzing}
                className="flex items-center gap-2 rounded-lg border border-[var(--muse-border)] px-6 py-3 text-[var(--muse-muted)] transition-colors hover:bg-[var(--muse-surface-soft)] disabled:opacity-50"
              >
                <RotateCcw size={16} />
                Reset
              </button>
            )}
          </div>
        </form>

        {question && (
          <section className="mb-8 rounded-2xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-6 sm:p-8">
            <div className="mb-4 flex items-center gap-2">
              <Sparkles size={20} className="text-[var(--muse-accent)]" />
              <h2 className="font-semibold">Socratic Insight</h2>
            </div>
            <blockquote className="border-l-2 border-[var(--muse-accent)] pl-5 font-serif text-xl leading-relaxed sm:text-2xl">
              {question}
            </blockquote>
          </section>
        )}

        <aside className="rounded-2xl border border-[var(--muse-accent)]/20 bg-[var(--muse-accent)]/10 p-6">
          <div className="flex gap-4">
            <Info size={24} className="mt-1 shrink-0 text-[var(--muse-accent)]" />
            <div>
              <h2 className="mb-2 font-semibold">How AI Analysis Works</h2>
              <ul className="space-y-2 text-sm text-[var(--muse-muted)]">
                <li className="flex gap-2">
                  <span className="text-[var(--muse-accent)]">•</span>
                  <span>Your reflection is sent to Muse’s Socratic guide for analysis.</span>
                </li>
                <li className="flex gap-2">
                  <span className="text-[var(--muse-accent)]">•</span>
                  <span>The response is one focused question to encourage deeper reflection.</span>
                </li>
                <li className="flex gap-2">
                  <span className="text-[var(--muse-accent)]">•</span>
                  <span>Pattern maps, blueprint matches, and collaborator recommendations are not available in this TanStack flow yet.</span>
                </li>
              </ul>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
