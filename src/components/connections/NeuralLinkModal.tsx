import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Check,
  Cpu,
  Link,
  RefreshCcw,
  X,
} from "lucide-react";
import type { CommunityCollaborator } from "./types";

type Props = {
  collaborator: CommunityCollaborator;
  onClose: () => void;
};

export default function NeuralLinkModal({ collaborator, onClose }: Props) {
  const [citation, setCitation] = useState("");
  const [isLinking, setIsLinking] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [error, setError] = useState("");
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
  }, []);

  function close() {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    onClose();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!citation.trim()) return;

    setIsLinking(true);
    setError("");
    try {
      const response = await fetch("/api/user/social", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send_request",
          addresseeId: collaborator.id,
          message: citation.trim(),
        }),
      });
      if (response.status === 401) {
        globalThis.location.replace("/auth?mode=login");
        return;
      }
      if (!response.ok) {
        const result: unknown = await response.json().catch(() => null);
        throw new Error(
          typeof result === "object" && result !== null &&
              "error" in result && typeof result.error === "string"
            ? result.error
            : "Unable to send the connection request.",
        );
      }
      setIsSuccess(true);
      timeoutRef.current = setTimeout(onClose, 2000);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to send the connection request.",
      );
    } finally {
      setIsLinking(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xl animate-in fade-in duration-300">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="neural-link-title"
        className="relative w-full max-w-2xl overflow-hidden rounded-[3rem] border border-white/10 bg-[#0a0a0a] p-8 shadow-2xl animate-in zoom-in-95 duration-500 md:p-12"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-0 top-0 h-full w-1/2 opacity-20 blur-[80px]"
          style={{ backgroundColor: collaborator.aura }}
        />
        <button
          type="button"
          onClick={close}
          aria-label="Close neural link dialog"
          className="absolute right-8 top-8 z-10 text-gray-500 transition-colors hover:text-white"
        >
          <X size={24} />
        </button>

        <div className="relative z-10">
          <header className="mb-8 flex items-center gap-4">
            <img
              src={collaborator.avatar}
              alt={collaborator.name}
              className="h-16 w-16 rounded-2xl border-2 border-white/10 object-cover"
            />
            <div>
              <h2
                id="neural-link-title"
                className="flex items-center gap-2 text-2xl font-bold tracking-tight text-white"
              >
                Establish Neural Link
                <Link size={20} style={{ color: collaborator.aura }} />
              </h2>
              <p className="mt-1 text-[11px] font-bold uppercase tracking-widest text-gray-500">
                Target Node: {collaborator.name}
              </p>
            </div>
          </header>

          {!isSuccess
            ? (
              <form onSubmit={handleSubmit}>
                <div className="mb-8 rounded-[2rem] border border-white/10 bg-white/5 p-6">
                  <div className="mb-6 flex items-start gap-4">
                    <AlertTriangle
                      size={20}
                      className="mt-1 shrink-0 text-amber-500"
                    />
                    <div>
                      <h3 className="mb-2 text-sm font-bold text-white">
                        Friction Protocol Active
                      </h3>
                      <p className="font-serif text-xs italic leading-relaxed text-gray-400">
                        Blank connections are rejected by the network. To
                        establish a neural link with {collaborator.name}, cite a
                        specific thought or pattern from the ledger that aligns
                        with their frequency.
                      </p>
                    </div>
                  </div>

                  <div>
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <label
                        htmlFor="ledger-citation"
                        className="text-[10px] font-bold uppercase tracking-widest text-gray-500"
                      >
                        Cite Ledger Node
                      </label>
                      <span className="text-[10px] font-bold text-emerald-400">
                        {collaborator.matchPercentage}% Alignment Detected
                      </span>
                    </div>
                    <textarea
                      id="ledger-citation"
                      value={citation}
                      onChange={(event) => setCitation(event.target.value)}
                      placeholder={`e.g., "I resonated deeply with your synthesis on ${
                        collaborator.sharedThemes[0] ?? "a shared theme"
                      }..."`}
                      maxLength={2000}
                      className="min-h-[100px] w-full rounded-2xl border border-white/10 bg-black/50 p-5 font-serif text-sm italic text-white transition-colors focus:border-canvas-primary/50 focus:outline-none"
                      disabled={isLinking}
                      required
                    />
                  </div>
                </div>

                {error && (
                  <p role="alert" className="mb-5 text-sm text-red-300">
                    {error}
                  </p>
                )}
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={!citation.trim() || isLinking}
                    className="flex cursor-pointer items-center gap-3 rounded-full px-8 py-4 text-[10px] font-bold uppercase tracking-widest shadow-[0_0_20px_rgba(255,255,255,0.05)] transition-all disabled:cursor-not-allowed disabled:opacity-50"
                    style={{
                      backgroundColor: isLinking
                        ? "rgba(255,255,255,0.1)"
                        : collaborator.aura,
                      color: isLinking ? "#888" : "#000",
                    }}
                  >
                    {isLinking
                      ? (
                        <>
                          <RefreshCcw size={14} className="animate-spin" />
                          Sending Request...
                        </>
                      )
                      : (
                        <>
                          <Cpu size={14} />
                          Send Connection Request
                        </>
                      )}
                  </button>
                </div>
              </form>
            )
            : (
              <div className="flex animate-in zoom-in flex-col items-center justify-center py-12 text-center duration-500">
                <div
                  className="mb-6 flex h-20 w-20 items-center justify-center rounded-full shadow-[0_0_60px_currentColor]"
                  style={{
                    backgroundColor: `${collaborator.aura}20`,
                    color: collaborator.aura,
                  }}
                >
                  <Check size={40} />
                </div>
                <h3 className="mb-2 text-2xl font-bold text-white">
                  Request Sent
                </h3>
                <p className="font-serif italic text-gray-500">
                  Your note has been sent to {collaborator.name}. They must
                  accept before your streak partnership is active.
                </p>
              </div>
            )}
        </div>
      </section>
    </div>
  );
}
