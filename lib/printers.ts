import type { Filament } from "./types";

/**
 * Active shop printers. Add another id here later, then put its definition in
 * `printerCatalog` and list it in `activePrinterIds`. Only P3C is active now.
 */
export type ShopPrinterId = "p3c";

export type ShopPrinter = {
  id: ShopPrinterId;
  name: string;
  bedX: number;
  bedY: number;
  bedZ: number;
  /** Spools the machine can load at once. */
  maxPhysical: number;
  /** Bambu Studio still stores at most this many mixes. */
  maxMixes: number;
  /** Ingredients in one mix. Bambu stores 2 or 3. */
  maxComponents: number;
  settingsId: string;
  blurb: string;
};

export const defaultPrinterId: ShopPrinterId = "p3c";

/** Known printer definitions. Only ids in `activePrinterIds` are offered. */
export const printerCatalog: Record<ShopPrinterId, ShopPrinter> = {
  p3c: {
    id: "p3c",
    name: "Bambu Lab P3C",
    bedX: 256,
    bedY: 256,
    bedZ: 256,
    maxPhysical: 32,
    maxMixes: 64,
    maxComponents: 3,
    settingsId: "Bambu Lab P3C 0.4 nozzle",
    blurb: "256 mm cube. Bambu AMS mix rules: 2 or 3 spools in each mix.",
  },
};

export const activePrinterIds: readonly ShopPrinterId[] = ["p3c"];

export const shopPrinters: Record<ShopPrinterId, ShopPrinter> = Object.fromEntries(
  activePrinterIds.map((id) => [id, printerCatalog[id]]),
) as Record<ShopPrinterId, ShopPrinter>;

export function shopPrinter(id: string | undefined | null): ShopPrinter {
  if (id && isShopPrinterId(id)) return shopPrinters[id];
  return shopPrinters[defaultPrinterId];
}

export function isShopPrinterId(value: string | undefined | null): value is ShopPrinterId {
  return activePrinterIds.includes(value as ShopPrinterId);
}

export function printerShortName(id: ShopPrinterId): string {
  return shopPrinters[id].name.replace("Bambu Lab ", "");
}

export function fitsPrinter(size: { x: number; y: number; z: number }, printer: ShopPrinter): boolean {
  return size.x <= printer.bedX + 0.5 && size.y <= printer.bedY + 0.5 && size.z <= printer.bedZ + 0.5;
}

/** Physical toolheads a coloring actually uses, including the spools inside a mix. */
export function paintedToolheads(paint: Uint8Array, palette: Filament[]): number {
  const used = new Set<number>();
  for (const slot of paint) {
    const filament = palette[slot - 1];
    if (!filament) continue;
    if (!filament.mixed) used.add(slot);
    else for (const component of filament.components ?? []) if (component > 0) used.add(component);
  }
  return used.size;
}

/** Uniform scale that lands inside the bed. Already-fitting models stay at 1. */
export function scaleToFitFactor(size: { x: number; y: number; z: number }, printer: ShopPrinter): number {
  const axis = (bed: number, span: number) => (bed - 0.5) / Math.max(span, 0.001);
  const factor = Math.min(axis(printer.bedX, size.x), axis(printer.bedY, size.y), axis(printer.bedZ, size.z));
  if (!Number.isFinite(factor) || factor >= 1) return 1;
  return Math.max(0.01, factor);
}
