import { handle } from "@/lib/http";
import { getOrder } from "@/lib/store";
import { timingSafeEqual } from "node:crypto";

function tokenOk(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length || a.length === 0) return false;
  return timingSafeEqual(a, b);
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await context.params;
    const order = await getOrder(id);
    const token = new URL(request.url).searchParams.get("token") ?? "";
    const showContact = tokenOk(token, order.fileToken);
    return Response.json({
      id: order.id,
      status: order.status,
      modelName: order.modelName,
      quote: order.quote,
      customer: showContact
        ? { name: order.customer.name, contact: order.customer.contact }
        : { name: order.customer.name },
      tracking: order.tracking ?? null,
      payment: { provider: order.payment.provider, note: order.payment.note ?? order.customer.paymentNote },
      createdAt: order.createdAt,
      paidAt: order.paidAt ?? null,
    });
  });
}
