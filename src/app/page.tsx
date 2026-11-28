import Link from "next/link";
import { siteConfig } from "site.config";
import { chapterCounts, getAllPlates, getHeroPlate, getSeries, plateCount } from "@/lib/plates";
import { PlateIndex } from "@/components/PlateIndex";
import { HeroImage } from "@/components/HeroImage";
import { Reveal } from "@/components/Reveal";

export default function HomePage() {
  const plates = getAllPlates();
  const hero = getHeroPlate();
  const series = getSeries()[0];
  const counts = chapterCounts(plates);

  return (
    <>
      {/* ——— PLATE 01: full-viewport bleed. Index mark and scroll cue only. */}
      {hero && (
        <section
          aria-label={`Featured plate — ${hero.title}`}
          className="relative h-[100svh] min-h-[560px] w-full overflow-hidden bg-charcoal"
        >
          <HeroImage plate={hero} />

          {/* Legibility scrim. Flat, no glow. */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[42%]"
            style={{ background: "linear-gradient(to top, rgba(8,8,10,0.78), rgba(8,8,10,0))" }}
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-[22%]"
            style={{ background: "linear-gradient(to bottom, rgba(8,8,10,0.55), rgba(8,8,10,0))" }}
          />

          <div className="absolute inset-0 flex flex-col justify-between">
            <div className="shell flex justify-end pt-[92px] md:pt-[104px]">
              <span className="meta-bright">
                {String(hero.plateNumber).padStart(2, "0")} / {String(plateCount).padStart(2, "0")}
              </span>
            </div>

            <div className="shell flex items-end justify-between gap-8 pb-10 md:pb-14">
              <Link href={`/plate/${hero.slug}/`} className="group max-w-xl">
                <span className="meta-bright block">{siteConfig.seriesLabel}</span>
                <span className="mt-3 block display text-[2.1rem] leading-[1.02] text-paper md:text-[3.4rem]">
                  {hero.title}
                </span>
                <span className="meta mt-4 flex items-center gap-3">
                  {hero.plateLabel}
                  <span aria-hidden className="inline-block h-px w-8 bg-[rgba(234,230,223,0.35)]" />
                  <span className="text-paper/80 opacity-0 transition-opacity duration-700 ease-gallery group-hover:opacity-100">
                    View plate
                  </span>
                </span>
              </Link>

              <div className="hidden shrink-0 items-center gap-3 pb-2 md:flex">
                <span className="meta writing-vertical text-paper/60">Scroll</span>
                <span aria-hidden className="scroll-cue" />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ——— Monograph statement */}
      <section className="shell py-24 md:py-36" aria-labelledby="statement">
        <div className="grid gap-10 md:grid-cols-12 md:gap-16">
          <div className="md:col-span-3">
            <h2 id="statement" className="meta">
              Monograph
            </h2>
          </div>
          <div className="md:col-span-8 md:col-start-5">
            <Reveal>
              <p className="display text-balance text-[1.6rem] leading-[1.28] text-paper sm:text-[2rem] md:text-[2.5rem]">
                {siteConfig.statement[0]}
              </p>
              <p className="mt-7 max-w-xl text-[14px] leading-[1.85] text-ash">
                {siteConfig.statement[1]}
              </p>
            </Reveal>

            <Reveal delay={120} className="mt-12 grid gap-8 border-t border-hair pt-6 sm:grid-cols-3">
              <div>
                <p className="meta">Series</p>
                <p className="mt-2 text-[13px] text-paper">{series?.label ?? "Series 01"}</p>
              </div>
              <div>
                <p className="meta">Plates</p>
                <p className="mt-2 text-[13px] text-paper">
                  {String(plateCount).padStart(2, "0")} catalogued · {String(counts.Monochrome ?? 0).padStart(2, "0")} monochrome ·{" "}
                  {String(counts.Color ?? 0).padStart(2, "0")} colour
                </p>
              </div>
              <div>
                <p className="meta">Origin</p>
                <p className="mt-2 text-[13px] text-paper">{siteConfig.contact.city}</p>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ——— Plate index */}
      <div className="border-t border-hair pt-16 md:pt-24">
        <PlateIndex plates={plates} counts={counts} />
      </div>

      {/* ——— Editions teaser */}
      <section className="border-t border-hair" aria-labelledby="editions-teaser">
        <div className="shell grid gap-12 py-24 md:grid-cols-12 md:py-32">
          <div className="md:col-span-6">
            <p className="meta">Editions</p>
            <h2 id="editions-teaser" className="mt-6 display text-[2rem] leading-[1.1] text-paper md:text-[2.8rem]">
              Printed by hand, capped for good.
            </h2>
            <p className="mt-6 max-w-md text-[14px] leading-[1.85] text-ash">
              {siteConfig.craft.paper}, archival pigment inks, and a strictly limited edition
              size. When an edition sells out it is closed, not reprinted.
            </p>
            <Link href="/editions/" className="ink-link meta mt-10 inline-block">
              Standards &amp; sizing
            </Link>
          </div>

          <div className="md:col-span-5 md:col-start-8">
            <dl className="border-t border-hair">
              {siteConfig.tiers.map((tier) => (
                <div key={tier.id} className="flex items-baseline justify-between gap-6 border-b border-hair py-5">
                  <dt className="text-[13px] text-paper">{tier.label}</dt>
                  <dd className="meta">
                    Edition of {tier.editionSize} · ${tier.price}
                  </dd>
                </div>
              ))}
              <div className="flex items-baseline justify-between gap-6 border-b border-hair py-5">
                <dt className="text-[13px] text-paper">Trade</dt>
                <dd className="meta">
                  {siteConfig.commerce.tradeDiscountPercent}% on {siteConfig.commerce.tradeMinimumPrints}+
                </dd>
              </div>
            </dl>
            <Link href="/trade/" className="ink-link meta mt-8 inline-block">
              Trade &amp; hospitality
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
