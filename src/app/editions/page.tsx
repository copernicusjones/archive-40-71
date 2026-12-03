import type { Metadata } from "next";
import Link from "next/link";
import { siteConfig } from "site.config";
import { getAllPlates } from "@/lib/plates";
import { trimFor } from "@/lib/format";
import { Reveal } from "@/components/Reveal";

export const metadata: Metadata = {
  title: "Editions",
  description: `Print standards, sizing and edition structure for ${siteConfig.name}. ${siteConfig.craft.paper}, archival pigment inks, capped editions.`,
  alternates: { canonical: "/editions/" },
};

export default function EditionsPage() {
  const plates = getAllPlates();
  // Trio of representative aspects so the sizing table is honest, not generic.
  const samples = plates.filter((p) => p.aspect >= 1).slice(0, 2);

  return (
    <div className="pt-[68px] md:pt-[76px]">
      <header className="shell border-b border-hair py-16 md:py-24">
        <p className="meta">Editions</p>
        <h1 className="display mt-6 max-w-3xl text-[2.4rem] leading-[1.04] text-paper md:text-[4rem]">
          Printed once, printed well.
        </h1>
        <p className="mt-8 max-w-xl text-[14px] leading-[1.85] text-ash">
          Every plate is editioned in the studio. Sizes are cut to the photograph&rsquo;s own
          proportions rather than forced into a standard frame, so nothing is cropped to fit.
        </p>
      </header>

      <section className="shell py-16 md:py-24" aria-labelledby="standards">
        <div className="grid gap-12 md:grid-cols-12 md:gap-16">
          <div className="md:col-span-3">
            <h2 id="standards" className="meta">
              Standards
            </h2>
          </div>
          <div className="md:col-span-8 md:col-start-5">
            <dl className="border-t border-hair">
              {[
                ["Paper", siteConfig.craft.paper],
                ["Ink", siteConfig.craft.ink],
                ["Border", siteConfig.tiers.map((tier) => `${tier.border} archival border on the ${tier.label} edition`).join(" · ")],
                ["Certificate", siteConfig.craft.certificate],
                ["Framing", siteConfig.craft.framing],
                ["Dispatch", siteConfig.craft.leadTime],
                ["Shipping", siteConfig.commerce.checkoutEnabled ? siteConfig.craft.shipping : "Insured tracked shipping. Ask the studio for a quote before ordering."],
              ].map(([k, v]) => (
                <div key={k} className="grid gap-2 border-b border-hair py-4 sm:grid-cols-3 sm:gap-6">
                  <dt className="meta">{k}</dt>
                  <dd className="text-[13px] leading-relaxed text-paper sm:col-span-2">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <section className="border-t border-hair" aria-labelledby="sizing">
        <div className="shell py-16 md:py-24">
          <div className="grid gap-12 md:grid-cols-12 md:gap-16">
            <div className="md:col-span-3">
              <h2 id="sizing" className="meta">
                Sizing
              </h2>
            </div>
            <div className="md:col-span-8 md:col-start-5">
              <p className="max-w-xl text-[14px] leading-[1.85] text-ash">
                Tier prices are held across the series. Final trim depends on each plate&rsquo;s
                proportions — the example below uses a landscape plate from this series.
              </p>

              <table className="mt-10 w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-hair">
                    <th className="meta py-3 pr-4 font-normal">Tier</th>
                    <th className="meta py-3 pr-4 font-normal">Edition</th>
                    <th className="meta py-3 pr-4 font-normal">Trim (landscape)</th>
                    <th className="meta py-3 text-right font-normal">Price</th>
                  </tr>
                </thead>
                <tbody>
                  {siteConfig.tiers.map((tier) => (
                    <tr key={tier.id} className="border-b border-hair">
                      <td className="py-4 pr-4 text-[13px] text-paper">{tier.label}</td>
                      <td className="py-4 pr-4 text-[13px] text-paper">of {tier.editionSize}</td>
                      <td className="py-4 pr-4 text-[13px] text-ash">
                        {samples[0]
                          ? trimFor(samples[0].aspect, tier.longEdge).label
                          : `${tier.longEdge} in long edge`}
                      </td>
                      <td className="meta-bright py-4 text-right">
                        {siteConfig.commerce.currencySymbol}
                        {tier.price}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <p className="meta mt-6">
                Trade pricing: {siteConfig.commerce.tradeDiscountPercent}% from{" "}
                {siteConfig.commerce.tradeMinimumPrints} prints
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-hair">
        <div className="shell flex flex-col gap-8 py-16 md:flex-row md:items-end md:justify-between md:py-20">
          <Reveal>
            <p className="display max-w-lg text-[1.6rem] leading-snug text-paper md:text-[2.1rem]">
              Browse the series and select a plate to see its exact trim and edition.
            </p>
          </Reveal>
          <Link href="/#index" className="ink-link meta shrink-0">
            Open the index
          </Link>
        </div>
      </section>
    </div>
  );
}
