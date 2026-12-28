import { createFileRoute, Link } from "@tanstack/react-router";
import { ManualLinkUpload } from "@/components/plum/admin/ManualLinkUpload";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/admin/link-upload")({
  head: () => ({ meta: [{ title: "External link upload — PLUM TV Admin" }] }),
  component: ManualLinkUploadPage,
});

function ManualLinkUploadPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl">External link upload</h1>
          <p className="mt-1 text-sm text-muted-foreground">A new, separate upload option for links and posters.</p>
        </div>
        <Button variant="outline" asChild><Link to="/admin/upload">Back to Upload Centre</Link></Button>
      </div>
      <ManualLinkUpload />
    </div>
  );
}
