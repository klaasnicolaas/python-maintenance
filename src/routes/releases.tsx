import { createFileRoute } from "@tanstack/react-router";
import { Releases } from "../../ui/releases";
export const Route = createFileRoute("/releases")({
  component: Releases,
  head: () => ({ meta: [{ title: "Releases · PyFleet" }] }),
});
