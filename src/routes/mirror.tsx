import { createFileRoute } from "@tanstack/react-router";
import MirrorDashboard from "../components/mirror/MirrorDashboard";

export const Route = createFileRoute("/mirror")({
  component: MirrorDashboard,
});
