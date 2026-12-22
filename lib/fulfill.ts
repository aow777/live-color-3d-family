import { patchOrder } from "./store";
import { notifyPaid } from "./notify";
import type { Order } from "./types";

export async function markPaid(orderId: string, origin: string) {
  const existing = await patchOrder(orderId, (order) => {
    if (order.status !== "submitted") return;
    order.status = "paid";
    order.paidAt = new Date().toISOString();
    order.payment = { provider: "direct", note: order.customer.paymentNote };
  });
  if (existing.status !== "paid") return existing;
  if (!existing.paidAt) return existing;
  return notifyPaid(orderId, origin);
}

export type { Order };
