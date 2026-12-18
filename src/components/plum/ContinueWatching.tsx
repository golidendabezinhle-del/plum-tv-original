import { Link } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { listProgress, removeProgress, type ProgressEntry } from "@/lib/plum/progress";
import { Img, Row } from "./Media";

export function ContinueWatching() {
  const [items, setItems] = useState<ProgressEntry[]>([]);
  useEffect(() => setItems(listProgress()), []);
  if (!items.length) return null;
  return (
    <Row heading="Continue Watching">
      {items.map((e) => (
        <div key={e.titleId} className="group relative w-64 shrink-0 sm:w-72">
          <Link
            to="/watch/$id"
            params={{ id: e.titleId }}
            search={{ ep: e.episodeId }}
            className="block overflow-hidden rounded-md bg-card"
          >
            <div className="relative aspect-video">
              <Img src={e.image} alt={e.name} className="absolute inset-0 h-full w-full" />
              <div className="absolute inset-x-0 bottom-0 h-1 bg-foreground/20">
                <div className="h-full bg-foreground" style={{ width: `${Math.min(100, (e.position / (e.duration || 1)) * 100)}%` }} />
              </div>
            </div>
            <p className="truncate p-3 text-sm font-semibold">{e.name}</p>
          </Link>
          <button
            aria-label={`Remove ${e.name} from Continue Watching`}
            onClick={() => {
              removeProgress(e.titleId);
              setItems(listProgress());
            }}
            className="absolute right-2 top-2 rounded-full bg-overlay p-1.5 opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </Row>
  );
}