import { useEffect, useState } from "react";
import * as Icons from "lucide-react";

type PublicSetting =
  | "showProfile"
  | "showLocation"
  | "showRooms"
  | "showThreads"
  | "showInsights";

const publicSettings: Array<{
  key: PublicSetting;
  label: string;
  description: string;
}> = [
  { key: "showProfile", label: "Public Profile", description: "Allow others to see your name, bio, and avatar." },
  { key: "showLocation", label: "Display Location", description: "Show your current city or digital coordinate." },
  { key: "showRooms", label: "Shared Rooms", description: "List your public rooms on your community portrait." },
  { key: "showThreads", label: "Active Dialogue", description: "Show your participation in community circles." },
  { key: "showInsights", label: "Resonance Metrics", description: "Share your thematic resonance and connection stats." },
];

interface ProfileUser {
  name: string;
  username: string;
  email?: string;
  avatarUrl?: string;
  bio?: string;
  location?: string;
  cognitiveStreak?: number;
  resonanceScore?: number;
}

export default function ProfileOverlay({
  user,
  activeRooms,
  soloMode,
  communitySettings,
  error,
  logoutPending,
  onClose,
  onToggleSolo,
  onTogglePublicSetting,
  onLogout,
}: {
  user: ProfileUser;
  activeRooms: string[];
  soloMode: boolean;
  communitySettings: Record<PublicSetting, boolean>;
  error: string;
  logoutPending: boolean;
  onClose: () => void;
  onToggleSolo: () => void;
  onTogglePublicSetting: (key: PublicSetting, enabled: boolean) => void;
  onLogout: () => void;
}) {
  const [privacyOpen, setPrivacyOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (privacyOpen) setPrivacyOpen(false);
        else onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose, privacyOpen]);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto p-4 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Manage your profile"
    >
      {privacyOpen && (
        <div className="fixed inset-0 z-[115] flex items-center justify-center p-4">
          <button type="button" aria-label="Close privacy manager" onClick={() => setPrivacyOpen(false)} className="absolute inset-0 bg-black/90 backdrop-blur-3xl" />
          <section role="dialog" aria-modal="true" aria-labelledby="privacy-manager-title" className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[2.5rem] border border-white/5 bg-[#111111] p-7 shadow-2xl md:p-10">
            <div className="mb-8 flex items-start justify-between gap-4">
              <div>
                <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-emerald-500"><Icons.Globe size={14} /> Community Permissions</p>
                <h2 id="privacy-manager-title" className="mt-2 text-3xl font-bold tracking-tight text-white">Privacy Manager</h2>
              </div>
              <button type="button" aria-label="Close privacy manager" onClick={() => setPrivacyOpen(false)} className="rounded-2xl bg-white/5 p-3 text-gray-400 hover:text-white"><Icons.X size={18} /></button>
            </div>
            <div className="space-y-5">
              {publicSettings.map((setting) => {
                const enabled = communitySettings[setting.key];
                return (
                  <div key={setting.key} className="flex items-center justify-between gap-4">
                    <div className="flex-1">
                      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-tight text-white">
                        {setting.label}
                        {enabled ? <Icons.Eye size={12} className="text-emerald-500" /> : <Icons.EyeOff size={12} className="text-gray-600" />}
                      </p>
                      <p className="mt-1 font-serif text-[11px] italic text-gray-500">{setting.description}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-label={setting.label}
                      aria-checked={enabled}
                      onClick={() => onTogglePublicSetting(setting.key, !enabled)}
                      className={`flex h-8 w-14 shrink-0 items-center rounded-full px-1 transition-colors ${enabled ? "bg-emerald-600" : "bg-gray-800"}`}
                    >
                      <span className={`flex h-6 w-6 items-center justify-center rounded-full bg-white shadow transition-transform ${enabled ? "translate-x-6" : ""}`}>
                        {enabled && <Icons.Check size={12} className="text-emerald-600" />}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
            {error && <p role="alert" className="mt-6 text-xs text-rose-300">{error}</p>}
            <div className="mt-8 border-t border-white/5 pt-6">
              <div className="mb-4 flex items-center gap-3 rounded-2xl border border-emerald-500/10 bg-emerald-500/5 p-4 text-[9px] font-bold uppercase tracking-widest leading-relaxed text-emerald-500/70">
                <Icons.ShieldCheck size={18} className="shrink-0" />
                Changes are applied instantly to your public portrait.
              </div>
              <button type="button" onClick={() => setPrivacyOpen(false)} className="w-full rounded-2xl bg-white py-4 text-[10px] font-bold uppercase tracking-widest text-black transition-colors hover:bg-emerald-500 hover:text-white">Acknowledge & Close</button>
            </div>
          </section>
        </div>
      )}
      <button
        type="button"
        aria-label="Close profile"
        onClick={onClose}
        className="absolute inset-0 bg-black/80 backdrop-blur-2xl"
      />
      <div className="relative my-auto grid w-full max-w-5xl items-center gap-8 lg:grid-cols-2 lg:gap-12">
        <section className="relative overflow-hidden rounded-[2.5rem] border border-white/10 bg-gradient-to-b from-white/[0.08] to-[#0a0a0a] p-8 text-center shadow-2xl md:p-10">
          <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-indigo-500/10 blur-[90px]" />
          <div className="pointer-events-none absolute -bottom-16 -left-20 h-56 w-56 rounded-full bg-emerald-500/10 blur-[90px]" />
          {soloMode && (
            <span className="absolute right-5 top-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/60 px-3 py-1.5 text-[9px] font-bold uppercase tracking-widest text-indigo-300">
              <Icons.Shield size={12} /> Solo Mode
            </span>
          )}
          {user.location && (
            <span className="absolute left-5 top-5 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[9px] font-bold uppercase tracking-widest text-gray-400">
              <Icons.MapPin size={11} /> {user.location}
            </span>
          )}
          <div className="relative mx-auto flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-4 border-[#0a0a0a] bg-white/5 text-4xl font-serif text-gray-400 shadow-xl">
            {user.avatarUrl
              ? <img src={user.avatarUrl} alt="" className="h-full w-full object-cover" />
              : user.name.charAt(0) || "M"}
          </div>
          <h2 className="mt-5 text-3xl font-bold tracking-tight text-white">{user.name}</h2>
          <p className="mt-2 text-[11px] font-bold uppercase tracking-widest text-indigo-300">@{user.username}</p>
          {user.bio && (
            <p className="mx-auto mt-6 max-w-sm font-serif text-sm italic leading-relaxed text-gray-400">
              “{user.bio}”
            </p>
          )}
          <div className="mt-8 grid grid-cols-3 gap-2">
            <div className="rounded-2xl border border-white/5 bg-white/[0.03] p-3">
              <Icons.Layout size={16} className="mx-auto text-indigo-400" />
              <p className="mt-2 text-lg font-bold text-white">{activeRooms.length}</p>
              <p className="mt-1 text-[9px] uppercase tracking-widest text-gray-500">Realms</p>
            </div>
            <div className="rounded-2xl border border-white/5 bg-white/[0.03] p-3">
              <Icons.Zap size={16} className="mx-auto text-orange-400" />
              <p className="mt-2 text-lg font-bold text-white">{user.cognitiveStreak ?? 0}</p>
              <p className="mt-1 text-[9px] uppercase tracking-widest text-gray-500">Streak</p>
            </div>
            <div className="rounded-2xl border border-white/5 bg-white/[0.03] p-3">
              <Icons.Activity size={16} className="mx-auto text-emerald-400" />
              <p className="mt-2 text-lg font-bold text-white">{user.resonanceScore ?? 0}%</p>
              <p className="mt-1 text-[9px] uppercase tracking-widest text-gray-500">Signal</p>
            </div>
          </div>
          <div className="mt-8">
            <h3 className="mb-3 text-[10px] font-bold uppercase tracking-[0.2em] text-gray-500">Dominant Realms</h3>
            <div className="flex flex-wrap justify-center gap-2">
              {activeRooms.map((room) => (
                <span key={room} className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[9px] font-bold uppercase tracking-widest text-gray-300">{room}</span>
              ))}
              {activeRooms.length === 0 && <span className="text-[10px] italic text-gray-600">No active rooms yet.</span>}
            </div>
          </div>
        </section>

        <section className="mx-auto flex w-full max-w-md flex-col gap-3 lg:mx-0">
          <div className="mb-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-canvas-primary">Persona Control</p>
            <h2 className="mt-2 font-serif text-3xl font-bold italic text-white">Manage your digital replica.</h2>
          </div>
          <a href="/settings" onClick={onClose} className="group flex items-center justify-between rounded-3xl border border-white/5 bg-white/[0.03] p-5 transition-colors hover:border-white/15 hover:bg-white/5">
            <span className="flex items-center gap-4">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-gray-400 group-hover:text-white"><Icons.Settings size={19} /></span>
              <span><span className="block text-sm font-bold text-white">Edit Profile</span><span className="mt-1 block text-[9px] font-bold uppercase tracking-widest text-gray-500">Blocks & Identity</span></span>
            </span>
            <Icons.ChevronRight size={16} className="text-gray-600" />
          </a>
          <button type="button" onClick={onToggleSolo} aria-pressed={soloMode} className="flex w-full items-center justify-between rounded-3xl border border-white/10 bg-white/[0.03] p-5 text-left transition-colors hover:bg-white/5">
            <span className="flex items-center gap-4">
              <span className={`flex h-10 w-10 items-center justify-center rounded-xl border ${soloMode ? "border-canvas-primary/40 bg-canvas-primary/20 text-canvas-primary" : "border-white/10 bg-white/5 text-gray-400"}`}><Icons.Shield size={19} /></span>
              <span><span className="block text-sm font-bold text-white">{soloMode ? "Solo Mode Active" : "Solo Mode Disabled"}</span><span className="mt-1 block text-[9px] font-bold uppercase tracking-widest text-gray-500">Privacy & Noise control</span></span>
            </span>
            <span className={`flex h-6 w-11 items-center rounded-full px-1 transition-colors ${soloMode ? "bg-canvas-primary" : "bg-gray-800"}`}>
              <span className={`h-4 w-4 rounded-full bg-white transition-transform ${soloMode ? "translate-x-5" : ""}`} />
            </span>
          </button>
          <button type="button" onClick={() => setPrivacyOpen(true)} className="group flex w-full items-center justify-between rounded-3xl border border-emerald-500/10 bg-emerald-500/5 p-5 text-left transition-colors hover:border-emerald-500/20 hover:bg-emerald-500/10">
            <span className="flex items-center gap-4">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400"><Icons.Globe size={19} /></span>
              <span><span className="block text-sm font-bold text-white">Community Settings</span><span className="mt-1 block text-[9px] font-bold uppercase tracking-widest text-emerald-500/60">Granular sharing</span></span>
            </span>
            <Icons.ChevronRight size={16} className="text-emerald-500" />
          </button>
          <button type="button" onClick={onLogout} disabled={logoutPending} className="group flex w-full items-center justify-between rounded-3xl border border-white/10 bg-white/[0.03] p-5 text-left transition-colors hover:border-rose-500/20 hover:bg-rose-500/10 disabled:cursor-wait disabled:opacity-60">
            <span className="flex items-center gap-4">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-gray-400 group-hover:text-rose-400"><Icons.LogOut size={19} /></span>
              <span><span className="block text-sm font-bold text-white">{logoutPending ? "Ending session…" : "Logout"}</span><span className="mt-1 block text-[9px] font-bold uppercase tracking-widest text-gray-500">End session</span></span>
            </span>
            <Icons.X size={16} className="text-gray-600 group-hover:text-rose-400" />
          </button>
          {error && <p role="alert" className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">{error}</p>}
          <button type="button" onClick={onClose} className="mt-2 w-full rounded-3xl border border-white/10 py-4 text-[10px] font-bold uppercase tracking-widest text-gray-500 transition-colors hover:bg-white/5 hover:text-white">Close Persona</button>
        </section>
      </div>
    </div>
  );
}
