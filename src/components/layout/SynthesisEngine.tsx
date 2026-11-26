import * as Icons from "lucide-react";

export default function SynthesisEngine({
  onCapture,
}: {
  onCapture: () => void;
}) {
  return (
    <div className="fixed bottom-24 right-6 z-[80] flex flex-col items-center gap-3">
      <a
        href="/streaks"
        title="Cognitive Momentum"
        aria-label="Cognitive Momentum"
        className="flex h-10 w-10 items-center justify-center rounded-full border border-orange-500/30 bg-gradient-to-br from-orange-500/20 to-rose-500/10 text-orange-400 shadow-[inset_0_2px_8px_rgba(255,255,255,0.1),0_0_12px_rgba(249,115,22,0.3)] backdrop-blur-xl transition-all duration-300 hover:scale-110 hover:bg-orange-500/20 hover:shadow-[0_0_20px_rgba(249,115,22,0.5)] active:scale-95"
      >
        <Icons.Flame size={18} />
      </a>
      <a
        href="/mirror"
        title="Mirror Insights"
        aria-label="Mirror Insights"
        className="flex h-12 w-12 items-center justify-center rounded-full border border-[var(--muse-border)] bg-gradient-to-tr from-[var(--muse-surface)] via-[var(--muse-overlay)] to-canvas-primary/20 text-[var(--muse-text)] opacity-90 shadow-[inset_0_4px_10px_rgba(255,255,255,0.1),0_0_15px_rgba(var(--muse-accent-rgb),0.2)] backdrop-blur-xl transition-all duration-300 hover:scale-110 hover:bg-[var(--muse-surface-soft)] hover:opacity-100 hover:shadow-[0_0_20px_rgba(var(--muse-accent-rgb),0.4)] active:scale-95"
      >
        <Icons.Gauge size={20} />
      </a>
      <button
        type="button"
        onClick={onCapture}
        title="Remember / Synthesize Link"
        aria-label="Remember or synthesize a link"
        className="group relative flex h-14 w-14 items-center justify-center overflow-hidden rounded-full border border-canvas-primary/50 bg-canvas-primary text-white opacity-90 shadow-[0_0_15px_rgba(var(--muse-accent-rgb),0.4)] backdrop-blur-md transition-all duration-300 hover:scale-110 hover:brightness-110 hover:opacity-100 hover:shadow-[0_0_25px_rgba(var(--muse-accent-rgb),0.6)] active:scale-95"
      >
        <Icons.Plus size={22} className="relative z-10 drop-shadow-md" />
        <span className="pointer-events-none absolute inset-0 rounded-full bg-white/20 opacity-0 blur-xl transition-opacity duration-300 group-hover:opacity-100" />
      </button>
    </div>
  );
}
