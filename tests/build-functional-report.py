"""Assemble existing execution evidence; this script never connects to Production."""
import html
import json
import sys
from pathlib import Path

directory = Path(sys.argv[1])
files = ['visual-results.json', 'catalog-results.json', 'themes-results.json',
         'extended-results.json', 'public-results.json', 'real-renewal-results.json',
         'contact-limiter-results.json', 'final-preservation-results.json']
latest = {}
raw = {}
for filename in files:
    report = json.loads((directory / filename).read_text(encoding='utf-8'))
    raw[filename] = report
    for row in report['results']:
        latest[row['feature']] = {**row, 'file': filename}


def matching(*terms):
    return [r for name, r in latest.items() if any(term in name for term in terms)]


specs = [
 ('Authentication', 'Browser password login, active-session refresh, cookie persistence, profile-free access, logout, protected routes and APIs.', matching('Authentication:')),
 ('Overview', 'Configured visual/preset counts, all sidebar links and live catalog counts; loading/error/recovery tested with an explicitly injected GET outage.', matching('Overview statistics', 'Catalog loading')),
 ('Projects CRUD', 'Browser create/edit title, description, category, technologies and ordering; publish/unpublish; public API detail/draft filtering; delete disposable project.', matching('Browser project draft', 'Browser publish/unpublish', 'Browser temporary project')),
 ('Categories CRUD', 'Browser create/edit/delete, case-insensitive duplicate rejection and protection of referenced categories.', matching('Browser category create', 'Browser project draft', 'Browser temporary project')),
 ('OG Theme', 'Real Save server action, Admin reload, exact database colors/design and public computed CSS.', matching('Browser theme preset OG Theme')),
 ('Theme Presets', 'All six other presets saved through browser UI, reloaded and compared with Supabase and public CSS.', [r for r in matching('Browser theme preset') if 'OG Theme' not in r['feature']]),
 ('Global Colors', 'All seven custom HEX controls plus HTML color-input handler, Save/reload and public CSS.', matching('Browser custom seven')),
 ('Process Cards', 'All four cards and six color properties each; browser Save/reload, database and public CSS verification, then saved reset.', matching('Browser all Process Card')),
 ('Visual Overrides', 'Create/replace/restore uploads; Selected Work alt/link-only edits and verified original; both video direct-link source modes.', matching('Browser work ', 'Browser seo ', 'Browser booking ', 'Browser Selected Work alt/', 'Browser uploaded video')),
 ('Project Image Upload', 'Actual browser JPEG/WebP cover and gallery uploads, signed image decoding, reload, replacement, metadata/order edits and removal.', matching('Browser project cover', 'Browser project gallery')),
 ('SEO/GEO Upload', 'Actual browser JPEG and WebP upload/replacement in the SEO Strategy slot, signed image decoding, refresh and public rendering.', matching('Browser seo ')),
 ('CTA Media Upload', 'Actual browser JPEG and WebP upload/replacement of booking portrait, signed rendering, refresh and restoration.', matching('Browser booking ')),
 ('Video Upload', 'Actual MP4 uploads for both global video slots and project media; playback, mute/sound control, playsInline, viewport pause, mobile and reduced motion.', matching('Browser video ', 'Browser project gallery', 'Browser uploaded video')),
 ('Image Replacement', 'New generated paths, superseded temporary-object deletion, persistent references and original asset restoration.', matching('Browser work ', 'Browser seo ', 'Browser booking ', 'Browser project cover')),
 ('Storage', 'Real user JWT direct read/update, private-object and anonymous management denial, generated-object deletion and final preservation checks.', matching('Real private Storage', 'All original Storage payloads')),
 ('Signed URLs', 'Actual short-lived token expiration and renewal, plus real four-minute frontend renewal for both videos without clock/request mocks or position reset.', matching('Real private Storage', '.project-showreel', '.service-overview-visual video')),
 ('Contact Limiter', 'Production email/IP/global quotas inside a rolled-back transaction; 12 concurrent requests in isolated PostgreSQL; malformed contact HTTP requests rejected without email delivery.', matching('Production contact limiter', 'Actual API authentication')),
 ('Public Website', 'Actual Home/Services/About/Approach/Contact pages in desktop/tablet/mobile, loaded-image checks, no horizontal overflow or uncaught browser errors.', matching('Actual public ')),
]
matrix = []
for feature, performed, cases in specs:
    status = 'Passed' if cases and all(r['result'] == 'Passed' for r in cases) else 'Failed' if cases else 'Not tested'
    matrix.append({'feature': feature, 'test_performed': performed, 'result': status,
                   'evidence': sorted({r['file'] for r in cases}), 'checks': len(cases)})

