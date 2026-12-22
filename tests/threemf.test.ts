import assert from "node:assert/strict";
import test from "node:test";
import { buildPainted3mf, parse3mf } from "../lib/threemf";
import { paymentOffer } from "../lib/payments";

test("a painted 3MF round-trips slots and names itself as Bambu Studio", async () => {
  const verts = new Float32Array([0, 0, 0, 10, 0, 0, 0, 10, 0, 10, 10, 2]);
  const tris = new Uint32Array([0, 1, 2, 1, 3, 2]);
  const paint = new Uint8Array([1, 2]);
  const bytes = await buildPainted3mf({
    name: "Coin & charm",
    verts,
    tris,
    paint,
    filaments: [
      { name: "White", hex: "#FFFFFF", line: "PLA Palette" },
      { name: "Cyan", hex: "#0090DA", line: "PLA Palette" },
    ],
    bed: { x: 256, y: 256, z: 256 },
  });
  const parsed = await parse3mf(bytes);
  assert.equal(parsed.tris.length / 3, 2);
  assert.deepEqual(Array.from(parsed.paint), [1, 2]);
  assert.deepEqual(parsed.filamentHexes, ["#FFFFFF", "#0090DA"]);
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(bytes);
  const root = await zip.file("3D/3dmodel.model")!.async("string");
  const object = await zip.file("3D/Objects/object_1.model")!.async("string");
  assert.match(root, /BambuStudio-/);
  assert.match(object, /paint_color="4"/);
  assert.match(object, /paint_color="8"/);
  assert.match(root, /Coin &amp; charm/);
});

test("checkout is direct pay with no card processor", () => {
  const offer = paymentOffer();
  assert.equal(offer.direct, true);
  assert.match(offer.warning || "", /Pay William directly/);
  assert.equal("stripe" in offer, false);
  assert.equal("paypal" in offer, false);
  assert.equal("sandbox" in offer, false);
});
