import assert from "node:assert/strict";
import test from "node:test";
import { mixLimits } from "../lib/limits";
import { quotePrint } from "../lib/pricing";
import { addMix } from "../lib/mixes";
import {
  activePrinterIds,
  defaultPrinterId,
  fitsPrinter,
  isShopPrinterId,
  paintedToolheads,
  printerCatalog,
  scaleToFitFactor,
  shopPrinter,
  shopPrinters,
} from "../lib/printers";
import { buildPainted3mf } from "../lib/threemf";
import type { PricingConfig } from "../lib/types";
import JSZip from "jszip";

const rates: PricingConfig = {
  placeholder: true,
  currency: "usd",
  baseCents: 800,
  perGramCents: 12,
  extraColorCents: 250,
  shippingCents: 700,
  plaDensityGPerCm3: 1.24,
  wallThicknessMm: 1.2,
  infill: 0.15,
  minimumGrams: 1,
  printerId: "p3c",
  printerName: "Bambu Lab P3C",
  bedX: 256,
  bedY: 256,
  bedZ: 256,
  bedPlaceholder: false,
};

test("P3C is the only active printer and uses a 256 mm cube", () => {
  assert.deepEqual([...activePrinterIds], ["p3c"]);
  assert.equal(defaultPrinterId, "p3c");
  assert.deepEqual(Object.keys(shopPrinters), ["p3c"]);
  assert.deepEqual(Object.keys(printerCatalog), ["p3c"]);
  assert.deepEqual([shopPrinters.p3c.bedX, shopPrinters.p3c.bedY, shopPrinters.p3c.bedZ], [256, 256, 256]);
  assert.equal(shopPrinters.p3c.maxComponents, 3);
  assert.equal(mixLimits("bambu", "p3c").maxPhysical, 32);
  assert.equal(isShopPrinterId("p3c"), true);
  assert.equal(isShopPrinterId("h3c"), false);
  assert.equal(shopPrinter("h3c").id, "p3c");
  assert.equal(shopPrinter(undefined).bedX, 256);
});

test("a 300 mm cube does not fit the active 256 mm bed and can scale to fit", () => {
  const cube = { x: 300, y: 300, z: 300 };
  assert.equal(fitsPrinter(cube, shopPrinters.p3c), false);
  const scaled = scaleToFitFactor(cube, shopPrinters.p3c);
  assert.ok(scaled < 1);
  assert.ok(300 * scaled <= shopPrinters.p3c.bedX + 0.5);
  assert.equal(fitsPrinter({ x: 200, y: 200, z: 200 }, shopPrinters.p3c), true);
});

test("an oversized model is warned on the active printer and can scale to fit", () => {
  const huge = { triangles: 12, volumeMm3: 1000, areaMm2: 600, sizeMm: { x: 400, y: 100, z: 100 } };
  const quote = quotePrint(huge, [{ name: "White", hex: "#FFFFFF", line: "PLA Palette" }], rates);
  assert.equal(quote.fitsBed, false);
  assert.equal(quote.printerId, "p3c");
  assert.equal(quote.bed.printer, "Bambu Lab P3C");
  assert.equal(quote.bed.x, 256);
  assert.ok(quote.scaleToFit < 1);
  assert.ok(400 * quote.scaleToFit <= 256);
  const small = quotePrint(
    { ...huge, sizeMm: { x: 20, y: 20, z: 20 } },
    [{ name: "White", hex: "#FFFFFF", line: "PLA Palette" }],
    rates,
  );
  assert.equal(small.fitsBed, true);
  assert.equal(small.scaleToFit, 1);
});

test("the painted 3MF names the active P3C printer", async () => {
  const bytes = await buildPainted3mf({
    name: "P3C",
    verts: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
    tris: new Uint32Array([0, 1, 2]),
    paint: new Uint8Array([1]),
    filaments: [{ name: "White", hex: "#FFFFFF", line: "PLA Palette" }],
    bed: { x: shopPrinters.p3c.bedX, y: shopPrinters.p3c.bedY, z: shopPrinters.p3c.bedZ },
    mode: "bambu",
    printer: "p3c",
  });
  const zip = await JSZip.loadAsync(bytes);
  const settings = JSON.parse(await zip.file("Metadata/project_settings.config")!.async("string")) as {
    printer_model: string;
    printable_height: string;
    printable_area: string[];
  };
  assert.equal(settings.printer_model, "Bambu Lab P3C");
  assert.equal(settings.printable_height, "256");
  assert.ok(settings.printable_area.includes("256x256"));
});

test("Bambu mixing still refuses a fourth spool", () => {
  const refused = addMix(
    [
      { name: "Cyan", hex: "#0090DA", line: "PLA Palette" },
      { name: "Magenta", hex: "#E24585", line: "PLA Palette" },
      { name: "Yellow", hex: "#FCE300", line: "PLA Palette" },
      { name: "Key", hex: "#000000", line: "PLA Palette" },
    ],
    [1, 2, 3, 4],
    [25, 25, 25, 25],
    "bambu",
    "p3c",
  );
  assert.ok("error" in refused);
  assert.equal(
    paintedToolheads(new Uint8Array([1, 6]), [
      { name: "Cyan", hex: "#0090DA", line: "PLA Palette" },
      { name: "Magenta", hex: "#E24585", line: "PLA Palette" },
      { name: "Yellow", hex: "#FCE300", line: "PLA Palette" },
      { name: "Key", hex: "#000000", line: "PLA Palette" },
      { name: "White", hex: "#FFFFFF", line: "PLA Palette" },
      { name: "Mix", hex: "#888888", line: "Bambu mix", mixed: true, components: [1, 2, 5], percents: [40, 40, 20] },
    ]),
    3,
  );
});
