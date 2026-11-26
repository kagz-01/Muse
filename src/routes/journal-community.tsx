import { createFileRoute } from "@tanstack/react-router";
import CommunityJournalPage from "../components/community/CommunityJournalPage";

export const Route = createFileRoute("/journal-community")({
  component: CommunityJournalPage,
});
