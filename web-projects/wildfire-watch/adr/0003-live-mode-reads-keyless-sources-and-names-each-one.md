# 0003. The live mode reads only keyless sources, and each layer names its source

## Context

The page is public and static. A key in the page is visible to everyone. The design asked for Deepfire, WeatherNext and ELMFIRE, which a static page cannot reach (ADR 0001). A live wildfire map must also not claim more certainty than its sources hold.

## Decision

Use only free sources that need no key:

| Need | Source | Why this one |
|---|---|---|
| Hotspots | NASA FIRMS and EUMETSAT Sentinel-3 (SLSTR), through the feed (ADR 0002) | Both are free, near-real-time and cover all of Europe. Sentinel-3 passes at other hours than most FIRMS satellites |
| Cross-check | Agreement between two satellites, with EUMETSAT MTG as one of them | MTG scans every 10 minutes. The EUMETSAT Data Store needs an account, but the WFS of EUMETView gives the same detections with no key |
| Weather and place search | Open-Meteo | Keyless, CORS, many points in one call |
| Official fire danger | EFFIS Fire Weather Index (WMS tiles) | The European reference scale. Its point query returns no values, so the page shows it as a map layer and keeps its own simple badge, labelled as such |
| Burnt areas | EFFIS WFS, this season | Keyless, CORS, current |
| Protected sites | EEA Natura 2000 (ArcGIS REST) | Keyless, CORS, covers the EU. Asked only for the selected fire |
| Towns | GeoNames, through the feed | Overpass was not reliable enough |

MTG confirms fires; it does not create them. Its pixels are 1 km at the equator and coarser over Europe, and one scan alone is weak evidence. On 21 to 23 December 2026, 6 of the 46 cells that MTG saw once had a FIRMS hotspot within 3 km. Of the 25 cells it saw two or more times, 13 had one. So a place that only MTG saw needs two scans, and it gets a dashed marker in the cross-check layer, never a place in the list of fires. The sample is small and from winter: measure it again in summer before you change the rule.

EUMETSAT gives the confidence as a percentage. The page reads it with the MODIS bands (under 30 low, 80 or more high), so that one colour means one thing.

The licences allow the copy. The EUMETSAT Data Policy lists all derived products as Core Data under CC BY 4.0, and Sentinel-3 data follows the Copernicus terms. Both ask for the credit that the footer shows.

Name the source in every layer label, the legend, the footer and the "Data sources" dialog. State the limits in the page: a hotspot can be a farm burn or a factory; the spread shape is not a fire model; the page is not an official warning service.

## Consequences

- Nobody has to register for a key, and no key can leak.
- A source that needs a key (a FIRMS MAP_KEY for other regions) goes into a GitHub Actions secret and `makeFeed.js`, never into the page.
- Open-Meteo is free for non-commercial use. A commercial use of this page needs its paid plan.
