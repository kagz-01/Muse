import { useEffect, useState, type FormEvent } from "react";
import * as Icons from "lucide-react";

const VAULT_KEY = "muse_master_vault_v1";
const UNLOCK_KEY = "muse_vault_unlocked_session_v1";

async function hashPassword(password: string, salt?: string): Promise<string> {
  const resolvedSalt = salt ?? Array.from(crypto.getRandomValues(new Uint8Array(16)))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(resolvedSalt + password),
  );
  const hash = Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  return `${resolvedSalt}$${hash}`;
}

export default function VaultGateModal({
  onClose,
  onUnlock,
}: {
  onClose: () => void;
  onUnlock: () => void;
}) {
  const [isSetup, setIsSetup] = useState(false);
  const [isRecovering, setIsRecovering] = useState(false);
  const [confirmNuke, setConfirmNuke] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [securityAnswer, setSecurityAnswer] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setIsSetup(!globalThis.localStorage.getItem(VAULT_KEY));
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    globalThis.addEventListener("keydown", handleKeyDown);
    return () => globalThis.removeEventListener("keydown", handleKeyDown);
  }, [busy, onClose]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (isSetup && password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if ((isSetup || isRecovering) && password.length < 4) {
      setError("Password must be at least 4 characters.");
      return;
    }
    if ((isSetup || isRecovering) && securityAnswer.trim().length < 2) {
      setError("Please provide a valid security answer.");
      return;
    }

    setBusy(true);
    try {
      if (isSetup) {
        const [passwordHash, answerHash] = await Promise.all([
          hashPassword(password),
          hashPassword(securityAnswer.toLowerCase().trim()),
        ]);
        globalThis.localStorage.setItem(VAULT_KEY, `${passwordHash}|${answerHash}`);
      } else {
        const stored = globalThis.localStorage.getItem(VAULT_KEY);
        const [passwordSection, answerSection] = stored?.split("|") ?? [];
        if (!passwordSection) {
          setIsSetup(true);
          setError("Vault credentials were not found. Set a new master password.");
          return;
        }

        if (isRecovering) {
          if (!answerSection) {
            setError("This vault has no recovery answer. Reset its credentials to continue.");
            return;
          }
          const salt = answerSection.split("$")[0];
          const answerHash = await hashPassword(
            securityAnswer.toLowerCase().trim(),
            salt,
          );
          if (answerHash !== answerSection) {
            setError("Incorrect security answer. Recovery failed.");
            return;
          }
          const newPasswordHash = await hashPassword(password);
          globalThis.localStorage.setItem(
            VAULT_KEY,
            `${newPasswordHash}|${answerSection}`,
          );
        } else {
          const salt = passwordSection.split("$")[0];
          const candidate = await hashPassword(password, salt);
          if (candidate !== passwordSection) {
            setError("Incorrect master password. Try again.");
            setPassword("");
            return;
          }
        }
      }

      globalThis.sessionStorage.setItem(UNLOCK_KEY, "true");
      onUnlock();
    } catch (vaultError) {
      console.error("Unable to access the local vault.", vaultError);
      setError("Vault storage is unavailable in this browser.");
    } finally {
      setBusy(false);
    }
  };

  const nukeVault = () => {
    globalThis.localStorage.removeItem(VAULT_KEY);
    globalThis.sessionStorage.removeItem(UNLOCK_KEY);
    onClose();
  };

  const input = "w-full rounded-2xl border border-white/10 bg-white/5 px-5 py-4 text-sm text-white outline-none placeholder:text-gray-600 focus:border-white/30";
  const showRecoveryFields = isSetup || isRecovering;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="vault-title"
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <form onSubmit={submit} className="w-full max-w-md space-y-6 overflow-hidden rounded-[2rem] border border-white/10 bg-[#111318] p-6 shadow-2xl md:p-8">
        <header className="flex items-center justify-between border-b border-white/10 pb-5">
          <div className="flex items-center gap-3">
            <Icons.Lock size={22} />
            <div>
              <h2 id="vault-title" className="text-xl font-bold">
                {isSetup ? "Initialize Vault" : isRecovering ? "Recover Vault" : "Vault Locked"}
              </h2>
              <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-gray-400">
                {isSetup ? "Set master credentials" : isRecovering ? "Answer security question" : "Enter master password"}
              </p>
            </div>
          </div>
          <button type="button" aria-label="Close vault" disabled={busy} onClick={onClose} className="rounded-full p-2 text-gray-400 hover:bg-white/10 hover:text-white">
            <Icons.X size={18} />
          </button>
        </header>

        {(!isRecovering || isSetup) && (
          <label className="block space-y-2 text-xs font-bold uppercase tracking-widest text-gray-400">
            {isSetup ? "New Master Password" : "Master Password"}
            <span className="relative block">
              <input autoFocus={!isRecovering} type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.currentTarget.value)} placeholder={isSetup ? "Create a master password" : "Enter your master password"} className={input} disabled={busy} />
              <button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((current) => !current)} className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white">
                {showPassword ? <Icons.EyeOff size={17} /> : <Icons.Eye size={17} />}
              </button>
            </span>
          </label>
        )}

        {isSetup && (
          <label className="block space-y-2 text-xs font-bold uppercase tracking-widest text-gray-400">
            Confirm Password
            <input type={showPassword ? "text" : "password"} value={confirmPassword} onChange={(event) => setConfirmPassword(event.currentTarget.value)} placeholder="Confirm your master password" className={input} disabled={busy} />
          </label>
        )}

        {showRecoveryFields && (
          <label className="block space-y-2 text-xs font-bold uppercase tracking-widest text-gray-400">
            Security Question: First Pet&apos;s Name?
            <input value={securityAnswer} onChange={(event) => setSecurityAnswer(event.currentTarget.value)} placeholder={isSetup ? "Set your answer (lowercase recommended)" : "Enter your answer"} className={input} disabled={busy} />
            {isSetup && <span className="block text-[10px] font-normal normal-case text-gray-500">This is the only way to recover your vault if you lose your password.</span>}
          </label>
        )}

        {error && <p role="alert" className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-sm text-rose-300">{error}</p>}

        {!isSetup && !isRecovering && (
          <button type="button" onClick={() => { setIsRecovering(true); setError(""); setPassword(""); }} className="text-xs text-gray-400 underline underline-offset-4 hover:text-white">
            Forgot Password?
          </button>
        )}

        <div className="flex gap-3">
          <button type="button" disabled={busy} onClick={() => isRecovering ? (setIsRecovering(false), setError("")) : onClose()} className="flex-1 rounded-xl border border-white/10 py-3 text-xs font-bold uppercase tracking-widest text-gray-400 hover:bg-white/5 disabled:opacity-50">
            {isRecovering ? "Back" : "Cancel"}
          </button>
          <button type="submit" disabled={busy || !password || (isSetup && !confirmPassword) || (showRecoveryFields && !securityAnswer)} className="flex-[2] rounded-xl bg-white py-3 text-xs font-bold uppercase tracking-widest text-black disabled:opacity-50">
            {busy ? "Verifying…" : isSetup ? "Initialize Vault" : isRecovering ? "Reset Password" : "Unlock"}
          </button>
        </div>

        {isRecovering && (
          <div className="border-t border-white/10 pt-4 text-center">
            {!confirmNuke ? (
              <button type="button" onClick={() => setConfirmNuke(true)} className="text-[10px] font-bold uppercase tracking-widest text-gray-500 hover:text-rose-400">
                Lost answer? Nuke Vault
              </button>
            ) : (
              <div className="space-y-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4">
                <p className="text-xs text-rose-300">This permanently deletes the master password and locks all current vault rooms.</p>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setConfirmNuke(false)} className="flex-1 rounded-lg border border-white/10 py-2 text-xs">Cancel</button>
                  <button type="button" onClick={nukeVault} className="flex-1 rounded-lg bg-rose-500 py-2 text-xs font-bold text-white">Confirm Nuke</button>
                </div>
              </div>
            )}
          </div>
        )}
      </form>
    </div>
  );
}
