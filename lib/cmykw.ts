import type { Filament } from "./types";

/** Official Bambu Lab PLA Palette CMYKW hex codes. */
export const CMYKW_PALETTE: Filament[] = [
  { name: "Cyan", hex: "#0090DA", line: "PLA Palette" },
  { name: "Magenta", hex: "#E24585", line: "PLA Palette" },
  { name: "Yellow", hex: "#FCE300", line: "PLA Palette" },
  { name: "Key", hex: "#000000", line: "PLA Palette" },
  { name: "White", hex: "#FFFFFF", line: "PLA Palette" },
];

export const CMYKW_HEXES = new Set(CMYKW_PALETTE.map((filament) => filament.hex.toUpperCase()));

export function isCmykwPalette(palette: Filament[]): boolean {
  if (palette.length !== CMYKW_PALETTE.length) return false;
  const hexes = new Set(palette.map((filament) => filament.hex.trim().toUpperCase()));
  return CMYKW_PALETTE.every((filament) => hexes.has(filament.hex));
}
