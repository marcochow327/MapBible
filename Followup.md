# Follow-up Improvements

Prioritized follow-up items from the project review. Completed items are checked off; remaining items are recommendations.

## Priority 1: Reliability

- [x] **Fix the Geo.js path case.** The script reference in `index.html` now uses `src/Geo.js`, matching the filename on case-sensitive hosts.
- [x] **Prevent duplicate search handlers.** Reinitialization aborts listeners from the previous search setup, clears pending debounce work, and replaces result click handlers.
- [x] **Make journey animation cleanup complete.** `clearJourney()` now cancels the walker animation through its cancellation function.
- [x] **Clamp journey start indices before reading a point.** Invalid or out-of-range start indices now fall back to the first journey point before it is read.
- [x] **Repair Bible cache lookup.** The Bible cache is now a keyed object, and the verse lookup reads from the actual cached translation structure.

## Priority 2: Offline And Data Safety

- [x] **Define the supported offline experience.** A service worker caches the app shell and Bible JSON; online resources can use cached responses. OpenStreetMap tiles remain online-only and are not prefetched.
- [x] **Correct the local Bible data path.** The four configured translations are packaged under `json/`, and Bible loading falls back to those files when online requests fail.
- [x] **Render data as text or sanitize allowed markup.** Data-backed Bible text and Leaflet labels use text nodes; spreadsheet-derived HTML templates escape values and generated controls use event listeners instead of inline handlers.

## Priority 3: Performance And Maintainability

- [x] **Optimize Bible name and location matching.** Compiled alias matchers are cached until the family or location data changes, and matching uses verse text rather than HTML.
- [x] **Consolidate startup logic.** `src/main.js` now has one application load initializer; obsolete `window.onload` handlers and eager all-translation prefetch were removed.
- [x] **Add focused automated checks.** `tests/priority3.test.js` uses Node's built-in test runner to check script casing, offline cache assets, translation data, HTML escaping, matcher behavior, and startup wiring.
