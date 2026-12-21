import { useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { signInViewer } from "@/lib/plum/viewer-auth.functions";

export function ViewerPhoneAccess({ signup }: { signup: boolean }) {
  const navigate = useNavigate();
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^\d{4,8}$/.test(pin)) {
      toast.error("Your PIN must be 4 to 8 digits.");
      return;
    }
    if (signup && pin !== confirmPin) {
      toast.error("Your PIN entries do not match.");
      return;
    }
    setBusy(true);
    try {
      const result = await signInViewer({ data: { phone, secret: pin, signup } });
      toast.success(signup ? "Your PLUM TV viewer account is ready." : "Welcome back to PLUM TV.");
      await navigate({ to: "/", replace: true });
      return result;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Viewer sign-in failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="viewer-phone" className="text-sm font-medium">Mobile number</label>
        <input id="viewer-phone" type="tel" inputMode="tel" autoComplete="tel" required maxLength={40}
          value={phone} onChange={event => setPhone(event.target.value)} placeholder="068 317 7578"
          className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm" />
        <p className="text-xs text-muted-foreground">South African numbers are accepted, or include your country code.</p>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="viewer-pin" className="text-sm font-medium">PIN</label>
        <input id="viewer-pin" type="password" inputMode="numeric" autoComplete={signup ? "new-password" : "current-password"}
          pattern="[0-9]{4,8}" minLength={4} maxLength={8} required value={pin}
          onChange={event => setPin(event.target.value.replace(/\D/g, "").slice(0, 8))}
          placeholder="4 to 8 digits" className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm" />
      </div>
      {signup && <div className="space-y-1.5">
        <label htmlFor="viewer-pin-confirm" className="text-sm font-medium">Confirm PIN</label>
        <input id="viewer-pin-confirm" type="password" inputMode="numeric" autoComplete="new-password"
          pattern="[0-9]{4,8}" minLength={4} maxLength={8} required value={confirmPin}
          onChange={event => setConfirmPin(event.target.value.replace(/\D/g, "").slice(0, 8))}
          placeholder="Enter the PIN again" className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm" />
      </div>}
      <button type="submit" disabled={busy} className="h-11 w-full rounded-xl bg-primary px-4 font-semibold text-primary-foreground disabled:opacity-60">
        {busy ? "Please wait…" : signup ? "Create viewer account" : "Sign in with PIN"}
      </button>
    </form>
  );
}
