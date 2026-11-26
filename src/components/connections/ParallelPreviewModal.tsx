import { useEffect, useState } from "react";
import {
  AlertCircle,
  LoaderCircle,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react";
import type { CommunityCollaborator } from "./types";

type Blueprint = {
  theme: string;
  summary: string;
  socratic_questions: string[];
};

type Props = {
  collaborator: CommunityCollaborator;
  onClose: () => void;
  onEstablishLink: () => void;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseBlueprint(value: unknown): Blueprint | null {
  let blueprint = value;
  if (typeof blueprint === "string") {
    try {
      blueprint = JSON.parse(blueprint);
    } catch {
      return null;
    }
  }
  if (!isRecord(blueprint)) return null;
  const questions = blueprint.socratic_questions;
  if (
    typeof blueprint.theme !== "string" ||
    typeof blueprint.summary !== "string" ||
    !Array.isArray(questions) ||
    !questions.every((question) => typeof question === "string")
  ) {
    return null;
  }
  return {
    theme: blueprint.theme,
    summary: blueprint.summary,
    socratic_questions: questions,
  };
}

export default function ParallelPreviewModal({
  collaborator,
  onClose,
  onEstablishLink,
}: Props) {
  const [isSynthesizing, setIsSynthesizing] = useState(true);
  const [blueprint, setBlueprint] = useState<Blueprint | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch("/api/threads/parallel", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ partnerId: collaborator.id }),
          signal: controller.signal,
        });
        if (!response.ok) {
          setError(
            (await response.text()) ||
              "Not enough public data from both users to synthesize.",
          );
          return;
        }
        const result: unknown = await response.json();
        if (
          !isRecord(result) || !isRecord(result.thread) ||
          !("ai_blueprint" in result.thread)
        ) {
          setError("The parallel preview response was invalid.");
          return;
        }
        const parsed = parseBlueprint(result.thread.ai_blueprint);
        if (!parsed) {
          setError("The parallel preview could not be read.");
          return;
        }
        setBlueprint(parsed);
      } catch {
        if (!controller.signal.aborted) {
          setError("Unable to synthesize a parallel preview. Please try again.");
        }
      } finally {
        if (!controller.signal.aborted) setIsSynthesizing(false);
      }
    })();
    return () => controller.abort();
  }, [collaborator.id]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xl animate-in fade-in duration-300">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="parallel-preview-title"
        className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[3rem] border border-white/10 bg-[#0a0a0a] p-8 shadow-2xl animate-in zoom-in-95 duration-500 md:p-12"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 h-full w-1/2 opacity-20 blur-[80px]"
          style={{ backgroundColor: collaborator.aura }}
        />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close parallel preview"
          className="absolute right-8 top-8 z-10 text-gray-500 transition-colors hover:text-white"
        >
          <X size={24} />
        </button>

        <div className="relative z-10">
          <header className="mb-8 flex items-center gap-4">
            <div className="flex -space-x-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-white/10 bg-canvas-primary/20 font-bold text-white">
                You
              </div>
              <img
                src={collaborator.avatar}
                alt={collaborator.name}
                className="h-16 w-16 rounded-2xl border-2 border-white/10 object-cover"
              />
            </div>
            <div>
              <h2
                id="parallel-preview-title"
                className="flex items-center gap-2 text-2xl font-bold tracking-tight text-white"
              >
                Parallel Preview
                <Sparkles
                  size={20}
                  style={{ color: collaborator.aura }}
                />
              </h2>
              <p className="mt-1 text-[11px] font-bold uppercase tracking-widest text-gray-500">
                Cognitive Resonance: {collaborator.matchPercentage}%
              </p>
            </div>
          </header>

          {isSynthesizing
            ? (
              <div className="flex flex-col items-center justify-center py-20 text-center">
                <LoaderCircle
                  size={32}
                  className="mb-4 animate-spin"
                  style={{ color: collaborator.aura }}
                />
                <p className="font-serif text-lg italic text-gray-400">
                  Synthesizing intersections...
                </p>
                <p className="mt-4 text-[10px] font-bold uppercase tracking-widest text-gray-600">
                  Analyzing overlapping sparks
                </p>
              </div>
            )
            : blueprint
            ? (
              <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <section className="rounded-[2rem] border border-white/10 bg-white/5 p-6">
                  <h3 className="mb-4 text-[10px] font-bold uppercase tracking-widest text-gray-500">
                    Shared Theme
                  </h3>
                  <p
                    className="font-serif text-xl font-bold italic"
                    style={{ color: collaborator.aura }}
                  >
                    {blueprint.theme}
                  </p>
                </section>

                <section className="rounded-[2rem] border border-white/10 bg-white/5 p-6">
                  <h3 className="mb-4 text-[10px] font-bold uppercase tracking-widest text-gray-500">
                    Synthesis Summary
                  </h3>
                  <p className="font-serif text-lg leading-relaxed text-gray-300">
                    {blueprint.summary}
                  </p>
                </section>

                <section className="rounded-[2rem] border border-white/10 bg-white/5 p-6">
                  <h3 className="mb-4 text-[10px] font-bold uppercase tracking-widest text-gray-500">
                    Socratic Intersection Questions
                  </h3>
                  <ul className="space-y-4">
                    {blueprint.socratic_questions.map((question, index) => (
                      <li
                        key={`${index}-${question}`}
                        className="border-l-2 pl-4 font-serif text-sm italic text-gray-400"
                        style={{ borderColor: `${collaborator.aura}50` }}
                      >
                        {question}
                      </li>
                    ))}
                  </ul>
                </section>

                <div className="flex justify-end pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onEstablishLink();
                    }}
                    className="flex cursor-pointer items-center gap-2 rounded-full bg-white px-8 py-4 text-[10px] font-bold uppercase tracking-widest text-black shadow-[0_0_20px_rgba(255,255,255,0.2)] transition-all hover:scale-105 active:scale-95"
                  >
                    <UserPlus size={14} />
                    Link Minds
                  </button>
                </div>
              </div>
            )
            : (
              <div
                role="alert"
                className="py-20 text-center"
              >
                <AlertCircle
                  size={32}
                  className="mx-auto mb-4 text-red-400"
                />
                <p className="text-gray-400">
                  {error ||
                    "Not enough public data from both users to synthesize."}
                </p>
              </div>
            )}
        </div>
      </section>
    </div>
  );
}
