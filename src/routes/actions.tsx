import { createFileRoute } from "@tanstack/react-router";
import { ActionCenter } from "../../ui/action-center";
export const Route = createFileRoute("/actions")({
  component: ActionCenter,
  head: () => ({ meta: [{ title: "Action Center · PyFleet" }] }),
});
