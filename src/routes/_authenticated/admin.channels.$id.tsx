import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowLeft, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Spinner } from "@/components/plum/Media";
import { MediaField, useDetectSourceType } from "@/components/plum/admin/MediaField";
import { slugify } from "@/lib/plum/format";
import type { ChannelItem } from "@/lib/plum/types";

export const Route = createFileRoute("/_authenticated/admin/channels/$id")({
  head: () => ({ meta: [
    { title: "Channel editor — PLUM TV Admin" },
    { name: "description", content: "Edit a PLUM TV channel and its programme list." },
    { property: "og:title", content: "PLUM TV channel editor" },
    { property: "og:description", content: "Private channel editing on PLUM TV." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ChannelEditor,
});


function readVideoDuration(url: string): Promise<number | null> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    let settled = false;
    const finish = (value: number | null) => {
      if (settled) return;
      settled = true;
      video.onloadedmetadata = null;
      video.onerror = null;
      video.removeAttribute("src");
      video.load();
      resolve(value);
    };
    const timeout = window.setTimeout(() => finish(null), 15000);
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      window.clearTimeout(timeout);
      finish(Number.isFinite(video.duration) && video.duration > 0 ? Math.round(video.duration) : null);
    };
    video.onerror = () => {
      window.clearTimeout(timeout);
      finish(null);
    };
    video.src = url;
  });
}

type Form = { name: string; slug: string; description: string; logo_url: string; is_realtime: boolean; is_published: boolean; sort_order: string };

