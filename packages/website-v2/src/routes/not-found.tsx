import { createFileRoute } from "@tanstack/react-router";
import { NotFound } from "../components/NotFound";
import { m } from "../paraglide/messages";

export const Route = createFileRoute("/not-found")({
  head: () => ({
    meta: [
      { title: m.not_found_meta_title() },
      { name: "robots", content: "noindex, follow" },
    ],
  }),
  component: NotFound,
});
