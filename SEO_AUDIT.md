# SparkLab SEO / GEO / AEO audit (before changes)

Audited on 2026-11-28 against a local production build (`npm run build && next start`, commit `edd3850`), crawled with raw HTTP (no JavaScript) by `tests/seo-check.mjs` and rendered with Playwright. Raw crawl output: `test-artifacts/seo/before.json`.

## What already works

| Area | Status |
|---|---|
| Canonical origin | `https://sparklabltd.com` hard-coded in `src/app/site-origin.mjs`; `metadataBase` set in `layout.tsx`. No `vercel.app` or `localhost` string in any rendered page. |
| Per-page metadata | All 5 public pages have a unique title, meta description (126–162 chars), self-referencing canonical, `og:*` and `twitter:*` tags, `lang="en"`, viewport, favicon, apple-touch-icon and web manifest. |
| Headings | Exactly one `<h1>` per page; sections use `<h2>`/`<h3>`; semantic `header`/`nav`/`main`/`section`/`article`/`footer`. |
| Server rendering | Page copy, FAQ answers, service descriptions and prices are in the raw HTML (verified with plain HTTP). |
| Images | `next/image` with `alt` on every `<img>`; explicit sizes; no `<img>` without `alt`. |
| Fonts | System font stacks only — no web-font download and no font-swap layout shift. |
| Preview deployments | `robots: noindex` and empty sitemap when `VERCEL_ENV=preview`. |
| `www` | `www.sparklabltd.com` → apex permanent redirect in `next.config.mjs`. |
| Admin | `/admin*` and `/admin-login` carry `noindex, nofollow` metadata; `/api/` is disallowed in robots. With `ADMIN_ACCESS_ENABLED=false` every admin route returns 503. |
| 404 | Unknown URLs return HTTP 404 (Next default page). |
| Lighthouse (mobile, median of 3) | Home: Performance 52, SEO 100, Accessibility 97, Best Practices 100. `/services`: 64 / 100 / 96 / 100. |

## Problems found

### Technical SEO
1. `robots.txt` does not disallow `/admin` or `/admin-login` (only `/api/`), and has no explicit rules for AI crawlers (GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-Web, PerplexityBot, Google-Extended, Applebot-Extended).
2. `sitemap.xml` lists only 5 URLs and has no `lastModified`.
3. Site URL is a hard-coded constant; `NEXT_PUBLIC_SITE_URL` is not supported.
4. No title template / default description / keywords / verification placeholders in the root metadata.
5. Social image is the 512×512 logo with a `summary` Twitter card; no 1200×630 Open Graph image.
6. `final-nine-ruby.vercel.app` (old production URL) serves the full site with no redirect — duplicate-content risk (mitigated only by canonicals).
7. Default, unbranded 404 page with no links back into the site.
8. No security headers: `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`/`frame-ancestors`, `Permissions-Policy` all missing. No `X-Robots-Tag` on admin/API responses (the 503 admin page has no noindex signal).

### Content & structure
9. No dedicated pages per service — all services share one `/services` page with `#anchors`; no `/faq`, no `/portfolio`.
10. Homepage hero does not state *what* SparkLab is and *where* in one answer-first sentence.
11. Homepage service cards link to `/services#…` anchors instead of service pages; footer has no links to services, FAQ or portfolio.
12. Case studies: **no real case-study data exists** (Supabase has 0 published projects; the gallery has titles, categories and image descriptions only). Problem → solution → result pages cannot be written without inventing facts.

### Structured data
13. `/approach` and `/contact` have no JSON-LD; no page has `BreadcrumbList`.
14. Homepage FAQ (5 Q&As) has no `FAQPage` markup.
15. Organization lacks `ProfessionalService` type, city-level address, `contactPoint`, `founder`; no `sameAs` (no real social profile URLs exist anywhere in the repo).

### GEO / AEO
16. No `/llms.txt` or `/llms-full.txt` (both 404).
17. Few question-style headings with direct answers outside the homepage FAQ; no visible "last updated" dates.

### Performance (Core Web Vitals)
18. Home mobile TBT ≈ 6 s in Lighthouse's simulated mobile run (large DOM layout, cold GPU shader compile wait, hydration of many client components) — analysed in the previous performance pass; no single quick fix. Service page TBT ≈ 1.4 s.

### Facts that conflict or are missing (not invented — need owner input)
- The About page names **Abid Nion** as "SparkLab owner" (logo and brand identity designer); the brief names **Fazle Rabby (Shohan)** as founder.
- No phone number, street address, social profile URLs, testimonials, client results, delivery timelines or mobile framework are recorded anywhere in the repo.

### Admin
- `ADMIN_ACCESS_ENABLED=false` in `.env.local` (intentionally disabled in an earlier phase). Every admin route returns 503, so the panel cannot be logged into or exercised without the owner enabling the flag. Admin-editable content that feeds public pages: theme colours, process-card colours, site visuals (images/videos), public email — none of it feeds titles, descriptions or JSON-LD.

---

# Round 2 re-audit (2026-11-28, before round-2 changes)

Re-checked the round-1 result against the owner's verified facts. Baseline build: the round-1 working tree (uncommitted, on top of `edd3850`). Raw measurements: `test-artifacts/lighthouse/r2-before/`, `test-artifacts/scroll/r2-before.json`, `test-artifacts/seo/screens-r2-before/`.

