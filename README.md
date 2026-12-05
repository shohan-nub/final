This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Public frontend and runtime

Public pages and media retain the repository design and content. The old Admin Panel and Supabase integration remain removed. The new MySQL-compatible backend provides public catalog/media APIs, inquiry persistence and protected management APIs without restoring an admin interface.

Next.js runtime remains for `/api/contact`, `/mcp`, generated social images, image optimization and homepage Markdown negotiation. This is not a static export. MCP and browser WebMCP retain their five read-only tools. Contact delivery uses SMTP or the existing Resend alternative; see `CONTACT_EMAIL_SETUP.md` and `.env.example`.

Contact limits are process-local: 50 total and 5 per email/trusted IP per minute. Counters reset on restart and are not shared between server instances. An optional `CONTACT_RATE_LIMIT_SECRET` supplies a contact-only HMAC salt; otherwise the process generates its own salt.

The eight Services technology logos are local in `public/service-technology-logos`. Unverified uploaded overrides, private originals and external showreel videos were not migrated. The gallery retains its generic bundled artwork. The database was initialized from the current repository, without inventing historical projects or destination URLs. Legacy category URLs retain their compatibility response.

## MySQL-compatible backend

Use the server-only names in `.env.example`; never expose database credentials through `NEXT_PUBLIC_` variables. TLS certificate and hostname verification are mandatory. The configured Hostinger target currently identifies as MariaDB 11.8.9; Drizzle uses its MySQL dialect. Database CLI scripts require Node 22.18+ (verified on Node 24).

`npm run db:check` tests connectivity without printing credentials. `db:generate` generates SQL for review; `db:migrate` only permits the reviewed initial additive migration and must be extended after reviewing future migrations. `db:seed` inserts missing current repository records without overwriting records or assets. `db:verify` exercises schema constraints in a rolled-back transaction. MySQL DDL itself is not transactional.

`npm run db:bootstrap-admin` runs only in a real interactive terminal. It prompts for the owner email and a hidden 12â€“128 character password with confirmation; no password is echoed, logged, read from environment variables or passed through command-line arguments. An advisory lock and transaction refuse provisioning if any administrator already exists. No default account is supplied, and implementation/testing does not provision your permanent owner. Run the command yourself in the VS Code terminal to choose your credentials.

`/admin-login` and `/admin` provide database-backed dashboard, project CRUD/gallery management, media metadata, homepage slots, inquiries and account/session screens. The admin layout verifies the session server-side. Every management API requires server-side authorization. APIs use an opaque HttpOnly, SameSite=Strict session cookie scoped to `/` (Secure in production), so server-rendered admin pages can authenticate too. Login and writes require an Origin matching the actual Host; forwarded-host headers are not trusted. Writes also require `X-CSRF-Token`, available through the authenticated session endpoint after reload. Sessions last eight hours. Owner/editor roles can manage content; only owners can read/update inquiries or read audit logs. Users can change their password (revoking all sessions) or revoke individual own sessions. Login is limited per process and failed attempts also lock the account in the database. Use HTTPS and edge rate limits in production. No public signup, password recovery or automatic expired-session cleanup is implemented.

Contact inquiries are saved before SMTP/Resend delivery. Matching inquiry content is deduplicated for 15 minutes under a MariaDB advisory lock across instances. A duplicate only returns success when prior provider acceptance was recorded; pending/failed duplicates return 409 without sending again. Existing validation, honeypot and per-process rate limits remain. Owners can archive/reopen inquiries but cannot falsely mark an email delivered. There is no queue, automatic retry worker or exactly-once email guarantee. Never blindly resend after an ambiguous provider timeout. Retention/deletion policy and operational reconciliation remain to be configured.

Media Library supports Upload from Computer and drag-and-drop, image/video preview, transfer progress, server-processing feedback and immediate selection after a successful upload. Supported formats: JPEG, PNG, WebP, GIF, AVIF (15 MiB, 40 megapixels), MP4 and WebM (100 MiB). SVG, HTML and executables cannot be uploaded. Image contents are signature-checked and decoded server-side; videos are signature-checked and browser-previewed. Video dimensions/duration remain unrecorded where not independently verified.

Uploads use the Hostinger filesystem, with no external object-storage dependency. Development uses the ignored `.local-media` directory, or an absolute `MEDIA_LOCAL_STORAGE_DIR` override. Production requires `MEDIA_STORAGE_DIR` and has no fallback. The path must be selected from actual runtime inspection and be outside the application tree, `hbuilds`, `public_html`, public assets and temporary/ephemeral filesystems. The existing deployment-managed public assets stay untouched. Never configure production to use the development upload directory.

Run the standalone `scripts/inspect-hostinger-storage.mjs` in Hostinger's terminal from the deployed application directory. It is read-only and reports the inspection user, visible Node process UIDs/working directories and actual directory access metadata; it does not read environment values or file contents. A terminal user can differ from the web application's user. No Hostinger path or persistence guarantee is assumed from directory names alone.

After reviewing that output, choose a dedicated canonical directory owned by the actual Node effective UID (not root). Provision it with mode 0700; managed files use 0600. Run `npm run storage:prepare -- --production --directory "<verified absolute directory>"` as that same user. Only the explicit directory is created; production parent directories are never guessed or recursively created. Preparation makes a random private canary and identity manifest without replacing existing files, then tests synced writes and reads. Set `MEDIA_STORAGE_DIR` to the verified directory in the production runtime configuration. This preparation alone does not enable uploads. CLI tools require Node 22.18+.

