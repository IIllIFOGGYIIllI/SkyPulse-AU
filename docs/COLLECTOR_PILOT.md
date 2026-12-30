# Independent NSW Data Collection — Free-Tier Pilot

Phase 1: live point-only incident retrieval verified by the user's health response on 31 December 2026, 01:00:29 AEDT: 59 records, no omissions.

Phase 2: repository v2. All three feeds remain shadow-only: no website or notification routing changes. A live deployment and scheduled execution for each are required before promotion.

| Feed | UTC cron | Public endpoint |
| --- | --- | --- |
| Incidents | */15 * * * * | /data/rfs-pilot.json |
| Fire danger and bans | 5,20,35,50 * * * * | /data/fdr-pilot.json |
| CAP warnings | 10,25,40,55 * * * * | /data/rfs-alerts-pilot.json |

Each scheduled event makes one bounded official request and one KV write. Approximately 288 writes/day at target cadence; account total limits apply. Four known cron triggers including the alert Worker, below the five-trigger Workers Free account limit if no other triggers are present. Do not upgrade. The strict 10ms CPU budget must be measured in the real Cloudflare dashboard, especially for large polygons or CAP documents. A previous point-only snapshot is labelled schema 1 until replaced. Each feed expires independently at 90 minutes. No stale timestamps are renewed.

## Verify the rollout
- GitHub Actions must pass the parser and fixture tests; Cloudflare Builds must deploy the exact collector commit.
- The collector's /health should report collector_schema: 2, separate feeds.incidents, feeds.warnings and feeds.danger, each with available, retrieved_at and records. Check these after the respective scheduled executions. A legitimate empty CAP response does not mean it is safe.
- Check Cloudflare Metrics for scheduled invocation CPU/error rates. Verify actual records, omitted/degraded geometry, warning geometry and district data against the official feeds and Pages snapshots. A successful health HTTP response alone is insufficient.
- The incident collector preserves validated polygons and multipolygons, including holes, and retains known structured incident detail labels. Invalid geometry is rejected or explicitly downgraded to a point. Missing converted updated_at timestamps are a known schema gap. CAP parsing uses pinned saxes; unsupported documents fail closed. CAP with invalid polygons retains warning text but no partial warning geometry. No raw HTML is republished.
- Keep production Pages snapshots and notification logic unchanged until schema parity, CPU and data verification are complete. BOM direct RSS access remains unresolved. Real background push delivery remains a separate device test.

Setup already complete: GitHub-connected skypulse-au-collector and skypulse-au-snapshots KV namespace. Do not recreate them. Preview URLs disabled in v2. No new subscriptions, paid hosting, personal data or arbitrary proxy. Local tests: npm install in collector, then npm test.

References: https://www.rfs.nsw.gov.au/news-and-media/stay-up-to-date/feeds ; https://developers.cloudflare.com/workers/platform/limits/ ; https://developers.cloudflare.com/kv/platform/limits/

## Phase 3 — production adapter in verification mode
On 31 December 2026 the user supplied live schema-2 health confirming all three feeds: 60 incidents, 25 mapped areas, no omissions/degraded geometry, 60 detailed records, zero CAP records and 21 districts. The shared website reader prepares strict collector validation, Sydney wall-clock timestamp conversion, bounded timeouts, per-feed fallback and automatic recovery. It remains disabled by default. CI tests fixture failures and performs a non-blocking live shadow audit against same-run Pages snapshots. Different retrieval times may legitimately change record counts. Check actual Worker CPU/error/quota metrics before promotion. Existing notification and Worker code unchanged.

## Browser verification
Phase 3 deployment and shadow audit passed: 60 incidents, zero CAP records and 21 districts on both providers; all district names and rating/ban values matched. Counts alone do not establish full record-by-record parity. Settings now provides a one-shot read-only browser diagnostic, with a 30-second cooldown and one collector request per feed per test. CI runs the same diagnostic in Chromium at the production origin, using a harness for navigation only; collector network requests are real and subject to CORS. The test is non-blocking for the existing Pages website; inspect the actual report before promotion. No production routing or push configuration changes. Cloudflare CPU and account quota metrics still need verification before widespread activation.
