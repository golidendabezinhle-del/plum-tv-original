import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PhonePosterUpload } from "@/components/plum/admin/PhonePosterUpload";
import { addExternalSeriesToCatalog, addExternalVideoToCatalog, listExternalSeriesForUpload } from "@/lib/plum/import.functions";
import { lookupTitleMetadata } from "@/lib/plum/metadata-lookup.functions";
import { CATEGORIES, CATEGORY_LABEL, type Category } from "@/lib/plum/types";

function isHttpUrl(value: string) {
  try { const url = new URL(value); return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password; }
  catch { return false; }
}

export function ManualLinkUpload() {
  const queryClient = useQueryClient();
  const [urls, setUrls] = useState("");
  const [title, setTitle] = useState("");
  const [seriesOptions, setSeriesOptions] = useState<Array<{ id: string; title: string }>>([]);
  const [selectedSeriesId, setSelectedSeriesId] = useState("");
  const [episodeTitles, setEpisodeTitles] = useState("");
  const [description, setDescription] = useState("");
  const [year, setYear] = useState("");
  const [category, setCategory] = useState<Category>("movie");
  const [poster, setPoster] = useState("");
  const [posterUrl, setPosterUrl] = useState("");
  const [genres, setGenres] = useState("");
  const [saving, setSaving] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [metadataStatus, setMetadataStatus] = useState("");

  useEffect(() => {
    let active = true;
    void listExternalSeriesForUpload({ data: {} }).then((items) => {
      if (active) setSeriesOptions(items);
    }).catch(() => {
      if (active) toast.error("Could not load the existing series list.");
    });
    return () => { active = false; };
  }, []);

  const findMetadata = async () => {
    const firstUrl = urls.split(/\r?\n/).map((line) => line.trim()).find(Boolean);
    if (!firstUrl || !isHttpUrl(firstUrl)) { toast.error("Paste a valid video link first."); return; }
    setLookingUp(true);
    setMetadataStatus("Searching for title details…");
    try {
      const result = await lookupTitleMetadata({ data: { url: firstUrl, title: title.trim() || undefined } });
      const meta = result.meta;
      if (!meta) {
        setMetadataStatus("No reliable match found. Enter the details manually.");
        toast.message("No matching title found. You can still complete the fields manually.");
        return;
      }
      const foundTitle = meta.name || meta.title || "";
      if (foundTitle) setTitle(foundTitle);
      if (meta.description) setDescription(meta.description);
      const foundYear = String(meta.releaseInfo || meta.year || "").match(/(?:18|19|20|21)\d{2}/)?.[0];
      if (foundYear) setYear(foundYear);
      const foundPoster = meta.poster || "";
      if (foundPoster) { setPoster(""); setPosterUrl(foundPoster); }
      if (meta.background) setPosterUrl((current) => current || meta.background || "");
      const foundGenres = meta.genres || meta.genre || [];
      if (foundGenres.length) setGenres(foundGenres.join(", "));
      if (meta.type === "series" || meta.type === "movie") setCategory(meta.type);
      setMetadataStatus("Details found. Check and edit them before saving.");
      toast.success("Title details found. Review them before adding to PLUM TV.");
    } catch (error) {
      setMetadataStatus("Metadata search failed. You can enter details manually.");
      toast.error(error instanceof Error ? error.message : "Could not search for title details.");
    } finally { setLookingUp(false); }
  };

  const saveLinks = async () => {
    const links = [...new Set(urls.split(/\r?\n/).map((line) => line.trim()).filter(Boolean))];
    if (!links.length) { toast.error("Paste at least one video link."); return; }
    if (links.length > 100) { toast.error("You can add up to 100 links at once."); return; }
    const invalid = links.find((link) => !isHttpUrl(link));
    if (invalid) { toast.error("Every link must be a public HTTP or HTTPS link."); return; }
    if (!title.trim()) { toast.error("Enter a movie or series title."); return; }
    if (posterUrl.trim() && !isHttpUrl(posterUrl.trim())) { toast.error("Poster URL must start with http:// or https://."); return; }
    const customTitles = episodeTitles.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    if (customTitles.length && customTitles.length !== links.length) {
      toast.error("If you enter episode titles, add exactly one title per video link."); return;
    }
    setSaving(true);
    let saved = 0;
    try {
      const artwork = poster || posterUrl.trim() || null;
      const genreList = genres.split(",").map((part) => part.trim()).filter(Boolean);
      if (category === "series") {
        const episodes = links.map((videoUrl, index) => ({
          name: customTitles[index] || `Episode ${String(index + 1).padStart(2, "0")}`,
          videoUrl,
        }));
        const result = await addExternalSeriesToCatalog({ data: {
          title: title.trim(), existingSeriesId: selectedSeriesId || undefined, description, releaseYear: year ? Number(year) : null,
          posterUrl: artwork, backdropUrl: artwork, genres: genreList, episodes,
        } });
        saved = result.episodesAdded;
        toast.success(`Series saved with ${saved} playable episode(s).`);
      } else {
        for (let index = 0; index < links.length; index++) {
          const itemTitle = links.length > 1 ? `${title.trim()} ${index + 1}` : title.trim();
          await addExternalVideoToCatalog({ data: {
            title: itemTitle, description, category,
            releaseYear: year ? Number(year) : null,
            posterUrl: artwork, backdropUrl: artwork, videoUrl: links[index],
            sourceType: "external", genres: genreList, isAfrican: false,
          } });
          saved++;
        }
        toast.success(`${saved} video link(s) added to PLUM TV.`);
      }
      setUrls("");
      setEpisodeTitles("");
      void queryClient.invalidateQueries();
    } catch (error) {
      toast.error(`${saved} saved. ${error instanceof Error ? error.message : "The remaining links could not be saved."}`);
      void queryClient.invalidateQueries();
    } finally { setSaving(false); }
  };

  return (
    <section className="space-y-5 rounded-xl border border-border p-4 sm:p-6">
      <div>
        <h2 className="text-xl font-semibold">Add external video links</h2>
        <p className="mt-1 text-sm text-muted-foreground">Add public MP4/WebM/MKV links, HLS (.m3u8), or Google Drive shared video links. Series links are saved as playable episodes under one series title.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1 sm:col-span-2 rounded-lg border border-primary/30 bg-muted/30 p-3">
          <Label>Choose an existing series (optional)</Label>
          <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={selectedSeriesId} onChange={(e) => {
            const id = e.target.value;
            setSelectedSeriesId(id);
            const selected = seriesOptions.find((item) => item.id === id);
            if (selected) {
              setTitle(selected.title);
              setCategory("series");
            } else {
              setTitle("");
            }
          }}>
            <option value="">Create a new series / leave unselected</option>
            {seriesOptions.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
          <p className="text-xs text-muted-foreground">Select a series to add these links as episodes. PLUM will switch the category to Series automatically. To create a new series, leave this blank and choose Series below.</p>
        </div>
<div className="space-y-1 sm:col-span-2"><Label>Movie or series title</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Enter title" /></div>
        <div className="space-y-1"><Label>Category</Label><select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={category} onChange={(e) => setCategory(e.target.value as Category)}>{CATEGORIES.map((item) => <option key={item} value={item}>{CATEGORY_LABEL[item]}</option>)}</select></div>
        <div className="space-y-1"><Label>Release year</Label><Input type="number" min="1880" max="2200" value={year} onChange={(e) => setYear(e.target.value)} placeholder="2026" /></div>
        <div className="space-y-1 sm:col-span-2"><Label>Description</Label><Textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Write a short description" /></div>
        <div className="space-y-1 sm:col-span-2"><Label>Genres · comma separated</Label><Input value={genres} onChange={(e) => setGenres(e.target.value)} placeholder="Drama, Action, African" /></div>
        <div className="space-y-2 sm:col-span-2"><Label>Poster from your phone</Label><PhonePosterUpload value={poster} onChange={setPoster} id="plum-manual-link-poster" /></div>
        <div className="space-y-1 sm:col-span-2"><Label>Or poster image URL</Label><Input value={posterUrl} onChange={(e) => setPosterUrl(e.target.value)} placeholder="https://example.com/poster.jpg" /></div>
        {poster.startsWith("data:image/") && <div className="sm:col-span-2"><p className="text-xs text-muted-foreground">Phone poster selected. It will be attached to the series and its episodes.</p></div>}
        <div className="space-y-1 sm:col-span-2"><Label>Video links · one per line · maximum 100</Label><Textarea rows={7} value={urls} onChange={(e) => setUrls(e.target.value)} onBlur={() => { if (!title.trim() && urls.trim()) void findMetadata(); }} placeholder={"https://drive.google.com/file/d/FILE_ID/view?usp=sharing\nhttps://example.com/video.mp4\nhttps://example.com/playlist.m3u8"} /></div>
        <div className="sm:col-span-2">{metadataStatus && <p className="text-xs text-muted-foreground">{metadataStatus}</p>}</div>
        <div className="space-y-1 sm:col-span-2"><Label>Optional episode titles · one per line, in the same order</Label><Textarea rows={3} value={episodeTitles} onChange={(e) => setEpisodeTitles(e.target.value)} placeholder={"Episode 1 - The Beginning\nEpisode 2 - New Start"} /><p className="text-xs text-muted-foreground">For Series, each link becomes an episode in Season 1. Leave blank to generate episode names automatically.</p></div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <p className="text-xs text-muted-foreground">Links and poster details are saved in Neon. A link must be publicly accessible and its host must allow playback.</p>
        <Button type="button" onClick={() => void saveLinks()} disabled={saving}>{saving ? "Saving links…" : "Add links to PLUM TV"}</Button>
      </div>
    </section>
  );
}
