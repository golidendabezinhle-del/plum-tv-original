import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Mail, RefreshCw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/plum/Media";

export const Route = createFileRoute("/_authenticated/admin/assistance")({
  head: () => ({ meta: [
    { title: "Private Assistance Inbox — PLUM TV Admin" },
    { name: "robots", content: "noindex" },
  ] }),
  component: AssistanceInbox,
});

type SupportMessage = {
  id: string;
  sender_name: string;
  sender_contact: string | null;
  message: string;
  status: "new" | "read" | "replied";
  created_at: string;
};

function AssistanceInbox() {
  const qc = useQueryClient();
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["admin", "support-messages"],
    queryFn: async () => {
      const { data, error } = await supabase.from("support_messages").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data as SupportMessage[];
    },
    refetchInterval: 30000,
  });
  const update = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: SupportMessage["status"] }) => {
      const { error } = await supabase.from("support_messages").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "support-messages"] }),
    onError: (e) => toast.error(e.message),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl">Private Assistance Inbox</h1>
          <p className="mt-1 text-sm text-muted-foreground">Private messages submitted by viewers. Visible only to administrators.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
          <RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>
      <div className="flex items-center gap-2 rounded-lg border border-purple-400/20 bg-purple-500/5 p-3 text-sm text-muted-foreground">
        <ShieldCheck className="h-4 w-4 shrink-0 text-purple-300" /> Viewer submissions are not publicly readable; database access is restricted to admin accounts.
      </div>
      {isLoading ? <Spinner /> : null}
      {error ? <p role="alert" className="text-sm text-destructive">Could not load private messages. Check administrator access and database connection.</p> : null}
      {!isLoading && !error && !data?.length ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center">
          <Mail className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-3 font-semibold">No messages yet</p>
          <p className="mt-1 text-sm text-muted-foreground">New viewer assistance requests will appear here.</p>
        </div>
      ) : null}
      <div className="space-y-3">
        {data?.map((item) => (
          <article key={item.id} className="rounded-xl border border-border bg-card p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold">{item.sender_name}</p>
                {item.sender_contact ? <p className="mt-0.5 break-all text-sm text-muted-foreground">{item.sender_contact}</p> : <p className="mt-0.5 text-xs text-muted-foreground">No contact details supplied</p>}
                <p className="mt-1 text-xs text-muted-foreground">{new Date(item.created_at).toLocaleString()}</p>
              </div>
              <select aria-label={`Status for message from ${item.sender_name}`} value={item.status} disabled={update.isPending} onChange={(e) => update.mutate({ id: item.id, status: e.target.value as SupportMessage["status"] })} className="rounded-md border border-input bg-background px-3 py-2 text-sm">
                <option value="new">New</option>
                <option value="read">Read</option>
                <option value="replied">Replied</option>
              </select>
            </div>
            <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-6">{item.message}</p>
          </article>
        ))}
      </div>
    </div>
  );
}