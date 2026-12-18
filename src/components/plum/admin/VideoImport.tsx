import { useServerFn } from '@tanstack/react-start';
import { Download, Loader2, RotateCcw, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from '@/components/ui/alert-dialog';
import { startVideoImport, copyVideoImportPart, cancelVideoImport } from '@/lib/plum/import.functions';
import { importUrlSchema, type VideoTransfer } from '@/lib/plum/import-policy';
import { classifySource } from '@/lib/plum/source';

// Background job state kept outside the component so navigating back doesn't cancel it
interface BackgroundJob {
  id: string;
  url: string;
  transfer: VideoTransfer | null;
  offset: number;
  total: number;
  state: 'idle' | 'working' | 'paused';
  error: string | null;
  stopped: boolean;
  mediaUrl: string | null;
}

let activeJob: BackgroundJob | null = null;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((fn) => fn());
}

export function VideoImport({ url, disabled, onComplete, onBusyChange, id }: {
  url: string; disabled: boolean; onComplete: (url: string) => void; onBusyChange: (busy: boolean) => void; id: string;
}) {
  const start = useServerFn(startVideoImport);
  const copy = useServerFn(copyVideoImportPart);
  const cancel = useServerFn(cancelVideoImport);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [rights, setRights] = useState(false);

  const [, setTick] = useState(0);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const listener = () => setTick((t) => t + 1);
    listeners.add(listener);

    // If an upload finished while on another page, apply the completed URL
    if (activeJob && (activeJob.id === id || activeJob.url === url) && activeJob.mediaUrl) {
      onCompleteRef.current(activeJob.mediaUrl);
      activeJob = null;
      notify();
    }

    return () => {
      listeners.delete(listener);
      // Keeps uploading in the background when you navigate away
    };
  }, [id, url]);

  const currentJob = activeJob && (activeJob.id === id || activeJob.url === url) ? activeJob : null;
  const state = currentJob?.state ?? 'idle';
  const offset = currentJob?.offset ?? 0;
  const total = currentJob?.total ?? 0;
  const error = currentJob?.error ?? null;

  useEffect(() => {
    onBusyChange(state !== 'idle');
  }, [state, onBusyChange]);

  const cleanUp = async () => {
    if (!activeJob) return;
    const pending = activeJob.transfer;
    activeJob = null;
    notify();
    if (pending) {
      try {
        await cancel({ data: pending });
      } catch {
        toast.error('Import stopped. Incomplete parts will expire.');
      }
    }
  };

  const run = async () => {
    setConfirmOpen(false);
    if (!activeJob) {
      activeJob = {
        id,
        url,
        transfer: null,
        offset: 0,
        total: 0,
        state: 'working',
        error: null,
        stopped: false,
        mediaUrl: null,
      };
    } else {
      activeJob.state = 'working';
      activeJob.error = null;
      activeJob.stopped = false;
    }
    notify();

    try {
      if (!activeJob.transfer) {
        const input = importUrlSchema.parse({ url, rightsConfirmed: rights });
        activeJob.transfer = await start({ data: input });
        activeJob.total = activeJob.transfer.size;
        notify();
      }

      while (activeJob && !activeJob.stopped) {
        const pending = activeJob.transfer;
        if (!pending) break;

        const result = await copy({ data: pending });
        if (!activeJob || activeJob.stopped) break;

        activeJob.offset = result.offset;
        notify();

        if (result.complete && result.mediaUrl) {
          activeJob.mediaUrl = result.mediaUrl;
          activeJob.state = 'idle';
          onCompleteRef.current(result.mediaUrl);
          toast.success('Video imported! Save your changes to attach it.');
          activeJob = null;
          notify();
          return;
        }
      }

      if (activeJob && activeJob.stopped) {
        await cleanUp();
      }
    } catch (cause) {
      if (!activeJob || activeJob.stopped) {
        await cleanUp();
        return;
      }
      activeJob.error = cause instanceof Error ? cause.message : 'Import failed. Try again with a fresh video link.';
      activeJob.state = activeJob.transfer ? 'paused' : 'idle';
      notify();
    }
  };

  const stop = () => {
    if (activeJob) {
      activeJob.stopped = true;
      notify();
      void cleanUp();
    }
  };

  const percent = total ? Math.min(100, Math.floor((offset / total) * 100)) : 0;
  const externalEmbed = classifySource(url, 'https://plum.tv').type === 'embed';

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {state === 'idle' && externalEmbed ? (
          <p className="text-xs text-muted-foreground">External player link detected. PLUM TV will play this through the provider's embed player; it cannot be copied as a direct video file.</p>
        ) : state === 'idle' ? (
          <Button
            type="button"
            variant="secondary"
            disabled={disabled || !/^https:\/\//i.test(url)}
            onClick={() => {
              setRights(false);
              setConfirmOpen(true);
            }}
          >
            <Download className="h-4 w-4" /> Import to storage
          </Button>
        ) : (
          <>
            {state === 'paused' ? (
              <Button type="button" variant="secondary" onClick={() => void run()}>
                <RotateCcw className="h-4 w-4" /> Retry import
              </Button>
            ) : (
              <span className="inline-flex items-center gap-2 text-sm text-muted-foreground" role="status">
                <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> Importing in background…
              </span>
            )}
            <Button type="button" variant="ghost" size="sm" onClick={stop}>
              <X className="h-4 w-4" /> Cancel import
            </Button>
          </>
        )}
      </div>

      {state !== 'idle' && (
        <div className="space-y-2" aria-live="polite">
          <Progress value={percent} aria-label="Video import progress" />
          <p className="text-xs text-muted-foreground">
            {percent}% · {(offset / 1048576).toFixed(1)} / {(total / 1048576).toFixed(1)} MB
          </p>
          <p className="text-xs text-emerald-400">
            Running in background — you can go back and navigate the app while it uploads.
          </p>
        </div>
      )}

      {error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Copy video to PLUM TV?</AlertDialogTitle>
            <AlertDialogDescription>
              The link must still work. Maximum 5 GB per file. Storage and transfer charges may apply.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex items-start gap-3">
            <Checkbox id={`${id}-rights`} checked={rights} onCheckedChange={(checked) => setRights(checked === true)} />
            <Label htmlFor={`${id}-rights`} className="leading-5">
              I have permission to copy and stream this video.
            </Label>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Not now</AlertDialogCancel>
            <Button type="button" disabled={!rights} onClick={() => void run()}>
              <Download className="h-4 w-4" /> Start import
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}