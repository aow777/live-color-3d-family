import { promises as fs } from "node:fs";
import path from "node:path";
import type { CatalogModel, Draft, Filament, Order, OrderStatus, PricingConfig, PrinterMode, Quote } from "./types";
import { HttpError } from "./http";
import { isHexColor } from "./color";
import { meshStats } from "./mesh";
import { quotePrint } from "./pricing";
import { isShopPrinterId, shopPrinter, type ShopPrinterId } from "./printers";
import { buildPainted3mf, compactAssignment, parse3mf } from "./threemf";
import { isSafeId, newId, newToken } from "./ids";
import { asBytes, sql } from "./db";
import { CMYKW_PALETTE, isCmykwPalette } from "./cmykw";

let queue: Promise<unknown> = Promise.resolve();

function locked<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function readSeed<T>(name: string): Promise<T> {
  const raw = await fs.readFile(path.join(process.cwd(), "content", name), "utf8");
  return JSON.parse(raw) as T;
}

async function readConfig<T>(name: string): Promise<T> {
  const rows = await sql<{ value: T }>("select value from shop_config where name = $1", [name]);
  if (rows[0]) return rows[0].value;
  const seed = await readSeed<T>(name);
  await sql("insert into shop_config (name, value) values ($1, $2::jsonb) on conflict (name) do nothing", [
    name,
    JSON.stringify(seed),
  ]);
  const again = await sql<{ value: T }>("select value from shop_config where name = $1", [name]);
  return again[0]?.value ?? seed;
}

async function writeConfig<T>(name: string, value: T) {
  await sql(
    `insert into shop_config (name, value) values ($1, $2::jsonb)
     on conflict (name) do update set value = excluded.value`,
    [name, JSON.stringify(value)],
  );
}

async function putFile(id: string, bytes: Uint8Array) {
  await sql(
    `insert into shop_files (id, bytes) values ($1, $2)
     on conflict (id) do update set bytes = excluded.bytes`,
    [id, Buffer.from(bytes)],
  );
}

async function getFile(id: string): Promise<Uint8Array> {
  const rows = await sql<{ bytes: unknown }>("select bytes from shop_files where id = $1", [id]);
  if (!rows[0]) throw new HttpError(404, "That file was not found.");
  return asBytes(rows[0].bytes);
}

async function deleteFile(id: string) {
  await sql("delete from shop_files where id = $1", [id]);
}

export function normalizePricing(config: PricingConfig): PricingConfig {
  const printer = shopPrinter(config.printerId);
  return {
    ...config,
    currency: "usd",
    placeholder: Boolean(config.placeholder),
    printerId: printer.id,
    printerName: printer.name,
    bedX: printer.bedX,
    bedY: printer.bedY,
    bedZ: printer.bedZ,
    bedPlaceholder: false,
  };
}

export function getPricing() {
  return readConfig<PricingConfig>("pricing.json").then(normalizePricing);
}

export function savePricing(config: PricingConfig) {
  return locked(async () => {
    if (config.baseCents < 0 || config.perGramCents < 0 || config.extraColorCents < 0 || config.shippingCents < 0) {
      throw new HttpError(400, "Prices can't be negative.");
    }
    const next = normalizePricing(config);
    await writeConfig("pricing.json", next);
    return next;
  });
}

export async function getPalette() {
  const palette = await readConfig<Filament[]>("palette.json");
  if (isCmykwPalette(palette)) return palette;
  await writeConfig("palette.json", CMYKW_PALETTE);
  return CMYKW_PALETTE;
}

export function savePalette(palette: Filament[]) {
  return locked(async () => {
    if (palette.length < 1 || palette.length > 16) throw new HttpError(400, "Stock between 1 and 16 filaments.");
    const clean = palette.map((filament) => ({
      name: filament.name.trim().slice(0, 40),
      hex: filament.hex.trim(),
      line: filament.line.trim().slice(0, 40) || "PLA Palette",
    }));
    if (clean.some((filament) => filament.name.length < 2 || !isHexColor(filament.hex))) {
      throw new HttpError(400, "Each filament needs a name and a #RRGGBB color.");
    }
    if (!isCmykwPalette(clean)) {
      throw new HttpError(400, "This family copy stocks only the Bambu PLA Palette CMYKW set.");
    }
    await writeConfig("palette.json", clean);
    return clean;
  });
}

export function getCatalog() {
  return readConfig<CatalogModel[]>("catalog.json");
}

export async function publicCatalog() {
  const models = await getCatalog();
  return models.filter((model) => model.published);
}

export function saveCatalog(models: CatalogModel[]) {
  return locked(() => writeConfig("catalog.json", models));
}

