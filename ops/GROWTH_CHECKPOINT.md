# Growth Checkpoint — ARCHIVE 40.71

Updated: 2026-11-29 (Eastern)

## Verified state
- Storefront builds clean: `npm run build` exit 0, 25/25 plate pages prerendered; `npm run lint` exit 0.
- Live site responds: `https://archive4071.com/` → HTTP 200.
- Stripe live account is active (charges enabled, payouts enabled).
- Stripe live **has no product payment links**. The only two payment links are test artifacts ($12 "Full Verification", $5 "Quick Verification"), which must be archived.
- No usable Stripe secret/restricted key on disk. Dashboard holds restricted keys named "herm Agent" and "saint" whose values Stripe will not re-display.
- Site is a static export; checkout is a config swap behind `checkoutEnabled` in `site.config.ts` — no code change needed to go live.

## Blockers
1. **Stripe checkout** — needs one restricted API key (write: Products, Prices, Payment links, Shipping rates; read: Payment intents). Waiting on Jon. Everything downstream (4 tier links, plate-title field, insured shipping rates, success URLs) is ~10 min of API work once available.
2. **Dashboard-by-UI fallback** — possible but brittle and unverifiable; API path preferred.

## In flight
- `intel/market/pricing.md` — cited price comps + edition validation (delegated).
- `intel/photo/half_a.md` — vision analysis plates 1-13 (delegated).
- Next: `intel/photo/half_b.md` (plates 14-25), `intel/market/channels.md` (named free distribution), `intel/market/buyers.md` (segments + experiments).

## Not started
- Search Console / Bing submission (needs Jon's account access or a verification path).
- Analytics + referral attribution (needs a decision: Plausible self-host vs. GA4 vs. none).
- Outreach batch (drafted only, never sent).

## Log
- 2026-11-29 — build+lint re-verified; ledgers created; two research jobs dispatched.

---

# Measured state — 2026-11-29 03:40 ET

| Metric | Value | How measured |
|---|---|---|
| Pages published | 29 | `grep -c "<loc>" out/sitemap.xml` |
| Pages indexed by Google | 0 | live web search for the brand returns no archive4071.com page |
| Third-party mentions / backlinks found | 0 | same search, no external site cites the domain |
| Engines told about the URLs | Bing, Yandex, Seznam (29 URLs) | IndexNow POST returned HTTP 202 at 03:38 ET |
| Site live | yes, HTTP 200 via GitHub Pages + CNAME | curl 03:20 ET |
| Checkout enabled | no (`commerce.checkoutEnabled = false`) | `site.config.ts` |
| Stripe live product payment links | 0 (only the two $12/$5 test artifacts) | checkpoint above |

## Executed

- **IndexNow.** Key `ac3dd4750ea66a70e821945b6fb484e5` published at
  `https://archive4071.com/ac3dd4750ea66a70e821945b6fb484e5.txt` (verified live), static export
  rebuilt, commit `d69b096` pushed to `gh-pages`, all 29 URLs POSTed to `api.indexnow.org`, 202.
  This is the only account-free indexing path Google does not own.
- **Deploy path proven.** `master` source -> `npm run build` -> `out/` -> `gh-pages`. The local
  repo had no git remote before today, so nothing here could ship.

## Google indexing, precisely

No account-free path exists. One of these, once: Search Console URL-prefix or Domain property,
verified by DNS TXT (nameservers already on Dynadot, Saint can add the record the second the
token exists). No Google verification TXT is on the domain today (only SPF), so the sitemap
cannot be submitted and the site stays out of Google until that happens.
