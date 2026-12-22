"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { formatMoney } from "@/lib/pricing";

type PublicOrder = {
  id: string;
  status: string;
  modelName: string;
  quote: { totalCents: number; colors: number; grams: number };
  customer: { name: string; contact?: string };
  tracking: string | null;
  payment: { provider: string; note?: string };
  error?: string;
};

export function OrderStatus({ id }: { id: string }) {
  const params = useSearchParams();
  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const token = params.get("token") || sessionStorage.getItem(`order-token-${id}`) || "";
    const query = token ? `?token=${encodeURIComponent(token)}` : "";
    fetch(`/api/orders/${id}${query}`)
      .then(async (response) => {
        const data = (await response.json()) as PublicOrder;
        if (!response.ok) throw new Error(data.error || "That order was not found.");
        setOrder(data);
      })
      .catch((err: Error) => setError(err.message));
  }, [id, params]);

  if (error) return <main className="mx-auto max-w-xl px-4 py-16 text-destructive">{error}</main>;
  if (!order) return <main className="mx-auto max-w-xl px-4 py-16 text-muted-foreground">Looking up the order…</main>;

  const heading =
    order.status === "submitted"
      ? "William has your order"
      : order.status === "cancelled"
        ? "This order was cancelled"
        : "Your coloring is going to the printer";

  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-12">
      <p className="font-mono text-xs tracking-[0.2em] text-primary">{order.id}</p>
      <h1 className="text-3xl font-medium">{heading}</h1>
      <p className="text-sm text-muted-foreground">
        Pay William directly. No card was charged. He will confirm the print after he sees the payment.
      </p>
      <div className="glass rounded-2xl p-5">
        <p>{order.modelName}</p>
        <p className="mt-1 font-mono text-primary">{formatMoney(order.quote.totalCents)}</p>
        <p className="mt-2 text-sm text-muted-foreground">
          {order.status} · pay William directly
          {order.payment.note ? ` · ${order.payment.note}` : ""}
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          {order.customer.name}
          {order.customer.contact ? ` · ${order.customer.contact}` : ""}
        </p>
        {order.tracking && <p className="mt-2 text-sm">Tracking {order.tracking}</p>}
      </div>
      <Link href="/" className="text-sm text-muted-foreground">
        Back to the book
      </Link>
    </main>
  );
}
