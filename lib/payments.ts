import type { Order } from "./types";
import { brand } from "./brand";
import { formatMoney } from "./pricing";

export type PaymentOffer = {
  direct: true;
  warning: string | null;
};

export function paymentOffer(): PaymentOffer {
  return {
    direct: true,
    warning: "Pay William directly. No card is charged on this family test copy.",
  };
}

export function orderSummary(order: Order): string {
  return [
    `${brand.name} order ${order.id}`,
    `${order.customer.name} · ${order.customer.contact}`,
    `${order.modelName} · ${order.quote.colors} color(s) · about ${order.quote.grams.toFixed(1)} g`,
    formatMoney(order.quote.totalCents),
    order.customer.paymentNote ? `Payment: ${order.customer.paymentNote}` : "Payment: pay William directly",
    order.customer.notes ? `Notes: ${order.customer.notes}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
