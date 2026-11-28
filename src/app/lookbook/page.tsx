import type { Metadata } from "next";
import Link from "next/link";
import { siteConfig } from "site.config";
import { getAllPlates, plateHref, srcSet } from "@/lib/plates";

export const metadata: Metadata = {
  title: "Lookbook",
  description: `Contact sheet of ${siteConfig.seriesLabel} at ${siteConfig.name}.`,
  alternates: { canonical: "/lookbook/" },
};

export default function LookbookPage() {
  const plates = getAllPlates();

  return (
    <div className="pt-[68px] md:pt-[76px]">
      <header className="shell border-b border-hair py-12 md:py-16">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="meta">Contact Sheet</p>
            <h1 className="display mt-4 text-[2.2rem] leading-[1.05] text-paper md:text-[3.2rem]">
              {siteConfig.seriesLabel}
            </h1>
          </div>
          <p className="meta">
            {String(plates.length).padStart(2, "0")} plates · {siteConfig.contact.city}
          </p>
        </div>
      </header>

      <div className="shell py-12 md:py-16">
        <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {plates.map((plate) => (
            <li key={plate.slug}>
              <Link href={plateHref(plate.slug)} className="group block">
                <div className="plate-frame plate-zoom" style={{ aspectRatio: "4 / 3" }}>
                  <picture>
                    <source type="image/avif" srcSet={srcSet(plate, "avif")} sizes="(min-width: 1024px) 18vw, 45vw" />
                    <source type="image/webp" srcSet={srcSet(plate, "webp")} sizes="(min-width: 1024px) 18vw, 45vw" />
                    <img
                      src={`${plate.basePath}/800.webp`}
                      alt={plate.title}
                      loading="lazy"
                      decoding="async"
                      draggable={false}
                      className="absolute inset-0 h-full w-full object-cover"
                      style={{
                        backgroundColor: "#111114",
                        backgroundImage: `url("${plate.lqip}")`,
                        backgroundSize: "cover",
                      }}
                    />
                  </picture>
                </div>
                <p className="meta mt-2 flex items-baseline justify-between gap-3">
                  <span>{plate.plateLabel}</span>
                  <span className="truncate text-right text-paper/70 group-hover:text-paper">
                    {plate.title}
                  </span>
                </p>
              </Link>
            </li>
          ))}
        </ul>

        <p className="meta mt-12">
          <Link href="/#index" className="hover:text-paper">
            ← Back to the index
          </Link>
        </p>
      </div>
    </div>
  );
}
