import { handle, HttpError, requestOrigin } from "@/lib/http";
import { takeRateLimit } from "@/lib/rate-limit";
import { parseCustomer } from "@/lib/customer";
import { createOrderFromDraft } from "@/lib/store";
import { notifyPaid } from "@/lib/notify";

export async function POST(request: Request) {
  return handle(async () => {
    takeRateLimit("orders", 40, 10 * 60 * 1000);
    const body = (await request.json()) as {
      draftId?: string;
      customer?: unknown;
      expectedTotalCents?: number;
      oversizedAck?: boolean;
    };
    if (!body.draftId) throw new HttpError(400, "The quote is missing.");
    const order = await createOrderFromDraft({
      draftId: body.draftId,
      customer: parseCustomer(body.customer),
      expectedTotalCents: Number(body.expectedTotalCents),
      oversizedAck: Boolean(body.oversizedAck),
    });
    await notifyPaid(order.id, requestOrigin(request));
    return Response.json({ orderId: order.id, viewToken: order.fileToken, next: "order" });
  });
}
