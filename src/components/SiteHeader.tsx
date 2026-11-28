"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { siteConfig } from "site.config";
import { mailtoFor } from "@/lib/format";

export function SiteHeader({ plateCount }: { plateCount: number }) {
  const pathname = usePathname();
  const isHome = pathname === "/";
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const transparent = isHome && !scrolled && !open;

  return (
    <>
      <header
        className={[
          "no-print fixed inset-x-0 top-0 z-50 transition-colors duration-700 ease-gallery",
          transparent
            ? "border-b border-transparent bg-transparent"
            : "border-b border-hair bg-obsidian/95",
        ].join(" ")}
      >
        <div className="shell flex h-[68px] items-center justify-between gap-6 md:h-[76px]">
          <Link
            href="/"
            className="group flex items-baseline gap-3"
            aria-label={`${siteConfig.name} — ${siteConfig.tagline}`}
          >
            <span className="meta-bright tracking-[0.22em]">{siteConfig.name}</span>
            <span className="meta hidden sm:inline">{siteConfig.seriesLabel}</span>
          </Link>

          <nav className="hidden items-center gap-8 md:flex" aria-label="Primary">
            {siteConfig.nav.map((item) => {
              const active =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={[
                    "meta transition-colors duration-500 hover:text-paper",
                    active ? "text-paper" : "text-ash",
                  ].join(" ")}
                >
                  {item.label}
                </Link>
              );
            })}
            <a
              href={mailtoFor("Archive enquiry", "Hello,\n\n")}
              className="meta text-ash transition-colors duration-500 hover:text-paper"
            >
              Contact
            </a>
            <span className="meta text-ash/70">
              {String(plateCount).padStart(2, "0")} Plates
            </span>
          </nav>

          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="meta flex items-center gap-2 md:hidden"
            aria-expanded={open}
            aria-label={open ? "Close menu" : "Open menu"}
          >
            {open ? "Close" : "Menu"}
            <span aria-hidden className="flex h-2 w-3 flex-col justify-between">
              <span className="block h-px w-full bg-paper" />
              <span className="block h-px w-full bg-paper" />
            </span>
          </button>
        </div>
      </header>

      {/* Mobile sheet */}
      <div
        className={[
          "no-print fixed inset-0 z-40 bg-obsidian transition-opacity duration-500 ease-gallery md:hidden",
          open ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0",
        ].join(" ")}
        aria-hidden={!open}
      >
        <nav className="shell flex h-full flex-col justify-center gap-2 pb-16" aria-label="Mobile">
          {siteConfig.nav.map((item, i) => (
            <Link
              key={item.href}
              href={item.href}
              className="display border-b border-hair py-5 text-[2rem] text-paper"
            >
              <span className="meta mr-4 translate-y-[-3px]">{String(i + 1).padStart(2, "0")}</span>
              {item.label}
            </Link>
          ))}
          <a
            href={mailtoFor("Archive enquiry", "Hello,\n\n")}
            className="display border-b border-hair py-5 text-[2rem] text-paper"
          >
            <span className="meta mr-4 translate-y-[-3px]">04</span>
            Contact
          </a>
          <p className="meta mt-10">
            {siteConfig.seriesLabel} · {String(plateCount).padStart(2, "0")} plates
          </p>
          <p className="meta">{siteConfig.contact.city}</p>
        </nav>
      </div>
    </>
  );
}
