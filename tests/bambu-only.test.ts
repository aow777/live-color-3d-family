import assert from "node:assert/strict";
import test from "node:test";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

const roots = ["app", "components", "lib", "content", "scripts", "NOTICE.md", "README.md"];
const banned = [/snapmaker/i, /full[\s-]?spectrum/i, /filamentmixer/i, /toolchanger/i, /predictMix/, /mixLerp/];

async function walk(target: string, files: string[] = []): Promise<string[]> {
  const info = await stat(target);
  if (info.isFile()) {
    files.push(target);
    return files;
  }
  for (const entry of await readdir(target)) {
    if (entry === "node_modules" || entry.startsWith(".")) continue;
    await walk(path.join(target, entry), files);
  }
  return files;
}

test("the family copy has no Snapmaker or Full Spectrum system left", async () => {
  const files = (await Promise.all(roots.map((root) => walk(root)))).flat();
  const hits: string[] = [];
  for (const file of files) {
    if (!/\.(ts|tsx|md|json|mjs)$/.test(file)) continue;
    const text = await readFile(file, "utf8");
    for (const pattern of banned) {
      if (pattern.test(text)) hits.push(`${file} matches ${pattern}`);
    }
  }
  assert.deepEqual(hits, []);
});
