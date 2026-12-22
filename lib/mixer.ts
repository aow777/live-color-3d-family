import measuredTable from "./data/bambu-measured-mixes.json";
import { hexToRgb } from "./color";

type Anchor = number[];
const measured = measuredTable as Record<string, Anchor[]>;

export function rgbToHex(rgb: number[]): string {
  return (
    "#" +
    rgb
      .map((channel) => Math.max(0, Math.min(255, channel)).toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

function labToHex(l: number, a: number, b: number): string {
  const fy = (l + 16) / 116;
  const fx = a / 500 + fy;
  const fz = fy - b / 200;
  const finv = (t: number) => {
    const cubed = t * t * t;
    return cubed > 216 / 24389 ? cubed : (t * 116 - 16) / (24389 / 27);
  };
  const x = 0.95047 * finv(fx);
  const y = finv(fy);
  const z = 1.08883 * finv(fz);
  const linear = [
    3.2406 * x - 1.5372 * y - 0.4986 * z,
    -0.9689 * x + 1.8758 * y + 0.0415 * z,
    0.0557 * x - 0.204 * y + 1.057 * z,
  ];
  return (
    "#" +
    linear
      .map((channel) => {
        const clamped = Math.max(0, Math.min(1, channel));
        const gamma = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055;
        return Math.max(0, Math.min(255, Math.round(gamma * 255)))
          .toString(16)
          .padStart(2, "0");
      })
      .join("")
      .toUpperCase()
  );
}

/** Bambu's measured print color, or null when this recipe is not in the table. */
export function measuredMix(hexes: string[], weights: number[]): string | null {
  if (hexes.length < 2 || hexes.length !== weights.length || hexes.length > 3) return null;
  const pairs = hexes.map((hex, index) => [hex.toUpperCase(), Math.round(weights[index])] as const);
  pairs.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]));
  const key = pairs.map((pair) => pair[0]).join("");
  const anchors = measured[key];
  if (!anchors) return null;
  let ratios = pairs.map((pair) => pair[1]);
  const sum = ratios.reduce((total, value) => total + value, 0);
  if (sum > 0 && sum !== 100) {
    ratios = ratios.map((value) => Math.round((value * 100) / sum));
    const next = ratios.reduce((total, value) => total + value, 0);
    if (next !== 100) {
      let biggest = 0;
      for (let i = 1; i < ratios.length; i++) if (ratios[i] > ratios[biggest]) biggest = i;
      ratios[biggest] += 100 - next;
    }
  }
  const count = ratios.length;
  for (const anchor of anchors) {
    if (ratios.every((value, index) => anchor[index] === value)) return String(anchor[count + 3]);
  }
  if (count === 2) {
    const ordered = anchors.slice().sort((a, b) => a[0] - b[0]);
    let low = 0;
    while (low + 2 < ordered.length && ordered[low + 1][0] <= ratios[0]) low++;
    const left = ordered[low];
    const right = ordered[Math.min(low + 1, ordered.length - 1)];
    const span = right[0] - left[0];
    const t = span > 0 ? (ratios[0] - left[0]) / span : 0;
    return labToHex(left[2] + t * (right[2] - left[2]), left[3] + t * (right[3] - left[3]), left[4] + t * (right[4] - left[4]));
  }
  const ranked = anchors
    .map((anchor) => ({
      anchor,
      distance: Math.hypot(ratios[0] - anchor[0], ratios[1] - anchor[1]),
    }))
    .sort((a, b) => a.distance - b.distance);
  if (ranked[0] && ranked[0].distance === 0) return String(ranked[0].anchor[count + 3]);
  let l = 0;
  let a = 0;
  let b = 0;
  let weight = 0;
  for (const row of ranked.slice(0, 3)) {
    const w = 1 / (row.distance * row.distance || 1e-6);
    l += w * row.anchor[count];
    a += w * row.anchor[count + 1];
    b += w * row.anchor[count + 2];
    weight += w;
  }
  return labToHex(l / weight, a / weight, b / weight);
}

function averageMix(hexes: string[], weights: number[]): string {
  const total = weights.reduce((sum, value) => sum + Math.max(0, value), 0) || 1;
  const rgb = [0, 0, 0];
  hexes.forEach((hex, index) => {
    const share = Math.max(0, weights[index] ?? 0) / total;
    const channels = hexToRgb(hex);
    rgb[0] += channels[0] * share;
    rgb[1] += channels[1] * share;
    rgb[2] += channels[2] * share;
  });
  return rgbToHex(rgb.map((channel) => Math.round(channel)));
}

/** Bambu measured mixes first. A recipe outside the table falls back to a plain weighted average. */
export function previewMix(hexes: string[], weights: number[]): string {
  return measuredMix(hexes, weights) ?? averageMix(hexes, weights);
}

export type GalleryMix = {
  slots: number[];
  percents: number[];
  color: string;
  measured: boolean;
};

/** Mixes a customer can start from: Bambu Studio's measured CMYKW recipes. */
export function galleryFor(physical: { slot: number; hex: string }[]): GalleryMix[] {
  const byHex = new Map<string, number[]>();
  for (const spool of physical) {
    const hex = spool.hex.toUpperCase();
    const list = byHex.get(hex) ?? [];
    list.push(spool.slot);
    byHex.set(hex, list);
  }
  const out: GalleryMix[] = [];
  for (const [key, anchors] of Object.entries(measured)) {
    const hexes = key.match(/#[0-9A-F]{6}/g) ?? [];
    if (hexes.some((hex) => !byHex.has(hex))) continue;
    const slots = hexes.map((hex) => byHex.get(hex)![0]);
    for (const anchor of anchors) {
      const percents = hexes.map((_, index) => anchor[index]);
      out.push({
        slots,
        percents,
        color: String(anchor[hexes.length + 3]),
        measured: true,
      });
    }
  }
  return out;
}

const PALETTE_COLORS = ["#000000", "#0090DA", "#E24585", "#FCE300", "#FFFFFF"];

export type SwatchRecipe = { hexes: string[]; percents: number[]; color: string; number: number };

/** The 290 numbered PLA Palette CMYKW mixes, in a stable order. */
export function paletteSwatches(): SwatchRecipe[] {
  const rows: SwatchRecipe[] = [];
  for (const [key, anchors] of Object.entries(measured)) {
    const hexes = key.match(/#[0-9A-F]{6}/g) ?? [];
    if (hexes.some((hex) => !PALETTE_COLORS.includes(hex))) continue;
    for (const anchor of anchors) {
      const percents = hexes.map((_, index) => anchor[index]);
      rows.push({ hexes, percents, color: String(anchor[hexes.length + 3]), number: 0 });
    }
  }
  rows.sort((a, b) => recipeKey(a.hexes, a.percents).localeCompare(recipeKey(b.hexes, b.percents)));
  rows.forEach((row, index) => {
    row.number = index + 1;
  });
  return rows;
}

export function recipeKey(hexes: string[], percents: number[]): string {
  return hexes
    .map((hex, index) => `${hex.toUpperCase()}:${percents[index]}`)
    .sort()
    .join("|");
}
