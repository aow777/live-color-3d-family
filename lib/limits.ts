import { shopPrinter, type ShopPrinterId } from "./printers";
import type { PrinterMode } from "./types";

/**
 * Limits copied from how CthulHue drives the slicers, not a tighter cap of our own.
 * Bambu Studio stores at most 64 mixes, and each mix lists 2 or 3 spools.
 * The active 256 mm printer follows that A1/P1 project cap of 32 real spools.
 * This family copy stays on Bambu CMYKW mixing: 2 or 3 spools in one mix.
 */
export function mixLimits(mode: PrinterMode, printerId?: ShopPrinterId) {
  void mode;
  const printer = shopPrinter(printerId ?? "p3c");
  return { maxPhysical: printer.maxPhysical, maxMixes: printer.maxMixes, maxComponents: printer.maxComponents };
}
