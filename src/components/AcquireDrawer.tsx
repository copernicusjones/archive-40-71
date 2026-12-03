"use client";

import { useEffect, useRef } from "react";
import { siteConfig } from "site.config";
import type { Plate } from "@/lib/plates";
import { mailtoFor, tierEdition, tierPrice, trimFor } from "@/lib/format";

/**
 * Acquisition drawer. One tier per row, precise trim size computed from the
 * plate's own aspect ratio, and a checkout path that degrades to a written
 * enquiry when no payment link is configured yet.
 */
export function AcquireDrawer({
  plate,
  open,
  onClose,
}: {
  plate: Plate;
  open: boolean;
  onClose: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  // Mounted only while open: a closed drawer should not leave 460px of
  // off-canvas panel in the document (it confuses screenshots and assistive tech).
  if (!open) return null;

  // Never offer a size the master cannot carry without upscaling.
  const cap = plate.printCap?.maxLongEdge200 ?? Number.POSITIVE_INFINITY;
  const offered = siteConfig.tiers.filter((t) => t.longEdge <= cap);
  const tiers = offered.length > 0 ? offered : siteConfig.tiers.slice(0, 1);
  const withheld = siteConfig.tiers.length - tiers.length;

  return (
    <div
      className={[
        "no-print fixed inset-0 z-[70]",
        open ? "pointer-events-auto" : "pointer-events-none",
      ].join(" ")}
      aria-hidden={!open}
      role="dialog"
      aria-modal={open}
      aria-label={`Acquire — ${plate.title}`}
    >
      <button
        type="button"
        tabIndex={open ? 0 : -1}
        onClick={onClose}
        aria-label="Close acquisition panel"
        className={[
          "absolute inset-0 h-full w-full cursor-default bg-black/70 transition-opacity duration-[620ms] ease-gallery",
          open ? "opacity-100" : "opacity-0",
        ].join(" ")}
      />

      <div
        ref={panelRef}
        className={[
          "drawer-panel absolute right-0 top-0 flex h-full w-full max-w-[460px] flex-col overflow-y-auto border-l border-hair bg-obsidian",
          open ? "drawer-open" : "drawer-enter",
        ].join(" ")}
      >
        <div className="flex items-start justify-between gap-6 border-b border-hair px-6 py-5">
          <div>
            <p className="meta">{plate.plateLabel}</p>
            <p className="display mt-2 text-[1.5rem] leading-tight text-paper">{plate.title}</p>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} className="meta shrink-0 pt-1">
            Close
          </button>
        </div>

        <div className="flex-1 px-6 py-7">
          <p className="meta">Editions</p>

          <ul className="mt-5 border-t border-hair">
            {tiers.map((tier) => {
              const price = tierPrice(plate, tier.id, tier.price);
              const edition = tierEdition(plate, tier.id, tier.editionSize);
              const trim = trimFor(plate.aspect, tier.longEdge);
              const soldOut = plate.soldOutTiers?.includes(tier.id);
              const url =
                plate.tierOverrides?.[tier.id]?.checkoutUrl ||
                tier.checkoutUrl ||
                siteConfig.commerce.fallbackCheckoutUrl;
              const canCheckout = siteConfig.commerce.checkoutEnabled && Boolean(url);

              return (
                <li key={tier.id} className="border-b border-hair py-5">
                  <div className="flex items-baseline justify-between gap-4">
                    <p className="text-[14px] text-paper">{tier.label}</p>
                    <p className="meta-bright">
                      {soldOut ? "Sold out" : `${siteConfig.commerce.currencySymbol}${price}`}
                    </p>
                  </div>
                  <p className="meta mt-2">
                    Edition of {edition} · trimmed {trim.label}
                  </p>
                  <p className="mt-2 text-[12px] leading-relaxed text-ash">
                    {tier.border} archival border · {siteConfig.craft.certificate.toLowerCase()}
                  </p>

                  {soldOut ? (
                    <p className="meta mt-4 text-ash">Edition closed</p>
                  ) : canCheckout ? (
                    <a
                      href={url}
                      className="meta-bright mt-4 inline-block border-b border-hair-strong pb-1 transition-colors duration-500 hover:border-paper"
                    >
                      Acquire — {siteConfig.commerce.currencySymbol}
                      {price}
                    </a>
                  ) : (
                    <a
                      href={mailtoFor(
                        `Enquiry — ${plate.plateLabel} · ${plate.title} (${tier.label})`,
                        `I would like to enquire about ${plate.plateLabel}, ${plate.title}, ${tier.label} (edition of ${edition}).\n\n`,
                      )}
                      className="meta-bright mt-4 inline-block border-b border-hair-strong pb-1 transition-colors duration-500 hover:border-paper"
                    >
                      Enquire — {siteConfig.commerce.currencySymbol}
                      {price}
                    </a>
                  )}
                </li>
              );
            })}
          </ul>

          {withheld > 0 && (
            <p className="meta mt-6 leading-relaxed">
              {plate.printCap
                ? `Larger formats are not offered for this plate: the original capture resolves to ${cap} in on the long edge at 200 ppi, and nothing is upscaled.`
                : "Larger formats are available on enquiry."}
            </p>
          )}

          <dl className="mt-8 space-y-3">
            <div className="flex justify-between gap-6">
              <dt className="meta">Paper</dt>
              <dd className="text-right text-[12px] text-paper">{siteConfig.craft.paper}</dd>
            </div>
            <div className="flex justify-between gap-6">
              <dt className="meta">Ink</dt>
              <dd className="text-right text-[12px] text-paper">{siteConfig.craft.ink}</dd>
            </div>
            <div className="flex justify-between gap-6">
              <dt className="meta">Framing</dt>
              <dd className="max-w-[16rem] text-right text-[12px] text-paper">
                {siteConfig.craft.framing}
              </dd>
            </div>
            <div className="flex justify-between gap-6">
              <dt className="meta">Dispatch</dt>
              <dd className="max-w-[16rem] text-right text-[12px] text-paper">
                {siteConfig.craft.leadTime}
              </dd>
            </div>
            <div className="flex justify-between gap-6">
              <dt className="meta">Shipping</dt>
              <dd className="max-w-[16rem] text-right text-[12px] text-paper">
                {siteConfig.commerce.checkoutEnabled
                  ? siteConfig.craft.shipping
                  : "Insured tracked shipping. Include your postal code and country in your enquiry for a quote before ordering."}
              </dd>
            </div>
          </dl>
        </div>

        <p className="border-t border-hair px-6 py-5 text-[11px] leading-relaxed text-ash">
          Every print is editioned to order and hand-checked before it leaves the studio.
          Editions are never reprinted once closed.
        </p>
      </div>
    </div>
  );
}
