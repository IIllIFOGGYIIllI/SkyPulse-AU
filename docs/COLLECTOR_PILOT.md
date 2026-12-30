# Independent NSW Data Collection — Free-Tier Pilot

Status: KV namespace created and repository binding configured; Worker deployment pending. Not connected to the live website or notification gateway.

The separate Worker collects the NSW RFS public GeoJSON feed every 15 minutes and writes one bounded point-only snapshot to Workers KV. At the target interval this is about 96 writes/day, not a guarantee of execution or availability. It does not collect CAP, FDR, BOM, fire-area geometry or full incident details yet. It never sends push notifications and has no access to the existing subscription database.

## Free-only activation

1. Confirm the Cloudflare account remains on Workers Free, and check current Workers/KV limits. Free cron CPU is constrained; do not upgrade to make this pilot work.
2. In a local clone, enter the collector directory. Run `node test.mjs`.
3. Authenticate Wrangler using `npx wrangler login`. The existing skypulse-au-snapshots namespace is already configured in collector/wrangler.toml; do not create another. Confirm usage remains within the free quota. No tokens or passwords belong in Git.
4. Run `npx wrangler deploy` from collector. Confirm the exact Worker and cron trigger in Cloudflare. Do not modify the existing skypulse-au-alerts Worker.
5. Check the new Worker's /health and /data/rfs-pilot.json after scheduled execution. Inspect actual invocation CPU, error rate, data ages, quota usage and comparison against official RFS. Point-only results must not replace full production incident geometry.
6. Only after verified live success and schema parity, extend the independent collector to CAP and FDR and design a validated client fallback. Keep Pages snapshots and notification routing unchanged until then.

No Railway, paid service, user location, public arbitrary URL proxy, or notification delivery is involved. On errors the pilot expires or clears the snapshot, rather than serving stale points as current. A fresh feed is never evidence that there is no hazard.

References: https://www.rfs.nsw.gov.au/news-and-media/stay-up-to-date/feeds and https://developers.cloudflare.com/workers/platform/limits/ and https://developers.cloudflare.com/kv/platform/limits/
