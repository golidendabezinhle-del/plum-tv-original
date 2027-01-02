import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { addAdminEpisode, getNextAdminEpisodeNumber, listAdminTitles } from "@/lib/plum/admin-catalog.functions";

export function BulkEpisodeImport() {
  const qc = useQueryClient();
  const { data: titles = [] } = useQuery({ queryKey: ["admin", "titles", "episode-import"], queryFn: () => listAdminTitles() });
  const series = titles.filter((t) => t.category === "series" || t.category === "drama");
  const [titleId, setTitleId] = useState("");
  const [season, setSeason] = useState("1");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [video, setVideo] = useState("");
  const nextEpisode = useQuery({
    queryKey: ["admin", "next-episode-number", titleId, season],
    queryFn: () => getNextAdminEpisodeNumber({ data: { titleId, season: Number(season) } }),
    enabled: Boolean(titleId) && Number(season) >= 1,
  });
  useEffect(() => {
    if (titleId) void nextEpisode.refetch();
  }, [titleId, season]);
  const save = useMutation({
    mutationFn: () => addAdminEpisode({ data: { titleId, season: Number(season), episodeNumber: nextEpisode.data ?? 1, name, description, videoUrl: video } }),
    onSuccess: (result) => {
      toast.success(`Episode ${result.episodeNumber} added successfully.`);
      setName("");
      setDescription("");
      setVideo("");
      void qc.invalidateQueries();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not add episode."),
  });

  return (
    <section className="rounded-xl border border-border p-4">
      <h3 className="font-semibold">Add series episode</h3>
      <p className="mt-1 text-sm text-muted-foreground">Choose a series and season. PLUM automatically adds the next episode number.</p>
      <form className="mt-4 grid gap-3 md:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <div className="space-y-1 md:col-span-2">
          <Label>Series</Label>
          <Select value={titleId} onValueChange={setTitleId}>
            <SelectTrigger><SelectValue placeholder="Choose a series" /></SelectTrigger>
            <SelectContent>{series.map((t) => <SelectItem key={t.id} value={t.id}>{t.title}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="episode-season">Season</Label>
          <Input id="episode-season" type="number" min="1" max="100" value={season} onChange={(e) => setSeason(e.target.value)} required />
        </div>
        <div className="space-y-1">
          <Label>Next episode number</Label>
          <Input value={titleId ? (nextEpisode.isFetching ? "Checking…" : String(nextEpisode.data ?? "—")) : "Choose a series"} readOnly />
        </div>
        <div className="space-y-1 md:col-span-2">
          <Label htmlFor="episode-name">Episode title</Label>
          <Input id="episode-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Episode title" required />
        </div>
        <div className="space-y-1 md:col-span-2">
          <Label htmlFor="episode-video">Public video URL</Label>
          <Input id="episode-video" type="url" value={video} onChange={(e) => setVideo(e.target.value)} required />
        </div>
        <div className="space-y-1 md:col-span-2">
          <Label htmlFor="episode-description">Description</Label>
          <Textarea id="episode-description" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
        </div>
        <div className="md:col-span-2">
          <Button type="submit" disabled={!titleId || !video || !name.trim() || save.isPending || nextEpisode.isFetching || !nextEpisode.data}>
            {save.isPending ? "Saving…" : `Add Episode ${nextEpisode.data ?? ""}`}
          </Button>
        </div>
      </form>
    </section>
  );
}
