"use client";

import { useMemo, useState } from "react";
import type { Chapter, Plate } from "@/lib/plates";
import { PlateCard } from "@/components/PlateCard";
import { Reveal } from "@/components/Reveal";

type Filter = "All" | Chapter;

type Group =
  | { kind: "full"; items: Plate[] }
  | { kind: "pair"; items: Plate[] }
  | { kind: "inset-right"; items: Plate[] }
  | { kind: "left-narrow"; items: Plate[] };

/**
 * Editorial rhythm: a full plate, then a quiet pair, then an offset inset,
 * then a narrow left plate. Repeats down the page. Never a uniform grid.
 */
function buildGroups(plates: Plate[]): Group[] {
  const groups: Group[] = [];
  let i = 0;
  let step = 0;
  while (i < plates.length) {
    const kind = step % 4;
    if (kind === 1 && i + 1 < plates.length) {
      groups.push({ kind: "pair", items: [plates[i], plates[i + 1]] });
      i += 2;
    } else if (kind === 2) {
      groups.push({ kind: "inset-right", items: [plates[i]] });
      i += 1;
    } else if (kind === 3) {
      groups.push({ kind: "left-narrow", items: [plates[i]] });
      i += 1;
    } else {
      groups.push({ kind: "full", items: [plates[i]] });
      i += 1;
    }
    step += 1;
  }
  return groups;
}

const FILTERS: Filter[] = ["All", "Monochrome", "Color"];

export function PlateIndex({ plates, counts }: { plates: Plate[]; counts: Record<string, number> }) {
  const [filter, setFilter] = useState<Filter>("All");

  const filtered = useMemo(
    () => (filter === "All" ? plates : plates.filter((p) => p.chapter === filter)),
    [plates, filter],
  );

  const groups = useMemo(() => buildGroups(filtered), [filtered]);

  return (
    <section id="index" aria-labelledby="index-heading" className="shell">
      <div className="flex flex-col gap-6 border-b border-hair pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-baseline gap-4">
          <h2 id="index-heading" className="display text-[1.6rem] text-paper">
            Plate Index
          </h2>
          <span className="meta">
            {String(filtered.length).padStart(2, "0")} / {String(plates.length).padStart(2, "0")}
          </span>
        </div>

        <div
          role="group"
          aria-label="Filter plates by chapter"
          className="flex items-center gap-6"
        >
          {FILTERS.map((f) => {
            const active = filter === f;
            const count = f === "All" ? plates.length : (counts[f] ?? 0);
            return (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                aria-pressed={active}
                className={[
                  "meta group relative pb-1 transition-colors duration-500",
                  active ? "text-paper" : "text-ash hover:text-paper",
                ].join(" ")}
              >
                {f}
                <span className="ml-2 text-ash/60">{String(count).padStart(2, "0")}</span>
                <span
                  aria-hidden
                  className={[
                    "absolute inset-x-0 bottom-0 h-px origin-left bg-paper transition-transform duration-700 ease-gallery",
                    active ? "scale-x-100" : "scale-x-0",
                  ].join(" ")}
                />
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-[16vh] pb-24 pt-[10vh] md:space-y-[24vh]">
        {groups.map((group, gi) => {
          if (group.kind === "full") {
            const plate = group.items[0];
            return (
              <Reveal key={plate.slug} className="md:grid md:grid-cols-12">
                <div className="md:col-span-11">
                  <PlateCard
                    plate={plate}
                    sizes="(min-width: 1440px) 1320px, 100vw"
                    priority={gi === 0}
                  />
                </div>
              </Reveal>
            );
          }

          if (group.kind === "pair") {
            const [a, b] = group.items;
            return (
              <Reveal key={a.slug} className="md:grid md:grid-cols-12 md:gap-x-10">
                <div className="md:col-span-7">
                  <PlateCard
                    plate={a}
                    sizes="(min-width: 768px) 56vw, 100vw"
                    priority={gi === 0}
                  />
                </div>
                <div className="mt-[12vh] md:col-span-4 md:col-start-9 md:mt-[16vh]">
                  <PlateCard plate={b} sizes="(min-width: 768px) 32vw, 100vw" />
                </div>
              </Reveal>
            );
          }

          if (group.kind === "inset-right") {
            const plate = group.items[0];
            return (
              <Reveal key={plate.slug} className="md:grid md:grid-cols-12">
                <div className="md:col-span-7 md:col-start-6">
                  <PlateCard plate={plate} sizes="(min-width: 768px) 56vw, 100vw" />
                </div>
              </Reveal>
            );
          }

          const plate = group.items[0];
          return (
            <Reveal key={plate.slug} className="md:grid md:grid-cols-12">
              <div className="md:col-span-5">
                <PlateCard plate={plate} sizes="(min-width: 768px) 40vw, 100vw" />
              </div>
            </Reveal>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <p className="meta py-24 text-center">No plates in this chapter.</p>
      )}
    </section>
  );
}
