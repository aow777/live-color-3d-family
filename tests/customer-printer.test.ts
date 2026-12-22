import assert from "node:assert/strict";
import test from "node:test";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { quotePrint } from "../lib/pricing";
import type { PricingConfig } from "../lib/types";

const customerFiles = [
  "components/home-shop.tsx",
  "components/painter/painter.tsx",
  "components/quote-view.tsx",
  "components/checkout-form.tsx",
  "components/order-status.tsx",
  "app/page.tsx",
  "app/paint/page.tsx",
  "app/quote/[id]/page.tsx",
  "app/checkout/[id]/page.tsx",
  "app/order/[id]/page.tsx",
  "app/source/page.tsx",
  "lib/brand.ts",
];

async function walk(target: string, files: string[] = []): Promise<string[]> {
  const info = await stat(target);
  if (info.isFile()) {
    files.push(target);
    return files;
  }
  for (const entry of await readdir(target)) {
    await walk(path.join(target, entry), files);
  }
  return files;
}

test("customer-facing pages never ask for or name H3C or P3C", async () => {
  const hits: string[] = [];
  for (const file of customerFiles) {
    const text = await readFile(file, "utf8");
    if (/\bH3C\b|\bP3C\b|Print it on|Pick the H3C|Pick the P3C/.test(text)) hits.push(file);
  }
  const pages = await walk("app");
  for (const file of pages) {
    if (file.includes(`${path.sep}admin${path.sep}`) || file.includes(`${path.sep}api${path.sep}`)) continue;
    if (!/\.(ts|tsx)$/.test(file)) continue;
    const text = await readFile(file, "utf8");
    if (/\bH3C\b|\bP3C\b/.test(text)) hits.push(file);
  }
  assert.deepEqual([...new Set(hits)], []);
});

test("the shop desk keeps the active print bed without offering another machine", async () => {
  const text = await readFile("components/admin-desk.tsx", "utf8");
  assert.match(text, /Print bed/);
  assert.doesNotMatch(text, /\bH3C\b/);
  assert.doesNotMatch(text, /Pick the/);
});

test("H3C is not implemented or exposed in the family copy", async () => {
  const roots = ["app", "components", "lib", "content", "scripts", "NOTICE.md", "README.md"];
  const hits: string[] = [];
  async function walk(target: string): Promise<void> {
    const { stat, readdir } = await import("node:fs/promises");
    const info = await stat(target);
    if (info.isFile()) {
      if (!/\.(ts|tsx|md|json|mjs)$/.test(target)) return;
      const text = await readFile(target, "utf8");
      if (/\bH3C\b|\bh3c\b/.test(text)) hits.push(target);
      return;
    }
    for (const entry of await readdir(target)) await walk(path.join(target, entry));
  }
  for (const root of roots) await walk(root);
  assert.deepEqual(hits, []);
});

test("quote notes shown to customers do not name the printer model", () => {
  const config: PricingConfig = {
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
  const quote = quotePrint(
    { triangles: 12, volumeMm3: 1000, areaMm2: 600, sizeMm: { x: 10, y: 10, z: 10 } },
    [{ name: "Cyan", hex: "#0090DA", line: "PLA Palette" }],
    config,
  );
  assert.equal(quote.printerId, "p3c");
  for (const line of quote.lines) {
    assert.doesNotMatch(line.note ?? "", /H3C|P3C|Bambu Lab/);
  }
});
