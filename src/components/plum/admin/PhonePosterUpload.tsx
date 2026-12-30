import { useRef, useState } from "react";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

type Props = {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  id?: string;
  mode?: "poster" | "backdrop";
};

/** Selects artwork from Android Gallery/Files and compresses it before saving. */
export function PhonePosterUpload({
  value,
  onChange,
  disabled = false,
  id = "plum-phone-poster",
  mode = "poster",
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const isBackdrop = mode === "backdrop";
  const label = isBackdrop ? "Backdrop image from phone" : "Poster image from phone";

  const choose = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Choose a JPG, PNG or WebP image.");
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      toast.error("Choose an image smaller than 15 MB.");
      return;
    }
    setBusy(true);
    let bitmap: ImageBitmap | undefined;
    try {
      bitmap = await createImageBitmap(file);
      const maxWidth = isBackdrop ? 1600 : 1000;
      const maxHeight = isBackdrop ? 900 : 1500;
      const scale = Math.min(1, maxWidth / bitmap.width, maxHeight / bitmap.height);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("This device cannot prepare the image.");
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      bitmap = undefined;
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", isBackdrop ? 0.72 : 0.78));
      if (!blob) throw new Error("Could not prepare this image. Try a JPG or PNG file.");
      if (blob.size > 450 * 1024) throw new Error("Image is still too large after compression. Choose a smaller image.");
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Could not read the image."));
        reader.onerror = () => reject(new Error("Could not read the image."));
        reader.readAsDataURL(blob);
      });
      onChange(dataUrl);
      toast.success(`${isBackdrop ? "Backdrop" : "Poster"} selected. Save the content to keep it.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load this image.");
    } finally {
      bitmap?.close();
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={disabled || busy}
        onChange={(event) => void choose(event.target.files?.[0])}
        className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-2 file:text-sm"
      />
      {busy && <p className="text-xs text-muted-foreground">Compressing image for lower data use…</p>}
      {value.startsWith("data:image/") && (
        <div className="flex items-start gap-3">
          <img src={value} alt={`Selected ${isBackdrop ? "backdrop" : "poster"} preview`} className={isBackdrop ? "h-24 w-40 rounded-md border object-cover" : "h-28 w-20 rounded-md border object-cover"} />
          <button type="button" className="text-xs text-destructive underline" disabled={disabled || busy} onClick={() => onChange("")}>Remove image</button>
        </div>
      )}
      <p className="text-xs text-muted-foreground">Choose from your phone Gallery, SD card or Files. PLUM compresses the image before saving it.</p>
    </div>
  );
}
