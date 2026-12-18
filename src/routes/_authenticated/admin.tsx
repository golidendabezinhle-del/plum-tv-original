import { createFileRoute, Link, Outlet, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, LogOut, Radio, ChartNoAxesCombined, Mail } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Logo } from "@/components/plum/Logo";
import { Spinner } from "@/components/plum/Media";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Admin — PLUM TV" },
      { name: "description", content: "Manage PLUM TV content and live channels." },
      { property: "og:title", content: "PLUM TV admin" },
      { property: "og:description", content: "PLUM TV content management." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminLayout,
});

function AdminLayout() {
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const { data: isAdmin, isLoading } = useQuery({
    queryKey: ["is-admin", user.id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("has_role", { _user_id: user.id, _role: "admin" });
      if (error) throw error;
      return !!data;
    },
  });
  const signOut = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/" });
  };
  const tab = "shrink-0 whitespace-nowrap rounded px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground data-[status=active]:bg-secondary data-[status=active]:text-foreground";

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:flex sm:flex-wrap">
          <div className="flex min-w-0 items-center gap-2">
          <Logo />
          <span className="rounded bg-secondary px-2 py-0.5 text-xs font-semibold uppercase tracking-wider">Admin</span>
          </div>
          <nav aria-label="Admin navigation" className="order-3 col-span-2 flex min-w-0 gap-1 overflow-x-auto sm:order-none">
            <Link to="/admin" activeOptions={{ exact: true }} className={tab}>
              Content
            </Link>
            <Link to="/admin/channels" className={tab}>
              Live channels
            </Link>
            <Link to="/admin/analytics" className={tab}>
              <span className="inline-flex items-center gap-1.5"><ChartNoAxesCombined className="h-4 w-4" /> Audience</span>
            </Link>
            <Link to="/admin/assistance" className={tab}>
              <span className="inline-flex items-center gap-1.5"><Mail className="h-4 w-4" /> Assistance Inbox</span>
            </Link>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/">
                <ExternalLink className="h-4 w-4" /> View site
              </Link>
            </Button>
            <Button variant="ghost" size="sm" onClick={signOut}>
              <LogOut className="h-4 w-4" /> Sign out
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">
        {isLoading ? (
          <Spinner className="mx-auto mt-20" />
        ) : isAdmin ? (
          <Outlet />
        ) : (
          <div className="mx-auto mt-20 max-w-md text-center">
            <p className="font-display text-3xl">Not an administrator</p>
            <p className="mt-2 text-sm text-muted-foreground">
              {user.email} is signed in but doesn't have admin access. Only the PLUM TV administrator can manage content.
            </p>
            <Button className="mt-4" onClick={signOut}>
              Sign out
            </Button>
          </div>
        )}
      </main>
    </div>
  );
}