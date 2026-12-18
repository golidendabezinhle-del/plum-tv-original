import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { ArrowLeft, CheckCircle2, LockKeyhole, Send, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PageShell } from "@/components/plum/PageShell";
import { VIEWER_HELP_URL } from "@/lib/plum/viewer-auth";

export const Route = createFileRoute("/assistance")({
  head: () => ({ meta: [
    { title: "Private Assistance — PLUM TV" },
    { name: "description", content: "Send a private message to the PLUM TV support team." },
    { name: "robots", content: "noindex" },
    { property: "og:title", content: "Private Assistance — PLUM TV" },
    { property: "og:description", content: "Contact PLUM TV privately for help." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: AssistancePage,
});

function AssistancePage() {
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [sendError, setSendError] = useState("");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setSendError("");
    try {
      const { error } = await supabase.from("support_messages").insert({
        sender_name: name.trim(),
        sender_contact: contact.trim() || null,
        message: message.trim(),
      });
      if (error) throw error;
      setSent(true);
      setName("");
      setContact("");
      setMessage("");
    } catch (error) {
      setSendError("Your message could not be sent. Please try again or contact us on WhatsApp.");
      toast.error("Your message could not be sent. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <PageShell>
      <div className="mx-auto max-w-2xl px-4 py-8 sm:py-12">
        <Link to="/" className="mb-6 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back to PLUM TV
        </Link>
        <section className="rounded-2xl border border-purple-400/20 bg-card p-5 shadow-xl sm:p-8">
          <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl border border-purple-400/30 bg-purple-500/10 text-purple-200">
            <LockKeyhole className="h-6 w-6" />
          </div>
          <h1 className="font-display text-3xl">Private Assistance</h1>
          <p className="mt-2 text-sm text-muted-foreground">Send a message directly to PLUM TV. You do not need to create an account or sign in.</p>
          <Button asChild variant="outline" className="mt-4 w-full">
            <a href={VIEWER_HELP_URL} target="_blank" rel="noopener noreferrer"><MessageCircle className="mr-2 h-4 w-4" /> Chat on WhatsApp</a>
          </Button>
          {sent ? (
            <div role="status" className="mt-6 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-5">
              <CheckCircle2 className="h-6 w-6 text-emerald-400" />
              <p className="mt-2 font-semibold">Your message has been sent privately.</p>
              <p className="mt-1 text-sm text-muted-foreground">Only the PLUM TV administrator can view it.</p>
              <Button className="mt-4" onClick={() => setSent(false)} variant="outline">Send another message</Button>
            </div>
          ) : (
            <form onSubmit={submit} className="mt-6 space-y-4">
              {sendError && <p role="alert" className="text-sm text-destructive">{sendError}</p>}
              <div>
                <label htmlFor="assistance-name" className="mb-1.5 block text-sm font-medium">Your name</label>
                <Input id="assistance-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" required placeholder="Enter your name" />
              </div>
              <div>
                <label htmlFor="assistance-contact" className="mb-1.5 block text-sm font-medium">Phone number or email (optional)</label>
                <Input id="assistance-contact" value={contact} onChange={(e) => setContact(e.target.value)} maxLength={160} autoComplete="email" placeholder="How we can contact you" />
              </div>
              <div>
                <label htmlFor="assistance-message" className="mb-1.5 block text-sm font-medium">How can we help?</label>
                <Textarea id="assistance-message" value={message} onChange={(e) => setMessage(e.target.value)} minLength={5} maxLength={3000} rows={6} required placeholder="Describe the problem or assistance you need…" />
                <p className="mt-1 text-right text-xs text-muted-foreground">{message.length}/3000</p>
              </div>
              <Button type="submit" disabled={sending || name.trim().length === 0 || message.trim().length < 5} className="w-full">
                <Send className="mr-2 h-4 w-4" /> {sending ? "Sending…" : "Send private message"}
              </Button>
            </form>
          )}
          <p className="mt-5 flex items-start gap-2 text-xs text-muted-foreground"><LockKeyhole className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Messages are private: viewers cannot browse or read submissions. Only an authenticated PLUM TV administrator can access the inbox.</p>
        </section>
      </div>
    </PageShell>
  );
}