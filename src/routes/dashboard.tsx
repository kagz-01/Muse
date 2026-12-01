import {
  createFileRoute,
  Outlet,
  useRouterState,
} from "@tanstack/react-router";
import PulseHome from "../components/dashboard/PulseHome";

export const Route = createFileRoute("/dashboard")({
  component: DashboardRoute,
});

function DashboardRoute() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  if (pathname.startsWith("/dashboard/rooms/")) {
    return <Outlet />;
  }

  return <PulseHome />;
}
