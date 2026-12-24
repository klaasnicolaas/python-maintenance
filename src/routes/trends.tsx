import { createFileRoute } from "@tanstack/react-router";
import { Trends } from "../../ui/trends";
export const Route = createFileRoute("/trends")({
  component: Trends,
  head: () => ({ meta: [{ title: "Trends · PyFleet" }] }),
});
