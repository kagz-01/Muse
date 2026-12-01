import { createFileRoute } from "@tanstack/react-router";
import MirrorDashboard from "../components/mirror/MirrorDashboard";

export const Route = createFileRoute("/mirror")({
  component: MirrorDashboard,
  head: () => ({
    meta: [
      { title: "Mirror - Your Personal Analytics | Muse" },
      {
        name: "description",
        content:
          "View your engagement analytics, follower growth, and activity timeline on Muse",
      },
    ],
  }),
});