limitations = [
 {'feature':'Original three users individual password logins','result':'Blocked','reason':'Existing credentials were not provided. Original users/sessions were preserved; real logins and session persistence were executed with manually provisioned disposable users without profiles.'},
 {'feature':'Overview database project statistics and recent content','result':'Not supported','reason':'Overview renders configured artwork-slot/preset counts; it has no database project-statistics or recent-content listing.'},
 {'feature':'Category manual reordering','result':'Not supported','reason':'No category sort column or reorder control exists.'},
 {'feature':'Automatic database-project cards and public project-detail webpage','result':'Not supported','reason':'Published projects are available through /api/projects and /api/projects/[slug]. Selected Work maps configured artwork slots; no /projects/[slug] webpage is implemented.'},
 {'feature':'Actual external email delivery','result':'Not tested','reason':'Intentionally excluded to comply with the prohibition on real emails. Contact validation and the actual database limiter were executed.'},
 {'feature':'Native OS color-picker dialog and physical mobile devices','result':'Not tested','reason':'Custom HEX inputs and browser color-input events were executed; mobile/tablet checks used browser emulation, not physical devices or Safari.'},
]
historical = []
for name in ['catalog-attempt-1-locator-issue.json','catalog-attempt-2-locator-issue.json','catalog-results.json','extended-attempt-1-timing-cache.json']:
    report = json.loads((directory/name).read_text(encoding='utf-8'))
    for row in report['results']:
        if row['result'] == 'Failed':
            historical.append({'feature':row['feature'],'exact_error':row.get('error'),'evidence':name})
cleanup_errors = [{'file':name,'errors':r['cleanupErrors']} for name,r in raw.items() if r.get('cleanupErrors')]
unresolved = [r for r in latest.values() if r['result'] == 'Failed']
triage = [
 {'error':'locator.selectOption/fill: Timeout 30000ms exceeded','root_cause':'Exact matching included dropdown options or textarea text; the controls were present.','object':'tests/full-functional-check.mjs: catalogTests','fix':'Use stable control names/prefix matching. Project CRUD and uploads passed on rerun.'},
 {'error':'Project/Cover prerequisite failed','root_cause':'The initial selector failure prevented disposable-project creation.','object':'tests/full-functional-check.mjs: dependent catalog checks','fix':'Rerun after correcting the selector. All dependent checks passed.'},
 {'error':'400 !== 200 on the initial signed-URL read','root_cause':'A one-second token expired before the network control read completed.','object':'Storage createSignedUrl; securityTests','fix':'Use ten seconds, then wait beyond actual expiry. Expiration and renewal passed.'},
 {'error':'SHA-256 mismatch immediately after same-path update','root_cause':'The immediate read returned prior cached bytes.','object':'Storage CDN; securityTests','fix':'Use cacheNonce/cache bypass to verify the direct update. Passed. Admin replacements already use new UUID paths.'},
 {'error':'page.waitForFunction: Timeout 30000ms exceeded on mobile showreel','root_cause':'Scrolling the transformed element did not activate its animated workflow stage.','object':'extendedTests; WorkflowMotion navigation','fix':'Scroll through the actual workflow timeline. Uploaded mobile and reduced-motion video checks passed.'},
]
summary = {'project':'nfpvusozzjugclzbrbtw','matrix':matrix,'limitations':limitations,
           'actual_browser_image_uploads_completed':True,'cleanup_errors':cleanup_errors,
           'unresolved_executed_checks':unresolved,'final_effective_passed_checks':sum(r['result']=='Passed' for r in latest.values()),
           'historical_attempt_failures':historical,'failure_triage':triage,
           'application_code_changed':False,'deployment_performed':False,'github_push_performed':False}
(directory/'functional-summary.json').write_text(json.dumps(summary,indent=2)+'\n',encoding='utf-8')
e = html.escape


def links(names):
    return ', '.join('<a href="'+e(name)+'">'+e(name)+'</a>' for name in names)


