"use client";

import type { Plate } from "@/lib/plates";
import { srcSet } from "@/lib/plates";

/** Full-bleed hero frame. Absolutely fills its positioned parent. */
export function HeroImage({ plate }: { plate: Plate }) {
  return (
    <picture>
      <source type="image/avif" srcSet={srcSet(plate, "avif")} sizes="100vw" />
      <source type="image/webp" srcSet={srcSet(plate, "webp")} sizes="100vw" />
      <img
        src={`${plate.basePath}/2400.webp`}
        alt={`${plate.title} — ${plate.location}${plate.year ? `, ${plate.year}` : ""}`}
        width={plate.masterWidth}
        height={plate.masterHeight}
        fetchPriority="high"
        decoding="sync"
        draggable={false}
        onContextMenu={(e) => e.preventDefault()}
        className="absolute inset-0 h-full w-full object-cover"
        style={{
          backgroundColor: "#111114",
          backgroundImage: `url("${plate.lqip}")`,
          backgroundSize: "cover",
          objectPosition: "center 45%",
        }}
      />
    </picture>
  );
}
