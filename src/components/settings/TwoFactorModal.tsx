import {
  useEffect,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
import * as Icons from "lucide-react";
import QRCode from "qrcode";

type TwoFactorModalProps = {
  open: boolean;
  enabled: boolean;
  onClose: () => void;
  onStatusChange: (enabled: boolean) => void;
  themeColor: string;
};

export default function TwoFactorModal({
  open,
  enabled,
  onClose,
  onStatusChange,
  themeColor,
}: TwoFactorModalProps) {
  const [secret, setSecret] = useState("");
  const [qrCode, setQrCode] = useState("");
  const [token, setToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || enabled) return;
    const controller = new AbortController();
    setSecret("");
    setQrCode("");
    setToken("");
    setError("");
    setLoading(true);

    void (async () => {
      try {
        const response = await fetch("/api/auth/2fa", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "generate" }),
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(await response.text() || "Unable to start two-factor setup.");
        }
        const result: unknown = await response.json();
        if (
          typeof result !== "object" || result === null ||
          !("secret" in result) || typeof result.secret !== "string" ||
          !("otpauthUrl" in result) || typeof result.otpauthUrl !== "string"
        ) {
          throw new Error("The server returned an invalid setup response.");
        }
        const generatedQr = await QRCode.toDataURL(result.otpauthUrl, {
          color: { dark: "#000000", light: "#ffffff" },
          margin: 2,
          width: 200,
        });
        if (!controller.signal.aborted) {
          setSecret(result.secret);
          setQrCode(generatedQr);
        }
      } catch (setupError) {
        if (controller.signal.aborted) return;
        console.error("Unable to start two-factor setup.", setupError);
        setError(
          setupError instanceof Error
            ? setupError.message
            : "Unable to start two-factor setup.",
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();

    return () => controller.abort();
  }, [open, enabled]);

  if (!open) return null;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const response = await fetch("/api/auth/2fa", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: enabled ? "disable" : "verify",
          token,
        }),
      });
      if (!response.ok) {
        throw new Error(await response.text() || "Unable to verify the code.");
      }
      onStatusChange(!enabled);
      onClose();
    } catch (verificationError) {
      console.error("Two-factor verification failed.", verificationError);
      setError(
        verificationError instanceof Error
          ? verificationError.message
          : "Unable to verify the code.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[400] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close two-factor authentication dialog"
        className="absolute inset-0 bg-black/95 backdrop-blur-2xl animate-in fade-in duration-500"
        onClick={onClose}
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="two-factor-title"
        className="relative flex w-full max-w-md flex-col overflow-hidden rounded-[2rem] border border-[var(--muse-border)] bg-[var(--muse-bg)] shadow-2xl animate-in zoom-in-95 duration-500"
      >
        <div
          className="pointer-events-none absolute -top-10 left-1/2 h-20 w-96 -translate-x-1/2 blur-[100px] opacity-30"
          style={{ backgroundColor: themeColor }}
        />
        <div className="relative flex items-center justify-between border-b border-[var(--muse-border)]/50 px-6 py-5">
          <div className="flex items-center gap-3">
            <div
              className="flex items-center justify-center rounded-xl p-2"
              style={{ backgroundColor: `${themeColor}20` }}
            >
              <Icons.ShieldCheck size={20} style={{ color: themeColor }} />
            </div>
            <h2 id="two-factor-title" className="text-lg font-bold tracking-tight text-[var(--muse-text)]">
              {enabled ? "Disable 2FA" : "Enable 2FA"}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="rounded-full p-2 text-[var(--muse-muted)] transition-colors hover:bg-[var(--muse-surface)] hover:text-[var(--muse-text)]"
          >
            <Icons.X size={18} />
          </button>
        </div>

        <div className="relative flex flex-col items-center p-6">
          {loading
            ? (
              <div className="flex flex-col items-center gap-4 py-12">
                <Icons.LoaderCircle
                  size={32}
                  className="animate-spin"
                  style={{ color: themeColor }}
                />
                <p className="text-sm text-[var(--muse-muted)]">
                  Generating secure keys...
                </p>
              </div>
            )
            : (
              <>
                <p className="mb-6 text-center text-sm text-[var(--muse-muted)]">
                  {enabled
                    ? "Enter the current code from your authenticator app to disable login protection."
                    : "Scan this QR code with Google Authenticator, Authy, or any compatible TOTP app."}
                </p>

                {!enabled && qrCode && (
                  <div className="mb-5 rounded-2xl bg-white p-2 shadow-xl">
                    <img
                      src={qrCode}
                      alt="Authenticator setup QR code"
                      className="h-[200px] w-[200px]"
                    />
                  </div>
                )}

                {!enabled && secret && (
                  <p className="mb-5 w-full break-all rounded-xl border border-[var(--muse-border)] bg-[var(--muse-surface)] p-3 text-center font-mono text-xs text-[var(--muse-muted)]">
                    Manual setup key:{" "}
                    <span className="select-all text-[var(--muse-text)]">{secret}</span>
                  </p>
                )}

                <form onSubmit={submit} className="w-full space-y-4">
                  <div className="relative">
                    <Icons.KeyRound
                      size={16}
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--muse-muted)]"
                    />
                    <input
                      id="two-factor-token"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      required
                      value={token}
                      onChange={(event) =>
                        setToken(event.currentTarget.value.replace(/\D/g, ""))}
                      placeholder="Enter 6-digit code"
                      className="w-full rounded-xl border border-[var(--muse-border)] bg-[var(--muse-surface)] py-3 pl-12 pr-4 text-center font-mono text-lg tracking-[0.5em] text-[var(--muse-text)] transition-colors focus:outline-none"
                      style={{
                        "--theme-color": themeColor,
                        borderColor: token.length === 6 ? themeColor : undefined,
                      } as CSSProperties}
                    />
                  </div>

                  {error && (
                    <p role="alert" className="text-center font-mono text-xs text-red-400">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || (!enabled && !secret) || token.length !== 6}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--muse-text)] py-3 text-xs font-bold uppercase tracking-widest text-[var(--muse-bg)] transition-all hover:-translate-y-0.5 active:scale-95 disabled:pointer-events-none disabled:opacity-50"
                  >
                    {submitting
                      ? <Icons.LoaderCircle size={16} className="animate-spin" />
                      : enabled ? "Verify & Disable" : "Verify & Enable"}
                  </button>
                </form>
              </>
            )}
        </div>
      </section>
    </div>
  );
}
