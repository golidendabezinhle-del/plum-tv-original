import { createFileRoute, notFound, redirect, useNavigate } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getTitle } from "@/lib/plum/catalog.functions";
import { VideoPlayer } from "@/components/plum/VideoPlayer";
import { getProgress, getProgressEntry, saveProgress } from "@/lib/plum/progress";
import { useBack } from "@/lib/plum/use-back";
import { recordPlumView } from "@/lib/plum/playback.functions";
import { canAccessPlumTitle } from "@/lib/plum/subscription.functions";
import { beginPlaybackTracking } from "@/lib/plum/playback-tracking";
import { getViewerSession } from "@/lib/plum/viewer-auth.functions";

const titleQuery = (id: string) => queryOptions({ queryKey: ["title", id], queryFn: () => getTitle({ data: { id } }) });

export const Route = createFileRoute("/watch/$id")({
  beforeLoad: async ({ location }) => {
    const viewer = await getViewerSession();
    if (!viewer) {
      const redirectTo = location.pathname + location.searchStr + location.hash;
      throw redirect({ to: "/join", search: { redirect: redirectTo } });
    }
  },
  validateSearch: (s: Record<string, unknown>) => ({ ep: typeof s["ep"] === "string" ? s["ep"] : undefined }),
  loader: async ({ context, params }) => {
    const d = await context.queryClient.ensureQueryData(titleQuery(params.id));
    if (!d) throw notFound();
    if (d.title.category === "movie" && (d.title.release_year ?? 0) >= 2025) {
      const allowed = await canAccessPlumTitle({ data: { titleId: params.id } });
      if (!allowed) throw redirect({ to: "/subscription" });
    }
    return { name: d.title.title };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData ? `Watch ${loaderData.name} — PLUM TV` : "Watch — PLUM TV" },
      { name: "description", content: loaderData ? `Watch ${loaderData.name} free on PLUM TV.` : "Watch on PLUM TV." },
      { property: "og:title", content: loaderData ? `Watch ${loaderData.name}` : "Watch on PLUM TV" },
      { property: "og:description", content: "Stream free on PLUM TV. No sign-up." },
      { property: "og:type", content: "video.other" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Watch,
});

const AUTO_KEY = "plumtv.autonext";

function Watch() {
  const { id } = Route.useParams();
  const { ep } = Route.useSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(titleQuery(id));
  const detail = data!;
  const { title, episodes } = detail;

  const playbackStop = useRef<(() => void) | null>(null);
  useEffect(() => () => playbackStop.current?.(), []);

  const [autoNext, setAutoNext] = useState(true);
  useEffect(() => setAutoNext(localStorage.getItem(AUTO_KEY) !== "0"), []);
  const changeAuto = (v: boolean) => {
    setAutoNext(v);
    localStorage.setItem(AUTO_KEY, v ? "1" : "0");
  };

  // Pick episode: URL → last watched → first
  const [savedEp, setSavedEp] = useState<string | undefined>(undefined);
  const [startAt, setStartAt] = useState<number | null>(null);
  useEffect(() => {
    const entry = getProgressEntry(id);
    setSavedEp(entry?.episodeId);
  }, [id]);
  const epIndex = useMemo(() => {
    if (!episodes.length) return -1;
    const wanted = ep ?? savedEp;
    const i = episodes.findIndex((e) => e.id === wanted);
    return i === -1 ? 0 : i;
  }, [episodes, ep, savedEp]);
  const episode = epIndex >= 0 ? episodes[epIndex] : undefined;
  const nextEp = epIndex >= 0 ? episodes[epIndex + 1] : undefined;

  useEffect(() => {
    setStartAt(getProgress(id, episode?.id));
  }, [id, episode?.id]);

  const onPlayStart = useCallback(() => {
    playbackStop.current?.();
    playbackStop.current = beginPlaybackTracking("title", id);
    if (!id.startsWith("termux-") && !id.startsWith("plum-series-") && !id.startsWith("plum-import-")) {
      void recordPlumView({ data: { titleId: id } }).then(() => {
        for (const key of [["title", id], ["home"], ["browse"], ["search"], ["admin", "titles"], ["admin", "audience-counts"]]) {
          void queryClient.invalidateQueries({ queryKey: key });
        }
      });
    }
  }, [id, queryClient]);

  const onProgress = useCallback(
    (position: number, duration: number) => {
      saveProgress({
        titleId: id,
        episodeId: episode?.id,
        position,
        duration,
        name: episode ? `${title.title} · S${episode.season} E${episode.episode_number}` : title.title,
        image: episode?.thumbnail_url ?? title.backdrop_url ?? title.poster_url,
      });
    },
    [id, episode, title],
  );

  const goTitle = useCallback(() => navigate({ to: "/title/$id", params: { id } }), [navigate, id]);
  const back = useBack(goTitle);
  const onInternal = useCallback((slug: string) => navigate({ to: "/live/$slug", params: { slug }, replace: true }), [navigate]);

  const next = nextEp
    ? {
        label: `Next: S${nextEp.season} E${nextEp.episode_number}${nextEp.name ? ` ${nextEp.name}` : ""}`,
        go: () => navigate({ to: "/watch/$id", params: { id }, search: { ep: nextEp.id }, replace: true }),
      }
    : null;

  if (startAt === null) return <div className="fixed inset-0 bg-background" />;

  return (
    <VideoPlayer
      key={episode?.id ?? id}
      src={episode?.video_url ?? title.video_url ?? ""}
      storedType={episode?.source_type ?? title.source_type}
      subtitleUrl={episode?.subtitle_url ?? (episode ? null : title.subtitle_url)}
      title={title.title}
      subtitle={episode ? `Season ${episode.season} · Episode ${episode.episode_number}${episode.name ? ` · ${episode.name}` : ""}` : [title.release_year, ...title.genres.slice(0, 2)].filter(Boolean).join(" · ")}
      poster={episode?.thumbnail_url ?? title.backdrop_url}
      startAt={startAt}
      next={next}
      autoNext={autoNext}
      onAutoNextChange={episodes.length > 1 ? changeAuto : undefined}
      onProgress={onProgress}
      onPlayStart={onPlayStart}
      onBack={back}
      onInternal={onInternal}
    />
  );
}