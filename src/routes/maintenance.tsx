import { createFileRoute } from "@tanstack/react-router";
import { Maintenance } from "../../ui/maintenance";
export const Route = createFileRoute("/maintenance")({
  component: Maintenance,
  head: () => ({ meta: [{ title: "Maintenance · PyFleet" }] }),
});
