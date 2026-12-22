"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatMoney } from "@/lib/pricing";
import type { PaymentOffer } from "@/lib/payments";
import type { Draft } from "@/lib/types";

const empty = {
  name: "",
  contact: "",
  notes: "",
  paymentNote: "",
};

export function CheckoutForm({ id }: { id: string }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [payment, setPayment] = useState<PaymentOffer | null>(null);
  const [form, setForm] = useState(empty);
  const [ack, setAck] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([fetch(`/api/drafts/${id}`).then((r) => r.json()), fetch("/api/shop").then((r) => r.json())])
      .then(([quote, shop]) => {
        if (quote.error) throw new Error(quote.error);
        setDraft(quote);
        setPayment(shop.payment);
      })
      .catch((err: Error) => setError(err.message));
  }, [id]);

  function set<K extends keyof typeof empty>(key: K, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          draftId: draft.id,
          customer: form,
          expectedTotalCents: draft.quote.totalCents,
          oversizedAck: ack,
        }),
      });
      const data = (await response.json()) as { orderId?: string; viewToken?: string; error?: string };
      if (response.status === 409) throw new Error(data.error || "The quote changed.");
      if (!response.ok || !data.orderId) throw new Error(data.error || "The order didn't save.");
      if (data.viewToken) sessionStorage.setItem(`order-token-${data.orderId}`, data.viewToken);
      const token = data.viewToken ? `?token=${encodeURIComponent(data.viewToken)}` : "";
      router.push(`/order/${data.orderId}${token}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The order didn't save.");
      setBusy(false);
    }
  }

  if (error && !draft) return <main className="mx-auto max-w-3xl px-4 py-16 text-destructive">{error}</main>;
  if (!draft) return <main className="mx-auto max-w-3xl px-4 py-16 text-muted-foreground">Opening checkout…</main>;

  return (
    <main className="mx-auto grid w-full max-w-5xl gap-6 px-4 py-10 lg:grid-cols-[1.2fr_0.8fr]">
      <form className="glass grid gap-4 rounded-2xl p-5" onSubmit={submit} aria-labelledby="checkout-heading">
        <h1 id="checkout-heading" className="text-2xl font-medium">Pay William directly</h1>
        <p className="text-sm text-muted-foreground">
          This family test copy does not take cards. Submit the order, then pay William with cash, Venmo, Cash App, or
          another method you both agree on.
        </p>
        {payment?.warning && <p className="text-sm note">{payment.warning}</p>}
        <div className="grid gap-3">
          <div className="grid gap-2">
            <Label htmlFor="name">Name</Label>
            <Input
              id="name"
              name="name"
              className="h-11 border-border bg-card"
              autoComplete="name"
              value={form.name}
              onChange={(event) => set("name", event.target.value)}
              required
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="contact">Phone or email</Label>
            <Input
              id="contact"
              name="contact"
              className="h-11 border-border bg-card"
              autoComplete="email"
              value={form.contact}
              onChange={(event) => set("contact", event.target.value)}
              required
            />
          </div>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="notes">Notes</Label>
          <Textarea
            id="notes"
            name="notes"
            className="min-h-24 border-border bg-card"
            value={form.notes}
            onChange={(event) => set("notes", event.target.value)}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="payment-note">Payment method note (optional)</Label>
          <Input
            id="payment-note"
            name="paymentNote"
            className="h-11 border-border bg-card"
            placeholder="Cash, Venmo, Cash App, or a custom note"
            value={form.paymentNote}
            onChange={(event) => set("paymentNote", event.target.value)}
          />
        </div>
        {!draft.quote.fitsBed && (
          <label className="flex items-start gap-2 text-sm note">
            <input type="checkbox" className="mt-1" checked={ack} onChange={(event) => setAck(event.target.checked)} />
            This model may not fit the print bed. I still want William to see the order.
          </label>
        )}
        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className={cn(buttonVariants(), "glow h-11 px-4")} disabled={busy} data-testid="pay-start">
          {busy ? "Saving the order…" : `Pay William directly · ${formatMoney(draft.quote.totalCents)}`}
        </button>
      </form>
      <aside className="glass h-fit rounded-2xl p-5">
        <p className="font-mono text-xs tracking-[0.18em] text-primary">ORDER</p>
        <h2 className="mt-2 text-xl">{draft.modelName}</h2>
        <p className="mt-2 font-mono text-2xl text-primary">{formatMoney(draft.quote.totalCents)}</p>
        <p className="mt-2 text-sm text-muted-foreground">
          {draft.quote.colors} color{draft.quote.colors === 1 ? "" : "s"} · about {draft.quote.grams.toFixed(1)} g
        </p>
        {draft.quote.placeholderRates && <p className="mt-3 text-xs note">Placeholder rates.</p>}
      </aside>
    </main>
  );
}
