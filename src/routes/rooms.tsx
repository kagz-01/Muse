import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router";
import RoomsGallery from "../components/rooms/RoomsGallery";

export const Route = createFileRoute("/rooms")({
  component: RoomsRoute,
});

function RoomsRoute() {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  return pathname.startsWith("/rooms/") ? <Outlet /> : <RoomsGallery />;
}
