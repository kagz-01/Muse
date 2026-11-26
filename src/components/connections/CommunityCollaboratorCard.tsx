import { useState } from "react";
import { Sparkles, UserPlus } from "lucide-react";
import NeuralLinkModal from "./NeuralLinkModal";
import ParallelPreviewModal from "./ParallelPreviewModal";
import type { CommunityCollaborator } from "./types";

type Props = {
  collaborator: CommunityCollaborator;
};

export default function CommunityCollaboratorCard({ collaborator }: Props) {
  const [showNeuralLink, setShowNeuralLink] = useState(false);
  const [showParallelPreview, setShowParallelPreview] = useState(false);

  return (
    <>
      <article className="group relative flex flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#0d0d0d] p-6 shadow-xl transition hover:border-indigo-400/30">
        <div className="flex items-start justify-between gap-4">
          {collaborator.avatar
            ? (
              <img
                src={collaborator.avatar}
                alt=""
                className="h-16 w-16 rounded-2xl border border-white/10 object-cover"
              />
            )
            : (
              <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-500/15 text-xl font-bold text-indigo-200">
                {collaborator.name.slice(0, 1)}
              </span>
            )}
          <span className="rounded-lg border border-purple-400/20 bg-purple-500/10 px-3 py-1.5 text-[9px] font-bold uppercase tracking-wider text-purple-200">
            {collaborator.matchPercentage}% match
          </span>
        </div>
        <p className="mt-5 text-[9px] font-bold uppercase tracking-[0.2em] text-gray-500">
          {collaborator.intelligenceProfile} · {collaborator.status}
        </p>
        <h3 className="mt-2 text-xl font-bold group-hover:text-indigo-300">
          {collaborator.name}
        </h3>
        <p className="mt-1 text-xs text-gray-500">{collaborator.role}</p>
        <p className="mt-4 line-clamp-3 font-serif text-sm italic leading-relaxed text-gray-400">
          {collaborator.bio}
        </p>
        {collaborator.matchReason && (
          <p className="mt-4 rounded-xl border border-white/5 bg-white/[0.03] p-3 text-xs text-gray-400">
            <span className="mb-1 block text-[9px] font-bold uppercase tracking-widest text-gray-500">
              Potential overlap
            </span>
            {collaborator.matchReason}
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          {collaborator.sharedThemes.map((theme) => (
            <span
              key={theme}
              className="rounded-full border border-white/5 bg-white/5 px-3 py-1 text-[9px] uppercase tracking-wider text-gray-400"
            >
              {theme}
            </span>
          ))}
        </div>
        <div className="mt-6 flex items-center gap-3 border-t border-white/5 pt-5">
          <button
            type="button"
            onClick={() => setShowParallelPreview(true)}
            className="flex min-h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/5 py-3 text-[10px] font-bold uppercase tracking-widest text-white transition hover:bg-white/10"
          >
            <Sparkles size={14} style={{ color: collaborator.aura }} />
            Parallel Preview
          </button>
          <button
            type="button"
            onClick={() => setShowNeuralLink(true)}
            title="Establish Link"
            aria-label={`Establish a neural link with ${collaborator.name}`}
            className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-gray-500 transition hover:bg-white/10 hover:text-white"
          >
            <UserPlus size={18} />
          </button>
        </div>
      </article>

      {showParallelPreview && (
        <ParallelPreviewModal
          collaborator={collaborator}
          onClose={() => setShowParallelPreview(false)}
          onEstablishLink={() => setShowNeuralLink(true)}
        />
      )}
      {showNeuralLink && (
        <NeuralLinkModal
          collaborator={collaborator}
          onClose={() => setShowNeuralLink(false)}
        />
      )}
    </>
  );
}
