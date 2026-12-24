import { useRef, useState } from "react";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

type Props = { value: string; onChange: (value: string) => void; disabled?: boolean; id?: string };

/** Picks an image from the phone and compresses it before saving it with the Neon catalogue record. */
export function PhonePosterUpload({ value, onChange, disabled = false, id = "plum-phone-poster" }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const choose = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Choose a JPG, PNG or WebP poster image.");
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      toast.error("Choose an image smaller than 15 MB.");
      return;
    }
    setBusy(true);
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 1000 / bitmap.width, 1500 / bitmap.height);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("This browser cannot prepare the poster image.");
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.78));
      if (!blob) throw new Error("Could not prepare this image. Try a JPG or PNG file.");
      if (blob.size > 450 * 1024) throw new Error("This poster is still too large after compression. Choose a smaller image.");
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Could not read the poster image."));
        reader.onerror = () => reject(new Error("Could not read the poster image."));
        reader.readAsDataURL(blob);
      });
      onChange(dataUrl);
      toast.success("Poster image selected. Save the movie to keep it.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load this poster image.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>Poster image from phone</Label>
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        disabled={disabled || busy}
        onChange={(event) => void choose(event.target.files?.[0])}
        className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-2 file:text-sm"
      />
      {busy && <p className="text-xs text-muted-foreground">Preparing poster…</p>}
      {value.startsWith("data:image/") && (
        <div className="flex items-start gap-3">
          <img src={value} alt="Selected poster preview" className="h-28 w-20 rounded-md border object-cover" />
          <button type="button" className="text-xs text-destructive underline" disabled={disabled || busy} onClick={() => onChange("")}>Remove poster</button>
        </div>
      )}
      <p className="text-xs text-muted-foreground">Choose an image from Gallery or Files. PLUM compresses it and saves it with the catalogue item.</p>
    </div>
  );
}
