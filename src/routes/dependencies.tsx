import { createFileRoute } from "@tanstack/react-router";
import { Dependencies } from "../../ui/maintenance";
export const Route = createFileRoute("/dependencies")({
  component: Dependencies,
  head: () => ({ meta: [{ title: "Dependencies · PyFleet" }] }),
});
