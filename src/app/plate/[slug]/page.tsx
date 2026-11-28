import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { siteConfig } from "site.config";
import { getAllPlates, getAdjacent, getPlate, plateHref } from "@/lib/plates";
import { longDate, trimFor } from "@/lib/format";
import { PlateViewer } from "@/components/PlateViewer";

type Params = { slug: string };

export function generateStaticParams(): Params[] {
  return getAllPlates().map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const plate = getPlate(slug);
  if (!plate) return {};
  const title = `${plate.plateLabel} — ${plate.title}`;
  const description = `${plate.title}. ${plate.chapter}, ${plate.location}${
    plate.year ? `, ${plate.year}` : ""
  }. Archival pigment print in a capped edition.`;
  return {
    title,
    description,
    alternates: { canonical: plateHref(plate.slug) },
    openGraph: {
      title,
      description,
      type: "article",
      url: plateHref(plate.slug),
      images: [{ url: `${plate.basePath}/social.jpg`, width: 1200, height: 630, alt: plate.title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [`${plate.basePath}/social.jpg`],
    },
  };
}

export default async function PlatePage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const plate = getPlate(slug);
  if (!plate) notFound();

  const { prev, next } = getAdjacent(slug);
  const exif = plate.exif;
  const printCap = plate.printCap?.maxLongEdge200 ?? Number.POSITIVE_INFINITY;
  const offered = siteConfig.tiers.filter((t) => t.longEdge <= printCap);
  const large = offered[offered.length - 1] ?? siteConfig.tiers[0];
  const trim = trimFor(plate.aspect, large.longEdge);

  const provenance: Array<[string, string]> = [
    ["Chapter", plate.chapter],
    ["Location", plate.location],
    ["Year", plate.year ? String(plate.year) : "Undated"],
    ["Plate", `${plate.plateLabel} / ${getAllPlates().length}`],
  ];

  // The full capture record stays available, but folded away: buyers of a print
  // do not need f-stops, and the archive does not sell equipment.
  const technical: Array<[string, string]> = [
    ["Captured", longDate(exif?.captured ?? null) ?? "Undated"],
    ["Body", exif?.camera ?? "—"],
    ["Lens", exif?.lens ?? "—"],
    ["Focal length", exif?.focalLength ?? "—"],
    ["Aperture", exif?.aperture ?? "—"],
    ["Shutter", exif?.shutter ?? "—"],
    ["ISO", exif?.iso ?? "—"],
  ];

  return (
    <article className="pt-[68px] md:pt-[76px]">
      {/* Breadcrumb */}
      <div className="shell flex flex-wrap items-center justify-between gap-4 border-b border-hair py-4">
        <nav aria-label="Breadcrumb" className="meta flex items-center gap-3">
          <Link href="/" className="hover:text-paper">
            Index
          </Link>
          <span aria-hidden>/</span>
          <span className="text-paper">{plate.plateLabel}</span>
        </nav>
        <span className="meta">{siteConfig.seriesLabel}</span>
      </div>

      <div className="shell grid gap-12 py-12 md:grid-cols-12 md:gap-14 md:py-16">
        {/* Plate */}
        <div className="md:col-span-8">
          <PlateViewer plate={plate} />
        </div>

        {/* Marginalia */}
        <aside className="md:col-span-4">
          <div className="md:sticky md:top-[100px]">
            <p className="meta">{plate.chapter}</p>
            <h1 className="display mt-4 text-[2rem] leading-[1.05] text-paper md:text-[2.6rem]">
              {plate.title}
            </h1>

            {plate.caption && (
              <p className="mt-6 max-w-sm text-[14px] leading-[1.85] text-ash">{plate.caption}</p>
            )}

            <dl className="mt-10 border-t border-hair">
              {provenance.map(([label, value]) => (
                <div
                  key={label}
                  className="flex items-baseline justify-between gap-6 border-b border-hair py-2.5"
                >
                  <dt className="meta">{label}</dt>
                  <dd className="text-right text-[12px] text-paper">{value}</dd>
                </div>
              ))}
            </dl>

            <details className="mt-8 border-t border-hair pt-6">
              <summary className="meta cursor-pointer list-none hover:text-paper">
                Technical record
              </summary>
              <dl className="mt-4">
                {technical
                  .filter(([, value]) => value && value !== "—")
                  .map(([label, value]) => (
                    <div
                      key={label}
                      className="flex items-baseline justify-between gap-6 border-b border-hair py-2"
                    >
                      <dt className="meta">{label}</dt>
                      <dd className="text-right text-[11px] text-ash">{value}</dd>
                    </div>
                  ))}
              </dl>
            </details>

            <p className="meta mt-8">Largest edition</p>
            <p className="mt-2 text-[13px] leading-relaxed text-paper">
              {large.label} · trimmed {trim.label} · edition of {large.editionSize}
              {offered.length < siteConfig.tiers.length && (
                <>
                  <br />
                  <span className="text-ash">
                    Larger formats are not offered: this capture resolves to{" "}
                    {printCap} in on the long edge at 200 ppi.
                  </span>
                </>
              )}
            </p>
          </div>
        </aside>
      </div>

      {/* Sequence */}
      <nav className="shell flex items-stretch justify-between gap-6 border-t border-hair py-8" aria-label="Plate sequence">
        {prev ? (
          <Link href={plateHref(prev.slug)} className="group max-w-[45%]">
            <span className="meta block">Previous</span>
            <span className="display mt-2 block text-[1.2rem] text-paper md:text-[1.5rem]">
              {prev.title}
            </span>
          </Link>
        ) : (
          <span className="meta opacity-40">First plate</span>
        )}

        {next ? (
          <Link href={plateHref(next.slug)} className="group max-w-[45%] text-right">
            <span className="meta block">Next</span>
            <span className="display mt-2 block text-[1.2rem] text-paper md:text-[1.5rem]">
              {next.title}
            </span>
          </Link>
        ) : (
          <span className="meta opacity-40">Last plate</span>
        )}
      </nav>
    </article>
  );
}
