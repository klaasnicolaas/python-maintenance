import { createFileRoute } from "@tanstack/react-router";
import { PyPI } from "../../ui/pypi";
export const Route = createFileRoute("/pypi")({
  component: PyPI,
  head: () => ({ meta: [{ title: "PyPI · PyFleet" }] }),
});
