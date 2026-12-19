import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getViewerSession, signInViewer, signOutViewer } from "@/lib/plum/viewer-auth.functions";
import { viewerCredentials, VIEWER_HELP_URL, VIEWER_SESSION_KEY } from "@/lib/plum/viewer-auth";

export function ViewerPhoneAccess({ signup }: { signup: boolean }) {
  const [phone, setPhone] = useState("");
  const [secret, setSecret] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [validation, setValidation] = useState("");
  const [help, setHelp] = useState(false);
  const queryClient = useQueryClient();
  const sessionFn = useServerFn(getViewerSession);
  const loginFn = useServerFn(signInViewer);
  const logoutFn = useServerFn(signOutViewer);
  const session = useQuery({ queryKey: VIEWER_SESSION_KEY, queryFn: () => sessionFn(), retry: false });
  const login = useMutation({ mutationFn: loginFn, onSuccess: identity => {
    setSecret(""); setConfirmation("");
    queryClient.setQueryData(VIEWER_SESSION_KEY, identity);
  } });
  const logout = useMutation({ mutationFn: () => logoutFn(), onSuccess: () => {
    queryClient.setQueryData(VIEWER_SESSION_KEY, null);
    login.reset();
  } });
  if (session.isPending) return <p role="status" className="py-4 text-sm text-muted-foreground">Checking saved sign-in…</p>;
  if (session.isError) return <div role="alert" className="space-y-3"><p>Could not check your saved sign-in.</p><Button onClick={() => void session.refetch()}>Try again</Button></div>;
  if (session.data) return <div className="space-y-4 rounded-xl border border-border bg-secondary/30 p-4">
    <h3 className="font-display text-2xl">You’re signed in</h3>
    <p className="text-sm text-muted-foreground">Phone: {session.data.phone}</p>
    <p className="text-sm text-muted-foreground">Your sign-in is remembered on this device for up to 30 days.</p>
    <Button asChild className="w-full"><Link to="/">Continue watching</Link></Button>
    <Button variant="outline" className="w-full" disabled={logout.isPending} onClick={() => logout.mutate()}>Sign out of phone account</Button>
    {logout.error && <p role="alert">{logout.error.message}</p>}
  </div>;
  return <div className="space-y-4">
    <form onSubmit={event => {
      event.preventDefault(); setValidation(""); login.reset();
      const parsed = viewerCredentials.safeParse({phone, secret, signup});
      if (!parsed.success) { setValidation(parsed.error.issues[0]?.message ?? "Check your details."); return; }
      if (signup && secret !== confirmation) { setValidation("Your PINs or passwords do not match."); return; }
      login.mutate({ data: parsed.data });
    }} className="space-y-4">
      <div className="space-y-1.5"><Label htmlFor="viewer-phone">Mobile number</Label><Input id="viewer-phone" type="tel" autoComplete="tel" required maxLength={40} placeholder="082 123 4567 or +27…" value={phone} onChange={e => setPhone(e.target.value)} /></div>
      <div className="space-y-1.5"><Label htmlFor="viewer-secret">PIN or password</Label><Input id="viewer-secret" type="password" autoComplete={signup ? "new-password" : "current-password"} required minLength={8} value={secret} onChange={e => setSecret(e.target.value)} /><p className="text-xs text-muted-foreground">Use a 4–6 digit PIN or a password of at least 8 characters. No SMS needed.</p></div>
      {signup && <div className="space-y-1.5"><Label htmlFor="viewer-confirm">Confirm PIN or password</Label><Input id="viewer-confirm" type="password" autoComplete="new-password" required value={confirmation} onChange={e => setConfirmation(e.target.value)} /></div>}
      {(validation || login.error) && <p role="alert" className="text-sm text-destructive">{validation || login.error?.message}</p>}
      <Button type="submit" className="h-11 w-full rounded-xl" disabled={login.isPending}>{login.isPending ? "Please wait…" : signup ? "Create phone account" : "Sign in with phone"}</Button>
    </form>
    <p className="text-xs text-muted-foreground">We remember your sign-in on this device. This does not verify ownership of your phone number.</p>
    <button type="button" className="text-sm text-primary underline" onClick={() => setHelp(v => !v)}>Forgot your PIN or password?</button>
    {help && <div className="rounded-xl border border-border p-4 text-sm space-y-3"><p>Contact PLUM TV on WhatsApp for help. Automatic secret recovery is not available yet; a message alone does not prove account ownership.</p><a className="inline-block text-primary underline" href={VIEWER_HELP_URL} target="_blank" rel="noopener noreferrer">Chat with PLUM TV on WhatsApp</a></div>}
  </div>;
}