import { useState } from "react";
import { Check, Copy, Crown, MessageCircle, ShieldCheck, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";

const PLANS = [
  { id: "weekly", name: "Weekly Pass", price: "R20", period: "/ week", desc: "Full access for 7 days" },
  { id: "monthly", name: "Monthly VIP", price: "R50", period: "/ month", desc: "Most popular • 30 days unlimited", popular: true },
  { id: "season", name: "Season Pass", price: "R120", period: "/ 3 months", desc: "Best value • 90 days access" },
] as const;

export function SubscriptionCard() {
  const [selectedPlan, setSelectedPlan] = useState<string>("monthly");
  const [copied, setCopied] = useState(false);

  const plan = PLANS.find((p) => p.id === selectedPlan) ?? PLANS[1];

  const copyDetails = () => {
    void navigator.clipboard.writeText(`PLUM TV VIP Payment Request\nPlan: ${plan.name}\nAmount: ${plan.price}\nPlease request secure payment instructions from PLUM TV.`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };


  return (
    <div className="space-y-5 rounded-2xl border border-purple-500/30 bg-[#0c0614]/90 p-5 text-foreground shadow-2xl backdrop-blur-xl">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-purple-500/20 text-purple-300">
            <Crown className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-display text-lg font-bold tracking-tight text-white">PLUM TV VIP PASS</h3>
            <p className="text-xs text-purple-200/70">Secure payment instructions • No phone number required</p>
          </div>
        </div>
        <span className="flex items-center gap-1 rounded-full border border-purple-400/30 bg-purple-500/10 px-2.5 py-1 text-[11px] font-semibold text-purple-300">
          <Sparkles className="h-3 w-3" /> VIP Access
        </span>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        {PLANS.map((p) => {
          const active = selectedPlan === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelectedPlan(p.id)}
              className={`relative flex flex-col justify-between rounded-xl border p-3 text-left transition ${
                active
                  ? "border-purple-400 bg-purple-600/25 shadow-[0_0_15px_rgba(168,85,247,0.35)]"
                  : "border-white/10 bg-white/[0.03] hover:border-white/20 hover:bg-white/[0.06]"
              }`}
            >
              {"popular" in p && p.popular && (
                <span className="absolute -top-2 right-2 rounded-full bg-gradient-to-r from-purple-500 to-pink-500 px-2 py-0.5 text-[9px] font-extrabold text-white uppercase tracking-wider">
                  Popular
                </span>
              )}
              <div>
                <p className="text-xs font-medium text-muted-foreground">{p.name}</p>
                <p className="mt-1 font-display text-2xl font-extrabold text-white">
                  {p.price} <span className="text-xs font-normal text-muted-foreground">{p.period}</span>
                </p>
              </div>
              <p className="mt-2 text-[11px] text-purple-200/80">{p.desc}</p>
            </button>
          );
        })}
      </div>

      <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3.5 text-xs space-y-2">
        <p className="font-semibold text-purple-200">Payment privacy</p>
        <p className="leading-5 text-muted-foreground">
          Your phone number is not needed as a subscription reference or payment destination.
          Contact PLUM TV to receive secure payment instructions for the selected plan.
        </p>
        <div className="flex items-center justify-between border-t border-white/10 pt-2">
          <span className="text-white/60">Selected plan</span>
          <span className="font-bold text-white">{plan.name} · {plan.price}</span>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <Button
          type="button"
          variant="outline"
          onClick={copyDetails}
          className="h-11 rounded-xl border-white/15 bg-white/5 hover:bg-white/10"
        >
          {copied ? <Check className="mr-2 h-4 w-4 text-green-400" /> : <Copy className="mr-2 h-4 w-4" />}
          {copied ? "Plan Details Copied!" : "Copy Plan Details"}
        </Button>

        <Button
          asChild
          className="h-11 rounded-xl bg-gradient-to-r from-emerald-600 to-green-600 font-bold text-white shadow-[0_0_20px_rgba(16,185,129,0.3)] hover:brightness-110"
        >
          <a href="/assistance">
            <MessageCircle className="mr-2 h-4 w-4" /> Request Payment Details
          </a>
        </Button>
      </div>

      <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-muted-foreground">
        <ShieldCheck className="h-3.5 w-3.5 text-purple-400" /> Paid access activates only after payment is securely verified.
      </p>
    </div>
  );
}