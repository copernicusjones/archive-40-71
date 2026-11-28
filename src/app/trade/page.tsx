import type { Metadata } from "next";
import { siteConfig } from "site.config";
import { mailtoFor } from "@/lib/format";
import { Reveal } from "@/components/Reveal";

export const metadata: Metadata = {
  title: "Trade",
  description: `Trade and hospitality program for ${siteConfig.name}. Volume editions for interior, hospitality and design practices.`,
  alternates: { canonical: "/trade/" },
};

export default function TradePage() {
  return (
    <div className="pt-[68px] md:pt-[76px]">
      <header className="shell border-b border-hair py-16 md:py-24">
        <p className="meta">Trade &amp; Hospitality</p>
        <h1 className="display mt-6 max-w-3xl text-[2.4rem] leading-[1.04] text-paper md:text-[4rem]">
          For rooms that are lived in.
        </h1>
        <p className="mt-8 max-w-xl text-[14px] leading-[1.85] text-ash">
          Interior designers, architects, hoteliers and restaurants work with the archive on
          multi-plate installs. Editions stay capped — trade orders are drawn from the same
          numbered run, never a separate reprint.
        </p>
      </header>

      <section className="shell py-16 md:py-24" aria-labelledby="terms">
        <div className="grid gap-12 md:grid-cols-12 md:gap-16">
          <div className="md:col-span-3">
            <h2 id="terms" className="meta">
              Terms
            </h2>
          </div>

          <div className="md:col-span-8 md:col-start-5">
            <dl className="border-t border-hair">
              <div className="flex items-baseline justify-between gap-6 border-b border-hair py-5">
                <dt className="text-[13px] text-paper">Trade discount</dt>
                <dd className="meta-bright">
                  {siteConfig.commerce.tradeDiscountPercent}% off list
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-6 border-b border-hair py-5">
                <dt className="text-[13px] text-paper">Minimum order</dt>
                <dd className="meta-bright">
                  {siteConfig.commerce.tradeMinimumPrints} prints
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-6 border-b border-hair py-5">
                <dt className="text-[13px] text-paper">Mix &amp; match</dt>
                <dd className="meta-bright">Any plates in the series</dd>
              </div>
              <div className="flex items-baseline justify-between gap-6 border-b border-hair py-5">
                <dt className="text-[13px] text-paper">Lead time</dt>
                <dd className="meta-bright">10–14 business days</dd>
              </div>
              <div className="flex items-baseline justify-between gap-6 border-b border-hair py-5">
                <dt className="text-[13px] text-paper">Sizing</dt>
                <dd className="meta-bright">
                  {siteConfig.tiers.map((t) => t.label).join(" · ")}
                </dd>
              </div>
            </dl>

            <Reveal className="mt-12 border-t border-hair pt-8">
              <p className="meta">How it works</p>
              <ol className="mt-5 space-y-4">
                {[
                  "Send the plates you are considering and the room dimensions.",
                  "You receive a written proposal with scaled layouts and trade pricing.",
                  "Editions are reserved and printed together, then dispatched insured.",
                ].map((step, i) => (
                  <li key={step} className="flex gap-5">
                    <span className="meta shrink-0 pt-1">{String(i + 1).padStart(2, "0")}</span>
                    <span className="text-[14px] leading-[1.8] text-paper">{step}</span>
                  </li>
                ))}
              </ol>

              <a
                href={mailtoFor(
                  "Trade enquiry",
                  "Practice:\nProject:\nPlates under consideration:\nRoom dimensions:\nTimeline:\n\n",
                  siteConfig.contact.tradeEmail,
                )}
                className="meta-bright mt-10 inline-block border-b border-hair-strong pb-1 transition-colors duration-500 hover:border-paper"
              >
                Write to the trade desk
              </a>
              <p className="meta mt-4">{siteConfig.contact.tradeEmail}</p>
            </Reveal>
          </div>
        </div>
      </section>
    </div>
  );
}
