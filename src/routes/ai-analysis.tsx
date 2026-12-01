import { createFileRoute } from "@tanstack/react-router";
import AIAnalysisDashboard from "../components/ai-analysis/AIAnalysisDashboard";

export const Route = createFileRoute("/ai-analysis")({
  component: AIAnalysisDashboard,
  head: () => ({
    meta: [
      { title: "AI Analysis - Real-time Pattern Detection | Muse" },
      {
        name: "description",
        content:
          "Experience real-time AI analysis with pattern detection, blueprint matching, and intelligent recommendations",
      },
    ],
  }),
});
