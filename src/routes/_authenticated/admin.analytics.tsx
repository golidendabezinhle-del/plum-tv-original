import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Eye, Film, LogIn, Radio, RefreshCw, UserPlus, Users, PlayCircle } from "lucide-react";
import { getPlumAdminAnalytics } from "@/lib/plum/playback.functions";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/plum/Media";
import { parseAudienceReport, type AudienceReport } from "@/lib/plum/audience-report";

export const Route = createFileRoute("/_authenticated/admin/analytics")({
  head: () => ({ meta: [
    { title: "Audience numbers — PLUM TV Admin" },
    { name: "description", content: "Private PLUM TV visitor, viewer, sign-in and playback reporting." },
    { property: "og:title", content: "PLUM TV audience numbers" },
    { property: "og:description", content: "Administrator audience reporting for PLUM TV." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: AudienceDashboard,
});

function AudienceDashboard() {
  const { data, isLoading, error, refetch, isFetching } = useQuery<AudienceReport>({
    queryKey: ["admin", "audience-counts"],
    queryFn: async () => {
      return parseAudienceReport(await getPlumAdminAnalytics());
    },
    refetchInterval: 30_000,
    retry: 1,
  });

  const metrics = [
    { icon: Users, label: "Unique visitors (30 days)", value: data?.visitors, detail: "Distinct browsers/devices that opened PLUM TV" },
    { icon: Eye, label: "Active visitors", value: data?.activeVisitors, detail: "Browsers active in the last 5 minutes" },
    { icon: PlayCircle, label: "Confirmed viewers now", value: data?.watchingNow, detail: data?.watchingNow === null ? "Waiting for playback database migration" : "Playback actually started; refreshed every 30 seconds" },
    { icon: Radio, label: "Live-channel viewers", value: data?.liveViewers, detail: data?.liveViewers === null ? "Waiting for playback database migration" : "Confirmed live playback in the last 90 seconds" },
    { icon: Eye, label: "Browsing player pages", value: data?.browsingPlayers, detail: "Opened watch/live pages, whether playing or not" },
    { icon: Film, label: "Plays (30 days)", value: data?.plays, detail: "Confirmed movie and series playback starts" },
    { icon: Users, label: "Guest plays (30 days)", value: data?.guestPlays, detail: "Playback starts without a signed-in viewer account" },
    { icon: UserPlus, label: "Registered-user plays (30 days)", value: data?.registeredPlays, detail: "Playback starts by signed-in viewers; admin excluded" },
    { icon: Eye, label: "Page views (30 days)", value: data?.pageViews, detail: "Every tracked PLUM TV page opening and navigation" },
    { icon: UserPlus, label: "Registered viewers", value: data?.signups, detail: "All viewer accounts; administrator accounts excluded" },
    { icon: LogIn, label: "Viewer sign-ins (30 days)", value: data?.signins, detail: "Successful phone/PIN sign-ins" },
    { icon: Radio, label: "Live channels", value: data?.publishedChannels, detail: "Published channels" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl">Audience dashboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">Visitor, registration and playback activity. Refreshes automatically every 30 seconds. Confirmed viewers are counted only after playback starts.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
          <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>
      {isLoading ? <Spinner /> : null}
      {error ? <p role="alert" className="text-sm text-destructive">Unable to load audience data. Please try again.</p> : null}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(({ icon: Icon, label, value, detail }) => (
          <div key={label} className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between gap-2 text-muted-foreground">
              <span className="text-sm">{label}</span><Icon className="h-5 w-5 shrink-0" />
            </div>
            <p className="mt-4 text-3xl font-bold tabular-nums">{value == null ? "—" : value.toLocaleString("en-US")}</p>
            <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
          </div>
        ))}
      </div>
      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-lg font-bold">Views by movie and series</h2>
        <p className="mt-1 text-xs text-muted-foreground">Private owner-only totals for every published movie and series.</p>
        {data?.topMovies.length ? (
          <ol className="mt-4 divide-y divide-border">
            {data.topMovies.map((item, index) => (
              <li key={item.id} className="flex items-center gap-3 py-3">
                <span className="w-7 text-sm font-semibold tabular-nums text-muted-foreground">{index + 1}.</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{item.title}</p>
                  <p className="text-xs capitalize text-muted-foreground">{item.category}</p>
                </div>
                <span className="shrink-0 text-sm font-semibold tabular-nums">{item.views.toLocaleString("en-US")} plays</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">No published movies or series are available yet.</p>
        )}
      </section>
      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-lg font-bold">Most-watched series</h2>
        <p className="mt-1 text-xs text-muted-foreground">Ranked by confirmed playback starts across all episodes in each series.</p>
        {data?.topSeries.length ? (
          <ol className="mt-4 divide-y divide-border">
            {data.topSeries.map((item, index) => (
              <li key={item.id} className="flex items-center gap-3 py-3">
                <span className="w-7 text-sm font-semibold tabular-nums text-muted-foreground">{index + 1}.</span>
                <p className="min-w-0 flex-1 truncate text-sm font-semibold">{item.title}</p>
                <span className="shrink-0 text-sm font-semibold tabular-nums">{item.views.toLocaleString("en-US")} plays</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">No series playback has been recorded yet.</p>
        )}
      </section>
      <p className="text-xs text-muted-foreground">Visitor counts use a random browser identifier and temporary tab session. No email addresses or passwords are shown in this dashboard.</p>
    </div>
  );
}