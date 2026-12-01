import { useEffect, useState } from "react";
import * as Icons from "lucide-react";

interface SetupUser {
  id: string;
  name?: string;
  username?: string;
  avatarUrl?: string;
  bio?: string;
  location?: string;
}

interface SetupStep {
  id: string;
  label: string;
  done: boolean;
  href: string;
}

function getSetupSteps(user: SetupUser): SetupStep[] {
  return [
    {
      id: "name",
      label: "Add your name",
      done: Boolean(user.name && user.name !== "Guest"),
      href: "/settings",
    },
    {
      id: "username",
      label: "Choose a username",
      done: Boolean(user.username && user.username !== "guest"),
      href: "/settings",
    },
    {
      id: "avatar",
      label: "Upload a photo",
      done: Boolean(user.avatarUrl),
      href: "/settings",
    },
    {
      id: "bio",
      label: "Write your bio",
      done: Boolean(user.bio),
      href: "/settings",
    },
    {
      id: "location",
      label: "Set your location",
      done: Boolean(user.location?.trim()),
      href: "/settings",
    },
  ];
}

export default function SetupBanner({ user }: { user: SetupUser }) {
  const [isDismissed, setIsDismissed] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isAnimatingOut, setIsAnimatingOut] = useState(false);
  const [setupMsg, setSetupMsg] = useState(
    "Take a moment to complete your profile.",
  );
  const steps = getSetupSteps(user);
  const done = steps.filter((step) => step.done).length;
  const total = steps.length;
  const pct = Math.round((done / total) * 100);
  const complete = done === total;
  const nextStep = steps.find((step) => !step.done);

  useEffect(() => {
    try {
      setIsDismissed(
        globalThis.localStorage.getItem("muse-setup-dismissed:global") ===
          "true",
      );
    } catch (error) {
      console.error("Unable to read setup banner preference.", error);
    }

    const messages = [
      "Take a moment to complete your profile.",
      "Set up your space to start synthesizing.",
      "A complete profile helps the engine understand your context.",
      "Finish setup to unlock full platform capabilities.",
    ];
    setSetupMsg(messages[Math.floor(Math.random() * messages.length)]);
  }, []);

  const dismiss = () => {
    setIsAnimatingOut(true);
    globalThis.setTimeout(() => {
      try {
        globalThis.localStorage.setItem("muse-setup-dismissed:global", "true");
      } catch (error) {
        console.error("Unable to save setup banner preference.", error);
      }
      setIsDismissed(true);
    }, 400);
  };

  if (isDismissed) return null;

  return (
    <div
      className={`fixed left-0 right-0 top-0 z-[70] transition-all duration-400 ease-in-out ${
        isAnimatingOut
          ? "-translate-y-full opacity-0"
          : "translate-y-0 opacity-100"
      }`}
    >
      <div className="flex items-center gap-3 border-b border-[var(--muse-border)] bg-[var(--muse-surface)]/95 px-4 py-2.5 shadow-lg backdrop-blur-2xl">
        <div className="relative shrink-0">
          <svg className="h-9 w-9 -rotate-90" viewBox="0 0 36 36">
            <circle
              cx="18"
              cy="18"
              r="15"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              className="text-white/10"
            />
            <circle
              cx="18"
              cy="18"
              r="15"
              fill="none"
              strokeWidth="3"
              strokeDasharray={`${pct * 0.942} 100`}
              strokeLinecap="round"
              stroke="currentColor"
              className="text-[var(--muse-accent)] transition-all duration-700"
            />
          </svg>
          <span className="absolute inset-0 flex rotate-90 items-center justify-center text-[8px] font-bold text-[var(--muse-text)]">
            {pct}%
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-tight text-[var(--muse-text)]">
            {setupMsg}
          </p>
          <p className="truncate text-[11px] text-[var(--muse-muted)]">
            {complete
              ? "All profile steps are finished. Dismiss when you're ready."
              : `${done} of ${total} steps done${
                nextStep ? ` · Next: ${nextStep.label}` : ""
              }`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsExpanded((expanded) => !expanded)}
          className="flex shrink-0 items-center gap-1.5 rounded-lg bg-[var(--muse-accent)]/15 px-3 py-1.5 text-[11px] font-bold uppercase tracking-widest text-[var(--muse-accent)] transition-colors hover:bg-[var(--muse-accent)]/25"
        >
          Setup
          <Icons.ChevronDown
            size={12}
            className={`transition-transform duration-300 ${
              isExpanded ? "rotate-180" : ""
            }`}
          />
        </button>
        <button
          type="button"
          onClick={dismiss}
          title="Skip for now"
          aria-label="Dismiss setup banner"
          className="shrink-0 rounded-lg p-1.5 text-[var(--muse-muted)] transition-colors hover:bg-white/10 hover:text-[var(--muse-text)]"
        >
          <Icons.X size={14} />
        </button>
      </div>

      {isExpanded && (
        <div className="animate-in slide-in-from-top-2 border-b border-[var(--muse-border)] bg-[var(--muse-bg)]/98 px-4 py-4 shadow-xl backdrop-blur-2xl duration-300">
          <p className="mb-3 text-[10px] font-bold uppercase tracking-widest text-[var(--muse-muted)]">
            Your Setup Checklist
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {steps.map((step) => (
              <a
                key={step.id}
                href={step.href}
                onClick={() => setIsExpanded(false)}
                aria-disabled={step.done}
                className={`flex items-center gap-3 rounded-xl border p-3 transition-all duration-200 ${
                  step.done
                    ? "pointer-events-none border-emerald-500/20 bg-emerald-500/5 opacity-60"
                    : "border-[var(--muse-border)] bg-[var(--muse-surface)] hover:border-[var(--muse-accent)]/50 hover:bg-[var(--muse-accent)]/5"
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                    step.done
                      ? "bg-emerald-500 text-black"
                      : "bg-white/10 text-[var(--muse-muted)]"
                  }`}
                >
                  {step.done
                    ? <Icons.Check size={12} />
                    : <Icons.Circle size={12} />}
                </span>
                <span
                  className={`text-sm font-medium ${
                    step.done
                      ? "text-[var(--muse-muted)] line-through"
                      : "text-[var(--muse-text)]"
                  }`}
                >
                  {step.label}
                </span>
                {!step.done && (
                  <Icons.ArrowRight
                    size={14}
                    className="ml-auto text-[var(--muse-muted)]"
                  />
                )}
              </a>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between">
            <p className="text-[10px] text-[var(--muse-muted)]">
              You can always complete this later in Settings
            </p>
            <button
              type="button"
              onClick={dismiss}
              className="text-[10px] font-medium text-[var(--muse-muted)] underline transition-colors hover:text-[var(--muse-text)]"
            >
              Skip for now
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
