import { createFileRoute } from "@tanstack/react-router";
import DiscoveryFeed from "../components/discover/DiscoveryFeed";

export const Route = createFileRoute("/discover")({
  component: DiscoverPage,
});
function DiscoverPage() {
  return <DiscoveryFeed />;
}
