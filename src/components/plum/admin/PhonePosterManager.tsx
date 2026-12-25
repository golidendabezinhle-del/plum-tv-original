import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { PhonePosterUpload } from "@/components/plum/admin/PhonePosterUpload";
import { listAdminTitles, updateAdminTitle } from "@/lib/plum/admin-catalog.functions";
import type { Title } from "@/lib/plum/types";

/** Lets an admin replace the poster on an existing movie or series from a phone. */
export function PhonePosterManager() {
  const queryClient = useQueryClient();
  const savePoster = useServerFn(updateAdminTitle);
  const { data: titles = [], isLoading } = useQuery({
    queryKey: ["admin", "titles"],
    queryFn: () => listAdminTitles(),
  });
  const [titleId, setTitleId] = useState("");
  const [poster, setPoster] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async (): Promise<void> => {
    if (!titleId) { toast.error("Choose a movie or series first."); return; }
    if (!poster.startsWith("data:image/")) { toast.error("Choose a poster image from your phone first."); return; }
    setBusy(true);
    try {
      await savePoster({ data: { id: titleId, patch: { poster_url: poster } } });
      toast.success("Poster saved to the selected PLUM title.");
      setPoster("");
      void queryClient.invalidateQueries();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save this poster.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-xl border border-border p-4 space-y-3">
      <div>
        <h3 className="font-semibold">Change an existing poster</h3>
        <p className="mt-1 text-sm text-muted-foreground">Choose a movie or series already in PLUM, then select its poster from your phone's Gallery or Files.</p>
      </div>
      <div className="space-y-1">
        <Label htmlFor="plum-poster-existing-title">Movie or series</Label>
        <select id="plum-poster-existing-title" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={titleId} onChange={(event) => setTitleId(event.target.value)} disabled={busy || isLoading}>
          <option value="">{isLoading ? "Loading catalogue…" : "Choose a title"}</option>
          {(titles as Title[]).map((title) => <option key={title.id} value={title.id}>{title.title}</option>)}
        </select>
      </div>
      <PhonePosterUpload value={poster} onChange={setPoster} disabled={busy} id="plum-poster-existing-file" />
      <Button type="button" onClick={save} disabled={busy || !titleId || !poster.startsWith("data:image/")}>{busy ? "Saving poster…" : "Save poster to this title"}</Button>
    </section>
  );
}
