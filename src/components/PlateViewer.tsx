"use client";

import { useCallback, useEffect, useState } from "react";
import { siteConfig } from "site.config";
import type { Plate } from "@/lib/plates";
import { srcSet } from "@/lib/plates";
import { trimFor } from "@/lib/format";
import { AcquireDrawer } from "@/components/AcquireDrawer";

type Mode = "plate" | "room";

/** Wall width the room preview is drawn against, in inches. */
const WALL_INCHES = 96;
/** Centre height the print hangs at, in inches. */
const HANG_INCHES = 57;
const WALL_HEIGHT_INCHES = 108;

export function PlateViewer({ plate }: { plate: Plate }) {
  const [mode, setMode] = useState<Mode>("plate");
  const [inspecting, setInspecting] = useState(false);
  const [acquire, setAcquire] = useState(false);

  const closeInspect = useCallback(() => setInspecting(false), []);

  const printCap = plate.printCap?.maxLongEdge200 ?? Number.POSITIVE_INFINITY;
  const availableTiers = siteConfig.tiers.filter((t) => t.longEdge <= printCap);

  useEffect(() => {
    if (!inspecting) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeInspect();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [inspecting, closeInspect]);

  const large = siteConfig.tiers[siteConfig.tiers.length - 1];
  const trim = trimFor(plate.aspect, large.longEdge);

  return (
    <>
      {/* Mode switch */}
      <div className="no-print mb-5 flex items-center justify-between gap-6 border-b border-hair pb-4">
        <div className="flex items-center gap-6" role="group" aria-label="View mode">
          {(["plate", "room"] as Mode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              aria-pressed={mode === m}
              className={[
                "meta relative pb-1 transition-colors duration-500",
                mode === m ? "text-paper" : "text-ash hover:text-paper",
              ].join(" ")}
            >
              {m === "plate" ? "Plate" : "In Scale"}
              <span
                aria-hidden
                className={[
                  "absolute inset-x-0 bottom-0 h-px origin-left bg-paper transition-transform duration-700 ease-gallery",
                  mode === m ? "scale-x-100" : "scale-x-0",
                ].join(" ")}
              />
            </button>
          ))}
        </div>

        {mode === "plate" && (
          <button type="button" onClick={() => setInspecting(true)} className="meta hover:text-paper">
            Inspect
          </button>
        )}
      </div>

      {mode === "plate" ? (
        <button
          type="button"
          onClick={() => setInspecting(true)}
          className="group block w-full cursor-zoom-in text-left"
          aria-label={`Inspect ${plate.title} at full resolution`}
        >
          <div
            className="plate-frame"
            style={{ aspectRatio: plate.aspect }}
          >
            <picture>
              <source type="image/avif" srcSet={srcSet(plate, "avif")} sizes="(min-width: 1024px) 66vw, 100vw" />
              <source type="image/webp" srcSet={srcSet(plate, "webp")} sizes="(min-width: 1024px) 66vw, 100vw" />
              <img
                src={`${plate.basePath}/1600.webp`}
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
                }}
              />
            </picture>
          </div>
          <p className="meta mt-3 opacity-0 transition-opacity duration-700 ease-gallery group-hover:opacity-100">
            Inspect at full resolution
          </p>
        </button>
      ) : (
        <div>
          <div
            className="relative w-full overflow-hidden"
            style={{
              aspectRatio: `${WALL_INCHES} / ${WALL_HEIGHT_INCHES}`,
              maxHeight: "78vh",
              background:
                "radial-gradient(120% 90% at 50% 0%, #1a1a1d 0%, #101013 46%, #0b0b0d 100%)",
            }}
          >
            {/* Skirting hairline */}
            <span aria-hidden className="absolute inset-x-0 bottom-0 h-px bg-[rgba(234,230,223,0.08)]" />
            {/* Print, placed at true relative scale and centring height */}
            <div
              className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2"
              style={{
                width: `${(trim.width / WALL_INCHES) * 100}%`,
                top: `${((WALL_HEIGHT_INCHES - HANG_INCHES) / WALL_HEIGHT_INCHES) * 100}%`,
                padding: `${(large.longEdge === 30 ? 2 : 1.5) / WALL_INCHES * 100}%`,
                background: "#f4f1ea",
                boxShadow: "0 24px 60px rgba(0,0,0,0.55), 0 2px 0 rgba(255,255,255,0.04)",
              }}
            >
              <div className="relative w-full" style={{ aspectRatio: plate.aspect }}>
                <img
                  src={`${plate.basePath}/800.webp`}
                  alt={`${plate.title} shown in scale`}
                  draggable={false}
                  onContextMenu={(e) => e.preventDefault()}
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover"
                />
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-t border-hair pt-3">
            <p className="meta">
              {large.label} · trimmed {trim.label}
            </p>
            <p className="meta">
              Wall shown at {WALL_INCHES} in wide · hung at {HANG_INCHES} in centre
            </p>
          </div>
        </div>
      )}

      {/* Acquire */}
      <div className="no-print mt-10 flex flex-wrap items-center gap-x-8 gap-y-4 border-t border-hair pt-6">
        <button
          type="button"
          onClick={() => setAcquire(true)}
          className="meta-bright border border-hair-strong px-6 py-3 transition-colors duration-500 hover:border-paper hover:bg-paper/5"
        >
          Acquire print — from {siteConfig.commerce.currencySymbol}
          {availableTiers[0]?.price ?? siteConfig.tiers[0].price}
        </button>
        <p className="meta">
          {availableTiers.map((t) => `${t.label} · edition of ${t.editionSize}`).join("  /  ")}
        </p>
      </div>

      <AcquireDrawer plate={plate} open={acquire} onClose={() => setAcquire(false)} />

      {/* Inspect overlay */}
      {inspecting && (
        <div
          className="fixed inset-0 z-[80] overflow-auto bg-obsidian"
          role="dialog"
          aria-modal="true"
          aria-label={`${plate.title} — full resolution`}
        >
          <div className="sticky top-0 z-10 flex items-center justify-between gap-6 border-b border-hair bg-obsidian/95 px-6 py-4">
            <div className="flex items-baseline gap-4">
              <span className="meta">{plate.plateLabel}</span>
              <span className="meta-bright">{plate.title}</span>
            </div>
            <div className="flex items-center gap-6">
              <span className="meta hidden sm:inline">Scroll to examine · Esc to close</span>
              <button type="button" onClick={closeInspect} className="meta hover:text-paper" autoFocus>
                Close
              </button>
            </div>
          </div>
          <div className="mx-auto w-full max-w-[2400px] p-0">
            <img
              src={`${plate.basePath}/2400.webp`}
              alt={`${plate.title} — full resolution detail`}
              width={plate.masterWidth}
              height={plate.masterHeight}
              draggable={false}
              onContextMenu={(e) => e.preventDefault()}
              className="h-auto w-full select-none"
            />
          </div>
        </div>
      )}
    </>
  );
}
