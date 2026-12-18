import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Link2, Loader2, PlusCircle, ScanSearch, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDetectSourceType } from "@/components/plum/admin/MediaField";
import { lookupTitleMetadata } from "@/lib/plum/metadata-lookup.functions";
import {
  MAX_BULK_LINKS,
  draftFromMetadata,
  parseBulkLinks,
  type BulkLinkDraft,
  type BulkLinkMetadata,
} from "@/lib/plum/bulk-link-import";

const LOOKUP_CONCURRENCY = 8;

export function ExternalSourceImport() {
  const qc = useQueryClient();
  const detectSourceType = useDetectSourceType();
  const lookupMetadata = useServerFn(lookupTitleMetadata);
  const [bulkText, setBulkText] = useState("");
  const [drafts, setDrafts] = useState<BulkLinkDraft[]>([]);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupProgress, setLookupProgress] = useState({ done: 0, total: 0 });
  const [saving, setSaving] = useState(false);
  const [published, setPublished] = useState(false);

  const updateDraft = (key: string, patch: Partial<BulkLinkDraft>) => {
    setDrafts((current) => current.map((draft) => draft.key === key ? { ...draft, ...patch } : draft));
  };

  const lookupAll = async () => {
    let links: string[];
    try { links = parseBulkLinks(bulkText); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Check the pasted links."); return; }

    const initial = links.map((url) => ({ ...draftFromMetadata(url, null), lookup: "searching" as const }));
    setDrafts(initial);
    setLookupBusy(true);
    setLookupProgress({ done: 0, total: links.length });
    let found = 0;
    try {
      for (let index = 0; index < initial.length; index += LOOKUP_CONCURRENCY) {
        const batch = initial.slice(index, index + LOOKUP_CONCURRENCY);
        const results = await Promise.all(batch.map(async (draft) => {
          try {
            const response = await lookupMetadata({ data: { url: draft.pageUrl } });
            const result = draftFromMetadata(draft.pageUrl, response.meta as BulkLinkMetadata | null);
            if (result.lookup === "found") found += 1;
            return { ...result, key: draft.key };
          } catch (error) {
            return {
              ...draft,
              lookup: "error" as const,
              message: error instanceof Error ? error.message : "Metadata lookup failed. Enter the details manually.",
            };
          }
        }));
        const byKey = new Map(results.map((result) => [result.key, result]));
        setDrafts((current) => current.map((draft) => byKey.get(draft.key) ?? draft));
        setLookupProgress({ done: Math.min(index + batch.length, links.length), total: links.length });
      }
      toast.success(found ? `Found full details for ${found} of ${links.length} link${links.length === 1 ? "" : "s"}. Review and save.` : "No confident matches. Editable title clues are ready where possible.");
    } finally {
      setLookupBusy(false);
    }
  };

  const saveAll = async () => {
    if (!drafts.length || lookupBusy) return;
    if (drafts.some((draft) => !draft.title.trim())) {
      toast.error("Every link needs a title. Fill the highlighted entries before saving.");
      return;
    }
    setSaving(true);
    try {
      const prepared: Array<{ draft: BulkLinkDraft; sourceType: string | null }> = [];
      for (let index = 0; index < drafts.length; index += 4) {
        const batch = drafts.slice(index, index + 4);
        const results = await Promise.all(batch.map(async (draft) => {
          const { data: duplicate, error: duplicateError } = await supabase
            .from("titles").select("id,title").eq("video_url", draft.pageUrl).limit(1).maybeSingle();
          if (duplicateError) throw duplicateError;
          if (duplicate) throw new Error(`“${draft.title}” uses a link already saved as “${duplicate.title}”.`);
          return { draft, sourceType: await detectSourceType(draft.pageUrl) };
        }));
        prepared.push(...results);
      }

      const rows = prepared.map(({ draft, sourceType }) => {
        const year = draft.year.trim() ? Number(draft.year) : null;
        if (year !== null && (!Number.isInteger(year) || year < 1880 || year > 2100)) {
          throw new Error(`Enter a valid release year for “${draft.title}”.`);
        }
        const path = new URL(draft.pageUrl).pathname.toLowerCase();
        const isDirectVideo = /\.(mp4|m3u8|webm|mkv|mov|m4v)$/i.test(path);
        return {
          title: draft.title.trim(),
          description: draft.description.trim(),
          category: draft.category,
          genres: draft.genres.split(",").map((item) => item.trim()).filter(Boolean),
          release_year: year,
          poster_url: draft.poster.trim() || null,
          backdrop_url: draft.backdrop.trim() || null,
          video_url: draft.pageUrl,
          source_type: sourceType || (isDirectVideo ? null : "embed"),
          is_published: published,
          is_african: false,
          is_featured: false,
        };
      });
      const { error } = await supabase.from("titles").insert(rows);
      if (error) throw error;

      toast.success(`${rows.length} title${rows.length === 1 ? "" : "s"} ${published ? "added and published" : "saved as drafts"} with their details.`);
      setBulkText("");
      setDrafts([]);
      setPublished(false);
      setLookupProgress({ done: 0, total: 0 });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["admin", "titles"] }),
        qc.invalidateQueries({ queryKey: ["home"] }),
      ]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save these links.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="mt-7 space-y-5 rounded-2xl border border-primary/25 bg-card p-4 sm:p-6">
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-primary/15 p-3 text-primary"><Sparkles className="h-5 w-5" /></div>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold">PLUM TV Smart Bulk Link Finder</h2>
          <p className="text-sm text-muted-foreground">Paste up to 50 movie or series links, one per line. PLUM TV finds titles, descriptions, release years, genres and artwork in parallel (8 links at a time).</p>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="bulk-content-links">Movie, series, IMDb or direct video links</Label>
        <Textarea
          id="bulk-content-links"
          rows={6}
          value={bulkText}
          disabled={lookupBusy || saving}
          onChange={(event) => setBulkText(event.target.value)}
          placeholder={"https://www.imdb.com/title/tt0133093/\nhttps://cdn.example.com/movie-name.mp4\nhttps://example.com/another-movie-page"}
          className="font-mono text-xs"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">Up to {MAX_BULK_LINKS} links at once. Duplicate lines are removed.</p>
          <Button type="button" variant="secondary" disabled={lookupBusy || saving || !bulkText.trim()} onClick={() => void lookupAll()}>
            {lookupBusy ? <><Loader2 className="h-4 w-4 animate-spin" /> Finding {lookupProgress.done}/{lookupProgress.total}…</> : <><ScanSearch className="h-4 w-4" /> Find all details</>}
          </Button>
        </div>
      </div>

      {drafts.length > 0 && (
        <div className="space-y-4 border-t border-border pt-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-semibold">Review found details</h3>
            <span className="text-xs text-muted-foreground">{drafts.filter((draft) => draft.lookup === "found").length} matched · {drafts.length} total</span>
          </div>
          {drafts.map((draft, index) => (
            <article key={draft.key} className="space-y-4 rounded-xl border border-border bg-background/45 p-3 sm:p-4">
              <div className="flex items-start gap-3">
                {draft.poster ? <img src={draft.poster} alt="" className="h-24 w-16 shrink-0 rounded-md border border-border object-cover" /> : <div className="flex h-24 w-16 shrink-0 items-center justify-center rounded-md bg-secondary"><Link2 className="h-5 w-5 text-muted-foreground" /></div>}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">Link {index + 1}</p>
                  <p className="mt-1 break-all text-xs text-muted-foreground">{draft.pageUrl}</p>
                  {draft.lookup === "searching" && <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Searching catalogues…</p>}
                  {draft.lookup === "found" && <p className="mt-2 flex items-center gap-1.5 text-xs text-emerald-500"><CheckCircle2 className="h-3.5 w-3.5" /> Details found — review before saving.</p>}
                  {(draft.lookup === "unmatched" || draft.lookup === "error") && <p className="mt-2 text-xs text-amber-500">{draft.message}</p>}
                </div>
                <Button type="button" variant="ghost" size="icon" aria-label={`Remove link ${index + 1}`} disabled={lookupBusy || saving} onClick={() => setDrafts((current) => current.filter((item) => item.key !== draft.key))}><Trash2 className="h-4 w-4" /></Button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2"><Label htmlFor={`${draft.key}-title`}>Title</Label><Input id={`${draft.key}-title`} value={draft.title} onChange={(event) => updateDraft(draft.key, { title: event.target.value })} aria-invalid={!draft.title.trim()} placeholder="Enter title" /></div>
                <div className="space-y-1.5"><Label>Content type</Label><Select value={draft.category} onValueChange={(value) => updateDraft(draft.key, { category: value as BulkLinkDraft["category"] })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="movie">Movie</SelectItem><SelectItem value="series">Series</SelectItem><SelectItem value="drama">Drama</SelectItem></SelectContent></Select></div>
                <div className="space-y-1.5"><Label htmlFor={`${draft.key}-year`}>Release year</Label><Input id={`${draft.key}-year`} inputMode="numeric" value={draft.year} onChange={(event) => updateDraft(draft.key, { year: event.target.value.replace(/\D/g, "").slice(0, 4) })} placeholder="e.g. 2026" /></div>
                <div className="space-y-1.5 sm:col-span-2"><Label htmlFor={`${draft.key}-genres`}>Genres</Label><Input id={`${draft.key}-genres`} value={draft.genres} onChange={(event) => updateDraft(draft.key, { genres: event.target.value })} placeholder="Action, Drama, Thriller" /></div>
                <div className="space-y-1.5 sm:col-span-2"><Label htmlFor={`${draft.key}-description`}>Description</Label><Textarea id={`${draft.key}-description`} rows={3} value={draft.description} onChange={(event) => updateDraft(draft.key, { description: event.target.value })} placeholder="Synopsis" /></div>
              </div>
              <details className="text-sm">
                <summary className="cursor-pointer text-muted-foreground">Artwork addresses</summary>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5"><Label htmlFor={`${draft.key}-poster`}>Poster image URL</Label><Input id={`${draft.key}-poster`} type="url" value={draft.poster} onChange={(event) => updateDraft(draft.key, { poster: event.target.value })} /></div>
                  <div className="space-y-1.5"><Label htmlFor={`${draft.key}-backdrop`}>Backdrop image URL</Label><Input id={`${draft.key}-backdrop`} type="url" value={draft.backdrop} onChange={(event) => updateDraft(draft.key, { backdrop: event.target.value })} /></div>
                </div>
              </details>
            </article>
          ))}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <label className="flex items-center gap-2 text-sm text-muted-foreground"><input type="checkbox" checked={published} onChange={(event) => setPublished(event.target.checked)} className="h-4 w-4 accent-primary" />Publish immediately (only if rights are cleared)</label>
            <Button type="button" onClick={() => void saveAll()} disabled={saving || lookupBusy || !drafts.length}>{saving ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving {drafts.length}…</> : <><PlusCircle className="h-4 w-4" /> Save all to PLUM TV</>}</Button>
          </div>
        </div>
      )}
      <p className="text-xs text-muted-foreground">New entries are drafts by default. Metadata lookup does not copy video files or grant streaming rights; check every match and use only links you may legally stream.</p>
    </section>
  );
}