/**
 * Direct-pay walk: quote a painted CMYKW mesh, submit Pay William directly, check the shop desk and 3MF download.
 * Usage: set ADMIN_PASSWORD, then run npx tsx scripts/e2e-direct-pay.ts http://127.0.0.1:47231
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildPainted3mf, parse3mf } from "../lib/threemf";
import { parseStl } from "../lib/stl";
import { weldPositions } from "../lib/mesh";
import { addMix, shadeRamp } from "../lib/mixes";
import type { Filament } from "../lib/types";
import JSZip from "jszip";

async function main() {
  const base = process.argv[2] || "http://127.0.0.1:47231";
  const password = process.env.ADMIN_PASSWORD?.trim() ?? "";
  if (password.length < 8) throw new Error("Set ADMIN_PASSWORD to 8 or more characters before running this script.");

  async function json(path: string, init?: RequestInit) {
    const response = await fetch(base + path, init);
    const data = (await response.json()) as Record<string, unknown>;
    return { response, data };
  }

  const health = await fetch(base + "/api/health");
  assert.equal(health.status, 200);

  const shop = await json("/api/shop");
  assert.equal(shop.response.status, 200);
  const palette = shop.data.palette as Filament[];
  assert.deepEqual(
    palette.map((filament) => filament.hex.toUpperCase()).sort(),
    ["#000000", "#0090DA", "#E24585", "#FCE300", "#FFFFFF"],
  );
  const payment = shop.data.payment as { direct?: boolean; stripe?: boolean; paypal?: boolean; sandbox?: boolean };
  assert.equal(payment.direct, true);
  assert.equal(payment.stripe, undefined);
  const printers = Object.keys((await import("../lib/printers")).shopPrinters);
  assert.deepEqual(printers, ["p3c"]);
  const pricingNow = shop.data.pricing as { printerId: string; bedX: number; bedY: number; bedZ: number };
  assert.equal(pricingNow.printerId, "p3c");
  assert.deepEqual([pricingNow.bedX, pricingNow.bedY, pricingNow.bedZ], [256, 256, 256]);

  const stl = await readFile(new URL("../public/catalog/example-coin.stl", import.meta.url));
  const welded = weldPositions(parseStl(stl.buffer.slice(stl.byteOffset, stl.byteOffset + stl.byteLength)));
  const pricing = shop.data.pricing as { bedX: number; bedY: number; bedZ: number };
  let filaments = palette;
  const mixed = addMix(filaments, [1, 3], [60, 40], "bambu");
  assert.ok(!("error" in mixed), "error" in mixed ? mixed.error : "");
  filaments = mixed.palette;
  const shaded = shadeRamp(filaments, 1, mixed.slot, 4, "bambu");
  assert.ok(!("error" in shaded), "error" in shaded ? shaded.error : "");
  filaments = shaded.palette;
  const paint = new Uint8Array(welded.tris.length / 3);
  paint.fill(1);
  const third = Math.floor(paint.length / 3);
  for (let i = 0; i < third; i++) paint[i] = mixed.slot;
  for (let i = third; i < third * 2; i++) paint[i] = shaded.slots[1];
  const bytes = await buildPainted3mf({
    name: "Example coin",
    verts: welded.verts,
    tris: welded.tris,
    paint,
    filaments,
    bed: { x: pricing.bedX, y: pricing.bedY, z: pricing.bedZ },
    mode: "bambu",
    printer: "p3c",
  });

  const form = new FormData();
  form.set("file", new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer]), "example-coin.3mf");
  form.set("meta", JSON.stringify({ modelName: "Example coin", source: "catalog", catalogId: "example-coin" }));
  const draftRes = await fetch(base + "/api/drafts", { method: "POST", body: form });
  const draft = (await draftRes.json()) as { id: string; quote: { totalCents: number; colors: number }; error?: string };
  assert.equal(draftRes.status, 200, draft.error);
  assert.ok(draft.quote.colors >= 3, "mixes should add quote colors");

  const orderRes = await json("/api/orders", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      draftId: draft.id,
      expectedTotalCents: draft.quote.totalCents,
      oversizedAck: false,
      customer: {
        name: "Ada Family",
        contact: "ada@example.com",
        notes: "Family test print",
        paymentNote: "Venmo",
      },
    }),
  });
  assert.equal(orderRes.response.status, 200, JSON.stringify(orderRes.data));
  const orderId = String(orderRes.data.orderId);
  const viewToken = String(orderRes.data.viewToken ?? "");

  const bare = await json(`/api/orders/${orderId}`);
  assert.equal(bare.response.status, 200);
  assert.equal(bare.data.status, "submitted");
  assert.equal((bare.data.customer as { contact?: string }).contact, undefined);
  const status = await json(`/api/orders/${orderId}?token=${encodeURIComponent(viewToken)}`);
  assert.equal(status.response.status, 200);
  assert.equal((status.data.customer as { contact?: string }).contact, "ada@example.com");

  const file = await fetch(`${base}/api/orders/${orderId}/file?token=${encodeURIComponent("")}`);
  assert.equal(file.status, 401);

  const login = await json("/api/admin/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password }),
  });
  assert.equal(login.response.status, 200);
  const cookie = login.response.headers.getSetCookie?.().find((row) => row.startsWith("stlwkr_admin=")) ?? "";
  assert.ok(cookie, "admin cookie missing");
  const desk = await fetch(base + "/api/admin/orders", { headers: { cookie: cookie.split(";")[0] } });
  const deskJson = (await desk.json()) as { orders: { id: string; status: string; customer: { paymentNote: string } }[] };
  assert.equal(desk.status, 200);
  assert.ok(deskJson.orders.some((order) => order.id === orderId && order.status === "submitted"));

  const download = await fetch(base + `/api/orders/${orderId}/file`, { headers: { cookie: cookie.split(";")[0] } });
  assert.equal(download.status, 200);
  const saved = new Uint8Array(await download.arrayBuffer());
  assert.ok(saved[0] === 0x50 && saved[1] === 0x4b, "3MF should be a zip");
  const zip = await JSZip.loadAsync(saved);
  const root = await zip.file("3D/3dmodel.model")!.async("string");
  const settings = JSON.parse(await zip.file("Metadata/project_settings.config")!.async("string")) as {
    printer_model: string;
    printable_height: string;
  };
  assert.match(root, /BambuStudio-/);
  assert.equal(settings.printer_model, "Bambu Lab P3C");
  assert.equal(settings.printable_height, "256");
  const parsed = await parse3mf(saved);
  assert.ok(parsed.filaments.some((filament) => filament.mixed));
  console.log("direct-pay end-to-end passed", orderId);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
