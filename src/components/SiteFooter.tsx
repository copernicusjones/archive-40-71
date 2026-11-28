import Link from "next/link";
import { siteConfig } from "site.config";
import { mailtoFor } from "@/lib/format";

export function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="no-print border-t border-hair">
      <div className="shell grid gap-12 py-16 md:grid-cols-12 md:py-20">
        <div className="md:col-span-5">
          <p className="display text-[1.75rem] leading-snug text-paper md:text-[2rem]">
            {siteConfig.name}
          </p>
          <p className="meta mt-4">{siteConfig.seriesLabel}</p>
          <p className="mt-6 max-w-sm text-[13px] leading-relaxed text-ash">
            {siteConfig.craft.paper} · {siteConfig.craft.ink}. Editions are capped and never
            reprinted.
          </p>
        </div>

        <nav className="md:col-span-3" aria-label="Footer">
          <p className="meta mb-5">Index</p>
          <ul className="space-y-3">
            {siteConfig.nav.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="text-[13px] text-ash transition-colors duration-500 hover:text-paper"
                >
                  {item.label}
                </Link>
              </li>
            ))}
            <li>
              <Link
                href="/lookbook/"
                className="text-[13px] text-ash transition-colors duration-500 hover:text-paper"
              >
                Lookbook
              </Link>
            </li>
            <li>
              <a
                href={mailtoFor("Archive enquiry", "Hello,\n\n")}
                className="text-[13px] text-ash transition-colors duration-500 hover:text-paper"
              >
                Contact
              </a>
            </li>
          </ul>
        </nav>

        <div className="md:col-span-4">
          <p className="meta mb-5">Studio</p>
          <p className="text-[13px] text-ash">{siteConfig.contact.city}</p>
          <a
            href={`mailto:${siteConfig.contact.email}`}
            className="ink-link mt-3 inline-block text-[13px]"
          >
            {siteConfig.contact.email}
          </a>
          <p className="meta mt-8">Trade &amp; hospitality</p>
          <a
            href={`mailto:${siteConfig.contact.tradeEmail}`}
            className="ink-link mt-3 inline-block text-[13px]"
          >
            {siteConfig.contact.tradeEmail}
          </a>
        </div>
      </div>

      <div className="border-t border-hair">
        <div className="shell flex flex-col gap-2 py-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="meta">
            © {year} {siteConfig.name}
          </p>
          <p className="meta">All plates are original works. Images may not be reproduced.</p>
        </div>
      </div>
    </footer>
  );
}
