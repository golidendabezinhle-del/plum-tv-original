import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Radio, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Spinner } from "@/components/plum/Media";

export const Route = createFileRoute("/_authenticated/admin/channels/")({
  head: () => ({ meta: [
    { title: "Channel directory — PLUM TV Admin" },
    { name: "description", content: "Manage PLUM TV live channels." },
    { property: "og:title", content: "PLUM TV channel directory" },
    { property: "og:description", content: "Private PLUM TV channel management." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ChannelsAdmin,
});

function ChannelsAdmin() {
  const qc = useQueryClient();
  const key = ["admin", "channels"];
  const { data, isLoading } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase.from("channels").select("*, channel_items(count)").order("sort_order").order("created_at");
      if (error) throw error;
      return data;
    },
  });
  const update = useMutation({
    mutationFn: async ({ id, is_published }: { id: string; is_published: boolean }) => {
      const { error } = await supabase.from("channels").update({ is_published }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
    onError: (e) => toast.error((e as Error).message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("channels").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl">Live channels</h1>
          <p className="text-sm text-muted-foreground">Playlist channels play your videos back to back, non-stop. Mark a channel as a live broadcast only for real-time streams.</p>
        </div>
        <Button asChild>
          <Link to="/admin/channels/$id" params={{ id: "new" }}>
            <Plus className="h-4 w-4" /> New channel
          </Link>
        </Button>
      </div>
      <div className="mt-6">
        {isLoading && <Spinner className="mx-auto" />}
        {!isLoading && !data?.length && <div className="rounded-lg border border-dashed border-border py-16 text-center text-muted-foreground">No channels yet.</div>}
        <ul className="divide-y divide-border rounded-lg border border-border">
          {data?.map((c) => {
            const count = (c.channel_items as unknown as { count: number }[])[0]?.count ?? 0;
            return (
              <li key={c.id} className="flex flex-wrap items-center gap-3 p-3">
                <div className="flex h-12 w-20 items-center justify-center overflow-hidden rounded bg-charcoal">
                  {c.logo_url ? <img src={c.logo_url} alt="" className="max-h-full max-w-full object-contain" /> : <Radio className="h-5 w-5 text-muted-foreground" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{c.name}</p>
                  <p className="text-xs text-muted-foreground">
                    /live/{c.slug} · {c.is_realtime ? "Live broadcast" : "Playlist"} · {count} video{count === 1 ? "" : "s"}
                  </p>
                </div>
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Switch checked={c.is_published} onCheckedChange={(v) => update.mutate({ id: c.id, is_published: v })} aria-label="Published" />
                  {c.is_published ? "Published" : "Hidden"}
                </label>
                <Button variant="ghost" size="icon" asChild>
                  <Link to="/admin/channels/$id" params={{ id: c.id }} aria-label={`Edit ${c.name}`}>
                    <Pencil className="h-4 w-4" />
                  </Link>
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete ${c.name}`}
                  onClick={() => {
                    if (confirm(`Delete channel "${c.name}" and its playlist?`)) remove.mutate(c.id);
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}