import { createFileRoute } from "@tanstack/react-router";
import AIAnalysisDashboard from "../components/ai-analysis/AIAnalysisDashboard";

export const Route = createFileRoute("/ai-analysis")({
  component: AIAnalysisDashboard,
  head: () => ({ meta: [{ title: "AI Analysis - Socratic Reflection | Muse" }] }),
});
