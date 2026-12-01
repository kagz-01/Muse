import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import * as Icons from "lucide-react";

export const Route = createFileRoute("/reset-password")({
  validateSearch: (search: Record<string, unknown>) => ({
    token: typeof search.token === "string" ? search.token : "",
    email: typeof search.email === "string" ? search.email : "",
  }),
  head: () => ({ meta: [{ title: "Reset Password | Muse" }] }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const { token, email } = Route.useSearch();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!token || !email) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050505] p-4">
        <div className="text-center">
          <h1 className="mb-2 text-2xl font-bold uppercase tracking-widest text-white">
            Invalid Link
          </h1>
          <p className="mb-6 font-mono text-sm text-gray-400">
            The password reset link is malformed or missing data.
          </p>
          <a
            href="/"
            className="rounded-lg bg-white/10 px-6 py-3 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-white/20"
          >
            Return Home
          </a>
        </div>
      </div>
    );
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    setErrorMsg("");
    setSuccessMsg("");

    if (password !== confirmPassword) {
      setErrorMsg("Passwords do not match.");
      setIsSubmitting(false);
      return;
    }

    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, token, newPassword: password }),
      });
      const text = await response.text();

      if (!response.ok) {
        setErrorMsg(text || "Failed to reset password.");
      } else {
        setSuccessMsg(text);
        setTimeout(() => {
          globalThis.location.href = "/";
        }, 2000);
      }
    } catch (error) {
      console.error("Password reset request failed:", error);
      setErrorMsg("Network error connecting to Vault.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#050505] p-4">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute right-0 top-0 h-[500px] w-[500px] rounded-full bg-canvas-primary/5 blur-[100px]" />
        <div className="absolute bottom-0 left-0 h-[500px] w-[500px] rounded-full bg-white/5 blur-[100px]" />
      </div>

      <div className="relative z-10 w-full max-w-sm rounded-[2rem] border border-white/10 bg-[#050505] p-8 shadow-2xl">
        <div className="mb-8">
          <h1 className="text-2xl font-bold uppercase leading-tight tracking-widest text-white">
            Secure<br />Reset
          </h1>
          <p className="mt-2 truncate font-mono text-xs text-gray-500">
            For {email}
          </p>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mb-6 rounded-lg border border-red-500/20 bg-red-500/10 p-3 font-mono text-xs text-red-400"
          >
            [ERROR]: {errorMsg}
          </div>
        )}

        {successMsg
          ? (
            <div role="status" className="py-8 text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-emerald-500/40 bg-emerald-500/20 text-emerald-400">
                <Icons.Check size={32} />
              </div>
              <p className="font-mono text-sm uppercase tracking-wider text-emerald-400">
                {successMsg}
              </p>
              <p className="mt-2 text-xs text-gray-500">
                Redirecting to login...
              </p>
            </div>
          )
          : (
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="space-y-2.5">
                <label
                  htmlFor="new-password"
                  className="flex items-center gap-2 text-[9px] font-bold uppercase tracking-[0.3em] text-gray-600"
                >
                  <Icons.Lock size={12} /> New Password
                </label>
                <div className="relative">
                  <input
                    id="new-password"
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(event) => setPassword(event.currentTarget.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-white/5 bg-white/[0.03] py-4 pl-5 pr-12 font-mono text-sm text-white placeholder-gray-800 transition-all focus:border-canvas-primary/40 focus:bg-white/[0.05] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((current) => !current)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 transition-colors hover:text-white"
                  >
                    {showPassword
                      ? <Icons.EyeOff size={16} />
                      : <Icons.Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                <label
                  htmlFor="confirm-password"
                  className="flex items-center gap-2 text-[9px] font-bold uppercase tracking-[0.3em] text-gray-600"
                >
                  <Icons.Lock size={12} /> Confirm Password
                </label>
                <input
                  id="confirm-password"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(event) =>
                    setConfirmPassword(event.currentTarget.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-white/5 bg-white/[0.03] px-5 py-4 font-mono text-sm text-white placeholder-gray-800 transition-all focus:border-canvas-primary/40 focus:bg-white/[0.05] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="group relative w-full overflow-hidden rounded-xl bg-white py-4 text-[10px] font-bold uppercase tracking-[0.3em] text-black transition-all hover:-translate-y-0.5 active:scale-95 disabled:opacity-50"
              >
                <div className="absolute inset-0 -translate-x-full bg-canvas-primary/20 transition-transform duration-500 group-hover:translate-x-0" />
                <span className="relative z-10 flex items-center justify-center gap-3">
                  {isSubmitting ? "UPDATING..." : "CONFIRM NEW PASSWORD"}
                  {!isSubmitting && <Icons.ArrowRight size={14} />}
                </span>
              </button>
            </form>
          )}
      </div>
    </div>
  );
}