export async function catalogFile(model: CatalogModel): Promise<Uint8Array> {
  if (model.filename.includes("..") || model.filename.includes("/") || model.filename.includes("\\")) {
    throw new HttpError(400, "That catalog file name is not allowed.");
  }
  if (model.storage === "seed") {
    return new Uint8Array(await fs.readFile(path.join(process.cwd(), "public", "catalog", model.filename)));
  }
  return getFile(model.filename);
}

export async function priceBytes(bytes: Uint8Array, printerId?: ShopPrinterId): Promise<Quote> {
  const model = await parse3mf(bytes);
  const palette = await getPalette();
  const fromFile: Filament[] = model.filaments.length
    ? model.filaments
    : model.filamentHexes.map((hex, index) => {
        const known = palette.find((filament) => filament.hex.toLowerCase() === hex.toLowerCase());
        return known ?? { name: `Filament ${index + 1}`, hex, line: "PLA Palette" };
      });
  if (!fromFile.length && palette[0]) fromFile.push(palette[0]);
  const packed = compactAssignment(model.paint, fromFile);
  const pricing = await getPricing();
  const printer = shopPrinter(printerId ?? pricing.printerId);
  return quotePrint(meshStats(model.verts, model.tris), packed.filaments, { ...pricing, printerId: printer.id });
}

export async function createUpload(name: string, kind: "stl" | "3mf", bytes: Uint8Array) {
  const id = newId("up");
  await sql("insert into uploads (id, name, kind, bytes) values ($1, $2, $3, $4)", [
    id,
    name.slice(0, 80),
    kind,
    Buffer.from(bytes),
  ]);
  return { id, name: name.slice(0, 80), kind };
}

export async function readUpload(id: string) {
  if (!isSafeId(id)) throw new HttpError(404, "That upload was not found.");
  const rows = await sql<{ id: string; name: string; kind: "stl" | "3mf"; bytes: unknown }>(
    "select id, name, kind, bytes from uploads where id = $1",
    [id],
  );
  if (!rows[0]) throw new HttpError(404, "That upload was not found.");
  return { meta: { id: rows[0].id, name: rows[0].name, kind: rows[0].kind }, bytes: asBytes(rows[0].bytes) };
}

export async function createDraft(input: {
  modelName: string;
  source: "catalog" | "upload";
  catalogId?: string;
  bytes: Uint8Array;
  printerId?: ShopPrinterId;
  exportMode?: PrinterMode;
}) {
  const pricing = await getPricing();
  const printer = shopPrinter(input.printerId ?? pricing.printerId);
  const quote = await priceBytes(input.bytes, printer.id);
  const id = newId("qt");
  const draft: Draft = {
    id,
    createdAt: new Date().toISOString(),
    modelName: input.modelName.slice(0, 80) || "Painted model",
    source: input.source,
    catalogId: input.catalogId,
    quote,
    printerId: printer.id,
    exportMode: "bambu",
  };
  await locked(async () => {
    await putFile(`draft-${id}.3mf`, input.bytes);
    await sql("insert into drafts (id, created_at, data) values ($1, $2, $3::jsonb)", [
      id,
      draft.createdAt,
      JSON.stringify(draft),
    ]);
  });
  return draft;
}

export async function getDraft(id: string) {
  if (!isSafeId(id)) throw new HttpError(404, "That quote was not found.");
  const rows = await sql<{ data: Draft }>("select data from drafts where id = $1", [id]);
  if (!rows[0]) throw new HttpError(404, "That quote was not found.");
  return rows[0].data;
}

export async function refreshDraft(id: string) {
  const draft = await getDraft(id);
  const quote = await priceBytes(await readDraftFile(id), draft.printerId ?? draft.quote.printerId);
  await locked(async () => {
    const next = { ...draft, quote };
    await sql("update drafts set data = $2::jsonb where id = $1", [id, JSON.stringify(next)]);
  });
  return { ...draft, quote };
}

async function rewriteDraftFile(id: string, printerId: ShopPrinterId, scale: number) {
  const draft = await getDraft(id);
  const model = await parse3mf(await readDraftFile(id));
  const printer = shopPrinter(printerId);
  const palette = await getPalette();
  const filaments = model.filaments.length
    ? model.filaments
    : model.filamentHexes.map((hex, index) => palette.find((item) => item.hex.toLowerCase() === hex.toLowerCase()) ?? { name: `Filament ${index + 1}`, hex, line: "PLA Palette" });
  const bytes = await buildPainted3mf({
    name: draft.modelName,
    verts: model.verts,
    tris: model.tris,
    paint: model.paint,
    filaments: filaments.length ? filaments : palette.slice(0, 1),
    bed: { x: printer.bedX, y: printer.bedY, z: printer.bedZ },
    mode: "bambu",
    printer: printer.id,
    scale,
  });
  const quote = await priceBytes(bytes, printer.id);
  await locked(async () => {
    await putFile(`draft-${id}.3mf`, bytes);
    const next = { ...draft, quote, printerId: printer.id, exportMode: "bambu" as const };
    await sql("update drafts set data = $2::jsonb where id = $1", [id, JSON.stringify(next)]);
  });
  return { ...draft, quote, printerId: printer.id, exportMode: "bambu" as const };
}