function ChannelEditor() {
  const { id } = Route.useParams();
  const isNew = id === "new";
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: existing, isLoading } = useQuery({
    queryKey: ["admin", "channel", id],
    enabled: !isNew,
    queryFn: async () => {
      const { data, error } = await supabase.from("channels").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const [form, setForm] = useState<Form>({ name: "", slug: "", description: "", logo_url: "", is_realtime: false, is_published: true, sort_order: "0" });
  const [slugTouched, setSlugTouched] = useState(false);
  useEffect(() => {
    if (existing) {
      setForm({
        name: existing.name,
        slug: existing.slug,
        description: existing.description,
        logo_url: existing.logo_url ?? "",
        is_realtime: existing.is_realtime,
        is_published: existing.is_published,
        sort_order: String(existing.sort_order),
      });
      setSlugTouched(true);
    }
  }, [existing]);

  const save = useMutation({
    mutationFn: async () => {
      const slug = slugify(form.slug || form.name);
      if (!form.name.trim() || !slug) throw new Error("Give the channel a name.");
      const row = {
        name: form.name.trim(),
        slug,
        description: form.description.trim(),
        logo_url: form.logo_url.trim() || null,
        is_realtime: form.is_realtime,
        is_published: form.is_published,
        sort_order: parseInt(form.sort_order, 10) || 0,
      };
      if (isNew) {
        const { data, error } = await supabase.from("channels").insert(row).select("id").single();
        if (error) throw error.code === "23505" ? new Error("That channel address is already used.") : error;
        return data.id;
      }
      const { error } = await supabase.from("channels").update(row).eq("id", id);
      if (error) throw error.code === "23505" ? new Error("That channel address is already used.") : error;
      return id;
    },
    onSuccess: (newId) => {
      toast.success("Channel saved");
      qc.invalidateQueries({ queryKey: ["admin"] });
      qc.invalidateQueries({ queryKey: ["channels"] });
      if (isNew) navigate({ to: "/admin/channels/$id", params: { id: newId }, replace: true });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  if (!isNew && isLoading) return <Spinner className="mx-auto mt-20" />;
  if (!isNew && !existing) return <p className="text-muted-foreground">This channel no longer exists.</p>;

  return (
    <div className="mx-auto max-w-3xl">
      <Link to="/admin/channels" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> All channels
      </Link>
      <h1 className="mt-2 font-display text-4xl">{isNew ? "New channel" : `Edit: ${existing?.name}`}</h1>
      <form
        className="mt-6 space-y-4 rounded-lg border border-border bg-card p-5"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="c-name">Channel name</Label>
            <Input
              id="c-name"
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value, slug: slugTouched ? f.slug : slugify(e.target.value) }))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="c-slug">Channel address</Label>
            <div className="flex items-center rounded-md border border-input pl-3 text-sm text-muted-foreground">
              /live/
              <input
                id="c-slug"
                className="h-9 flex-1 bg-transparent px-1 text-foreground outline-none"
                value={form.slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setForm((f) => ({ ...f, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") }));
                }}
              />
            </div>
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="c-desc">Description</Label>
          <Textarea id="c-desc" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </div>
        <MediaField id="c-logo" label="Channel logo" kind="image" value={form.logo_url} onChange={(v) => setForm((f) => ({ ...f, logo_url: v }))} />
        <div className="flex flex-wrap items-center gap-6">
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={form.is_realtime} onCheckedChange={(v) => setForm({ ...form, is_realtime: v })} />
            Genuine live broadcast (real-time stream)
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={form.is_published} onCheckedChange={(v) => setForm({ ...form, is_published: v })} /> Published
          </label>
          <div className="flex items-center gap-2 text-sm">
            <Label htmlFor="c-order">Order</Label>
            <Input id="c-order" className="w-20" inputMode="numeric" value={form.sort_order} onChange={(e) => setForm({ ...form, sort_order: e.target.value.replace(/[^\d-]/g, "") })} />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          {form.is_realtime
            ? "Viewers see a red LIVE badge and no timeline. Add the live stream link (e.g. .m3u8) as the only video."
            : "Viewers see a PLAYLIST badge. Videos play one after another and loop back to the start."}
        </p>
        <div className="flex gap-3">
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? "Saving…" : isNew ? "Create channel" : "Save channel"}
          </Button>
          {!isNew && existing && (
            <Button variant="secondary" asChild>
              <Link to="/live/$slug" params={{ slug: existing.slug }}>
                Watch channel
              </Link>
            </Button>
          )}
        </div>
      </form>
      {isNew ? <p className="mt-6 text-sm text-muted-foreground">Create the channel first, then build its playlist.</p> : <Playlist channelId={id} />}
    </div>
  );
}

function Playlist({ channelId }: { channelId: string }) {
  const qc = useQueryClient();
  const detect = useDetectSourceType();
  const key = ["admin", "channel-items", channelId];
  const { data: items, isLoading } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase.from("channel_items").select("*").eq("channel_id", channelId).order("position").order("created_at");
      if (error) throw error;
      return data;
    },
  });
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("");
  const [detectedFileDuration, setDetectedFileDuration] = useState<number | null>(null);
  useEffect(() => {
    if (!items?.length) return;
    let cancelled = false;
    (async () => {
      const corrections = await Promise.all(items.map(async (item) => {
        const actual = await readVideoDuration(item.video_url);
        return actual && Math.abs(actual - (item.duration_seconds ?? 0)) > 2 ? { id: item.id, duration_seconds: actual } : null;
      }));
      if (cancelled) return;
      const changed = corrections.filter((v): v is { id: string; duration_seconds: number } => v !== null);
      if (changed.length) {
        await Promise.all(changed.map((v) => supabase.from("channel_items").update({ duration_seconds: v.duration_seconds }).eq("id", v.id)));
        qc.invalidateQueries({ queryKey: key });
      }
    })();
    return () => { cancelled = true; };
  }, [items, qc]);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: key });
    qc.invalidateQueries({ queryKey: ["channel"] });
  };

  const add = useMutation({
    mutationFn: async () => {
      if (!url.trim()) throw new Error("Add a video link or upload a file.");
      const position = (items?.reduce((m, i) => Math.max(m, i.position), -1) ?? -1) + 1;
      const startsFirstScheduleItem = !items?.length;
      const detectedDuration = detectedFileDuration ?? await readVideoDuration(url.trim());
      const manualMinutes = Number.parseInt(durationMinutes, 10);
      const durationSeconds = detectedDuration ?? (Number.isFinite(manualMinutes) && manualMinutes > 0 ? manualMinutes * 60 : null);
      if (!durationSeconds) throw new Error("The video runtime couldn't be read automatically. Enter its runtime in minutes.");
      const { error } = await supabase.from("channel_items").insert({
        channel_id: channelId,
        title: title.trim(),
        video_url: url.trim(),
        source_type: await detect(url.trim()),
        duration_seconds: durationSeconds,
        position,
      });
      if (error) throw error;
      // Start a brand-new channel's first programme at the beginning, not at
      // an arbitrary offset based on how long ago its channel row was created.
      if (startsFirstScheduleItem) {
        const { error: scheduleError } = await supabase
          .from("channels")
          .update({ schedule_started_at: new Date().toISOString() })
          .eq("id", channelId);
        if (scheduleError) throw scheduleError;
      }
    },
    onSuccess: () => {
      setTitle("");
      setUrl("");
      setDurationMinutes("");
      toast.success("Added to playlist");
      refresh();
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const move = useMutation({
    mutationFn: async ({ list, from, to }: { list: ChannelItem[]; from: number; to: number }) => {
      const next = [...list];
      const [it] = next.splice(from, 1);
      next.splice(to, 0, it!);
      await Promise.all(next.map((i, idx) => (i.position !== idx ? supabase.from("channel_items").update({ position: idx }).eq("id", i.id) : null)));
    },
    onSuccess: refresh,
    onError: (e) => toast.error((e as Error).message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("channel_items").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: refresh,
    onError: (e) => toast.error((e as Error).message),
  });
  const restartSchedule = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("channels")
        .update({ schedule_started_at: new Date().toISOString() })
        .eq("id", channelId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Broadcast schedule restarted from programme 1");
      refresh();
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const updateDuration = async (id: string, minutes: number) => {
    const duration_seconds = Math.max(1, Math.round(minutes || 90)) * 60;
    const { error } = await supabase.from("channel_items").update({ duration_seconds }).eq("id", id);
    if (error) toast.error(error.message);
    else refresh();
  };

  const rename = async (id: string, value: string) => {
    const { error } = await supabase.from("channel_items").update({ title: value }).eq("id", id);
    if (error) toast.error(error.message);
    else refresh();
  };

  return (
    <section className="mt-8 rounded-lg border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl">Live TV schedule</h2>
          <p className="text-sm text-muted-foreground">Programmes play in order and repeat continuously. Every viewer joins the same wall-clock position.</p>
        </div>
        <Button type="button" variant="secondary" size="sm" disabled={!items?.length || restartSchedule.isPending} onClick={() => restartSchedule.mutate()}>
          {restartSchedule.isPending ? "Restarting…" : "Start from programme 1 now"}
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Uploaded video runtimes are detected and corrected automatically. For links that do not expose video metadata, enter the full runtime manually.</p>
      {isLoading ? (
        <Spinner className="mx-auto mt-6" />
      ) : items?.length ? (
        <ol className="mt-4 divide-y divide-border">
          {items.map((it, i) => (
            <li key={it.id} className="flex items-center gap-2 py-2">
              <span className="w-6 text-xs text-muted-foreground">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <input
                  defaultValue={it.title}
                  placeholder={`Video ${i + 1}`}
                  onBlur={(e) => e.target.value !== it.title && rename(it.id, e.target.value)}
                  className="w-full bg-transparent text-sm font-medium outline-none focus:underline"
                  aria-label="Video title"
                />
                <p className="truncate text-xs text-muted-foreground">{it.video_url}</p>
                <label className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">Runtime (minutes)
                  <input type="number" min="1" step="1" defaultValue={it.duration_seconds ? Math.round(it.duration_seconds / 60) : ""} onBlur={(e) => { const value = Number(e.target.value); if (value > 0 && value !== Math.round((it.duration_seconds ?? 0) / 60)) updateDuration(it.id, value); }} className="w-20 rounded border border-input bg-background px-2 py-1 text-foreground" aria-label="Programme runtime in minutes" />
                </label>
              </div>
              <Button variant="ghost" size="icon" disabled={i === 0 || move.isPending} onClick={() => move.mutate({ list: items, from: i, to: i - 1 })} aria-label="Move up">
                <ArrowUp className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" disabled={i === items.length - 1 || move.isPending} onClick={() => move.mutate({ list: items, from: i, to: i + 1 })} aria-label="Move down">
                <ArrowDown className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" onClick={() => remove.mutate(it.id)} aria-label="Remove from playlist">
                <Trash2 className="h-4 w-4" />
              </Button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">The playlist is empty — viewers will see "off air".</p>
      )}

      <form
        className="mt-6 space-y-3 rounded-md border border-dashed border-border p-4"
        onSubmit={(e) => {
          e.preventDefault();
          add.mutate();
        }}
      >
        <p className="text-sm font-semibold">Add a video</p>
        <div className="space-y-2">
          <Label htmlFor="pi-title">Title</Label>
          <Input id="pi-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Morning News" />
        </div>
        <MediaField id="pi-url" label="Video link or file" kind="video" value={url} onChange={(value) => { setUrl(value); setDetectedFileDuration(null); }} onDurationDetected={setDetectedFileDuration} />
        <div className="space-y-2">
          <Label htmlFor="pi-duration">Runtime (minutes)</Label>
          <Input id="pi-duration" type="number" min="1" step="1" value={durationMinutes} onChange={(e) => setDurationMinutes(e.target.value)} placeholder="Auto-detected; enter only if needed" />
          <p className="text-xs text-muted-foreground">The app reads the uploaded video length automatically. Enter minutes only if the video link does not provide its duration.</p>
        </div>
        <Button type="submit" disabled={add.isPending}>
          <Plus className="h-4 w-4" /> {add.isPending ? "Adding…" : "Add to playlist"}
        </Button>
      </form>
    </section>
  );
}