import { createFileRoute, redirect } from "@tanstack/react-router";
import LandingPage from "../components/landing/LandingPage.tsx";

export const Route = createFileRoute("/")({
  component: LandingPage,
  beforeLoad: () => {
    throw redirect({ to: "/dashboard" });
  },
  head: () => ({
    meta: [
      { title: "Muse | Digital Synthesis Gateway" },
      {
        name: "description",
        content:
          "Capture raw thought, contemplate patterns, and synthesize your digital soul with Muse.",
      },
    ],
  }),
});
