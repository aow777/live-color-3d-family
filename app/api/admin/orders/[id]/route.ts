import { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { handle, HttpError, requestOrigin } from "@/lib/http";
import { getOrder, isOrderStatus, patchOrder } from "@/lib/store";
import { notifyPaid, notifyUpdated } from "@/lib/notify";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  return handle(async () => {
    const { id } = await context.params;
    const body = (await request.json()) as { status?: string; tracking?: string; resend?: boolean };
    const current = await getOrder(id);
    if (body.resend) {
      const order = await notifyPaid(id, requestOrigin(request));
      return Response.json({ order });
    }
    if (!body.status || !isOrderStatus(body.status)) throw new HttpError(400, "Pick a real order status.");
    if (body.status === "shipped" && String(body.tracking ?? "").trim().length < 4) {
      throw new HttpError(400, "Add a tracking number before marking it shipped.");
    }
    const leavingSubmitted =
      current.status === "submitted" && body.status !== "submitted" && body.status !== "cancelled";
    const order = await patchOrder(id, (row) => {
      row.status = body.status as typeof row.status;
      if (leavingSubmitted && !row.paidAt) row.paidAt = new Date().toISOString();
      if (body.tracking !== undefined) row.tracking = String(body.tracking).trim().slice(0, 80);
      if (body.status === "shipped") row.tracking = String(body.tracking ?? row.tracking ?? "").trim();
    });
    const origin = requestOrigin(request);
    const notified =
      body.status !== current.status ? await notifyUpdated(id, origin) : order;
    return Response.json({ order: notified });
  });
}