export async function retargetDraft(id: string, printerId: ShopPrinterId) {
  if (!isShopPrinterId(printerId)) throw new HttpError(400, "Pick the H3C or the P3C.");
  return rewriteDraftFile(id, printerId, 1);
}

export async function scaleDraftToFit(id: string) {
  const draft = await getDraft(id);
  const printer = shopPrinter(draft.printerId ?? draft.quote.printerId);
  const factor = draft.quote.scaleToFit && draft.quote.scaleToFit < 1 ? draft.quote.scaleToFit : 1;
  if (factor >= 1) return draft;
  return rewriteDraftFile(id, printer.id, factor);
}

async function readDraftFile(id: string) {
  try {
    return await getFile(`draft-${id}.3mf`);
  } catch {
    throw new HttpError(404, "The painted file for that quote is missing.");
  }
}

export async function getOrder(id: string) {
  if (!isSafeId(id)) throw new HttpError(404, "That order was not found.");
  const rows = await sql<{ data: Order }>("select data from orders where id = $1", [id]);
  if (!rows[0]) throw new HttpError(404, "That order was not found.");
  return rows[0].data;
}

export async function listOrders() {
  const rows = await sql<{ data: Order }>("select data from orders order by created_at desc");
  return rows.map((row) => row.data);
}

export async function orderFile(order: Order) {
  try {
    return await getFile(`order-${order.id}.3mf`);
  } catch {
    throw new HttpError(404, "The 3MF for that order is missing.");
  }
}

async function mutateOrder(id: string, change: (order: Order) => Promise<void> | void) {
  return locked(async () => {
    const order = await getOrder(id);
    await change(order);
    await sql("update orders set data = $2::jsonb where id = $1", [id, JSON.stringify(order)]);
    return order;
  });
}

export async function createOrderFromDraft(input: {
  draftId: string;
  customer: Order["customer"];
  expectedTotalCents: number;
  oversizedAck: boolean;
}) {
  const draft = await getDraft(input.draftId);
  const bytes = await readDraftFile(draft.id);
  const quote = await priceBytes(bytes, draft.printerId ?? draft.quote.printerId);
  if (quote.totalCents !== input.expectedTotalCents) {
    throw new HttpError(409, "The quote changed. Review the new total before submitting.");
  }
  if (!quote.fitsBed && !input.oversizedAck) {
    throw new HttpError(400, `This model may not fit the ${quote.bed.printer}. Confirm that before submitting.`);
  }
  const order: Order = {
    id: newId("wk"),
    createdAt: new Date().toISOString(),
    status: "submitted",
    customer: input.customer,
    quote,
    modelName: draft.modelName,
    source: draft.source,
    catalogId: draft.catalogId,
    fileToken: newToken(),
    payment: { provider: "direct", note: input.customer.paymentNote },
  };
  await locked(async () => {
    await putFile(`order-${order.id}.3mf`, bytes);
    await sql("insert into orders (id, created_at, data) values ($1, $2, $3::jsonb)", [
      order.id,
      order.createdAt,
      JSON.stringify(order),
    ]);
    await sql("delete from drafts where id = $1", [draft.id]);
    await deleteFile(`draft-${draft.id}.3mf`);
  });
  return order;
}

export function patchOrder(id: string, change: (order: Order) => void) {
  return mutateOrder(id, change);
}

export function isOrderStatus(value: string): value is OrderStatus {
  return ["submitted", "paid", "printing", "shipped", "cancelled"].includes(value);
}

export async function addCatalogUpload(input: { name: string; blurb: string; bytes: Uint8Array }) {
  const id = newId("cat");
  const filename = `${id}.stl`;
  const model: CatalogModel = {
    id,
    name: input.name.trim().slice(0, 80),
    blurb: input.blurb.trim().slice(0, 240) || "Added from the shop desk.",
    example: false,
    published: true,
    storage: "upload",
    filename,
  };
  if (model.name.length < 2) throw new HttpError(400, "The model needs a name.");
  await locked(async () => {
    await putFile(filename, input.bytes);
    const models = await getCatalog();
    models.push(model);
    await writeConfig("catalog.json", models);
  });
  return model;
}

export async function removeCatalogModel(id: string) {
  await locked(async () => {
    const models = await getCatalog();
    const model = models.find((item) => item.id === id);
    if (!model) throw new HttpError(404, "That model is not in the catalog.");
    await writeConfig(
      "catalog.json",
      models.filter((item) => item.id !== id),
    );
    if (model.storage === "upload") await deleteFile(model.filename);
  });
}
