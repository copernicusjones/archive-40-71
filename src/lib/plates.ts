import raw from "@content/plates.json";

export type Chapter = "Monochrome" | "Color";

export type PlateExif = {
  camera: string | null;
  lens: string | null;
  focalLength: string | null;
  aperture: string | null;
  shutter: string | null;
  iso: string | null;
  captured: string | null;
};

export type Plate = {
  slug: string;
  title: string;
  series: string;
  chapter: Chapter;
  chapterLocked: boolean;
  location: string;
  year: number | null;
  caption: string;
  exif: PlateExif | null;
  aspect: number;
  masterWidth: number;
  masterHeight: number;
  /** Real print ceiling for this master, in inches, at 300 and 200 ppi. Null for legacy records. */
  printCap?: { maxLongEdge300: number; maxLongEdge200: number } | null;
  sourceFile: string;
  basePath: string;
  lqip: string;
  widths: number[];
  hero: boolean;
  visible: boolean;
  soldOutTiers: string[];
  tierOverrides: Record<string, { price?: number; editionSize?: number; checkoutUrl?: string }>;
  plateNumber: number;
  plateLabel: string;
};

export type SeriesRecord = {
  id: string;
  label: string;
  year: string;
  statement: string;
  published: boolean;
};

type Catalog = {
  series: SeriesRecord[];
  plates: Plate[];
};

const catalog = raw as unknown as Catalog;

export function getSeries(): SeriesRecord[] {
  return catalog.series.filter((s) => s.published);
}

export function getAllPlates(): Plate[] {
  return catalog.plates.filter((p) => p.visible);
}

export function getPlatesBySeries(seriesId?: string): Plate[] {
  const plates = getAllPlates();
  return seriesId ? plates.filter((p) => p.series === seriesId) : plates;
}

export function getHeroPlate(): Plate | undefined {
  const plates = getAllPlates();
  return plates.find((p) => p.hero) ?? plates[0];
}

export function getPlate(slug: string): Plate | undefined {
  return getAllPlates().find((p) => p.slug === slug);
}

export function getAdjacent(slug: string): { prev?: Plate; next?: Plate } {
  const plates = getAllPlates();
  const i = plates.findIndex((p) => p.slug === slug);
  if (i === -1) return {};
  return { prev: i > 0 ? plates[i - 1] : undefined, next: i < plates.length - 1 ? plates[i + 1] : undefined };
}

export function plateHref(slug: string): string {
  return `/plate/${slug}/`;
}

export function chapterCounts(plates: Plate[]): Record<string, number> {
  return plates.reduce<Record<string, number>>((acc, p) => {
    acc[p.chapter] = (acc[p.chapter] ?? 0) + 1;
    return acc;
  }, {});
}

/** Served derivative set for a plate, largest first. */
export function srcSet(plate: Plate, format: "avif" | "webp"): string {
  return plate.widths
    .map((w) => `${plate.basePath}/${w}.${format} ${w}w`)
    .join(", ");
}

export const plateCount = catalog.plates.filter((p) => p.visible).length;
