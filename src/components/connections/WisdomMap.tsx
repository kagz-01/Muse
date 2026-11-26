import { useState } from "react";
import {
  Activity,
  AlertCircle,
  Aperture,
  ArrowLeft,
  ChevronRight,
  Cpu,
  GitBranch,
  ShieldCheck,
  Sparkles,
  Waves,
  Zap,
} from "lucide-react";

type WisdomNode = {
  id: string;
  topic: string;
  x: number;
  y: number;
  radius: number;
  connectedTo: string[];
};

const nodes: WisdomNode[] = [
  { id: "w1", topic: "Civic Duty", x: 200, y: 150, radius: 60, connectedTo: ["w2", "w3"] },
  { id: "w2", topic: "Love Languages", x: 400, y: 100, radius: 45, connectedTo: ["w1"] },
  { id: "w3", topic: "Attachment Styles", x: 350, y: 300, radius: 50, connectedTo: ["w1"] },
  { id: "w4", topic: "Voter Turnout", x: 600, y: 200, radius: 40, connectedTo: [] },
];

const perspectives = [
  {
    id: "per1",
    author: { name: "Amina El-Sayed", aura: "cyan" },
    content: "If we want to fix national politics, we have to start at the city council level.",
    alignCount: 87,
  },
  {
    id: "per2",
    author: { name: "Marcus Thorne", aura: "purple" },
    content: "I agree, but we also need to consider how political stress impacts our close relationships.",
    alignCount: 42,
  },
];

const activeThemes = [
  "Politics",
  "Relationships",
  "Psychology",
  "Community",
  "Civic Duty",
  "Attachment Styles",
];

const connections = nodes.flatMap((node) =>
  node.connectedTo.flatMap((targetId) => {
    const target = nodes.find((candidate) => candidate.id === targetId);
    return target
      ? [{
        id: `${node.id}-${target.id}`,
        x1: node.x,
        y1: node.y,
        x2: target.x,
        y2: target.y,
      }]
      : [];
  })
);

function SyncStatus() {
  return (
    <section className="space-y-6 rounded-[2rem] border border-white/5 bg-black/40 p-6 backdrop-blur-2xl">
      <div className="flex items-center justify-between border-b border-white/5 pb-4">
        <div className="flex items-center gap-3">
          <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
          <h3 className="text-[10px] font-bold uppercase tracking-[0.4em] text-white">
            Parallel Sync Engine
          </h3>
        </div>
        <ShieldCheck size={14} className="text-emerald-500" />
      </div>

      <div className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-1">
        {[
          { label: "Active Nodes", value: "12", icon: Cpu, color: "text-canvas-primary" },
          { label: "Latency", value: "2ms", icon: Activity, color: "text-emerald-500" },
          { label: "Throughput", value: "1.2k req/s", icon: Zap, color: "text-amber-500" },
          { label: "Pattern Discovery", value: "+8/min", icon: Sparkles, color: "text-indigo-400" },
          { label: "Clusters Formed", value: "47", icon: GitBranch, color: "text-emerald-400" },
          { label: "Voids Detected", value: "3", icon: AlertCircle, color: "text-red-400" },
        ].map(({ label, value, icon: Icon, color }) => (
          <div
            key={label}
            className="min-w-[150px] flex-1 snap-start rounded-2xl border border-white/5 bg-white/5 p-4"
          >
            <div className="mb-1 flex items-center gap-2">
              <Icon size={12} className={color} />
              <span className="text-[8px] font-bold uppercase tracking-widest text-gray-600">
                {label}
              </span>
            </div>
            <p className="font-mono text-sm font-bold text-white">{value}</p>
          </div>
        ))}
      </div>

      <div className="space-y-2 pt-2">
        <div className="flex items-center justify-between">
          <span className="text-[9px] font-bold uppercase tracking-widest text-gray-500">
            Sync Progress
          </span>
          <span className="text-[9px] font-bold text-white">67%</span>
        </div>
        <div className="h-1 w-full overflow-hidden rounded-full bg-white/5">
          <div className="h-full w-2/3 animate-[progress_5s_infinite] bg-gradient-to-r from-canvas-primary via-emerald-500 to-transparent shadow-lg" />
        </div>
        <p className="mt-3 text-center font-serif text-[9px] italic text-gray-600">
          Broadcasting ledger-backed state across 12 distributed nodes. Filling
          digital voids...
        </p>
      </div>
    </section>
  );
}

