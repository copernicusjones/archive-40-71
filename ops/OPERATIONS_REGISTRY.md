# ARCHIVE 40.71 — Operations Registry

**Purpose:** the single place any agent reads before declaring a blocker, asking for a credential,
or rebuilding infrastructure that already exists. If a fact is not here, it is not known.

Last verified: 2026-11-29 04:05 ET. Every line below was confirmed by a command run this session,
not carried over from a report.

## 1. Deployment and repository

| Thing | Value | How verified |
|---|---|---|
| Live site | `https://archive4071.com` (HTTP 200) | `curl` 03:20 ET |
| Hosting | GitHub Pages, CNAME `archive4071.com`, apex A records `185.199.108-111.153` | `nslookup`, `cat gh-pages:CNAME` |
| Source working copy | `C:\Users\brook\projects\archive-40-71` | local |
| Git remote | `https://github.com/copernicusjones/archive-40-71.git` — **added this session**; before, the local repo had none | `git remote -v` |
| Branches | `master` = source, `gh-pages` = published build (repo default) | `git branch -a` |
| Deploy command | `npm run build` (static export, `output: "export"`) → copy `out/` into a `gh-pages` worktree → commit → `git push origin HEAD:gh-pages` | done at commit `d69b096` |
| Pages published | 29 URLs in `out/sitemap.xml` | `grep -c "<loc>"` |
| GH CLI | authenticated as `copernicusjones` | `gh auth status` |

## 2. Credentials — locations only, never values

| Credential | Location | Status |
|---|---|---|
| Stripe restricted key | `C:\Users\brook\ai-ops\creds\stripe_restricted_key.txt` | **present, live key, verified working this session** |
| Studio email creds | `C:\Users\brook\ai-ops\creds\archive4071-studio-email.txt` | present, not yet used |
| Fulfilment env (`fulfil/.env`) | repo root `fulfil/.env` | **does not exist** — needs FinerWorks key, Stripe webhook secret |
| FinerWorks API key | — | **not on this machine** |
| Stripe webhook signing secret | — | **not on this machine**; can be obtained via API once a public URL exists |

Rule: values are never printed, never committed, never written into chat. `fulfil/.env` is gitignored,
along with `cache/fulfil/*.sqlite3*`.

## 3. Stripe — actual state (this corrects an earlier false "no key" claim)

- Account is **live** and the restricted key works for reads and for creating payment links.
- Four ARCHIVE 40.71 products, all active: 8×12 `prod_ViLa7q0MBq6F1c` / price `price_1Ugut0PZ8MUGAFmVcAOORLFz` ($95) ·
  12×18 `prod_ViLaZ35VYE6QGz` / `price_1UgutJPZ8MUGAFmVjWnnaJfT` ($165) ·
  16×24 `prod_ViLaOYiiexw8rn` / `price_1UgutcPZ8MUGAFmVSNtzn1Rh` ($240) ·
  20×30 `prod_ViLb3DEPAzKiAg` / `price_1UgutuPZ8MUGAFmVVU8DNw10` ($340).
- **100 payment links created 2026-11-29 04:00 ET**: 25 plates × 4 tiers, each carrying
  `metadata[plate]` and `metadata[tier]`, shipping address collected for 20 countries, redirect to
  `/thanks` on completion. Written to `content/checkout-links.json`. Zero failures.
  A probe link `plink_1UgyoLPZ8MUGAFmVTPuf0lbb` was created to test permission and deactivated.
- Checkout stays **disabled** in `site.config.ts` until the fulfilment service is live, so money
  cannot be taken before orders can be filled.

## 4. Fulfilment

- `fulfil/fulfil.py` edition ledger, `fulfil/holds.py` hold/sweep/confirm state machine,
  `fulfil/service.py` Stripe webhook receiver + durable SQLite queue + FinerWorks submit worker.
- Holds selftest passes: concurrent carts get 1 and 2, expired hold swept and number reused, sold
  row cannot be released, cap refuses number 11. Service selftest drains 41 orders, rejects over-cap,
  bad signature, replays, unpaid, underpaid and missing-address.
- Vendor: FinerWorks (decision in `intel/fulfillment/decision.md`). Sample order cap **$30**, one order.
- Blocked on: FinerWorks API key, Stripe webhook secret, a public tunnel to `127.0.0.1:8787`.

## 5. Photography — production reality

| Fact | Value |
|---|---|
| Plates published | 25 |
| Masters in repo | Flickr `_o` downloads, largest 5262×3508, seven stuck at 2500 px wide |
| Plates clearing 8×12 at 300 ppi | 13 of 25 (several fall just short on the long side) |
| Plates clearing 12×18 at 300 ppi | 0 |
| Cameras used for the plates | Canon EOS Digital Rebel XSi (12.2 MP, 4272×2848 per EXIF) — a real 12 MP original supports 8×12 at 300 ppi and 12×18 at ~237 ppi |
| Recovery search | running on `saint-mac`: `~/Pictures` and `/Volumes/Jon Drive`, restricted to capture years 2010-2017, employer material excluded by policy |
| Match gate | signature correlation ≥ 0.95 **and** dHash structure ≥ 0.85 **and** aspect within 5% — validated on 10,000 real comparisons with zero false matches, and passes deliberately cropped/halved/recompressed positives |
| Matches found so far | 3 plates, all exact-size duplicates of the published files (no resolution gain) |

Employer-owned photography (Middle West, Archer Eland, Old Elk, OYO, Vim & Petal, Whiskeysmith) is
excluded from both matching and any commercial use. Masters stay private; only web derivatives ship.

## 6. Marketing — measured, not asserted

| Metric | Value |
|---|---|
| Pages indexed by Google | **0 observed** (a `site:`-style search is not proof of zero; Search Console needed to see the true number) |
| Engines notified | Bing, Yandex, Seznam — 29 URLs, IndexNow HTTP 202 at 03:38 ET |
| Backlinks observed | 0 |
| Traffic analytics | none installed, so traffic is unknown |
| Editorial pitches prepared | 4 drafts in `intel/growth/editorial-pitches.md` |
| Distribution paths identified | 12, with costs and contacts, in `intel/growth/demand-evidence.md` |

## 7. Authorizations in force

- One FinerWorks sample order, ≤ $30, one order only.
- Checkout and fulfilment build-out; enable checkout once verified.
- Prices frozen at $95 / $165 / $240 / $340 until market evidence justifies a change.
- Marketing: legitimate organic activity, batch-prepared outreach, no spam, no fabricated engagement,
  no synthetic artistic narrative.
- **Not authorized:** spending beyond the sample cap, submitting paid applications, publishing
  employer material, exposure of any credential value, AI upscaling of prints.

## 8. Workstream owners

| Workstream | Owner |
|---|---|
| Checkout, fulfilment, deploy, outreach prep | Saint |
| Original photograph recovery, quality calls per plate | Eva |
| Analytics install, discoverability | Nova |
| Market evidence, channel research | Franklin |
| Physical sample inspection, paid authorizations | Jon |

## 9. Next executable actions

1. Finish the era-filtered scan on the Mac, then verify each claimed match at full size before it is
   allowed anywhere near production.
2. Release 8×12 for plates whose masters verify; keep larger tiers closed until a master supports them.
3. Provision the tunnel, create the Stripe webhook endpoint through the API, capture the signing
   secret, start the service, then flip `checkoutEnabled`.
4. Nova installs privacy-respecting analytics so traffic becomes a number instead of a guess.
5. Send the editorial batch to Jon for approval as one list, not one request per publication.
