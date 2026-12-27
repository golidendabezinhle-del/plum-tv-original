import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

type LocalMediaItem = { name: string; uri: string };
type NativeBridge = { saveLocalVideos: () => void };
declare global { interface Window { PlumNative?: NativeBridge } }

/** Device-local import through Android Storage Access Framework. */
export function UploadCentre() {
  const [items, setItems] = useState<LocalMediaItem[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onSaved = (event: Event) => {
      setBusy(false);
      try {
        const result = JSON.parse((event as CustomEvent<string>).detail) as { items?: LocalMediaItem[]; error?: string };
        const saved = result.items ?? [];
        if (saved.length) {
          setItems((current) => [...current, ...saved]);
          toast.success(`${saved.length} video(s) saved on this device.`);
        }
        if (result.error) toast.error(result.error);
        if (!saved.length && !result.error) toast.info("No videos were saved.");
      } catch { toast.error("PLUM could not read the local storage result."); }
    };
    window.addEventListener("plum-local-media-saved", onSaved);
    return () => window.removeEventListener("plum-local-media-saved", onSaved);
  }, []);

  const saveLocally = () => {
    if (!window.PlumNative?.saveLocalVideos) {
      toast.error("Local phone and SD-card saving is available in the PLUM TV Android app.");
      return;
    }
    setBusy(true);
    window.PlumNative.saveLocalVideos();
  };

  return (
    <section className="rounded-xl border border-primary/30 p-4 space-y-4">
      <div>
        <h3 className="font-semibold">PLUM Upload Centre</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Save videos directly from Gallery, internal phone storage or an SD card.
          Choose internal storage or an SD-card folder each time, then select multiple videos.
        </p>
      </div>
      <Button type="button" onClick={saveLocally} disabled={busy}>
        {busy ? "Waiting for Android storage…" : "Choose videos and save to this device"}
      </Button>
      <p className="text-xs text-muted-foreground">
        Videos are copied to the folder you choose and stay on this device. They are not uploaded to VCDN or added to the shared Neon catalogue.
        Use the separate external-link importer to add hosted video links to PLUM.
      </p>
      {items.length > 0 && (
        <div className="space-y-2" aria-live="polite">
          <h4 className="text-sm font-semibold">Saved on this device</h4>
          {items.map((item, index) => (
            <div key={item.uri + index} className="rounded-lg border border-border p-3 text-sm">
              <span className="block truncate">{item.name}</span>
              <span className="text-xs text-muted-foreground">Saved locally</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
