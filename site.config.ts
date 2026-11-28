/**
 * SITE.CONFIG.TS — the single place to swap identity, domain, contact and commerce.
 *
 * Placeholder identity only. Do not add a personal name, a software brand, or
 * any developer reference anywhere in this repo. Everything the public sees
 * routes through this file.
 */

export const siteConfig = {
  /** Archive name shown in the masthead. Swap here when the final name is chosen. */
  name: "ARCHIVE 40.71",
  /** Short mark used in tight spaces (mobile header, colophon). */
  mark: "A 40.71",
  /** Current series eyebrow. */
  seriesLabel: "SERIES 01 — NEW YORK",
  /** <title> suffix and social card name. */
  tagline: "Photographic Archive & Editions",
  /** Two-line monograph statement on the home page. Keep it short. */
  statement: [
    "A working archive of New York seen in weather, waiting and half-light.",
    "Hand-finished archival pigment prints, released in strictly capped editions.",
  ],
  /** Live once archive4071.com is registered and pointed. Drives canonical URLs and social cards. */
  url: "https://archive4071.com",
  /** Public contact. Nothing sends mail automatically; these are inquiry links. */
  contact: {
    email: "studio@archive4071.com",
    tradeEmail: "trade@archive4071.com",
    city: "New York, NY",
  },
  /** Where collection inquiries land (Stripe Payment Links stubbed per plate). */
  commerce: {
    /** Master switch: false renders "Enquire" instead of a checkout button. */
    checkoutEnabled: false,
    /** Fallback link when a plate has no per-tier URL yet. */
    fallbackCheckoutUrl: "",
    currency: "USD",
    currencySymbol: "$",
    /** Trade discount for qualifying buyers, shown on /trade and used as display copy only. */
    tradeDiscountPercent: 20,
    tradeMinimumPrints: 3,
  },
  /** Archival specification. Paper, inks, border and framing copy lives here. */
  craft: {
    paper: "Hahnemühle Photo Rag 308gsm",
    ink: "Archival pigment, 12-ink giclée",
    borderDefault: '1.5"',
    borderLarge: '2"',
    certificate: "Hand-numbered certificate of authenticity",
    framing: "Unframed. Ships flat in an archival sleeve and rigid mailer.",
    leadTime: "Editioned and dispatched within 10–14 business days.",
    shipping: "Insured tracked shipping, worldwide, quoted at checkout.",
  },
  /** Edition tiers. Add or edit tiers here; the plate pages read this list. */
  tiers: [
    {
      id: "8x12",
      label: '8 × 12 in',
      longEdge: 12,
      editionSize: 40,
      price: 95,
      border: '1"',
      note: "Hahnemühle Photo Rag 308gsm · 1\" archival border · hand-numbered COA",
      checkoutUrl: "",
    },
    {
      id: "12x18",
      label: '12 × 18 in',
      longEdge: 18,
      editionSize: 25,
      price: 165,
      border: '1.5"',
      note: "Hahnemühle Photo Rag 308gsm · 1.5\" archival border · hand-numbered COA",
      /** Optional Stripe Payment Link, e.g. https://buy.stripe.com/xxxx */
      checkoutUrl: "",
    },
    {
      id: "16x24",
      label: '16 × 24 in',
      longEdge: 24,
      editionSize: 15,
      price: 240,
      border: '1.5"',
      note: "Hahnemühle Photo Rag 308gsm · 1.5\" archival border · hand-numbered COA",
      checkoutUrl: "",
    },
    {
      id: "20x30",
      label: '20 × 30 in',
      longEdge: 30,
      editionSize: 10,
      price: 340,
      border: '2"',
      note: "Hahnemühle Photo Rag 308gsm · 2\" archival border · hand-numbered COA",
      checkoutUrl: "",
    },
  ],
  /** Navigation. Order matters. */
  nav: [
    { href: "/", label: "Archive" },
    { href: "/editions", label: "Editions" },
    { href: "/trade", label: "Trade" },
  ],
} as const;

export type SiteConfig = typeof siteConfig;

export function formatPrice(amount: number): string {
  return `${siteConfig.commerce.currencySymbol}${amount.toLocaleString("en-US")}`;
}
