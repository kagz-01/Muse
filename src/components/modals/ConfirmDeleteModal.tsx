import { Trash2 } from "lucide-react";

interface ConfirmDeleteModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmDeleteModal({
  isOpen,
  title,
  description,
  onConfirm,
  onCancel,
}: ConfirmDeleteModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[500] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Cancel delete"
        className="absolute inset-0 bg-black/80 backdrop-blur-xl"
        onClick={onCancel}
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-delete-title"
        className="relative w-full max-w-sm overflow-hidden rounded-[2rem] border border-white/10 bg-[#0d0d0d] shadow-[0_40px_80px_rgba(0,0,0,0.8)]"
      >
        <div className="h-1 w-full bg-gradient-to-r from-red-600 via-red-400 to-red-600" />
        <div className="p-8">
          <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-red-500/20 bg-red-500/10">
            <Trash2 size={24} className="text-red-400" />
          </div>
          <h2
            id="confirm-delete-title"
            className="mb-2 text-center text-xl font-bold tracking-tight text-white"
          >
            {title}
          </h2>
          <p className="mb-8 text-center font-serif text-sm italic leading-relaxed text-gray-400">
            {description}
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 rounded-xl border border-white/10 bg-white/5 py-3 text-xs font-bold uppercase tracking-widest text-gray-300 transition-all hover:bg-white/10 hover:text-white active:scale-95"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onConfirm();
                onCancel();
              }}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-red-500/30 bg-red-500/15 py-3 text-xs font-bold uppercase tracking-widest text-red-400 transition-all hover:bg-red-500/25 hover:text-red-300 active:scale-95"
            >
              <Trash2 size={14} />
              Delete
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
