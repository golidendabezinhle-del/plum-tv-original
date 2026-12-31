import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Settings, Gauge, Check } from "lucide-react";
import { PageShell } from "@/components/plum/PageShell";

const KEY = "plumtv.data-saver.v1";

export const Route = createFileRoute("/settings")({ component: SettingsPage });

function SettingsPage() {
  const [dataSaver, setDataSaver] = useState(true);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const saved = localStorage.getItem(KEY);\n    if (saved === null) localStorage.setItem(KEY, "1");\n    setDataSaver(saved !== "0");
    setReady(true);
  }, []);
  const update = (enabled: boolean) => {
    setDataSaver(enabled);
    localStorage.setItem(KEY, enabled ? "1" : "0");
  };
  return (
    <PageShell>
      <div className="mx-auto max-w-3xl px-4 py-8 md:px-8">
        <div className="mb-8 flex items-center gap-3"><Settings className="h-7 w-7" /><div><h1 className="font-display text-4xl">Settings</h1><p className="text-sm text-muted-foreground">Control your PLUM TV viewing experience.</p></div></div>
        <section className="rounded-2xl border border-border bg-card p-5">
          <div className="flex items-start gap-4"><span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-secondary"><Gauge className="h-6 w-6" /></span><div className="min-w-0 flex-1"><h2 className="font-semibold">Data Saver</h2><p className="mt-1 text-sm text-muted-foreground">Prefer lower video quality on supported HLS streams to reduce mobile data use.</p><p className="mt-3 text-xs text-muted-foreground">When enabled, PLUM TV targets 360p where available. You can still change quality in the player.</p></div><button type="button" disabled={!ready} role="switch" aria-checked={dataSaver} onClick={() => update(!dataSaver)} className={`relative h-7 w-12 shrink-0 rounded-full transition ${dataSaver ? "bg-foreground" : "bg-muted"}`}><span className={`absolute top-1 h-5 w-5 rounded-full bg-background transition-all ${dataSaver ? "left-6" : "left-1"}`} /></button></div>
          <div className="mt-5 flex items-center gap-2 border-t border-border pt-4 text-xs text-muted-foreground">{dataSaver ? <><Check className="h-4 w-4" /> Data Saver is on for this device.</> : "Data Saver is off. Your connection's automatic quality limit still applies."}</div>
        </section>
      </div>
    </PageShell>
  );
}