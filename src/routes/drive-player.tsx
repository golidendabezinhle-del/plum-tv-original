import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ExternalLink, Play, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/drive-player")({
  head: () => ({
    meta: [
      { title: "PLUM Drive Player" },
      { name: "description", content: "Play shared Google Drive videos in a dedicated PLUM TV player." },
    ],
  }),
  component: DrivePlayerPage,
});

function getDriveFileId(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.hostname !== "drive.google.com" && url.hostname !== "www.drive.google.com" && url.hostname !== "docs.google.com") return null;
    const segments = url.pathname.split("/").filter(Boolean);\n    const fileMarker = segments.findIndex((part) => part === "d");\n    const id = (fileMarker >= 0 ? segments[fileMarker + 1] : null) ?? url.searchParams.get("id");
    return id && /^[A-Za-z0-9_-]{10,}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

function DrivePlayerPage() {
  const [link, setLink] = useState("");
  const [submitted, setSubmitted] = useState("");
  const fileId = useMemo(() => getDriveFileId(submitted), [submitted]);
  const previewUrl = fileId ? `https://drive.google.com/file/d/${fileId}/preview` : "";
  const originalUrl = fileId ? `https://drive.google.com/file/d/${fileId}/view` : "";

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shared = params.get("url") ?? params.get("drive");
    if (shared) {
      setLink(shared);
      setSubmitted(shared);
    }
  }, []);

  const play = () => setSubmitted(link.trim());

  return (
    <main className="min-h-screen bg-[#050505] text-white">
      <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-4 py-6 sm:px-6 lg:px-8">
        <header className="mb-8 flex items-center justify-between gap-3">
          <Link to="/" className="inline-flex items-center gap-2 text-sm text-zinc-300 transition hover:text-white">
            <ArrowLeft className="h-4 w-4" /> PLUM TV
          </Link>
          <span className="rounded-full border border-white/15 px-3 py-1 text-xs tracking-[0.18em] text-zinc-400">DRIVE PLAYER</span>
        </header>

        <section className="mx-auto w-full max-w-4xl">
          <div className="mb-6 text-center">
            <div className="mb-3 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/5 text-xl font-black">P</div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">PLUM Drive Player</h1>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-zinc-400">
              Paste a Google Drive video link. PLUM will open it in Google’s own embedded video player.
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 shadow-2xl sm:p-6">
            <label htmlFor="drive-link" className="mb-2 block text-sm font-medium text-zinc-200">Google Drive video link</label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id="drive-link"
                value={link}
                onChange={(event) => setLink(event.target.value)}
                onKeyDown={(event) => { if (event.key === "Enter") play(); }}
                placeholder="https://drive.google.com/file/d/…/view"
                className="h-12 border-white/15 bg-black/50 text-white placeholder:text-zinc-600"
                inputMode="url"
                autoComplete="url"
              />
              <Button onClick={play} disabled={!link.trim()} className="h-12 shrink-0 bg-white px-6 font-semibold text-black hover:bg-zinc-200">
                <Play className="mr-2 h-4 w-4 fill-current" /> Play video
              </Button>
            </div>
            {submitted && !fileId && (
              <p role="alert" className="mt-3 text-sm text-red-300">That does not look like a Google Drive file link. Paste the full sharing link.</p>
            )}
          </div>

          {fileId && (
            <section className="mt-6 overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
                <div className="flex items-center gap-2 text-sm font-medium text-zinc-200">
                  <Play className="h-4 w-4" /> Google Drive video
                </div>
                <a href={originalUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white">
                  Open in Drive <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
              <div className="relative aspect-video w-full bg-black">
                <iframe
                  key={fileId}
                  src={previewUrl}
                  title="Google Drive video player"
                  className="absolute inset-0 h-full w-full border-0"
                  allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              </div>
              <div className="flex items-start gap-2 border-t border-white/10 bg-zinc-950 px-4 py-3 text-xs leading-5 text-zinc-400">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-zinc-300" />
                If Google shows “You need access”, change the file’s General access to “Anyone with the link — Viewer”. This player cannot bypass Drive permissions.
              </div>
            </section>
          )}

          <div className="mt-6 rounded-xl border border-white/10 bg-white/[0.025] p-4 text-sm leading-6 text-zinc-400">
            <p className="font-semibold text-zinc-200">How it works</p>
            <ol className="mt-2 list-inside list-decimal space-y-1">
              <li>Paste the original Google Drive sharing link.</li>
              <li>PLUM extracts the file ID and opens Google’s preview player.</li>
              <li>Playback is controlled by Google Drive and the file owner’s sharing permissions.</li>
            </ol>
          </div>

          <footer className="mt-auto pt-10 text-center text-xs text-zinc-600">PLUM TV · Independent Google Drive playback page</footer>
        </section>
      </div>
    </main>
  );
}
