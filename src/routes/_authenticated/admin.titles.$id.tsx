import { createFileRoute, notFound } from "@tanstack/react-router";
import { PageShell } from "@/components/plum/PageShell";
export const Route = createFileRoute("/_authenticated/admin/titles/$id")({
  loader: () => { throw notFound(); },
  component: () => <PageShell><div className="mx-auto max-w-3xl px-4 py-16"><h1 className="font-display text-3xl">Title editor</h1><p className="mt-3 text-sm text-muted-foreground">The title editor is being connected to the Neon catalogue service.</p></div></PageShell>,
});