export default function WisdomMap({
  onEnterLedger,
}: {
  onEnterLedger: (topic: string) => void;
}) {
  const [activeFocus, setActiveFocus] = useState<string | null>(null);
  const focusNode = nodes.find((node) => node.id === activeFocus);

  return (
    <div className="flex animate-in fade-in slide-in-from-bottom-4 flex-col gap-12 duration-700 xl:flex-row">
      <section
        aria-label="Wisdom map"
        className="group relative flex-auto overflow-hidden rounded-[4rem] border border-white/5 bg-[#0d0d0d] shadow-2xl"
        style={{ height: 600 }}
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-10"
          style={{
            backgroundImage: "radial-gradient(circle, white 1px, transparent 1px)",
            backgroundSize: "40px 40px",
          }}
        />
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <defs>
            <linearGradient id="wisdom-line-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="var(--muse-accent-rgb)" stopOpacity="0.2" />
              <stop offset="100%" stopColor="var(--muse-accent-rgb)" stopOpacity="0.1" />
            </linearGradient>
            <linearGradient id="wisdom-emerging-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="rgba(34, 197, 94, 0.4)" />
              <stop offset="100%" stopColor="rgba(34, 197, 94, 0.1)" />
            </linearGradient>
            <filter id="wisdom-glow">
              <feGaussianBlur stdDeviation="2" result="coloredBlur" />
              <feMerge>
                <feMergeNode in="coloredBlur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          {connections.slice(0, Math.ceil(connections.length / 2)).map((line) => (
            <line
              key={`emerging-${line.id}`}
              x1={line.x1}
              y1={line.y1}
              x2={line.x2}
              y2={line.y2}
              stroke="url(#wisdom-emerging-gradient)"
              strokeWidth="3"
              strokeDasharray="12 8"
              className="animate-[dash_15s_linear_infinite]"
              filter="url(#wisdom-glow)"
            />
          ))}
          {connections.map((line) => (
            <line
              key={line.id}
              x1={line.x1}
              y1={line.y1}
              x2={line.x2}
              y2={line.y2}
              stroke="url(#wisdom-line-gradient)"
              strokeWidth="2"
              strokeDasharray="8 8"
              className="animate-[dash_20s_linear_infinite]"
            />
          ))}
        </svg>

        <div className="absolute inset-0">
          {nodes.map((node, index) => {
            const isActive = activeFocus === node.id;
            return (
              <button
                key={node.id}
                type="button"
                aria-label={`Focus ${node.topic}`}
                aria-pressed={isActive}
                onClick={() => setActiveFocus(isActive ? null : node.id)}
                className={`group/node absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer transition-all duration-500 ${
                  isActive ? "z-20 scale-110" : "opacity-80 hover:opacity-100"
                }`}
                style={{ left: node.x, top: node.y }}
              >
                <span
                  aria-hidden="true"
                  className="absolute -inset-4 animate-pulse rounded-full border border-emerald-500/20"
                  style={{ animationDelay: `${index * 200}ms` }}
                />
                <span
                  aria-hidden="true"
                  className={`absolute -inset-1 rounded-full border transition-colors ${
                    isActive
                      ? "border-canvas-primary bg-canvas-primary/5"
                      : "border-indigo-500/10"
                  }`}
                />
                <span
                  className={`relative flex items-center justify-center rounded-full border bg-black shadow-2xl transition-all duration-500 hover:scale-110 hover:border-canvas-primary/40 group-hover/node:shadow-[0_0_40px_rgba(99,102,241,0.2)] ${
                    isActive
                      ? "border-canvas-primary shadow-[0_0_60px_rgba(99,102,241,0.4)]"
                      : "border-white/10"
                  }`}
                  style={{ width: node.radius * 2, height: node.radius * 2 }}
                >
                  <span className="absolute inset-2 rounded-full bg-canvas-primary/5 transition-colors group-hover/node:bg-canvas-primary/10" />
                  <span className="relative z-10 px-4 text-center">
                    <span className="block text-[10px] font-bold uppercase tracking-widest text-white transition-colors group-hover/node:text-canvas-primary">
                      {node.topic}
                    </span>
                    <span className="mt-1 block text-[8px] font-bold uppercase tracking-tighter text-gray-600 opacity-0 transition-opacity group-hover/node:opacity-100">
                      Connect
                    </span>
                  </span>
                </span>
              </button>
            );
          })}
          {nodes.length > 0 && (
            <>
              <div className="pointer-events-none absolute left-1/4 top-1/4 flex h-32 w-32 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-dashed border-red-500/20">
                <div className="text-center">
                  <AlertCircle size={16} className="mx-auto mb-1 text-red-500/40" />
                  <p className="text-[8px] font-bold text-red-500/40">Digital Void</p>
                </div>
              </div>
              <div className="pointer-events-none absolute bottom-1/3 right-1/4 flex h-24 w-24 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-dashed border-amber-500/20">
                <p className="text-[7px] font-bold text-amber-500/40">Emerging</p>
              </div>
            </>
          )}
        </div>

        <div className="absolute bottom-10 right-10 flex gap-4">
          <button
            type="button"
            className="cursor-pointer rounded-xl border border-white/10 bg-white/5 px-5 py-2.5 text-[9px] font-bold uppercase tracking-widest text-gray-500 transition-all hover:text-white"
          >
            Recenter Grid
          </button>
          <button
            type="button"
            className="cursor-pointer rounded-xl bg-canvas-primary px-5 py-2.5 text-[9px] font-bold uppercase tracking-widest text-white shadow-xl transition-all hover:scale-105"
          >
            Global Perspective
          </button>
        </div>
      </section>

      <aside className="relative shrink-0 space-y-12 xl:w-96">
        <SyncStatus />
        {focusNode ? (
          <section className="sticky top-24 rounded-[3rem] border border-canvas-primary/20 bg-canvas-primary/5 p-10 shadow-[0_0_80px_rgba(99,102,241,0.1)] backdrop-blur-3xl">
            <div className="mb-8 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setActiveFocus(null)}
                className="flex cursor-pointer items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-canvas-primary transition-colors hover:text-white"
              >
                <ArrowLeft size={14} /> Back
              </button>
              <Aperture size={20} className="animate-pulse text-canvas-primary" />
            </div>
            <div className="mb-10">
              <h3 className="mb-2 text-3xl font-bold tracking-tight text-white">
                {focusNode.topic}
              </h3>
              <div className="flex flex-wrap items-center gap-3">
                <span className="rounded-lg bg-emerald-500/10 px-2 py-1 text-[10px] font-bold uppercase tracking-widest text-emerald-400">
                  High Resonance
                </span>
                <span className="text-[10px] font-bold uppercase tracking-widest text-gray-500">
                  {focusNode.radius * 2} Active Nodes
                </span>
              </div>
            </div>
            <div className="space-y-6">
              <h4 className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-gray-500">
                <Waves size={14} /> Top Syntheses
              </h4>
              {perspectives.slice(0, 3).map((perspective) => (
                <article
                  key={perspective.id}
                  className="group rounded-3xl border border-white/10 bg-white/5 p-5 transition-colors hover:bg-white/10"
                >
                  <p className="mb-4 line-clamp-3 font-serif text-sm italic leading-relaxed text-gray-300 transition-colors group-hover:text-white">
                    "{perspective.content}"
                  </p>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className="flex h-5 w-5 items-center justify-center rounded-md border border-white/10 text-[8px] font-bold"
                        style={{
                          backgroundColor: `${perspective.author.aura}20`,
                          color: perspective.author.aura,
                        }}
                      >
                        {perspective.author.name[0]}
                      </span>
                      <span className="text-[9px] font-bold uppercase tracking-widest text-gray-400">
                        {perspective.author.name}
                      </span>
                    </div>
                    <span className="text-[9px] font-bold text-emerald-400">
                      {perspective.alignCount} ↑
                    </span>
                  </div>
                </article>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onEnterLedger(focusNode.topic)}
              className="mt-10 flex w-full cursor-pointer items-center justify-center gap-3 rounded-2xl bg-canvas-primary py-5 text-[10px] font-bold uppercase tracking-widest text-white shadow-xl transition-all hover:scale-[1.02] active:scale-95"
            >
              Enter the Ledger
            </button>
          </section>
        ) : (
          <section className="sticky top-24 rounded-[3rem] border border-white/5 bg-white/[0.02] p-10 backdrop-blur-3xl">
            <div className="mb-10 flex items-center justify-between">
              <h3 className="text-2xl font-bold tracking-tight text-white">
                Pattern Clusters
              </h3>
              <Aperture size={24} className="text-canvas-primary" />
            </div>
            <div className="rounded-[2.5rem] border border-white/5 bg-[#1c1c1c] p-8 shadow-2xl">
              <h4 className="mb-6 text-[10px] font-bold uppercase tracking-widest text-gray-500">
                Active Shared Themes
              </h4>
              <div className="flex flex-wrap gap-3">
                {activeThemes.map((theme) => (
                  <span
                    key={theme}
                    className="rounded-xl border border-white/5 bg-white/5 px-4 py-2 text-xs font-bold uppercase tracking-widest text-gray-400 shadow-lg"
                  >
                    {theme}
                  </span>
                ))}
              </div>
            </div>
            <div className="mt-12 space-y-8">
              <div className="rounded-[2.5rem] border border-canvas-primary/20 bg-canvas-primary/5 p-8">
                <div className="mb-4 flex items-start gap-4">
                  <Zap size={24} className="mt-1 shrink-0 text-canvas-primary" />
                  <div>
                    <p className="text-lg font-bold leading-tight text-white">
                      Emerging: 'Digital Voids'
                    </p>
                    <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-gray-500">
                      Circle Forming
                    </p>
                  </div>
                </div>
                <p className="mb-6 font-serif text-sm italic leading-relaxed text-gray-500">
                  David Chen and 5 others are currently synthesizing ideas
                  around digital emptiness.
                </p>
                <button
                  type="button"
                  onClick={() => onEnterLedger("Digital Voids")}
                  className="group flex w-full cursor-pointer items-center justify-center gap-3 rounded-2xl bg-canvas-primary py-4 text-[10px] font-bold uppercase tracking-widest text-white shadow-xl transition-all hover:scale-[1.02]"
                >
                  Enter Dialogue
                  <ChevronRight size={16} className="transition-transform group-hover:translate-x-1" />
                </button>
              </div>
            </div>
          </section>
        )}
      </aside>
      <style>{`
        @keyframes dash { to { stroke-dashoffset: -1000; } }
        @keyframes progress {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
      `}</style>
    </div>
  );
}
