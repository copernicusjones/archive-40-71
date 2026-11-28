import Link from "next/link";
import type { Plate } from "@/lib/plates";
import { plateHref } from "@/lib/plates";
import { PlateImage } from "@/components/PlateImage";

export function PlateCard({
  plate,
  sizes,
  priority = false,
  captionAlign = "between",
}: {
  plate: Plate;
  sizes: string;
  priority?: boolean;
  captionAlign?: "between" | "stack";
}) {
  return (
    <Link href={plateHref(plate.slug)} className="group block" aria-label={`${plate.plateLabel} — ${plate.title}`}>
      <div className="plate-zoom overflow-hidden">
        <PlateImage plate={plate} sizes={sizes} priority={priority} />
      </div>

      <div
        className={[
          "mt-4 border-t border-hair pt-3",
          captionAlign === "between"
            ? "flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1"
            : "space-y-1",
        ].join(" ")}
      >
        <div className="flex items-baseline gap-4">
          <span className="meta shrink-0">{plate.plateLabel}</span>
          <span className="display text-[1.05rem] leading-tight text-paper decoration-hair underline-offset-4 group-hover:underline">
            {plate.title}
          </span>
        </div>
        <span className="meta whitespace-nowrap">
          {plate.chapter}
          {plate.year ? ` · ${plate.year}` : ""}
        </span>
      </div>
    </Link>
  );
}
