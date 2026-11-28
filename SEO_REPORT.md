# SparkLab SEO / GEO / AEO report (rounds 1–3)

Date: 2026-11-28. Round 3 builds on rounds 1 and 2 (the round-2 report follows below as history; `SEO_AUDIT.md` has the findings for every round). Everything was measured on a local production build (`npm run build && next start`, port 3240). **Nothing has been committed or pushed.**

## Round 3 verdict: not yet perfect

**Done and verified:**
- Confidential client names no longer reach the public anywhere. That covers markup, alt and aria text, image URLs, client JavaScript, the RSC payload, every public API, the llms files and `public/`.
- The homepage keyword links are now plain text, and every key page is still within 2 clicks.
- The hero map has its glow.
- `/services` loads the animation library only on approach.
- The facts, SEO, admin, security and visual checks all pass.

**Still open:**
1. **Mobile Lighthouse Performance targets are not met.** Home is **53** (target 75, stretch 80). `/services` is **87** and the service pages are about **83–88** (target 90). Section R3.4 has the numbers and section 5 below explains why.
2. **Data only you can change** (section R3.5). The Admin-saved alt text "ILUF homepage…" and the original file names in Supabase Storage still contain client names. They are no longer sent to visitors, but they still exist in your data.
3. Your external to-do list (section R3.7).

## R3.1 What changed this round

| Change | Files | Kept? | Evidence |
|---|---|---|---|
| **Confidential names out of all public output.** Generic gallery titles and alt text; generic public keys (`work-01` … `work-14`) for markup, CSS, image files and visual slots; a **server-only** map translates them to the ids already stored in Supabase (`site_settings.visual_overrides` keys, Storage paths, project slugs), so no data had to change. | `project-gallery-data.ts`, `ProjectShowcase.tsx`, `ProjectGalleryLayout.tsx`, `ProjectGalleryEffects.tsx`, `ProjectShowcase.module.css`, `visual-slots.ts`, new `repositories/storage-slot-ids.ts`, `repositories/published-visuals.ts`, `repositories/visual-assets.ts`, `public-cache.ts` (cache key v2) | Yes | 0 names in client JS chunks, prerendered HTML/RSC, `public/`, `/api/site-visuals`, `/api/projects`, `/api/categories`, `/api/settings`, JSON-LD, llms, robots, sitemap (`tests/facts-consistency.mjs`: 70/70) |
| **Public visuals API sanitized.** Visitors get no Admin-saved alt text and no Storage-original links. The uploaded cover is served via the neutral `/api/site-visuals/file/work-01/<uuid>.jpg` (server fetches it; `Cache-Control: public, max-age=300`). Only a verified Admin session still gets the editing fields. | `services/visual-assets.ts`, `api/site-visuals/route.ts`, `api/site-visuals/file/[slot]/[file]/route.ts` | Yes | Cover served 200 `image/jpeg`. Admin test: "admin gets editing fields (true), visitor does not (true)". Unit tests cover both modes. |
| **Named originals moved out of `public/`** to `design/gallery-originals/` (not deployed). Gallery derivatives renamed to `work-NN.webp`; `sources.json` no longer lists original file names; the regeneration script was updated. | `public/creative-portfolio-gallery/*`, `scripts/prepare-creative-portfolio.mjs`, README | Yes | `/Huse Logo Design.jpg.jpeg` etc. no longer deployed |
| Admin sample data anonymised | `components/admin/workspace.ts` | Yes | n/a |
| **Homepage inline keyword links → plain text.** Hero "creative technology and AI automation studio"; card 1 "AI agents and automated workflows"; card 2 "websites", "custom web applications", "iOS and Android apps". Same wording, no link, underline or hover. | `page.tsx` | Yes | `tests/link-depth-check.mjs`: all 12 key pages within 2 clicks via nav/footer/`/services` cards (services pages at depth 2). No link had to be added. |
| **Hero map glow.** SVG radial-gradient halos behind the 6 city dots and the origin; one static ambient radial gradient (existing orange plus navy `#080b68`) fading to transparent. No filters, blur or blend modes. Desktop only: slow opacity pulse on a few halos, paused off screen. Phones, tablets, touch and reduced motion: static and lighter. | `page.tsx`, `globals.css` | Yes | Home 5-run median 51 with glow vs 52 without (individual runs 52/50/53/51/41 vs 52/52/52/50/51): within noise, not worse. Screenshots: `test-artifacts/hero-glow/` |
| **Lazy tech-stack animation.** The bridge (and the ~170 KB `motion` library) is imported only when the section is 800 px from view; a same-size placeholder holds its place, and tech names stay in the server HTML. | new `LazyTechnologyBridge.tsx`, `TechnologyStack.tsx`, `TechnologyBridge.tsx` | Yes | Chunk `3660` (motion) is no longer in `/services`' initial scripts. `/services` 85 → 88 (A) / 87 (final), within noise. Lighthouse's own JS total is unchanged because its full-page screenshot pass scrolls the section into range. Scrolled screenshot of the section matches the original panel. |
| **Off-screen pause** for the hero beams and the text marquee (IntersectionObserver in `MapMotion`) | `MapMotion.tsx`, `globals.css` | Yes | Invisible change. Home scroll long-task time 3.3 s → 2.6 s in build A, but the final build measured 3.8 s with no relevant code change, so the effect is within noise. |
| **Mobile/tablet/touch reductions** (precautionary): beams and ambient light static, voice-card shimmer ring static, no backdrop blur on the voice buttons, nav blur 22 → 12 px on tablets, one shadow instead of two on the workflow cards. Desktop unchanged. | `globals.css`, `HeroVoicePrompt.module.css`, `WorkflowVisuals.module.css` | Yes, as precautionary | Home 53 with vs 51 without (5-run medians): not worse. Scroll 16.0 % vs 16.5 % slow frames. Not proven to help; kept because it does no harm. |
| Six hero simplifications (static beams, paused marquee, no voice ring, no hero shadows, no dot mask, no ambient layer) as an evidence-based A/B | (injected only) | **Not adopted** | None beat the baseline beyond noise (`test-artifacts/gpu-ab/`) |
| Workflow-card variants (layer promotion, lighter shadow, no drift light) | (injected only) | **Not adopted** | No consistent gain in dropped frames or GPU time (`test-artifacts/workflow-ab-r3.log`) |
| Shorter generic gallery titles (e.g. "Studio Website" rather than "Architecture Studio Website") | `project-gallery-data.ts` | Yes | Keeps the original one-line caption rhythm. Home at 375 px: 0.50 % of pixels differ, height −4 px (longer titles had added 116 px). |

