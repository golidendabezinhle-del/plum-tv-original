import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { Play, Share2, Copy, Check } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { getTitle } from "@/lib/plum/catalog.functions";
import { PageShell } from "@/components/plum/PageShell";
import { Img, PosterCard, Row } from "@/components/plum/Media";
import { CATEGORY_LABEL, type Category } from "@/lib/plum/types";
import { DownloadButton } from "@/components/plum/DownloadButton";
import { ViewCount } from "@/components/plum/ViewCount";

const titleQuery = (id: string) =>
  queryOptions({
    queryKey: ["title", id],
    queryFn: () => getTitle({ data: { id } }),
  });

function absolute(url: string | null | undefined) {
  return url && /^https:\/\//.test(url) ? url : null;
}

export const Route = createFileRoute("/title/$id")({
  loader: async ({ context, params }) => {
    const data = await context.queryClient.ensureQueryData(
      titleQuery(params.id)
    );

    if (!data) throw notFound();

    return {
      name: data.title.title,
      description: data.title.description,
      image: absolute(
        data.title.backdrop_url ?? data.title.poster_url
      ),
    };
  },

  head: ({ loaderData }) => {
    if (!loaderData) {
      return {
        meta: [{ title: "PLUM TV" }],
      };
    }

    const description =
      loaderData.description?.slice(0, 160) ||
      `Watch ${loaderData.name} on PLUM TV.`;

    return {
      meta: [
        { title: `${loaderData.name} — PLUM TV` },
        { name: "description", content: description },
        { property: "og:title", content: `${loaderData.name} — PLUM TV` },
        { property: "og:description", content: description },
        { property: "og:type", content: "video.other" },
        ...(loaderData.image ? [
          { property: "og:image", content: loaderData.image },
          { name: "twitter:image", content: loaderData.image },
        ] : []),
        { property: "og:site_name", content: "PLUM TV" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },

  notFoundComponent: () => (
    <PageShell>
      <div className="py-32 text-center">
        <h1 className="font-display text-4xl">Title not found</h1>
        <Link to="/" className="mt-5 inline-block underline">
          Back to home
        </Link>
      </div>
    </PageShell>
  ),

  component: TitlePage,
});

function TitlePage() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(titleQuery(id));

  if (!data) throw notFound();
  const { title, episodes, related } = data;

  const seasons = useMemo(
    () =>
      [...new Set(episodes.map((episode) => episode.season))].sort(
        (a, b) => a - b
      ),
    [episodes]
  );

  const [season, setSeason] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  const activeSeason = season ?? seasons[0] ?? 1;
  const isSeries =
    title.category === "series" || episodes.length > 0;

  // Older bulk Drive imports saved series links on the title row instead of creating episode rows.
  // Keep those existing records playable while new imports use proper episode records.
  const playable = isSeries
    ? episodes.length > 0 || !!title.video_url
    : !!title.video_url;

  const background =
    title.backdrop_url ?? title.poster_url;

  // Social shares should always send new viewers to the official Android download page.
  const sharePath = isSeries ? `/title/${id}` : `/watch/${id}`;
  const shareUrl = `https://plum.aclclouds.online/get-app?continue=${encodeURIComponent(sharePath)}`;

  const shareText = `Discover "${title.title}" on PLUM TV PLUS. Download the app here:`;

  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${title.title} — PLUM TV`,
          text: shareText,
          url: shareUrl,
        });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        toast.success("Link copied!");
      }
    } catch {
      // Sharing was cancelled or unavailable.
    }
  };

  const shareEpisode = async (episodeId: string, episodeLabel: string) => {
    const path = `/watch/${id}?ep=${encodeURIComponent(episodeId)}`;
    const url = `https://plum.aclclouds.online/get-app?continue=${encodeURIComponent(path)}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `${title.title} · ${episodeLabel} — PLUM TV`, text: `Watch ${episodeLabel} of ${title.title} on PLUM TV PLUS.`, url });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        toast.success("Episode link copied!");
      } else {
        toast.error("Sharing is not available on this device.");
      }
    } catch (error) {
      if (error instanceof Error && error.name !== "AbortError") toast.error("Could not share this episode.");
    }
  };

  const copyLink = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const field = document.createElement("textarea");
        field.value = shareUrl;
        field.setAttribute("readonly", "");
        field.style.position = "fixed";
        field.style.opacity = "0";
        document.body.appendChild(field);
        field.select();
        const copied = document.execCommand("copy");
        field.remove();
        if (!copied) throw new Error("Clipboard is unavailable in this browser.");
      }
      setCopied(true);
      toast.success("Link copied successfully!");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy link.");
    }
  };

  return (
    <PageShell padTop={false}>
      <section className="relative min-h-[70vh] w-full overflow-hidden">

        {background ? (
          <img
            src={background}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-accent to-background" />
        )}

        <div className="absolute inset-0 bg-black/60" />
        <div className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-black/30" />

        <div className="relative mx-auto flex min-h-[70vh] max-w-[1800px] items-end gap-8 px-4 pb-12 pt-28 md:px-8">

          <div className="hidden w-52 shrink-0 overflow-hidden rounded-lg shadow-xl md:block">
            <div className="relative aspect-[2/3]">
              <Img
                src={title.poster_url}
                alt={title.title}
                className="absolute inset-0 h-full w-full"
              />
            </div>
          </div>

          <div className="max-w-2xl">

            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">
              {CATEGORY_LABEL[title.category as Category] ?? title.category}
              {title.is_african ? " · African" : ""}
            </p>

            <h1 className="mt-3 font-display text-5xl leading-tight md:text-7xl">
              {title.title}
            </h1>

            <p className="mt-3 text-sm text-muted-foreground">
              {[title.release_year, ...title.genres]
                .filter(Boolean)
                .join(" · ")}
              {isSeries && episodes.length > 0
                ? ` · ${seasons.length} Seasons`
                : ""}
            </p>

            {title.description && (
              <p className="mt-5 text-sm leading-relaxed text-foreground/90 md:text-base">
                {title.description}
              </p>
            )}

            <ViewCount titleId={title.id} />

            <div className="mt-7 flex flex-wrap gap-3">

              {playable ? (
                <Link
                  to="/watch/$id"
                  params={{ id }}
                  search={{ ep: undefined }}
                  className="inline-flex items-center gap-2 rounded bg-primary px-7 py-3 font-bold text-primary-foreground shadow-lg hover:opacity-90"
                >
                  <Play className="h-5 w-5 fill-current" />
                  {isSeries ? "Play Series" : "Play Movie"}
                </Link>
              ) : (
                <span className="rounded bg-secondary px-5 py-3 text-sm">
                  Coming soon — no video added yet.
                </span>
              )}

              {!isSeries && (
                <DownloadButton
                  titleId={id}
                  title={title.title}
                  subtitle="Movie"
                  url={title.video_url}
                  requiresAccount
                />
              )}

              <button
                type="button"
                onClick={share}
                className="inline-flex items-center gap-2 rounded border border-border bg-background/80 px-5 py-3 font-semibold hover:bg-accent"
              >
                <Share2 className="h-4 w-4" />
                Share
              </button>

              <button
                type="button"
                onClick={copyLink}
                className="inline-flex items-center gap-2 rounded border border-border bg-background/80 px-5 py-3 font-semibold hover:bg-accent"
              >
                {copied ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                {copied ? "Copied" : "Copy Link"}
              </button>

            </div>
          </div>
        </div>
      </section>

      {isSeries && episodes.length > 0 && (
        <section className="mx-auto mt-8 max-w-[1800px] px-4 md:px-8">

          <div className="flex flex-wrap items-center gap-4">
            <h2 className="font-display text-3xl">
              Episodes
            </h2>

            {seasons.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSeason(s)}
                className={`rounded-full border px-4 py-2 text-sm ${
                  s === activeSeason
                    ? "border-foreground bg-foreground text-background"
                    : "border-border text-muted-foreground"
                }`}
              >
                Season {s}
              </button>
            ))}
          </div>

          <ol className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">

            {episodes
              .filter((episode) => episode.season === activeSeason)
              .map((episode) => (
                <li key={episode.id}>
                  <Link
                    to="/watch/$id"
                    params={{ id }}
                    search={{ ep: episode.id }}
                    className="group flex gap-3 rounded-lg border border-border bg-card p-3 hover:bg-accent"
                  >
                    <div className="relative aspect-video w-36 shrink-0 overflow-hidden rounded">
                      <Img
                        src={episode.thumbnail_url ?? title.backdrop_url}
                        alt={episode.name || `Episode ${episode.episode_number}`}
                        className="absolute inset-0 h-full w-full"
                      />

                      <Play className="absolute inset-0 m-auto h-8 w-8 rounded-full bg-primary p-2 text-primary-foreground" />
                    </div>

                    <div className="min-w-0 py-1">
                      <p className="text-xs text-muted-foreground">
                        Episode {episode.episode_number}
                      </p>

                      <p className="truncate font-semibold">
                        {episode.name || `Episode ${episode.episode_number}`}
                      </p>

                      {episode.description && (
                        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                          {episode.description}
                        </p>
                      )}
                    </div>
                  </Link>
                  <div className="mt-2 pl-1">
                    <DownloadButton
                      titleId={id}
                      episodeId={episode.id}
                      title={title.title}
                      subtitle={`Season ${episode.season} · Episode ${episode.episode_number}`}
                      url={episode.video_url}
                    />
                    <button
                      type="button"
                      onClick={() => void shareEpisode(episode.id, `Season ${episode.season} · Episode ${episode.episode_number}`)}
                      className="ml-2 inline-flex items-center gap-2 rounded border border-border bg-background px-3 py-2 text-sm font-semibold hover:bg-accent"
                      aria-label={`Share episode ${episode.episode_number}`}
                    >
                      <Share2 className="h-4 w-4" /> Share episode
                    </button>
                  </div>
                </li>
              ))}

          </ol>
        </section>
      )}

      {related.length > 0 && (
        <Row heading="More Like This">
          {related.map((item) => (
            <PosterCard key={item.id} title={item} />
          ))}
        </Row>
      )}

    </PageShell>
  );
}