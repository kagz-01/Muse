import * as Icons from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#050505] p-6 text-center selection:bg-canvas-primary selection:text-white">
      <div className="pointer-events-none fixed inset-0 z-0 opacity-20">
        <div className="absolute inset-0 bg-gradient-radial from-rose-500/10 to-transparent blur-[120px]" />
      </div>

      <div className="relative z-10 w-full max-w-xl space-y-12">
        <div className="relative mx-auto h-32 w-32">
          <div className="absolute inset-0 animate-pulse rounded-full bg-rose-500/20 blur-3xl" />
          <div className="relative flex h-32 w-32 items-center justify-center rounded-[2.5rem] border border-rose-500/30 bg-white/5 text-rose-500 shadow-3xl">
            <Icons.AlertTriangle size={64} strokeWidth={1.5} />
          </div>
        </div>

        <div className="space-y-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.5em] text-rose-500">
            Error Protocol 404
          </p>
          <h1 className="text-5xl font-bold leading-none tracking-tighter text-white md:text-7xl">
            SIGNAL <span className="font-serif italic text-gray-700">LOST.</span>
          </h1>
          <p className="mx-auto max-w-md font-serif text-xl italic leading-relaxed text-gray-500">
            "The coordinate you requested is outside this cognitive map."
          </p>
        </div>

        <div className="flex flex-col items-center justify-center gap-6 sm:flex-row">
          <a
            href="/"
            className="flex w-full items-center justify-center gap-3 rounded-2xl bg-white px-10 py-5 text-[11px] font-bold uppercase tracking-widest text-black shadow-3xl transition-all hover:-translate-y-1 sm:w-auto"
          >
            <Icons.Home size={16} /> Return to Nexus
          </a>
          <button
            type="button"
            onClick={() => globalThis.location.reload()}
            className="flex w-full items-center justify-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-10 py-5 text-[11px] font-bold uppercase tracking-widest text-gray-400 transition-all hover:bg-white/10 hover:text-white sm:w-auto"
          >
            <Icons.RefreshCw size={16} /> Re-Sync Terminal
          </button>
        </div>
      </div>
    </div>
  );
}