## Admin flag (`ADMIN_ACCESS_ENABLED`)
- **What it is:** a server-only kill switch read by `src/lib/admin-access.ts` (`isAdminAccessEnabled()` is true only for the exact string `true`). It is checked in `src/proxy.ts`, the sign-in/sign-out actions, `requireAdminPage()`, `getAdminSession()` and the admin APIs.
- **What it does:** when it is not `true`, every admin route returns 503 or 404 and sign-in is refused. When it is `true`, the admin panel is *reachable*, but every admin page still needs a real Supabase email/password session (`auth.getClaims()` in the proxy and `auth.getUser()` server-side), and anonymous users are rejected.
- **Does it weaken authentication?** No. It can only *add* a block; there is no dev bypass, skip-auth or default user. It fails closed when missing or misspelt.
- **Who set it:** the round-1 audit recorded `false`. `.env.local` was last modified 2026-11-28 04:56 local time, the same moment the test credentials were added. The previous Claude session's tool log shows no write to `.env.local` by any agent, so it was changed outside Claude (presumably by you while adding the test account).
- **Production:** `.env.local` is never deployed. Production uses whatever `ADMIN_ACCESS_ENABLED` is set to in Vercel. Guarding it with `NODE_ENV` would permanently disable the admin panel in production, so the behaviour is left unchanged.

## Facts vs. verified facts (all fixed in round 2)
| Where | Found | Verified fact |
|---|---|---|
| Hero, FAQ, layout description, `/faq` intro, OG image, llms | "Dhaka-based" / "based in Dhaka" | Bangladesh-based; team remote in Dhaka; office in Mymensingh |
| Organization JSON-LD | `addressLocality: Dhaka`, founder = Fazle Rabby (Shohan), Person schema for him | Mymensingh street address; founder Abid Nion |
| About page | "founded by Fazle Rabby (Shohan) … based in Dhaka"; "SparkLab owner Abid Nion" | "Founder" Abid Nion, founded 2020, began as logo/brand studio |
| Service prices (visible, FAQ, llms) | AI $2,000–40,000 (and $5,000–40,000 in `services-data.ts`), web $2,000–30,000, mobile $2,500–32,000, custom $4,000–40,000, SEO/GEO $2,000–10,000, 3D $3,000–30,000, "projects under $2,000 welcome" | from $2,500 / $2,000 / $6,000 / $8,000 (custom up to ~$40,000); USD; BDT on request |
| Service JSON-LD | no offers / price | `AggregateOffer` USD + `lowPrice` (+ `highPrice` where verified) |
| Delivery time | "confirmed when scope is agreed" (no figure) | typically 2–3 weeks |
| Mobile stack | not stated | React Native; Capacitor as alternative |
| AI stack | n8n, Node.js, webhooks, Resend | n8n, Ollama, Gemini, OpenAI, RAG, pgvector |
| `/portfolio`, llms-full | named 13 gallery projects (ILUF, Huse, …) as "selected work" | client work confidential, NDA on request, no names |
| Privacy policy / terms | missing | added |
| Social profiles / phone / WhatsApp | none anywhere | config "ready boxes", empty |

Contact-form budget options (`$500–$1,000` … `$20,000–$40,000`) are visitor inputs, not SparkLab prices, and were left unchanged.

## Performance baseline (mobile Lighthouse, median of 3)
Home 56 (TBT 5.6 s), `/services` 79, `/services/ai-automation` 85, `/faq` 90, `/contact` 84. Scroll test on home (375 px, 4× CPU): 14.9 % of frames over 50 ms, 27 long tasks, 1.8 s blocking.

---

# Round 3 re-audit (2026-11-28)

## Confidential client names (found before the round-3 fix)
| Channel | What leaked |
|---|---|
| Homepage gallery markup | Titles (ILUF, Huse, …), alt text, `aria-label="Explore Huse: …"`, `data-project="soltek-identity"` |
| Image URLs | `/creative-portfolio-gallery/airfi-identity.webp` etc. (file names) |
| `public/` | 16 original artworks downloadable under their client names (e.g. `/Huse Logo Design.jpg.jpeg`) and `sources.json` listing original file names |
| Client JS | `project-gallery-data.ts` ids and the bundled `sources.json` |
| `/api/site-visuals` (public JSON) | Slot ids as keys, `bucketChoice` signed URLs to Storage originals named after clients, the uploaded cover's signed URL path (`site-visuals/iluf-website/…`) and the admin-saved alt text "ILUF homepage…" |
| Admin sample data | Titles, descriptions and alt text in `workspace.ts` |

**Supabase (read-only scan, `tests/confidential-data-scan.mjs`):** `projects`, `project_media` and `project_categories` contain no client names. `site_settings.visual_overrides` has the key `iluf-website` and its `alt` "ILUF homepage with curved architectural forms". Storage bucket `portfolio-media` has 11 originals named after clients plus `site-visuals/iluf-website/<uuid>.jpg`.

## Homepage inline links
Body copy contained keyword links: the hero phrase (→ /about), "AI agents and automated workflows" (→ /services/ai-automation), and "websites", "custom web applications", "iOS and Android apps" (→ service pages). "Send a project brief" (→ /contact#project-inquiry) is an action link that pre-dates the SEO work.

## Scroll jank attribution (375 px, 4× CPU, `tests/scroll-attribution.mjs`)
Slow frames by section: workflow cards 61 %, consultation (where the workflow section mounts) 45 %, gallery 22 %, SEO showcase 17 %, footer 8 %, hero 4 %. The hero is not the scroll bottleneck. A/B screening of six hero simplifications (`tests/gpu-ab.mjs`) showed no difference beyond noise.

## Card snapping
Pre-existing flakiness: on the original code (`edd3850`) 5 of 10 runs had one partial settle (forward / 0.1 at 768 px or 1366 px). On the round-2 code it was 2 of 10.
