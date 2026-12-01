import {
  createFileRoute,
  Outlet,
  useRouterState,
} from "@tanstack/react-router";
import ProfilePage from "../components/profile/ProfilePage";

export const Route = createFileRoute("/profile")({
  component: ProfileRoute,
});

function ProfileRoute() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  return pathname.startsWith("/profile/") ? <Outlet /> : <ProfilePage />;
}
