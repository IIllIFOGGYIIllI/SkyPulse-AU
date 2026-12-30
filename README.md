# SkyPulse AU
**Australian Weather, Warnings & Emergency Information**

An independent, free, responsive Australian weather website and installable Progressive Web App (PWA). Cessnock, NSW is the initial location, but weather search supports towns throughout Australia.

> **Emergency disclaimer:** SkyPulse AU is **not a government or emergency warning service**. In immediate danger call **000**. Always use official [Hazards Near Me NSW](https://www.nsw.gov.au/emergency/hazards-near-me-app), [BOM](https://www.bom.gov.au/weather-and-climate/warnings-and-alerts), [NSW RFS](https://www.rfs.nsw.gov.au/) and [NSW SES HazardWatch](https://hazardwatch.gov.au/) information. Absence of mapped incidents is not evidence of safety.

## Features implemented
- Responsive dark/light interface, mobile navigation and local preferences.
- Model-based current conditions, an hourly temperature chart, 12-hour outlook, seven-day forecast, detailed pressure/dew-point/wind/cloud estimates and a written, automatically generated tomorrow outlook from Open-Meteo.
- Australian location search, optional browser geolocation and configurable incident radius.
- Interactive OpenStreetMap map, historical RainViewer radar frames with time slider/animation and NSW RFS incident markers.
- NSW RFS incident locations plus **official NSW RFS Fire Danger Ratings and Total Fire Ban status** by district, today/tomorrow; publication timestamp and stale-feed detection. Statewide BOM warning RSS integration remains temporarily unavailable due to HTTP 403.
- Local hazard snapshot, compact historical rain radar preview, official satellite viewing link, Cessnock Airport AWS observation link, and NSW SES/Hazards Near Me/Live Traffic/power/local news **official source links**.
- PWA manifest, service-worker shell and offline safety information.
- Opt-in **browser-only** notifications for new mapped incidents when the application is open and permission granted.

## Features not yet implemented
- **Background push alerts** when the app is closed; this needs a dedicated backend (for example, Cloudflare Workers + a subscription store), consent, deduplication, safe geographic matching and operational monitoring.
- NSW SES warning API integration; direct access requires permission and warnings must be republished in full.
- Live news headline aggregation; the News section currently provides curated publisher links.
- Native app-store installation, verified public notification SLAs, road closures or power outages as live API integrations.
- Direct republication of BOM weather-station observations. Cessnock Airport readings are provided as a link to BOM; the on-site figures are **model estimates**, not measured station readings. Source access and republishing permissions would need to be arranged before embedding the actual observations.
- Inline satellite tiles. The satellite panel currently links to the official BOM satellite viewer, with a clearly labelled illustrative graphic.
- Guaranteed correct warning polygons or emergency notification delivery. Fire markers are *incident coordinates*, not definitive warning areas.

## Publish free with GitHub Pages
1. Open repository **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Go to **Actions → Deploy SkyPulse AU** and run the workflow manually once if needed (or use a new push).
4. Once the workflow finishes successfully, the site should be available at:
   **https://iillifoggyiilli.github.io/SkyPulse-AU/** (GitHub Pages URL paths are case-sensitive; use the link shown by the deployment).
5. Open the website and use your browser's **Install App** / **Add to Home Screen** function. iOS requires Safari → Share → Add to Home Screen.

Scheduled workflows run about every 30 minutes **on a best-effort basis**, not guaranteed to the minute. Each run retrieves NSW RFS incident GeoJSON, NSW RFS district fire danger and total fire ban XML, and attempts NSW/ACT BOM RSS warning links and deploys a refreshed static snapshot. GitHub can delay scheduled jobs, and upstream services may be unavailable. On retrieval failure, **data is marked unavailable rather than making up incidents or warnings**.

> GitHub Pages serves the frontend. It does **not** run a persistent server or send background push notifications.

## Local development
Run from the repository root using any local static HTTP server, for example:

```sh
python3 scripts/sync_feeds.py
python3 -m http.server 8000
```

Visit http://localhost:8000/ . The `sync_feeds.py` task uses only Python's standard library. Weather and radar APIs are called directly from the browser.

## Project layout
- `index.html` — main dashboard
- `assets/styles.css` — responsive design system
- `assets/app.js` — browser data and interface logic
- `assets/icon.svg`, `manifest.webmanifest`, `sw.js` — installable PWA
- `scripts/sync_feeds.py` — scheduled NSW RFS incident and fire danger data retrieval, plus BOM warning feed attempts
- `.github/workflows/deploy.yml` — GitHub Pages publication
- `privacy.html`, `terms.html`, `sources.html` — policies, disclaimer and attributions

## Licensing and data
The repository's code licence is MIT (see `LICENSE`). **Third-party data, tiles and logos are not relicensed by the project.**
- [Open-Meteo](https://open-meteo.com/) — forecast data, CC BY 4.0 attribution; non-commercial free tier.
- [RainViewer](https://www.rainviewer.com/api.html) — radar tile API subject to personal/educational/community non-commercial terms and limits.
- [OpenStreetMap](https://www.openstreetmap.org/copyright) — map attribution, tile usage conditions.
- [NSW RFS](https://www.rfs.nsw.gov.au/news-and-media/stay-up-to-date/feeds) / [Data.NSW](https://data.nsw.gov.au/data/dataset/nsw-rural-fire-service-current-incidents-feed) — GeoJSON incidents, Creative Commons Attribution.
- [BOM RSS](https://www.bom.gov.au/rss/) — warnings for personal/non-commercial use with attribution and direct links; not sole source of emergency information.

See [Data Sources](sources.html), [Privacy](privacy.html) and [Terms](terms.html).

**SkyPulse AU is not affiliated with, approved by or endorsed by any emergency authority.**

## Diagnosing unavailable feeds
GitHub Pages must publish from **GitHub Actions**, not **Deploy from a branch**. A branch-based Pages deployment can run after the custom feed-fetch workflow and overwrite its generated `data/rfs.json` and `data/bom.json`. In **Settings → Pages → Build and deployment**, choose **GitHub Actions** and rerun **Actions → Deploy SkyPulse AU → Run workflow**. If a second **pages build and deployment** run appears after each push, the branch setting is still active.

The BOM RSS endpoint currently returns HTTP 403 to the automated runner. SkyPulse therefore links to the official BOM warnings rather than falsely displaying “no warnings”. The map has a new Reload Map control for tile-loading failures.

## Map Viewer v4
The Leaflet 1.9.4 stylesheet is **self-hosted** at `assets/leaflet.css`, resolving the failure mode where map tiles appear as scattered, unpositioned image squares when remote Leaflet CSS is unavailable. Map controls now include zoom, precise device location (with user consent), return to the selected town, fit to nearby mapped incidents, fullscreen, layer visibility, a nearby-only filter, radar opacity, radar frame navigation, optional mouse-wheel zoom, coordinates, metric scale and a clear incident legend. Using **Current Location** on the map does **not** silently replace the saved weather location. Map tiles remain online-only and subject to OSM tile availability and its usage policy.

The GitHub Actions deployment runs a static validation script, in addition to JavaScript syntax checks, before publishing changes. This validation does not replace a real-device rendering check.

## Enhanced Weather Dashboard (November 2026)
SkyPulse AU distinguishes three types of information:

1. **Model estimates:** Open-Meteo current estimated temperature, humidity, wind, direction, pressure, dew point, cloud cover and the daily peak UV. These are estimates from weather models, *not station observations*.
2. **Model forecasts:** daily minimum/maximum temperature, the maximum forecast *hourly* precipitation probability for the local calendar day, modelled daily precipitation totals, sunrise/sunset, tomorrow's generated narrative and a seven-day outlook. “Today's Rainfall” must never be confused with “Rain Since 9 am”, an observed measurement.
3. **Official data or links:** NSW RFS mapped incidents and fire danger district forecasts/total fire bans (sourced from RFS feeds, with retrieval and stale warnings), plus direct links to BOM Cessnock Airport station observations and official satellite imagery. BOM RSS alerts currently return 403 from the GitHub Actions runner and must be treated as unavailable.

The **Greater Hunter** RFS district covers Cessnock. The live RFS district feed has been verified in GitHub Actions with 21 districts, including the Greater Hunter. Other NSW locations can select their district manually to avoid implying an unverified district mapping. The radar dashboard preview uses historical RainViewer data and a static OpenStreetMap base; imagery may be delayed.

## NSW official alerts and opt-in background Web Push
The `scripts/sync_warnings.py` importer publishes source-labelled `data/rfs-alerts.json` (RFS CAP) and `data/wmo-bom.json` (recent WMO-indexed BOM CAP references). Neither source is allowed to silently assert a location is safe. RFS warning polygons are shown only when actually published in CAP; some RFS alerts provide no map geometry. The BOM NSW RSS importer still returns 403 from GitHub Actions and is clearly marked unavailable.

An optional Cloudflare Worker/D1 gateway is included at `notifications/`, with VAPID signing and explicit consent controls at the top-level PWA. **Background push is NOT active until the Worker is deployed, D1 configured and `assets/push-config.js` points to the real Worker URL.** This is a user-controlled setup step: no VAPID private key is committed to GitHub. Background delivery is best effort and **cannot replace the official Hazards Near Me app**. Full step-by-step setup: [docs/PUSH_SETUP.md](docs/PUSH_SETUP.md).

## Dedicated Pages (November 2026)
SkyPulse AU now uses **separate static, bookmarkable pages** for [Overview](index.html), [Forecast](forecast.html), [Radar & Map](radar.html), [NSW Hazards](hazards.html), [News & Resources](news.html), and [Settings & Notifications](settings.html). The desktop sidebar, six mobile tabs and category shortcuts navigate between those pages; the PWA keeps their offline shells in its versioned cache. Saved location, theme, radius and notification preferences persist via same-origin localStorage. Each page initialises only the required weather, map or hazard feeds. Background push registration remains on the dedicated Settings page, while push delivery continues through the service worker.

### Radar Studio (16 November 2026)
Dedicated [Radar & Map](radar.html) shows the **actual frame generation time in AEST/AEDT**, a five-minute manifest check while visible, a status badge for delayed/stale or failed checks, a roughly two-hour 10-minute-interval timeline, latest-frame follow, manual scrubbing, playback pause/speed/step controls and retained history if the provider briefly fails. Radar layer swaps are buffered to minimise blank frames. The RainViewer free service has a maximum native zoom of 7 and Universal Blue imagery only; the interface does not claim five-minute radar imagery or near-term nowcasts. See [RainViewer's API limits](https://www.rainviewer.com/api/transition-faq.html) and [the official BOM radar](https://www.bom.gov.au/australia/radar/) for a separate five-minute source. The browser regression suite includes `scripts/test_radar_studio.mjs`.

### Radar Preferences & Sharing
Radar Studio now has region shortcuts (selected location, regional view, NSW and Australia), a separate settings drawer, device-saved controls for layer visibility, radar opacity, overlay timestamp, looping, follow-latest, playback speed and optional 5-minute checks. A **Copy Map Link** action shares map coordinates, zoom and selected radar frame timestamp; the receiving browser shows the closest available historical frame, if it remains in RainViewer's rolling history. Shared map coordinates do not change saved forecast/watch location. `Restore Defaults` applies only to radar preferences. All settings are stored locally in `skypulse.preferences.radar` and preserved alongside existing weather and notification preferences.

### Official five-minute radar access
SkyPulse AU links directly to the [Bureau of Meteorology radar](https://www.bom.gov.au/australia/radar/) and [Weatherzone Layers](https://www.weatherzone.com/au/layers/) for their five-minute imagery, without reproducing their restricted tiles. A dynamic indicator flags when the interactive RainViewer radar is being enlarged beyond its native maximum zoom level 7. See [Radar Provider Review](docs/RADAR_PROVIDER_REVIEW.md) for verified licensing and possible future high-resolution integration options.

### Forecast and overview reliability (16 November 2026)
The Open-Meteo weather pages now show a model-valid timestamp, last successful retrieval, an explicit recent/delayed/stale/cached/failed status, and a six-hour model summary. The dedicated forecast includes three hourly chart modes, 24 hourly cards and selectable 7-day details. The source is numerical weather modelling, not observed station conditions, and precipitation probabilities refer to the modelled hour. The app validates the response and uses a location-keyed, time-limited cache only with visible labelling. Failed requests never imply that old values are newly verified.

### NSW Fire Area Explorer (16 November 2026)
[NSW Hazards](hazards.html) includes a dedicated map of official RFS CAP warning polygons, a separate incident GeoJSON polygon layer, incident point locations, monitoring-radius overlay and warning proximity assessment. Clicking warning/incident cards focuses the relevant mapped area. The [radar](radar.html) map also has a distinct incident extent layer. Stale/unavailable feeds disable automated overlap conclusions. Published geometry may be incomplete or delayed: no-overlap does **not** mean safe. Tests: `scripts/test_fire_geometry.py` and `scripts/test_fire_areas.mjs`.

### Detailed NSW RFS incident information
SkyPulse parses the RFS Current Incidents GeoJSON `description` (a structured list of HTML-separated fields) into plain-text, source-provided alert level, location, council area, fire control status, incident type, whether a fire, size in hectares, responsible agency, and update time. The native `category` is a backup for alert level; it must never be inferred from control status. The imported data remains attributable to NSW RFS and appears in nearby-incident cards, expandable details and both fire/radar map popups. The separately displayed incident updated time must not be confused with the time the feed was retrieved; the published 30-minute feed schedule does not imply real-time accuracy. Values absent from the official feed are omitted rather than invented.

### Fire Explorer user-experience redesign
The Fire Explorer now uses a two-panel incident operations layout: live-source-labelled summary counters (nearby mapped incidents, published warning polygons, published incident footprints, monitoring location), a searchable/sortable nearby or statewide report directory, tabs separating incident records from CAP warnings, a large interactive map and an on-map detail inspector. Incident rows and markers open field-by-field RFS details including fire size, control status, agency and last published update where available. Warning records without geometry can still be inspected, without inventing a polygon. Mobile uses a full-width map followed by an independently scrolling report list; 320px and 390px behaviour is regression-tested.

### Dark incident panels (16 November 2026)
SkyPulse AU retains unmodified **original-colour OpenStreetMap basemap tiles** on the Radar and NSW Fire Explorer maps. The Leaflet incident/official warning popups and map controls use SkyPulse's dark-panel styling when the website is in dark mode; in light website mode, information popups remain light. Warning-area colours, radar image tiles, incident markers and base-map details are never filter-inverted. No separate map-theme selector or API key is required.

### Fire Explorer SVG markers and one-panel interaction (16 November 2026)
Published RFS incident type determines locally drawn SVG map pins (fire, vegetation/grass fire, hazardous materials, flood, storm, road, rescue, generic incident) with alert-level border colours. Warning icons reflect Advice, Watch and Act and Emergency Warning, while the legend distinguishes polygon warning zones, mapped fire extents and the monitoring radius. Icons in the incident directory, detail panel, nearby feed and Radar Studio use the same visual vocabulary; ambiguous types fall back to generic icons. Clicking a Fire Explorer marker or spatial polygon **never opens a second Leaflet popup**: it selects and highlights the report and opens only the right-side incident/official warning detail panel. Radar Studio keeps its single native popup because it has no side inspector. Original-colour OpenStreetMap tiles remain unchanged.

### Smaller incident pins and zoom-aware marker clustering
The Fire Explorer and Radar Studio use smaller, consistent SVG source-type markers (32×39 px rather than 40×48 px). When zoomed out, nearby RFS point features are grouped using a lightweight Web Mercator pixel-distance algorithm with no new libraries, API keys or hosting costs. Cluster badges report **the number of published incident point records**, not fire size or people affected. Their outline reflects the highest warning level among grouped incidents, and clicking a badge zooms in; at zoom level 13 and above individual incident pins are displayed. The original incident coordinates, warning polygons, fire boundaries, source labels and incident directory are unchanged. The Fire Explorer continues to use exactly one right-hand details panel for a selected individual incident; clusters never show invented combined incident details.

### Fire Explorer Report Filters (16 November 2026)
The NSW Fire Explorer directory supports incident-type and official alert-level filtering alongside search, scope and sorting. Incident types use the same local SVG classification as the map; unknown categories or alert levels stay explicitly **Other** or **Unspecified**. Severity filtering also works on the RFS CAP Warnings tab, where incident-type filtering is disabled. Counts disclose when only the first 250 reports are shown. **Reset Filters** restores the nearby view. These filters affect the **report directory only**, not official map markers, warning polygons or fire extents. No matching result is never an all-clear. Selecting a mapped incident resets any directory filter concealing its record while preserving the single details panel. Browser regression tests cover filtering, selection and narrow mobile widths.

### Fire Explorer map navigation and mobile controls (16 November 2026)
The Fire Explorer adds touch-friendly on-map zoom, return-to-location and reversible expanded map mode (Escape to close), a zoom/layer visibility indicator, and a collapsible map key. The single RFS incident/warning inspector supports previous/next navigation through the current filtered report directory. Layer visibility preferences are saved locally on the device; they do not change the official CAP polygons, incident geometry, source feed or independent warning-area overlap assessment. On phones, the map key starts collapsed and report details are positioned as a lower sheet to preserve map visibility.

### Radar Image Quality, Cloud Forecasts and Lightning (16 November 2026)
**Rain radar remains the primary map.** Radar Settings now offer RainViewer's 512-pixel tile downloads (default) or bandwidth-saving 256px tile downloads, plus an independently selectable smoothed/unsmoothed echo appearance. These improve display options, **not the measured precision of radar observations**: RainViewer's free API still restricts native radar zoom to level 7, historical 10-minute frames, and its supported Universal Blue palette.
A separate Cloud Intelligence section below the map fetches current and hourly **numerical model cloud-cover estimates** from Open-Meteo for the selected location. It shows total, low, mid and high cloud fractions, a switchable 18-hour outlook, model valid/retrieval times, previous-data labelling on failed updates, and clearly disclosed uncertainty. Observed cloud imagery remains available via external Bureau of Meteorology and JMA Himawari satellite viewers.
For **actual lightning strike locations**, dedicated links open Weatherzone Layers (enable the Lightning layer to see strikes detected in the past 60 minutes). The RainViewer API does **not** deliver strike coordinates. No third-party lightning strike feed is embedded in SkyPulse without licensed/authorised access; Blitzortung/LightningMaps strike data and map embeds are restricted for external applications. Native lightning markers can be added when a permitted geolocated strike feed is connected.

### Australian higher-detail radar access (16 November 2026)
SkyPulse includes a direct link to the verified **official Newcastle/Hunter rain radar** and an optional map layer showing the Newcastle station and 50, 100 and 200 km distance rings. The rings are **reference geometry only**, not measured radar-range coverage or rainfall observations. The site option is off by default, and the preference persists on each device. The official high-detail imagery is hosted by BOM in a separate tab; no BOM radar tiles are silently embedded or redistributed. Future native integration requires approved API or service access plus licensing. The original RainViewer map, historical frame controls, source timestamps and NSW RFS layers remain active. See `docs/RADAR_PROVIDER_REVIEW.md`.

### Radar Frame Transfer Reliability (November 2026)
The free RainViewer player now reports **image transfer status** separately from the radar observation timestamp (loading / ready / partial / delayed). Animation never advances beyond a still-loading tile frame. If repeated 512px tile errors or a transfer timeout occur, the app temporarily retries with 256px imagery instead of claiming HD is available; this downgrade is **session-only** and does not overwrite the user's stored HD preference. Users can select **Retry HD** to restore 512px requests, or reload the map. A source-frame timestamp never implies the selected tiles have fully loaded: the map explicitly displays the transfer state. Tile failures are not interpreted as a dry sky or an all-clear. Source native detail remains zoom 7, with no additional paid services, weather feeds or redistribution.

### Core Weather Systems Overhaul — 17 November 2026
The Forecast page now compares two genuine numerical weather sources, **ECMWF IFS** and **NOAA GFS**, using their respective free [Open-Meteo ECMWF](https://open-meteo.com/en/docs/ecmwf-api) and [GFS](https://open-meteo.com/en/docs/gfs-api) endpoints. Differences in forecast temperature, precipitation and maximum gusts are exposed over matching upcoming hours. **Model agreement is not measured accuracy, confidence or verification**; the main Best Match forecast remains independent of this optional display. Missing feeds clear stale comparison values. All model calls use no API keys and only run on the Forecast page.

A new **Official NSW Data Health** centre in Settings checks each of five published snapshots independently: RFS incidents, district fire danger/total fire bans, RFS CAP warning areas, BOM RSS and the supplementary WMO publication index. It labels last successful source retrieval as recent (up to 90 min), delayed (90–180 min), stale or unavailable. It does not imply current risk is low, and the unavailable BOM RSS source is not silently replaced by unverified WMO matches. The Hazards page links to this panel.

Radar Studio now explains its precipitation colours and missing-data limitation directly; automatic PWA updates defer while users operate fullscreen maps or radar playback, interact with dialogs or are offline. New `scripts/test_systems_overhaul.mjs` exercises these forecast and feed failure states in headless browser CI alongside the existing test suites. No commercial API or subscription was added.

### Loading Recovery and App Data Repair
The default Cessnock dashboard now has a dated forecast snapshot fallback if browser requests fail and the published backup is no more than four hours old. ECMWF/GFS model comparison can use a **pair** of matching-source published model snapshots, individually verified in the GitHub Actions feed job and labelled **PUBLISHED SNAPSHOT**. No Cessnock values are applied to any other watch location. A **Repair Data Loading** button under Settings clears only SkyPulse's website shell caches, retains saved preferences and the existing service worker/push subscription, requests an update and reloads fresh assets. Offline app shell access is restored as new assets are fetched; the repair action requires an internet connection. All current and backup data remain subject to provider and publication delays.

### Provider outage resilience (18 November 2026)
A known intermittent Open-Meteo TLS-handshake failure was observed in the live scheduled GitHub Actions logs and independently reported in [Open-Meteo issue 2329](https://github.com/open-meteo/open-meteo/issues/2329). The previous snapshot job destroyed the backup when the provider failed. Scheduled deployments now restore **last successfully verified** Cessnock source data from the free GitHub Actions cache and retain it unchanged on provider failure, with its **original** retrieval timestamp. New snapshots are saved to the cache only after a successful primary forecast refresh. The fetcher retries transient failures and checks three model sources concurrently. A published model reference is usable for **up to 18 hours** only if it includes today's local date; the UI clearly labels it as an older Cessnock reference, never a live observation, and re-bases daily and hourly forecast dates. This fallback may be used for GPS locations **within 15 km** of Cessnock (with the distance displayed) and is never passed off as an exact local reading. Outside that radius, unavailable source values remain unavailable and the app explains network failure. Primary live browser requests retry transient failures up to three times. Scheduled publication runs at off-peak 15-minute offsets, best-effort, without a paid service.

### GPS and snapshot regression coverage
The forecast test suite now reproduces a real browser outage for a GPS-selected **My Location** within the Cessnock monitoring area and verifies that a dated reference forecast is shown, today's dates are correct even when the model was retrieved yesterday, and a distant GPS selection (Sydney) is not assigned Cessnock values. Live requests continue in parallel and replace provisional reference figures when they succeed. This remains a fail-safe reference, not official live observations.

### Browser-cached forecasts during outages
For any saved location, if direct weather API requests fail, SkyPulse can reuse the browser's last verified location-matched forecast for up to 18 hours (versus two hours for normal quick loading). It rebases forecast days and hours to the current local date, prominently labels the saved values with original retrieval age as **NOT live**, and never supplies values from an unrelated location. These are temporary forecast references, not current station readings or official warnings.

### Forecast disagreement chart and cloud outage recovery (18 November 2026)
The Forecast page shows **hour-by-hour ECMWF IFS versus NOAA GFS temperature differences** over the 24 matching upcoming model hours, with the largest gap and its local time. The difference is *not* statistical forecast confidence or a measured error score. When a model is missing, the chart is cleared rather than showing stale comparisons.

Cloud Intelligence on the Radar page now saves the last verified, same-location Open-Meteo cloud forecast in the browser for up to **18 hours**, never mixing coordinates. Failed requests try twice; if the network remains unavailable, the page displays the historical saved values with the original model valid and retrieval times and explicit **NOT current observation** wording. Values beyond the age limit or without future forecast hours are not treated as current data. No new paid services.

### Radar history outage fallback (18 November 2026)
Radar Studio now retains a compact record of the last successfully validated **RainViewer history timestamps and tile host** in browser storage. On a later visit, that metadata can be shown immediately while a new source request retries once. Saved metadata is eligible only if it was retrieved within **45 minutes**, its newest source image is within **75 minutes**, and source host and frame paths pass the same allow-list validation as fresh imagery. Any failed source check is flagged as **CHECK FAILED**; older images are not represented as a live radar feed or proof that conditions are safe. Tile-layer fallback and quality controls remain unchanged. No full radar images are stored or redistributed.

### NSW feed outage handling (18 November 2026)
Fire-danger and Total Fire Ban information on the NSW Hazards and Overview pages is **unavailable/unverified** if the publisher's snapshot is older than the existing 90-minute age threshold, malformed or future-dated. It no longer displays obsolete **No Total Fire Ban Listed** messaging during an outage. Statewide BOM RSS warning counts similarly disappear when the feed is stale; the app directs the reader to official BOM warnings instead of implying zero warnings. The publication-age checks are browser-tested in the NSW fire regression suite.

### Location service reliability
Across all six pages, an unsuccessful Open-Meteo geocoding search is now labelled **Location Search Unavailable** instead of silently closing the suggestions as though there were no matching cities. A **Try Again** action is offered, and the saved location/GPS coordinates remain unchanged. Failed source checks and missing weather fields are never represented as zero readings or safe conditions.

### Severe Weather and Notification Reliability (18 November 2026)
Overview and NSW Hazards now display an Official-Source Severe Weather Centre. Official RFS warning polygons are intersected with the selected location and monitoring radius; unmapped warnings cannot be location-matched. Nearby incident points, fire-danger district ratings and statewide BOM RSS publication status are shown separately and fail closed when snapshots exceed 90 minutes. Numerical gust/rainfall indicators are forecasts, not official alerts.

The RFS CAP extractor now stores explicitly published Cancel messages as a separate, statewide and non-location-matched cancellations collection. The app never infers that an alert was cancelled just because it disappeared from a snapshot; cancellation records never become live warning polygons or location-triggered push. Published Update notices are labelled. Existing backend delivery has per-event deduplication, but background delivery to a device has not been verified by browser testing. Settings now includes Check Delivery Readiness, checking browser permission, device subscription and Worker health. Local Display Test is not a cloud-to-device test.

### Severe Intelligence Browser QA
A deterministic Chromium regression suite now tests actual DOM rendering of RFS warning polygon overlap, CAP Update and explicitly issued Cancel notices, the lack of false location matches for unmapped warnings, stale CAP fail-closed states, nearby incident count, district Fire Ban interpretation, statewide BOM outage disclosure, Sydney/Cessnock separation, 320px mobile layout, quarter-hour interpolation and toggle persistence, and push readiness versus unverified real delivery. The tests mock provider responses and do not create or send actual notifications.

### Local Warning Relevance and Incident Proximity (18 November 2026)
Severe Weather Centre now prioritises published NSW RFS warning polygons by official level, whether the **selected point lies inside** the geometry, and approximate straight-line distance from the point to the polygon edge for nearby warning areas. It clearly separates inside-polygon matches from warning polygons merely within the selected watch radius. Distances are approximate *map geometry*, not a forecast of fire spread or warning travel. For RFS incidents, the centre lists the four nearest published **incident point coordinates** and their source-labelled distances. Their coordinates are not physical incident extents. Each of the four feed snapshots also shows its independent retrieval time or unavailable/stale state; an absent match is never an all-clear. The source of truth remains official NSW RFS/BOM publications.

### Local Forecast Revision Audit and Official Observation Links (18 November 2026)
The Forecast page now compares **successive successful model retrievals** stored only in the current browser. The revision audit shows changes in a matching future temperature, the matched-hour predicted rainfall total and maximum gust. It only records new direct model data at least 30 minutes apart, preserves up to six samples per monitoring location for 72 hours, and excludes cached/published fallback values from new samples. Differences between retrieved forecasts are **NOT measured forecast accuracy or confidence** and can be zero when the same underlying model run is returned twice. A Clear Local History button erases the selected location's revisions without changing other app settings, and a BOM station link lets users independently inspect official observations. No station measurements are scraped or redistributed.

### Dedicated Weather Tools expansion (25 November 2026)
The six core pages remain intact. Explore All Weather Tools links to separate PWA pages for 14-day forecasts and individual NOAA GFS ensemble ranges, a regional nine-point model map with selectable hour/layers, CAMS air-quality concentrations, coastal marine model forecasts, daily historical reanalysis, user-defined daylight activity filters, up to five saved locations with on-demand comparison, and a system status page. These tools fetch data only on explicit request, use exact-URL bounded browser caching and stop repeat requests during a per-provider HTTP 429 cooldown. Model point samples are not high-resolution radar or spatial interpolation. No new licences, paid services or background polling are introduced. Saved locations are not additional push subscriptions; the current single-zone alert workflow is retained. No high-resolution radar, observed lightning, measured station data or verified device push delivery is claimed. Core direct forecast requests stop immediate retries after HTTP 429. Source attribution and limitations appear on the respective tool pages. Static page validation and pure-function unit tests are included; live API and responsive device verification remain separate.

### Mobile-first weather presentation (2 December 2026)
The ad-free Overview now prioritises current conditions, model-derived daily outlook, four upcoming hours, current detail cards (including optional hourly visibility and current UV estimates), five-day forecast, official warning links, and a separate daylight summary. Condition-driven sky backgrounds are CSS artwork, not observed imagery. Forecast adds a scrollable daily high/low graph and section navigation, with advanced comparisons lower on the page. All new weather previews reuse the primary forecast payload; no extra provider requests are introduced. The six core and nine extended pages remain independently navigable. Source freshness and warnings remain visible. No ads, paywalls or promotional placements were added.

### Weather-first mobile layout (2 December 2026)
Overview places the location, current temperature and conditions immediately below a compact toolbar. Source status stays inline; detailed freshness opens on demand and automatically expands on stale, cached, delayed or failed data. Official warning links and emergency phone information remain visible below the weather hero, with full disclaimer retained. Forecast uses compact chrome and moves technical source details below the primary outlook. Mobile checks now enforce first-screen placement of the temperature and hero at 320–430px widths. No advertising or new data calls added.

### Consistent Interface Capitalisation (2 December 2026)
Weather condition labels, compact card captions, forecast table headers and buttons use consistent title-style capitalisation while explanatory prose and official source content retain original casing. Source freshness automatically collapses after recovering from an automatically opened degraded state, unless the user has interacted with the disclosure. No data or emergency logic changed.

### Content-First Core Layout (2 December 2026)
All core pages use compact mobile chrome. Radar opens with the map, frame status and playback before provider selection. NSW Hazards prioritises the map, feed status and official warning links. Forecast displays its daily graph before the six-hour summary and has a source disclosure. News and Settings show primary content first. Source attribution, emergency links and controls are retained. Added first-screen layout checks.

### Native Weather Interaction Upgrade (3 December 2026)
Original SVG weather symbols, subtle condition-dependent motion with reduced-motion support, interactive hourly chart and detail cards, selectable daily graph days, a model wind-direction compass, approximate lunar phase/illumination, optional dashboard card order/visibility saved locally, and radar expand/layer shortcuts. All changes reuse the existing weather response. No precise moonrise/moonset calculation, new radar imagery or paid service introduced. Emergency information is not customisable or hideable. Added forecast interaction regression coverage.

### Stage 1 — Source Reliability and Publication Audit (30 December 2026)
Each release publishes a source-health manifest with collection time, run ID and per-feed availability. Settings and System Status show actual publication age. Delayed after 30 minutes; stale after 90 minutes, aligned with emergency display expiry. The GitHub cron offsets are adjusted as a best-effort mitigation, not a guaranteed refresh cadence. Post-deployment diagnostics verify the matching published run and query the public notification health endpoint without sending push. Invalid CAP vertices and degenerate polygons are rejected rather than silently clipped; unexpected nonempty CAP and RSS documents fail closed. Forecast backup requests stop retrying HTTP 401/403/429. No new service costs. Direct emergency collection independent of Pages is not yet deployed; verify Cloudflare access, source permissions, CPU/storage quotas and real device delivery before migration. BOM RSS 403 remains unresolved; no bypass or replacement with unverified publications.

### Desktop Dashboard and Warning Envelope Recovery (31 December 2026)
The overview reuses its existing current-condition and local-hazard cards in a side-by-side layout at 1200px and above, with a full-width hourly strip and compact two-column optional-card grid. Dashboard order/visibility remains device-local; mobile restores the original hazard-card position. All official warning links and source disclosures remain present. Compact supplementary sections retain the original data. CI checks desktop layout at 1280/1440/1920px and dashboard preference persistence. The RFS CAP parser accepts documented blank responses and strictly empty alerts/incidents containers; unexpected markup fails closed with structural diagnostics. The exact previously rejected live envelope was not captured in the old logs; the next run will confirm whether it matches the recognised shapes. BOM access and independent Worker collection remain outstanding. No new provider or hosting costs.

### EDXL Warning Support and Independent Collection Pilot
The Python CAP collector recognises Actual EDXL report/update envelopes with zero content objects and extracts supported embedded CAP records. Unsupported payloads, malformed metadata and test/error distributions remain unavailable. The separate `collector/` Worker pilot uses one free KV namespace and a bounded RFS point-only snapshot per 15-minute cron invocation. It has no production routing, subscription access or push delivery. CI exercises offline pilot tests; Cloudflare deployment, CPU/quota verification, full geometry and CAP/FDR parity remain outstanding. See `docs/COLLECTOR_PILOT.md`. No paid infrastructure is introduced.

### Independent Collector Phase 2 — Three RFS Feeds (31 December 2026)
The verified incident point pilot is expanded in the repository to validated published incident boundaries, known plain-text incident details, NSW fire danger/ban XML, and EDXL/CAP warnings, with staggered 15-minute triggers and independent freshness. Read-only pilot endpoints and aggregate health distinguish incomplete or unavailable data. Schema 2 remains shadow-only, with no production routing or notification changes. Raw local incident update text is preserved; converted updated_at timestamps, live validation and real Cloudflare CPU/quota checks remain outstanding. GitHub Actions exercises pinned XML parser and geometry regressions, and probes collector health after publication. See docs/COLLECTOR_PILOT.md. No paid infrastructure introduced.
