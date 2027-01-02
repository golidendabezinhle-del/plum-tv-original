import { createFileRoute, Link } from "@tanstack/react-router";
import { BulkMediaImport } from "@/components/plum/admin/BulkMediaImport";
import { BulkEpisodeImport } from "@/components/plum/admin/BulkEpisodeImport";
import { DriveSeriesFolderUpload } from "@/components/plum/admin/DriveSeriesFolderUpload";
import { GoogleVideoPermanentUpload } from "@/components/plum/admin/GoogleVideoPermanentUpload";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/admin/upload")({
  head: () => ({ meta: [{ title: "Upload content — PLUM TV Admin" }] }),
  component: UploadContent,
});

function UploadContent() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl">Upload content</h1>
          <p className="mt-1 text-sm text-muted-foreground">Import Google Drive video links or other external video links in batches of up to 100.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild><Link to="/admin/link-upload">New external link uploader</Link></Button>
          <Button variant="outline" asChild><Link to="/admin">Back to Content</Link></Button>
        </div>
      </div>
      <div className="mb-6"><GoogleVideoPermanentUpload /></div>
      <div className="mb-6"><DriveSeriesFolderUpload /></div>
      <div className="mb-6"><BulkEpisodeImport /></div>
      <BulkMediaImport />
    </div>
  );
}