Production activation requires actual lifecycle evidence. After preparation, open the authenticated Media Library so the running application records its process identity, deployment fingerprint and successful canary read. Following an operator-approved real app restart, reopen the library and run `npm run storage:verify -- --production --event restart`. Following an operator-approved real redeployment, reopen it and run `npm run storage:verify -- --production --event redeploy`. Verification requires successive non-overlapping Node process observations, a stopped earlier process, the same persistent canary/root identity and matching runtime UID. Restart evidence needs the same build fingerprint; redeployment evidence needs a different real application-directory/build-ID fingerprint. Running the CLI twice is not lifecycle proof. No deployment is performed by these commands. A missing build ID, unavailable Linux process metadata, mismatched ownership or unsupported filesystem keeps uploads disabled.

Run `npm run storage:check -- --production` to recheck writes/reads and both evidence records. Non-ready results exit 1 with fixed diagnostic codes, without credentials or raw system errors. Optional `STORAGE_CHECK_REPORT` saves sanitized JSON to a new file without overwriting reports. Open upload dialogs poll every 20 seconds; readiness caches for at most 60 seconds (10 seconds for failure). No environment flag can substitute for the persistence evidence. The current Windows workspace cannot certify Hostinger's production user/path or restart/redeployment persistence; production uploads remain disabled until that remote verification is completed.

The authenticated Node upload route keeps Origin/CSRF/session checks, streamed byte limits and one concurrent upload per process. Files use validated UUID keys and safe basenames, exclusive writes, no-follow opens, restrictive directories, checksum verification and synced writes. No existing file is overwritten. Ready/public media metadata and an audit entry are saved in one MariaDB transaction after file verification; failed persistence removes only the newly created file. Binary files never enter MySQL. A process crash can leave an unreferenced file and requires operator reconciliation; filesystem and SQL are not one atomic transaction. Include the persistent directory and database in backups.

Stable same-origin URLs are `/media/uploads/<media-id>/<safe-filename>`. GET/HEAD requests first check that the exact MariaDB row is uploaded, public and ready and matches its key/path/MIME, then safely open the file. Private/pending/deleted/missing records return no bytes. Public responses use no-store headers so a visibility change is checked on subsequent requests; previously downloaded files cannot be recalled. Video byte ranges support seeking. Verification manifests/canaries and arbitrary filesystem paths have no public URL. Existing dynamic-media components already bypass image optimization, so no visual component changes are needed.

Hosting request-size, memory and runtime limits must support the existing 15 MiB image/100 MiB video policy. The handler buffers bounded file data and checksum verification; it needs a Node filesystem runtime, not static export or Edge execution. The progress bar measures browser-to-server transfer and separately shows filesystem/database processing. A single local directory is not shared across independent hosting machines unless Hostinger provides a persistent shared mount; do not scale across hosts without verifying that mount and backup behavior.

The homepage gallery and media use database content supplied during server rendering, with no post-hydration data swap. The public portfolio API, MCP and WebMCP use the same published-project projection. Drafts and non-public/not-ready media are excluded. Content caches revalidate after 30 seconds, expire after five minutes and are explicitly invalidated after management changes. Existing local images/videos remain media fallbacks. An empty/unavailable catalog stays empty rather than resurrecting draft or deleted repository cards. Optional project URL takes precedence over GitHub; neither means a non-clickable visual card. Existing artwork effects, classes, spacing and responsive markup are retained. `/portfolio` remains its existing confidential-work information page; no new public route or category section was introduced.

Run `npm run test:backend:server` to start a local production build with real SMTP/Resend delivery forcibly disabled. In another terminal run `npm run test:backend`. It creates random temporary test identities/content in the configured database, tests APIs and browsers, and cleans up its fixtures. Run only in a suitable development/staging environment; test publication briefly makes test cards available on that local server. Tests never print credentials or save session state. Credential-free cleanup manifests and results are retained under the implementation audit directory. Public regressions should run separately from mutation tests so fixture cards do not affect expected baseline counts.

Run `npm test`, `npm run lint`, `npm run build`, and `npm run test:public` against a running production build. `npm run test:browser` covers public browser interactions without sending email. Migration reports and protected snapshots remain under `project-removal-audit`.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.



## Hostinger application-process verification and media folders

The owner-only `/api/admin/storage/diagnostics` endpoint reports the actual web process identity on GET without writing. POST accepts only `{ "operation": "probe" }`, requires owner/session/Origin/CSRF authorization, and tests create/read/delete as that real application user against the configured directory. No client-selected paths are accepted. A successful probe does not establish persistence or bypass restart/redeployment verification.

Run the probe from the signed-in Admin Panel origin. Fetch `GET /api/admin/auth/session` with the current session cookie and `cache: "no-store"`. Send its `data.csrfToken` as the `X-CSRF-Token` header on the same-origin JSON POST. The browser supplies the Origin and session cookie. Keep the token in memory. A successful diagnostics GET establishes owner access for that request but does not issue a CSRF token.

For a rejected POST, inspect only the HTTP status and the JSON `error.message`. `Invalid CSRF token.` identifies a missing, malformed or mismatched header. `Same-origin request required.` identifies the origin check. `Owner access required.` identifies the role check. A 401 indicates a missing or invalid session when the origin check passes. A non-JSON 403 requires checking the hosting layer before attributing it to the application.

New uploads are organized under `objects/projects`, `objects/about`, `objects/services`, `objects/seo-geo` and `objects/portfolio`, using generated asset IDs and generated filenames. The Admin picker supplies its existing position context without adding visible controls. General library/project-editor uploads default to projects; existing media can be reused without being moved. Legacy keys and the stable `/media/uploads/<id>/<filename>` URL format remain supported. These folders do not introduce a project category system or database schema changes.
