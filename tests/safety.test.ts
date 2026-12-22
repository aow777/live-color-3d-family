import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import { parse3mf } from "../lib/threemf";
import { takeRateLimit } from "../lib/rate-limit";

test("the direct-pay script does not ship a fallback shop-desk password", async () => {
  const text = await readFile(new URL("../scripts/e2e-direct-pay.ts", import.meta.url), "utf8");
  assert.match(text, /process\.env\.ADMIN_PASSWORD/);
  assert.doesNotMatch(text, /ADMIN_PASSWORD\s*\|\|/);
  assert.doesNotMatch(text, /ADMIN_PASSWORD=\S+/);
});

test("a 3MF that inflates past the shop limit is refused", async () => {
  const zip = new JSZip();
  zip.file("3D/3dmodel.model", "0".repeat(9 * 1024 * 1024));
  const bytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
  assert.ok(bytes.byteLength < 1024 * 1024);
  await assert.rejects(() => parse3mf(bytes), /expands too far/);
});

test("a 3MF with too many inner files is refused before it is expanded", async () => {
  const zip = new JSZip();
  for (let i = 0; i < 70; i++) zip.file(`part-${i}.txt`, "x");
  zip.file("3D/3dmodel.model", "<model></model>");
  const bytes = await zip.generateAsync({ type: "uint8array" });
  await assert.rejects(() => parse3mf(bytes), /too many files/);
});

test("upload rate limiting turns away a burst", () => {
  const key = `test-${Date.now()}`;
  for (let i = 0; i < 3; i++) takeRateLimit(key, 3, 60_000);
  assert.throws(() => takeRateLimit(key, 3, 60_000), /Too many requests/);
});
