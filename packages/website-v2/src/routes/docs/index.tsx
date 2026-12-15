import { createFileRoute, redirect } from "@tanstack/react-router";
import { docsHome } from "../../documentation/docsHome";

export const Route = createFileRoute("/docs/")({
  loader: () => {
    throw redirect({ ...docsHome });
  },
  component: () => null,
});
