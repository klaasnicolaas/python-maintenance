import { createFileRoute } from "@tanstack/react-router";
import { Packages } from "../../ui/packages";
export const Route = createFileRoute("/packages")({
  component: Packages,
  head: () => ({ meta: [{ title: "Packages · PyFleet" }] }),
});
