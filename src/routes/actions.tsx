import { createFileRoute } from "@tanstack/react-router";
import CreateHub from "../components/create/CreateHub";

export const Route = createFileRoute("/actions")({
  component: CreateHub,
});
