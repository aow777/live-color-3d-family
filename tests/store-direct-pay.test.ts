import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { parseStl } from "../lib/stl";
import { weldPositions } from "../lib/mesh";
import { buildPainted3mf } from "../lib/threemf";
import { createDraft, createOrderFromDraft, getOrder, getPalette, listOrders, orderFile } from "../lib/store";
import { parseCustomer } from "../lib/customer";
import { isCmykwPalette } from "../lib/cmykw";

test("direct-pay orders land in the shop desk with a downloadable painted 3MF", async () => {
  const palette = await getPalette();
  assert.equal(isCmykwPalette(palette), true);
  const stl = await readFile(new URL("../public/catalog/example-star.stl", import.meta.url));
  const welded = weldPositions(parseStl(stl.buffer.slice(stl.byteOffset, stl.byteOffset + stl.byteLength)));
  const paint = new Uint8Array(welded.tris.length / 3);
  paint.fill(1);
  const bytes = await buildPainted3mf({
    name: "Example star",
    verts: welded.verts,
    tris: welded.tris,
    paint,
    filaments: palette,
    bed: { x: 256, y: 256, z: 256 },
    mode: "bambu",
    printer: "p3c",
  });
  const draft = await createDraft({
    modelName: "Example star",
    source: "catalog",
    catalogId: "example-star",
    bytes,
    printerId: "p3c",
  });
  const order = await createOrderFromDraft({
    draftId: draft.id,
    customer: parseCustomer({
      name: "Family Tester",
      contact: "family@example.com",
      notes: "Keep the star bright",
      paymentNote: "Cash App",
    }),
    expectedTotalCents: draft.quote.totalCents,
    oversizedAck: true,
  });
  assert.equal(order.status, "submitted");
  assert.equal(order.payment.provider, "direct");
  assert.equal(order.customer.paymentNote, "Cash App");
  const listed = await listOrders();
  assert.ok(listed.some((row) => row.id === order.id));
  const saved = await getOrder(order.id);
  const file = await orderFile(saved);
  assert.equal(file[0], 0x50);
  assert.equal(file[1], 0x4b);
});
