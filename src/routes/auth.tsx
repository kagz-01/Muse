import { createFileRoute } from "@tanstack/react-router";
import AuthModal from "../components/modals/AuthModal";

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>) => ({
    mode: search.mode === "signup" ? "signup" : "login",
  }),
  component: AuthPage,
});

function AuthPage() {
  const { mode } = Route.useSearch();

  return (
    <div className="min-h-screen bg-[#07070a] text-white">
      <AuthModal
        initialMode={mode}
        onClose={() => {
          globalThis.location.href = "/";
        }}
      />
    </div>
  );
}
