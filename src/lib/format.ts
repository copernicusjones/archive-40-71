import { siteConfig } from "site.config";

export type Trim = {
  /** Precise trim width in inches, rounded to a tenth. */
  width: number;
  /** Precise trim height in inches. */
  height: number;
  label: string;
};

/**
 * Prints are cut to each plate's own aspect ratio at a fixed long edge, so a
 * portrait plate is not cropped into a landscape sheet. The nominal tier label
 * stays in config for the shop; this returns the honest measurement.
 */
export function trimFor(aspect: number, longEdge: number): Trim {
  const landscape = aspect >= 1;
  const width = landscape ? longEdge : longEdge * aspect;
  const height = landscape ? longEdge / aspect : longEdge;
  return {
    width: Number(width.toFixed(1)),
    height: Number(height.toFixed(1)),
    label: `${fmtIn(width)} × ${fmtIn(height)} in`,
  };
}

function fmtIn(n: number): string {
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function tierPrice(plate: { tierOverrides: Record<string, { price?: number }> }, tierId: string, base: number): number {
  return plate.tierOverrides?.[tierId]?.price ?? base;
}

export function tierEdition(
  plate: { tierOverrides: Record<string, { editionSize?: number }> },
  tierId: string,
  base: number,
): number {
  return plate.tierOverrides?.[tierId]?.editionSize ?? base;
}

export function mailtoFor(subject: string, body: string, to: string = siteConfig.contact.email): string {
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function longDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}