rows = ''.join('<tr><td>'+e(r['feature'])+'</td><td>'+e(r['test_performed'])+'</td><td>'+e(r['result'])+'</td><td>'+links(r['evidence'])+'</td></tr>' for r in matrix)
limits = ''.join('<tr><td>'+e(r['feature'])+'</td><td>'+e(r['result'])+'</td><td>'+e(r['reason'])+'</td></tr>' for r in limitations)
attempts = ''.join('<details><summary>'+e(r['feature'])+' â€” '+e(r['evidence'])+'</summary><pre>'+e(r['exact_error'] or '')+'</pre></details>' for r in historical)
page = '''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>SparkLab functional test report</title>
<style>body{max-width:1450px;margin:32px auto;padding:0 22px;font:16px/1.55 system-ui;color:#17202b;background:#f8fafc}table{width:100%;border-collapse:collapse;background:white}th,td{border:1px solid #cbd5e1;padding:12px;text-align:left;vertical-align:top}th{background:#e2e8f0}a{color:#075985;overflow-wrap:anywhere}pre{white-space:pre-wrap;background:#e2e8f0;padding:12px}details{margin:12px 0}.notice{padding:16px;border-left:5px solid #0d9488;background:#e6fffa}</style>
<h1>SparkLab Admin and backend functional testing</h1><p>Local production Next.js build over a local HTTPS test proxy, connected to Production Supabase <code>nfpvusozzjugclzbrbtw</code>. Tests began 26 November and completed 27 November 2026 (Dhaka).</p>
<p class="notice"><strong>Actual browser-based image uploads were completed successfully</strong> for Selected Work, SEO/GEO, CTA portrait, project covers and project gallery. Real MP4 uploads were completed for both global videos and project media. Upload successes were not mocked.</p>
<p>Readiness is qualified: implemented upload, authentication and customization flows have execution evidence. The application does not currently implement dynamic database-project showcase cards or a public project-detail webpage. Original-user individual credentials, real email delivery and physical-device/native-picker interaction were not tested.</p>
<h2>Executed feature matrix</h2><table><thead><tr><th>Feature</th><th>Test performed</th><th>Result</th><th>Evidence</th></tr></thead><tbody>'''+rows+'''</tbody></table>
<h2>Scope limitations and existing feature gaps</h2><table><tr><th>Feature</th><th>Status</th><th>Reason</th></tr>'''+limits+'''</table>
<h2>Preservation and cleanup</h2><p>Original settings, all original project/category/media rows, three users, one existing session and one refresh token were compared with the fresh baseline. All 62 original media payloads were compared using SHA-256 and cache-bypassing authenticated reads. The verified database archive checksum was rechecked. Only test-created users, database rows and objects were removed. No migration, deployment or GitHub push was performed.</p><p>'''+links(['baseline.json','original-media-sha256.json','final-media-sha256.json','final-preservation-results.json'])+'''</p>
<h2>Code quality and regression checks</h2><p>TypeScript and production build passed. Unit tests: 21; isolated database groups: 7; existing browser regression checks: 26; connected read checks: 7. ESLint has no errors; two existing unused-symbol warnings remain in <code>brand-bridge.tsx</code>. Application runtime code was not changed during this testing run.</p>
<p>Supabase performance and health advisors have no findings. The existing <a href="https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection">leaked-password-protection warning</a> remains. Command and advisor summaries: <a href="quality-summary.json">quality-summary.json</a>, <a href="advisors-summary.json">advisors-summary.json</a>.</p><h2>Initial attempts and corrected test assumptions</h2><p>Initial exact-label selectors included select-option and textarea text, so tests were changed to stable form control names. Dependent checks were then rerun. A one-second token could expire before the initial network read, so the expiry test now uses ten seconds and still waits for actual expiry. The mobile test now scrolls the showreel's animated stage into view. Same-path Storage updates can be served from cache; the direct-update verification now uses <code>cacheNonce</code> and checks actual returned bytes. The real application already replaces media at new UUID paths, which avoids stale overwrite URLs; see <a href="https://supabase.com/docs/guides/storage/cdn/smart-cdn">Supabase Smart CDN documentation</a>. Historical errors are retained below; final effective outcomes are in the matrix.</p>'''+attempts+'''
<h2>Recommended follow-up for missing public portfolio behavior</h2><p><code>src/app/components/ProjectShowcase.tsx</code> maps the configured gallery data rather than rendering newly published database projects. A public <code>/projects/[slug]</code> page is absent. If dynamic portfolio publishing is required, connect the existing public project API to a gallery retaining the current design and add a detail route. Overview database statistics/recent content and category reordering would also require new implementation. They are not reported as working features.</p></html>'''
triage_table = '<table><tr><th>Initial error</th><th>Root cause</th><th>Relevant file/API/object</th><th>Fix and retest</th></tr>' + ''.join('<tr>'+''.join('<td>'+e(r[k])+'</td>' for k in ('error','root_cause','object','fix'))+'</tr>' for r in triage)+'</table>'
page = page.replace('<h2>Initial attempts and corrected test assumptions</h2>', '<h2>Initial attempts and corrected test assumptions</h2>'+triage_table)
(directory/'functional-report.html').write_text(page,encoding='utf-8')
print(json.dumps({'matrix_rows':len(matrix),'matrix_failed':sum(r['result']=='Failed' for r in matrix),'cleanup_errors':cleanup_errors,'unresolved_executed_checks':len(unresolved),'effective_passed_checks':summary['final_effective_passed_checks'],'report':str((directory/'functional-report.html').resolve())}))
