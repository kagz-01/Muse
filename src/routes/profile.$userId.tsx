import { createFileRoute } from "@tanstack/react-router";
import PublicProfilePage from "../components/profile/PublicProfilePage";

export const Route = createFileRoute("/profile/$userId")({
  component: ProfileRoute,
});

function ProfileRoute() {
  const { userId } = Route.useParams();
  return <PublicProfilePage userId={userId} />;
}