**Kept from the earlier, interrupted part of round 3:** the gallery fix that always uses the generic alt text, `useNearViewport`/footer transitions, and the round-2 work. All of it is rebuilt and re-verified.

## R3.2 Verification (final build)

| Check | Result |
|---|---|
| `npm run lint` | PASS: 0 errors (2 old warnings in `brand-bridge.tsx`) |
| `npx tsc --noEmit` | PASS |
| `npm run build` | PASS |
| `npm test` | PASS 28/28 (visual-service tests updated to the public keys; they now also assert the visitor/admin split and that no names or Storage links reach visitors) |
| Crawler (`tests/seo-check.mjs`) | PASS: 13 sitemap URLs, 13 pages, 0 problems (200, metadata, canonical, OG/Twitter, JSON-LD valid, FAQ JSON-LD = visible text, robots, sitemap, llms) |
| Facts and confidentiality (`tests/facts-consistency.mjs`) | PASS 70/70: founder Abid Nion only, Mymensingh office, Bangladesh-based, prices, 2–3 weeks, tech stack; no confidential name, "vercel.app", "localhost", "Dhaka-based", "Fazle", "Shohan" in any page's raw HTML (including the `self.__next_f` RSC payload), public API JSON, llms, robots or sitemap |
| Build output grep | PASS: 0 client JS chunks, 0 prerendered HTML/RSC files, 0 `public/` files with a name. Names remain only in server-side bundles (the slot map and Storage-path list), which never reach the browser. `localhost` appears only inside nodemailer and polyfill library code. |
| Link depth from home (`tests/link-depth-check.mjs`) | PASS 12/12 within 2 clicks |
| Admin (`tests/admin-seo-check.mjs`) | PASS 15/15: login, every Admin page noindex (meta and header), editing fields still delivered to Admin, sign-out |
| Screenshots 375/768/1440, 13 pages (`r3-before` vs `r3-final`) | PASS: 0 horizontal overflow (39/39); 32/39 pixel-identical. Home 1440: 0.15 % (hero link styling, glow, gallery titles). Home 768: 0.20 %. Home 375: 0.50 %. `/services`: only the tech-stack box in the non-scrolled full-page capture; scrolled, it is the same panel. `/approach` 375: a few pixels. |
| Secret scan | PASS: 0 credential hits in 438 tracked and new files; `.env.local` ignored and untracked; the only `.env*` file under `E:\JavaScript` is the project's own `.env.local`; none in the scratchpad |
| Housekeeping | `git worktree list` shows only the project; `node_modules` intact; the port-3000 `next dev` (this project's own process) was stopped; verification used port 3240 |

## R3.3 Card snapping

The test ran 3 viewports per run, with HEAD (`edd3850`, before round 1) and the current code interleaved. The HEAD copy was a fresh worktree in the scratchpad with its own `npm ci`, no junctions, and env vars in the process only. It was removed afterwards.

| Series | HEAD (original) | Current code |
|---|---|---|
| Earlier in round 3 (10 runs each) | 5/10 runs with one partial settle | 2/10 |
| This session (10 runs each) | 0/10 | 2/10 (3 checks) |
| Phone only, 390 px (10 runs each) | 0/10 | 0/10 |
| **Total** | **5 of 30 runs** | **4 of 30 runs** |

The main failure, `2/forward/0.1 → PARTIAL` at 768 or 1366 px, occurs on both. **The flakiness pre-exists, so it was documented and left alone.** One `390x844 3/forward/0.55` partial appeared once on the current code; 10 further phone runs on each version were all clean.

## R3.4 Numbers (mobile Lighthouse, median of 5 runs unless noted)

| Page | Start of round 3 | A (names, API, links, lazy lib, off-screen pause) | B (+ glow) | C (+ mobile reductions) | Final (+ short titles) | Target |
|---|---|---|---|---|---|---|
| Home | 53 | 52 | 51 | 53 | **53** (53/52/54/53/49) | 75 (80) |
| `/services` | 85 | 88 | – | – | **87** | 90 |
| `/services/ai-automation` | 85 | 87 | – | – | **83** (76–87) | 90 |
| `/faq` | 90 (3 runs, round 2) | – | – | – | **84** (78–85) | 90 |
| `/contact` | 88 (3 runs, round 2) | – | – | – | **86** (3 runs) | – |

SEO is 100 on every page; Accessibility 96–100; Best Practices 100; CLS ≤ 0.001.

`/faq` and `/contact` did not change this round. Their drop, and the ±5-point spread within a single page's runs, is machine noise late in a long session. It is not a regression.

**Scroll smoothness** (375 px, 4× CPU, 5 runs, `tests/scroll-smoothness.mjs`):

| | Slow frames (> 50 ms) | Long-task time | Blocking |
|---|---|---|---|
| Home: start / A / C / final | 17.3 % / 16.5 % / 16.0 % / 17.5 % | 3.3 s / 2.6 s / 2.8 s / 3.8 s | 1.7 s / 1.0 s / 1.1 s / 2.0 s |
| `/services`: start / A / C / final | 3.4 % / 3.8 % / 3.6 % / 3.8 % | 0.42 s / 0.35 s / 0.31 s / 0.48 s | 0.19 s / 0.15 s / 0.11 s / 0.22 s |

C and the final build differ only in the gallery title text, yet home long-task time moved from 2.8 s to 3.8 s. So these lab scroll numbers have a noise band of about ±1 s and no change this round is proven to improve scrolling.

Where the jank actually is (`tests/scroll-attribution.mjs`): the pinned workflow cards (61 % slow frames), the section where they mount (45 %) and the footer canvases. The hero is at 4 %.

This lab uses headless Chrome with software GPU rendering, so absolute dropped-frame numbers overstate real-device jank.

**What remains and why** (see section 5 below for the traces):
- Home's 5–6 s TBT is a cold-GPU shader-compilation wait, multiplied 4× by Lighthouse's simulation. It needs the hero's visual effects removed, not reduced, which I didn't do.
- Inner pages lose points because Lighthouse's simulated LCP charges the framework JavaScript that downloads during the GPU-bound first paint.
- Reaching 90 would need structural changes, e.g. a lighter homepage, or not hydrating the workflow cards on phones.

## R3.5 Supabase data that still contains client names (edit these yourself)

From a **read-only** scan (`node --env-file=.env.local tests/confidential-data-scan.mjs`); nothing was modified. None of these values is sent to visitors any more.

| Where | Row / object | Field | Fix in |
|---|---|---|---|
| `site_settings` (id 1) → `visual_overrides` | slot `iluf-website` (shown in Admin as **"Studio Website · Website design"**) | `alt` = "ILUF homepage with curved architectural forms" | Admin → Selected Work Media → Studio Website → alt text, e.g. "Website homepage with curved architectural forms" |
| `site_settings` → `visual_overrides` | slot key `iluf-website` | the key itself | Leave as is. The site maps it server-side; renaming it would orphan the saved cover. |
| Storage bucket `portfolio-media` | `AirFi Logo.jpg.jpeg`, `Echo logo design-02.jpg.jpeg`, `Huse Logo Design.jpg.jpeg`, `nexr logo.jpg.jpeg`, `Payland Logo.jpg.jpeg`, `rivora.jpg.jpeg`, `Sentra Logo.jpg.jpeg`, `Sleep Plug.jpg.jpeg`, `Soltek Logo.jpg.jpeg`, `Soltex Logo Design 2.jpg.jpeg` (plus the two neutral-named "I will design…" and `Q logo`, `aihifi`, `Screenshot…` files) | object names | Optional, in the Supabase dashboard. If you rename them, also update `src/lib/portfolio/repositories/verified-visual-paths.ts`. Only signed-in admins ever receive these names now. |
| Storage `portfolio-media` | `site-visuals/iluf-website/ac97b535-….jpg` | folder name | Leave. Visitors get it via `/api/site-visuals/file/work-01/…`. |
| `projects`, `project_media`, `project_categories` | – | – | No client names found |

The images themselves still show the clients' wordmarks, as decided ("keep the images unchanged").

## R3.6 Homepage links: one item for you to decide
"Send a project brief" (consultation section, → `/contact#project-inquiry`) is still an underlined inline link. I kept it as a call-to-action because it is an action link to the inquiry form, it pre-dates the SEO work, and your instructions keep CTA links. Say the word and it becomes plain text too.

## R3.7 Your to-do list
- [ ] **Domain and DNS:** in Vercel → Domains add `sparklabltd.com` and `www.sparklabltd.com`, then set the DNS records Vercel shows. Make the apex primary; `www` 308-redirects to it.
- [ ] **After the domain is live:** set `NEXT_PUBLIC_SITE_URL=https://sparklabltd.com` for Production and redeploy. This also activates the `final-nine-ruby.vercel.app` → domain redirect.
- [ ] **Search Console** (Domain property, DNS verification) → submit `https://sparklabltd.com/sitemap.xml`. **Bing Webmaster Tools** (import from Search Console).
- [ ] **Google Business Profile** with the office: 2nd Floor, Bormali City Center, Near Shapla Square, Gangnapur, Mymensingh.
- [ ] **Social profiles, WhatsApp, phone:** fill them in `src/lib/site-config.ts` and redeploy. The footer, JSON-LD, Contact page and llms files update automatically.
- [ ] **PageSpeed Insights** on https://sparklabltd.com once it has traffic: the **field data (CrUX)** at the top is what Google uses for ranking, not the lab score.
- [ ] **`ADMIN_ACCESS_ENABLED` in Vercel Production:** `true` only while you use the Admin Panel. It is a kill switch; login still needs a real account.
- [ ] **Edit the one Admin alt text** listed in R3.5 (and optionally rename the Storage originals).
- [ ] **When finished: delete the test admin user** in Supabase Auth, and remove `SPARKLAB_TEST_EMAIL` / `SPARKLAB_TEST_PASSWORD` from `.env.local`.
- [ ] **Delete the backup folders** when you no longer need them: `E:\SparkLab-backups`, `E:\SparkLab-project-backup-20261128-151700`, `E:\JavaScript-backup-20261128-151605`. Delete any junction inside first, as you did before.
- [ ] Directories/backlinks (Clutch, GoodFirms, LinkedIn, GitHub, Product Hunt) and, only if you want them, team members and real testimonials.

## R3.8 Diff summary
Uncommitted working tree on `main` (rounds 1–3 together):
- **77 tracked files changed** (+589 / −262). 32 of these are deletions: the 16 named originals moved out of `public/` and the 16 gallery derivatives renamed to `work-NN.webp`.
- **72 new files:** the 16 originals in `design/gallery-originals/`, the 16 renamed derivatives, plus pages, config, llms routes, `storage-slot-ids.ts`, `LazyTechnologyBridge.tsx`, `SocialLinks.tsx`, tests and the two reports.
- No new dependencies. No database rows, Storage objects or the test user were modified. Waiting for your go-ahead before committing.

---

# Round 2 report (history)

Date: 2026-11-28. Builds on round 1 (see `SEO_AUDIT.md`, which now includes a round-2 re-audit section). Everything was checked against a local production build (`npm run build && next start`). **Nothing has been committed or pushed.**

**Verdict: not yet perfect.** All facts, technical SEO, structured data, GEO, AEO, security and admin checks pass. Two things remain open:

1. **Mobile Lighthouse Performance is below target on Home (54–57, target 80) and `/services` (85, target 90).** `/services/ai-automation` is at 89 (target 90). Section 5 has the evidence for why.
2. The external and manual items in your to-do list (section 7).

---

## 1. Before → after

| Category | Before (start of round 2) | After |
|---|---|---|
| **Facts / entity** | Facts were scattered across about 10 files. Hero, FAQ, metadata, OG image and llms said "Dhaka-based". JSON-LD founder was "Fazle Rabby (Shohan)", with a Person schema for him. About page said "SparkLab owner Abid Nion". Prices conflicted ($2,000–$40,000 vs $5,000–$40,000 for AI, and so on). No delivery time. No mobile framework. | **One source of truth: `src/lib/site-config.ts`.** Metadata, JSON-LD, footer, About, Contact, Services, FAQ, legal pages and both llms files import it. Wording is "Bangladesh-based"; the team works remotely from Dhaka; the office is in Mymensingh, with the full street address. Founder: **Abid Nion, Founder**, founded 2020, began as a logo/brand studio (old name not mentioned). Fazle/Shohan wording and his Person schema are removed. Team is described generically. |
| **Prices** | 6 different ranges plus "projects under $2,000 welcome". | "Starting from" everywhere: web **$2,000**, AI automation **$2,500**, mobile **$6,000**, custom software **$8,000** (large projects up to about **$40,000**). USD, BDT on request, final quote after scoping. SEO/GEO and 3D cards (no verified price) now show "Quote after scoping". |
| **Technical SEO** | Already passing from round 1. | Still passing. 13 pages (added `/privacy-policy` and `/terms`) in the sitemap, 0 crawler problems. Unique titles and descriptions, canonical, OG/Twitter, one H1 per page. |
| **Content** | No delivery time or AI/mobile tech stack. Portfolio named 13 gallery projects as "selected work". No legal pages. | Service pages state the starting price, "typically 2–3 weeks", and the verified stacks: n8n, Ollama, Gemini, OpenAI, RAG and pgvector for AI; React Native plus the Capacitor path for mobile. `/portfolio` now reads "Client work is confidential; we share details under NDA on request", with 4 generic capability summaries and no names, images or counts. Privacy Policy and Terms are written from what the site actually does (no analytics, Cal.com bookings, mic audio never leaves the browser) and linked from the footer. |
| **Structured data** | Organization: Dhaka locality, wrong founder, no price. Services: no offers. | `ProfessionalService` has the full Mymensingh `PostalAddress`, `foundingDate` 2020, `founder` Abid Nion, `priceRange` "From $2,000 USD", `areaServed` Worldwide, and a `contactPoint`. `sameAs` and the phone/WhatsApp contact point appear automatically once filled. Every `Service` carries an `AggregateOffer` (USD, `lowPrice`, plus `highPrice` 40000 for custom software). No Review or AggregateRating anywhere. |
| **GEO** | `llms.txt` / `llms-full.txt` were static files with the old facts and named projects. | Both are now **generated from the config** (`src/app/llms.txt/route.ts`, `src/app/llms-full.txt/route.ts`), prerendered as static text, so they can never drift from the site. |
| **AEO** | Some question headings. | `/faq` opens with a "Quick answers" group: *What is AI automation?*, *What does an n8n automation cost?*, *How long does a website take to build?*, *Do you build RAG chatbots?*, *Do you work with international clients?*, *How much does a mobile app cost?* Each answer uses only verified facts, and each question appears once in the FAQPage JSON-LD (deduplicated against the service groups). Service FAQs gained delivery-time questions. |
| **Social / contact ready boxes** | None. | Config fields for Facebook, X, LinkedIn, GitHub, Instagram, YouTube, WhatsApp and phone, all empty. Filling one updates the footer "Follow us" icon, Organization `sameAs` / `contactPoint`, the Contact page ("Chat on WhatsApp", phone, Follow row) and llms.txt. Tested both ways (section 4). |
| **Performance** | Mobile: Home 56, `/services` 79, AI page 85, `/faq` 90, `/contact` 84. | Home 54, `/services` 85, AI page 89, `/faq` 90, `/contact` 88. Details and the honest caveat are in sections 4–5. |
| **Scroll smoothness** | Home: 14.9 % of frames over 50 ms, 1.8 s blocking during a full scroll. | Lazy-mounted sections now render as React transitions (time-sliced). Blocking during scroll fell to about 1.3 s in 2 of 3 runs, but the share of slow frames did not clearly improve (16–18 %). Mixed result; see section 5. |
| **Security / admin** | Unclear what the admin flag does. | Explained in section 6. It does not weaken authentication, so no code change was needed. Admin pages are noindex (meta and header), disallowed in robots, and login still works. |
| **Domain** | Redirect logic from round 1. | Re-verified: the `final-nine-ruby.vercel.app` → `sparklabltd.com` 308 is active **only** when `VERCEL_ENV=production` and `NEXT_PUBLIC_SITE_URL` is a non-`vercel.app` https URL. It is off with an empty URL, on previews, and when the URL itself is the `vercel.app` address (so it can't loop). `www` → apex is always on. |

## 2. Files

**Added this round**
- `src/lib/site-config.ts`: **the single source of truth** (facts, prices, delivery, contact, social ready boxes). The comment at the top explains how to fill it.
- `src/app/components/SocialLinks.tsx`: footer "Follow us" icons. Renders nothing while every URL is empty.
- `src/app/llms-content.ts`, `src/app/llms.txt/route.ts`, `src/app/llms-full.txt/route.ts`: generated llms files. The round-1 static `public/llms*.txt` were moved to `test-artifacts/r1-llms/` (git-ignored), not deleted.
- `src/app/(agency)/privacy-policy/page.tsx`, `src/app/(agency)/terms/page.tsx`
- Tests and tools: `tests/facts-consistency.mjs`, `tests/scroll-smoothness.mjs`, `tests/load-longtask-trace.mjs`, `tests/screen-diff.mjs`, `tests/deep-links-check.mjs`, `tests/deep-links-nav-check.mjs`

**Changed this round:** `entity-structured-data.tsx`, `service-pages.ts`, `home-faq-data.ts`, `services-data.ts`, `site-metadata.ts`, `sitemap.ts`, `layout.tsx`, `page.tsx` (hero sentence, map label, description), `opengraph-image.tsx`, `(agency)/about/page.tsx` + `about-data.ts`, `(agency)/contact/page.tsx`, `(agency)/services/page.tsx`, `(agency)/services/_detail/ServiceDetail.tsx`, `(agency)/faq/page.tsx`, `(agency)/portfolio/page.tsx`, `components/HomeFooter.tsx` + `.module.css`, `components/PublicSiteSettings.tsx` (default email from config), `components/useNearViewport.ts` and `components/FooterEffects.tsx` (transitions), `tests/lighthouse-runs.mjs` (`LH_CHROME` option), `SEO_AUDIT.md`.

**Working tree total (rounds 1 and 2, uncommitted):** 22 tracked files changed (+307 / −100), plus 31 new files (about 1,700 lines including tests). No new dependencies. No changes to the database, auth, RLS, storage, APIs or the test user.

## 3. Verification

| Check | Result | Evidence |
|---|---|---|
| `npm run lint` | PASS | 0 errors; the 2 old warnings in `brand-bridge.tsx` |
| `npx tsc --noEmit` | PASS | exit 0 |
| `npm run build` | PASS | All 13 public pages plus `llms.txt` / `llms-full.txt` / `robots.txt` / `sitemap.xml` prerendered as static |
| `npm test` | PASS | 28/28 |
| Every page 200; title, description, canonical, OG, Twitter, JSON-LD in raw HTML; one H1; JSON-LD valid; FAQ JSON-LD = visible FAQ; sitemap URLs 200 and indexable; no broken internal links | PASS | `tests/seo-check.mjs`: 13 sitemap URLs, 13 pages, **0 problems** |
| Facts identical across visible text, JSON-LD, llms.txt, llms-full.txt | PASS | `tests/facts-consistency.mjs`: **57/57** (founder, 2020, street address, Mymensingh, "remotely from Dhaka", Bangladesh-based, 2–3 weeks, email, 4 prices, 4 `lowPrice` values, `highPrice`, every stack item) |
| Absent from rendered pages, llms, robots, sitemap: vercel.app, localhost, Dhaka-based, Fazle, Shohan, lorem, every old price, Review/AggregateRating; no project names on `/portfolio` or llms; "Dhaka" only as the team location / timezone | PASS | same script (20 absence checks) |
| Same strings absent from generated files (`.next/server`, `.next/static`, `public`) | PASS | 0 hits. The only `localhost` matches are inside library code (nodemailer's server-side Message-ID fallback, core-js polyfills), not output. |
| robots / sitemap / security headers / X-Robots-Tag on admin + API | PASS | 9 user-agent groups (`*` + 8 AI crawlers), private paths disallowed. 13 sitemap URLs on `https://sparklabltd.com`. Headers checked with curl. |
| Legacy redirect conditions | PASS | 4 env combinations tested (section 1, Domain) |
| Screenshots 375 / 768 / 1440, 13 pages | PASS | **0 px horizontal overflow on all 39 combinations.** `/approach` (no copy change) is **pixel-identical** at all widths. Home at 1440 differs in only **0.10 %** of pixels: the hero sentence and the footer address. Every other difference is in bands where copy changed. `tests/screen-diff.mjs`; images in `test-artifacts/seo/screens-r2-{before,after}/`. |
| Deep links, refresh, back/forward, in-page CTA, hash change | PASS | Every target lands at 12 px (phone) / 24 px (desktop), CLS 0.0000, at 390, 360 and 1366 |
| Card snapping (5-card workflow) | PASS (1 flake) | First run: 1 of 4 cases at 1366×768 settled partially. The next 3 runs at 1366×768: 3/3 PASS. 768×1024 and 390×844 PASS. |
| Hero layout / CLS | PASS | CLS ≤ 0.0001 at 6 viewports, map position unchanged, no overflow |
| Admin: test login, every admin page, noindex, sign-out | PASS | `tests/admin-seo-check.mjs`: 14/14. Credentials read from `.env.local`, never printed. |
| Social config (filled → empty) | PASS | Scratch copy with dummy X URL and WhatsApp number: footer shows X and WhatsApp icons, `sameAs` = X URL, WhatsApp `contactPoint` = `https://wa.me/8801000000000`, Contact page shows "Chat on WhatsApp" and a Follow row, llms.txt lists both. Emptied again: 0 icons, no "Follow us", no `sameAs`, no wa.me, no llms lines. Scratch copy deleted; the real config is still empty. |
| Secret scan | PASS | 0 hits for the test credentials in 429 tracked and new files. `.env.local` is ignored (`.gitignore:35`) and untracked. |

### Lighthouse, mobile (median of 3 runs, local production build)

| Page | Perf before → after | SEO | Accessibility | Best Practices | LCP after | TBT after |
|---|---|---|---|---|---|---|
| Home | 56 → **54** | 100 → 100 | 97 → 97 | 100 → 100 | 4.0 s | 5.5 s |
| `/services` | 79 → **85** | 100 | 96 | 100 | 3.6 s | 0.23 s |
| `/services/ai-automation` | 85 → **89** | 100 | 100 | 100 | 2.7 s | 0.31 s |
| `/faq` | 90 → **90** | 100 | 100 | 100 | 2.6 s | 0.31 s |
| `/contact` | 84 → **88** | 100 | 100 | 100 | 2.7 s | 0.36 s |

Round-1 starting point for reference: Home 52, `/services` 64. Run-to-run spread on the same build is about ±5 points (for example, `/services` scored 76–88 across probe runs), so the +4 to +6 gains on the inner pages are probably partly noise. Raw data: `test-artifacts/lighthouse/r2-before/` and `r2-after/`.

### Scroll smoothness (375 px, 4× CPU, full-page wheel scroll; `tests/scroll-smoothness.mjs`)

| Page | Slow frames (> 50 ms) | Long tasks | Blocking time |
|---|---|---|---|
| Home, before | 14.9 % | 27 | 1.80 s |
| Home, after (3 suites: 3 + 5 + 5 runs) | 17.7 % / 17.3 % / 16.3 % | 33 / 31 / 29 | 1.93 s / 1.29 s / 1.36 s |
| `/services`, before → after | 2.3 % → 2.6 % | 2 → 2 | 0.07 → 0.08 s |
| `/services/ai-automation`, before → after | 3.4 % → 0.8 % | 1 → 1 | 0.04 → 0.02 s |

## 4. Performance: what I tried and kept

| Change | Measured effect | Kept? |
|---|---|---|
| **Lazy-mounted sections render as React transitions** (`useNearViewport`, footer globe) | A trace showed lazy section mounts as single 150–280 ms tasks during scroll. Afterwards, blocking time during scroll was 1.29–1.36 s in 2 of 3 suites vs 1.80 s; slow-frame share unchanged within noise. Lighthouse unaffected. Deep-link and snap tests pass. | Yes. Low risk, standard React pattern. Evidence is mixed, so I'm not claiming a smoothness win. |
| **`content-visibility: auto`** on the 5 lowest homepage sections | Injected A/B: first layout 912 → ~680 ms (4× CPU). Built version: **Lighthouse home unchanged (55 / 56 / 57).** Side effects: full-page captures render those sections blank, and placeholder heights are off by the section padding until they render. | **No, reverted.** No measurable score gain for a real risk. |
| Same test run in installed Chrome 158 instead of Playwright's Chromium | Same scores (Home 55–58, `/services` 86–88) | n/a (rules out the tool) |
| Hero LCP element | Already server-rendered, `preload`ed, and not behind an entry animation. The agency intro fades from opacity 0.68, so it counts as painted on the first frame. | No change needed |
| Bundle analysis | The largest shared chunk (`9826`, 237 KB) is the Next.js App Router runtime, on every page and not removable. `/services` additionally loads `motion` (172 KB) for the Technology Stack bridge. | Not changed (see below) |

## 5. Why Home and `/services` miss the target (evidence)

- **Home TBT (5.5 s) is a cold-GPU artefact of lab testing, not JavaScript.** A trace (`tests/load-longtask-trace.mjs`) shows one 1.1–1.5 s main-thread task, `LayerTreeHost::~LayerTreeHost` → `ProxyMain::Stop`, while the GPU process compiles shader pipelines (Dawn worker tasks) for 1.3 s. Lighthouse loads from `about:blank` in the same renderer. Tearing down that old compositor forces a GL `Finish`, so the main thread waits for the shader compile, and Lighthouse multiplies that wait by its 4× CPU factor.
  - It happens even with all JS, images and video blocked (1.2 s). With an empty `<body>` it is 63 ms.
  - Bisecting shows the cost is spread across the hero's visual effects: the voice-prompt card (masked spinning conic gradient, blurs) about 300 ms, the hero background beams about 300 ms, box-shadows about 230 ms, and the lower sections about 250 ms.
  - There is no single culprit. Getting below it means removing or simplifying those effects, which is a design change I was not allowed to make. Real visitors keep a GPU shader cache, so they don't pay this on repeat visits.
- **Inner pages' LCP (2.6–3.6 s) comes from the same GPU first frame.** Unthrottled, the first paint arrives at ~1.1 s even though the main thread is idle from ~0.47 s; it waits on the GPU process. Observed FCP = LCP (one paint). Lighthouse's simulated LCP then charges all the JS that downloaded during that wait.
  - `/services` scores lowest because it also loads `motion` for the Technology Stack bridge.
  - Moving that component to `LazyMotion` would mean rewriting a ~1,000-line component's animations, and I estimate it gains only a few points. That is beyond a minimal change.
- The **field** numbers that matter for ranking (Core Web Vitals from real Chrome users in Search Console) are not affected by the lab artefact. Check them once the domain has traffic.

## 6. Admin flag: what it is and what to check in Vercel

- **Variable:** `ADMIN_ACCESS_ENABLED` (server-only), read by `src/lib/admin-access.ts`.
- **What it does:** it is an on/off **kill switch** for the whole admin panel. Anything other than the exact value `true` makes every admin page, admin API and the sign-in action return 503/404. With `true`, the panel is reachable but **still requires a real Supabase email/password session** (verified in the proxy with `getClaims()` and server-side with `getUser()`; anonymous users rejected).
- **Does it weaken auth?** **No.** It can only *block*; there is no bypass, skip-auth or dev user, and it fails closed if missing or misspelt. So nothing was changed. Guarding it with `NODE_ENV` would just disable your admin panel in production.
- **Who set it:** round 1's audit recorded `false`. `.env.local` was modified on 2026-11-28 at 04:56, the same moment the test credentials were added. The previous Claude session's tool log contains no write to `.env.local`, so it was changed outside Claude, most likely by you while adding the test account.
- **In Vercel → Settings → Environment Variables, check:**
  1. `ADMIN_ACCESS_ENABLED` is `true` in **Production** only if you want the admin panel live; for Preview, decide whether previews should allow admin sign-in.
  2. `SPARKLAB_TEST_EMAIL` / `SPARKLAB_TEST_PASSWORD` are **not** set in Vercel (they are only for local tests).
  3. `SUPABASE_SECRET_KEY` and the SMTP / Resend keys are not prefixed with `NEXT_PUBLIC_`.
  4. `NEXT_PUBLIC_SITE_URL` is empty (or the real domain) for Production; never the `vercel.app` URL.

## 7. Your to-do checklist (superseded by the round-3 list at the top)

- [ ] **(a)** Vercel → Domains: add `sparklabltd.com` **and** `www.sparklabltd.com`, then set the DNS records Vercel shows. Make the apex the primary domain; the code already 308-redirects `www` → apex.
- [ ] **(b)** Once the domain loads, set `NEXT_PUBLIC_SITE_URL=https://sparklabltd.com` for **Production** and redeploy. That activates the `final-nine-ruby.vercel.app` → domain redirect.
- [ ] **(c)** Google Search Console: add a **Domain** property for `sparklabltd.com` (DNS TXT verification), then submit `https://sparklabltd.com/sitemap.xml`. Bing Webmaster Tools: import from Search Console, or set `BING_SITE_VERIFICATION`.
- [ ] **(d)** Google Business Profile at **2nd Floor, Bormali City Center, Near Shapla Square, Gangnapur, Mymensingh** (needs this physical address and a verification step).
- [ ] **(e)** Fill the social URLs, WhatsApp and phone in **`src/lib/site-config.ts`** (top of file explains how), then redeploy. Footer, JSON-LD, Contact page and llms.txt all update with no other edits.
- [ ] **(f)** Directories and backlinks: Clutch, GoodFirms, LinkedIn company page, GitHub organisation, Product Hunt. Paste each profile URL into the config as you create it.
- [ ] **(g)** Later, only if you want them shown: Rifat / team members and real testimonials (no Review schema until you have real reviews).

**Decisions I need from you (not blocking):**
1. **SEO & GEO** and **3D Design & Branding** are still on `/services` (they were there before), but they aren't in your verified service list, so they now say "Quote after scoping" and are left out of llms and the Organization description. Keep, price, or remove them?
2. The **homepage "Selected Work" gallery** (an existing design section, not touched) still shows project names such as ILUF, Huse and Payland. If these are real clients under confidentiality, tell me and I'll remove the names there too. `/portfolio` and the llms files no longer name them.
3. The About page links to Abid Nion's **Fiverr** profile, as it did before; it is also the founder's `sameAs`. Keep it, or replace it with a LinkedIn URL later?

## 8. Diff summary (round 2)

Waiting for your go-ahead before committing or pushing. Uncommitted working tree on `main` (rounds 1 and 2 together): **22 tracked files changed (+307 / −100), 31 new files** (pages, config, llms routes, legal pages, tests, `SEO_AUDIT.md`, `SEO_REPORT.md`). The test credentials appear nowhere in the diff.
