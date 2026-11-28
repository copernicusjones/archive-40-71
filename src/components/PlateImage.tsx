"use client";

import type { Plate } from "@/lib/plates";
import { srcSet } from "@/lib/plates";

/**
 * One plate image. Serves capped AVIF/WebP derivatives from a pre-sized set,
 * paints the LQIP while the file decodes, and reserves the exact aspect ratio
 * so nothing shifts on load.
 */
export function PlateImage({
  plate,
  sizes,
  priority = false,
  className = "",
  position = "center",
  imgClassName = "",
}: {
  plate: Plate;
  sizes: string;
  priority?: boolean;
  className?: string;
  position?: string;
  imgClassName?: string;
}) {
  return (
    <div
      className={["plate-frame", className].filter(Boolean).join(" ")}
      style={{ aspectRatio: plate.aspect }}
    >
      <picture>
        <source type="image/avif" srcSet={srcSet(plate, "avif")} sizes={sizes} />
        <source type="image/webp" srcSet={srcSet(plate, "webp")} sizes={sizes} />
        <img
          src={`${plate.basePath}/1600.webp`}
          alt={`${plate.title} — ${plate.location}${plate.year ? `, ${plate.year}` : ""}`}
          width={plate.masterWidth}
          height={plate.masterHeight}
          loading={priority ? "eager" : "lazy"}
          decoding={priority ? "sync" : "async"}
          fetchPriority={priority ? "high" : "auto"}
          draggable={false}
          onContextMenu={(e) => e.preventDefault()}
          className={[
            "absolute inset-0 h-full w-full object-cover",
            imgClassName,
          ].join(" ")}
          style={{
            backgroundColor: "#111114",
            backgroundImage: `url("${plate.lqip}")`,
            backgroundSize: "cover",
            backgroundPosition: position,
            objectPosition: position,
          }}
        />
      </picture>
    </div>
  );
}
