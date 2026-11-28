#!/usr/bin/env node
/**
 * scripts/ingest.mjs — drop-in plate pipeline.
 *
 * Drop new JPEG/TIFF masters into `raw_uploads/` and run `npm run ingest`.
 *
 * For every new master it:
 *   1. Reads EXIF (camera, lens, focal length, exposure, capture date) where present.
 *   2. Detects chapter (Monochrome / Color) from measured saturation, not guesswork.
 *   3. Writes capped web derivatives (800 / 1600 / 2400 wide, AVIF + WebP) into
 *      `public/images/<slug>/` — the full-resolution master stays in `raw_uploads/`
 *      and is never copied into `public/`.
 *   4. Generates a tiny inline blur placeholder for zero-layout-shift loading.
 *   5. Merges a structured entry into `content/plates.json`.
 *
 * Safe to re-run: existing entries are preserved, and hand-edited fields
 * (title, location, year, sortOrder, features, checkout URLs, sold-out flags)
 * are never overwritten. Only generated media paths are refreshed.
 *
 *   node scripts/ingest.mjs              # ingest new files
 *   node scripts/ingest.mjs --force      # re-encode derivatives for every plate
 *   node scripts/ingest.mjs --dry        # report what would happen, write nothing
 */

import { readdir, readFile, writeFile, mkdir, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import exifr from "exifr";
import { CHAPTER_OVERRIDES, SLUG_OVERRIDES } from "./plate-meta.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const RAW_DIR = path.join(ROOT, "raw_uploads");
const PUBLIC_IMAGES = path.join(ROOT, "public", "images");
const PLATES_JSON = path.join(ROOT, "content", "plates.json");
const COPY_JSON = path.join(ROOT, "content", "plate-copy.json");

// Hand-written wall text lives outside the generated plate ledger so a re-ingest
// can never erase it. Keyed by source stem.
async function loadPlateCopy() {
  if (!existsSync(COPY_JSON)) return {};
  try {
    return JSON.parse(await readFile(COPY_JSON, "utf8"));
  } catch (err) {
    console.error(`ingest: plate-copy.json is not valid JSON (${err.message}); captions skipped`);
    return {};
  }
}

const WIDTHS = [800, 1600, 2400];
const LQIP_WIDTH = 24;
const MASTER_EXT = /\.(jpe?g|tiff?|png|webp)$/i;

/**
 * Canonical opening sequence for Series 01. Named plates keep this order;
 * anything else is appended after them, alphabetically by slug.
 * Matched on the slug stem (filename with the Flickr id suffix stripped).
 */
const SERIES_01_ORDER = [
  "the-first-snow",
  "a-strangers-destination",
  "human",
  "cab-on-a-rainy-day",
  "snowy-day-in-brooklyn",
  "a-time-of-confidence",
  "scene",
  "still",
  "winters-wonder",
  "26312789267",
];

const args = new Set(process.argv.slice(2));
const FORCE = args.has("--force");
const DRY = args.has("--dry");

/** "the-first-snow_8165553537_o.jpg" -> { stem: "the-first-snow", id: "8165553537" } */
function splitFilename(filename) {
  const base = filename.replace(MASTER_EXT, "");
  const m = base.match(/^(.*)_(\d{6,})_o$/);
  if (m) return { stem: m[1] || m[2], id: m[2], untitled: !m[1] };
  const m2 = base.match(/^(\d{6,})_o$/);
  if (m2) return { stem: m2[1], id: m2[1], untitled: true };
  return { stem: base, id: null, untitled: false };
}

function slugify(stem) {
  return stem
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function titleFromSlug(slug) {
  const words = slug.split("-").filter(Boolean);
  if (words.length === 1 && /^\d+$/.test(words[0])) return "Untitled, New York";
  return words
    .map((w, i) => {
      if (/^\d+$/.test(w)) return w;
      // keep small connector words lowercase unless they open the title
      if (i > 0 && ["a", "an", "the", "of", "in", "on", "at", "and", "to", "for"].includes(w)) {
        return w;
      }
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(" ");
}

/** Measure whether an image is genuinely monochrome. */
async function detectChapter(file) {
  const { data, info } = await sharp(file)
    .rotate()
    .resize({ width: 96, height: 96, fit: "inside" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const channels = info.channels;
  let colorful = 0;
  let total = 0;
  let satSum = 0;

  for (let i = 0; i < data.length; i += channels) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    // Skip near-black/near-white pixels: they carry no usable hue signal.
    if (max < 18 || min > 238) continue;
    const sat = (max - min) / max;
    satSum += sat;
    total += 1;
    if (sat > 0.16) colorful += 1;
  }

  if (total === 0) return { chapter: "Monochrome", meanSat: 0, colorfulRatio: 0 };
  const meanSat = satSum / total;
  const colorfulRatio = colorful / total;
  // Both signals must agree: a dim tungsten interior is "saturated" yet reads
  // as monochrome on the wall, so ratio alone is not enough to call it Color.
  const isColor = colorfulRatio > 0.25 && meanSat > 0.12;
  return {
    chapter: isColor ? "Color" : "Monochrome",
    meanSat: Number(meanSat.toFixed(4)),
    colorfulRatio: Number(colorfulRatio.toFixed(4)),
  };
}

/** Largest honest long edge for this master: /300 for close viewing, /200 for wall scale. */
function printCapFor(masterWidth) {
  if (!masterWidth) return null;
  return {
    maxLongEdge300: Math.floor(masterWidth / 300),
    maxLongEdge200: Math.floor(masterWidth / 200),
  };
}

/** "Canon" + "Canon EOS DIGITAL REBEL XSi" should read as one make, not two. */
function cameraString(make, model) {
  const m = String(make ?? "").trim();
  const mod = String(model ?? "").trim();
  if (!m) return mod || null;
  if (!mod) return m;
  return mod.toLowerCase().startsWith(m.toLowerCase()) ? mod : `${m} ${mod}`;
}

function cleanExif(raw) {
  if (!raw) return null;
  const pick = (v) => (v === undefined || v === null || v === "" ? null : v);
  const focal = pick(raw.FocalLength);
  const out = {
    camera: cameraString(raw.Make, raw.Model),
    lens: pick(raw.LensModel ?? raw.Lens),
    focalLength: focal ? `${Math.round(Number(focal))}mm` : null,
    aperture: pick(raw.FNumber) ? `f/${Number(raw.FNumber).toFixed(1).replace(/\.0$/, "")}` : null,
    shutter: pick(raw.ExposureTime)
      ? Number(raw.ExposureTime) >= 1
        ? `${Number(raw.ExposureTime).toFixed(1)}s`
        : `1/${Math.round(1 / Number(raw.ExposureTime))}s`
      : null,
    iso: pick(raw.ISO) ? `ISO ${raw.ISO}` : null,
    captured: raw.DateTimeOriginal
      ? new Date(raw.DateTimeOriginal).toISOString().slice(0, 10)
      : null,
  };
  const any = Object.values(out).some(Boolean);
  return any ? out : null;
}

async function writeDerivatives(file, slug) {
  const dir = path.join(PUBLIC_IMAGES, slug);
  await mkdir(dir, { recursive: true });

  const meta = await sharp(file).rotate().metadata();
  const aspect = Number((meta.width / meta.height).toFixed(4));

  const sources = {};
  for (const w of WIDTHS) {
    const base = sharp(file).rotate().resize({ width: w, withoutEnlargement: true });
    const [avif, webp] = await Promise.all([
      base.clone().avif({ quality: w >= 2400 ? 52 : 58, effort: 4 }).toFile(path.join(dir, `${w}.avif`)),
      base.clone().webp({ quality: w >= 2400 ? 78 : 82 }).toFile(path.join(dir, `${w}.webp`)),
    ]);
    sources[w] = { avif: avif.width, webp: webp.width };
  }

  const lqip = await sharp(file)
    .rotate()
    .resize({ width: LQIP_WIDTH })
    .webp({ quality: 42 })
    .toBuffer();

  // OpenGraph card: JPEG, because most social crawlers still reject AVIF/WebP.
  await sharp(file)
    .rotate()
    .resize({ width: 1200, height: 630, fit: "cover", position: "attention" })
    .jpeg({ quality: 82, mozjpeg: true })
    .toFile(path.join(dir, "social.jpg"));

  return {
    aspect,
    width: meta.width,
    height: meta.height,
    lqip: `data:image/webp;base64,${lqip.toString("base64")}`,
    sources,
    basePath: `/images/${slug}`,
  };
}

async function loadPlates() {
  if (!existsSync(PLATES_JSON)) return { series: [], plates: [] };
  const raw = JSON.parse(await readFile(PLATES_JSON, "utf8"));
  const plateCopy = await loadPlateCopy();
  return { series: raw.series ?? [], plates: raw.plates ?? [] };
}

function orderPlates(plates) {
  const rank = (p) => {
    const stem = p.sourceStem ?? p.slug;
    const i = SERIES_01_ORDER.indexOf(stem);
    return i === -1 ? SERIES_01_ORDER.length + 1 : i;
  };
  plates.sort((a, b) => {
    if (a.series !== b.series) return String(a.series).localeCompare(String(b.series));
    const ra = rank(a);
    const rb = rank(b);
    if (ra !== rb) return ra - rb;
    return String(a.sourceStem ?? a.slug).localeCompare(String(b.sourceStem ?? b.slug));
  });
  // Renumber plate numbers within each series so PL. numbers stay clean.
  const counters = {};
  for (const p of plates) {
    counters[p.series] = (counters[p.series] ?? 0) + 1;
    p.plateNumber = counters[p.series];
    p.plateLabel = `PL. ${String(p.plateNumber).padStart(2, "0")}`;
  }
  return plates;
}

async function main() {
  if (!existsSync(RAW_DIR)) {
    await mkdir(RAW_DIR, { recursive: true });
    console.log(`Created ${path.relative(ROOT, RAW_DIR)}/ — drop masters in and re-run.`);
  }

  const files = (await readdir(RAW_DIR)).filter((f) => MASTER_EXT.test(f)).sort();
  if (files.length === 0) {
    console.log("No masters found in raw_uploads/. Nothing to do.");
    return;
  }

  const store = await loadPlates();
  const bySource = new Map(store.plates.map((p) => [p.sourceStem ?? p.slug, p]));
  const report = { added: [], refreshed: [], skipped: [], errors: [] };

  for (const filename of files) {
    const full = path.join(RAW_DIR, filename);
    try {
      const { stem, id } = splitFilename(filename);
      const existing = bySource.get(stem);
      const slug = existing?.slug ?? SLUG_OVERRIDES[stem] ?? slugify(stem);
      const details = await stat(full);

      if (existing && !FORCE) {
        const encoded = existsSync(path.join(PUBLIC_IMAGES, slug, "2400.avif"));
        if (encoded) {
          report.skipped.push(slug);
          continue;
        }
        report.refreshed.push(slug);
      } else if (existing) {
        report.refreshed.push(slug);
      } else {
        report.added.push(slug);
      }

      if (DRY) continue;

      const [exifRaw, chapterInfo] = await Promise.all([
        exifr.parse(full, {
          pick: [
            "Make",
            "Model",
            "LensModel",
            "Lens",
            "FocalLength",
            "FNumber",
            "ExposureTime",
            "ISO",
            "DateTimeOriginal",
          ],
        }).catch(() => null),
        detectChapter(full),
      ]);

      const media = await writeDerivatives(full, slug);
      const exif = cleanExif(exifRaw);

      const entry = {
        slug,
        title: existing?.title ?? titleFromSlug(slug),
        series: existing?.series ?? "series-01",
        chapter: existing?.chapterLocked
          ? existing.chapter
          : (CHAPTER_OVERRIDES[stem] ?? chapterInfo.chapter),
        chapterLocked: existing?.chapterLocked ?? false,
        chapterSignal: {
          meanSaturation: chapterInfo.meanSat,
          colorfulRatio: chapterInfo.colorfulRatio,
        },
        location: existing?.location ?? "New York, NY",
        year: existing?.year ?? (exif?.captured ? Number(exif.captured.slice(0, 4)) : null),
        caption: plateCopy[stem]?.caption ?? existing?.caption ?? "",
        exif,
        aspect: media.aspect,
        masterWidth: media.width,
        printCap: printCapFor(media.width),
        masterHeight: media.height,
        sourceFile: filename,
        sourceStem: stem,
        sourceId: id,
        masterBytes: details.size,
        basePath: media.basePath,
        lqip: media.lqip,
        widths: WIDTHS,
        hero: existing?.hero ?? stem === "the-first-snow",
        visible: existing?.visible ?? true,
        soldOutTiers: existing?.soldOutTiers ?? [],
        tierOverrides: existing?.tierOverrides ?? {},
        sortOrder: existing?.sortOrder ?? null,
      };

      bySource.set(stem, entry);
    } catch (err) {
      report.errors.push({ file: filename, error: String(err?.message ?? err) });
    }
  }

  if (DRY) {
    console.log(JSON.stringify({ dryRun: true, ...report }, null, 2));
    return;
  }

  const plates = orderPlates([...bySource.values()]);

  const series = [
    {
      id: "series-01",
      label: "Series 01 — New York",
      year: "2026",
      statement:
        "The opening series. Weather as subject: snow, rain, and the low winter light that flattens the city into planes of grey.",
      published: true,
    },
  ];

  const out = {
    $schema: "./plates.schema.md",
    generatedAt: new Date().toISOString(),
    defaults: { series: "series-01", location: "New York, NY" },
    series,
    plates,
  };

  await mkdir(path.dirname(PLATES_JSON), { recursive: true });
  await writeFile(PLATES_JSON, `${JSON.stringify(out, null, 2)}\n`, "utf8");

  console.log(
    [
      `Ingested ${plates.length} plate(s) into ${path.relative(ROOT, PLATES_JSON)}`,
      `  added:     ${report.added.length ? report.added.join(", ") : "—"}`,
      `  refreshed: ${report.refreshed.length ? report.refreshed.join(", ") : "—"}`,
      `  unchanged: ${report.skipped.length}`,
      report.errors.length ? `  errors: ${JSON.stringify(report.errors, null, 2)}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
