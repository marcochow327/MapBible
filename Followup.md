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

## MapBible Optimization Plan

### Phase 1: Architecture & Build System
- [ ] **1.1** Add Vite + TypeScript setup - ES modules, HMR, type safety, production bundling
- [ ] **1.2** Extract 1,300+ lines inline CSS from index.html → src/styles/*.css (base, components, modes, responsive)
- [ ] **1.3** Convert to ES Modules - Replace `<script src>` loading with `import`/`export`, eliminate global namespace pollution
- [ ] **1.4** Create src/config.ts - All URLs, constants, feature flags (remove hardcoded Google Sheets URLs from main.js)
- [ ] **1.5** Environment variables - .env for Google Sheets IDs, GitHub repo, API keys

### Phase 2: Data Layer Unification
- [ ] **2.1** Build unified Data Service (src/services/data-service.ts) - Single class handling locations, journeys, family, Bible versions with caching, retries, fallback chain (Sheets → GitHub → local → offline)
- [ ] **2.2** Eliminate duplicate offline JS files - Remove locations_offline.js, journey_offline.js, family_offline.js; consolidate to single offline-data.json
- [ ] **2.3** Google Sheets sync optimization - Rate limit handling, exponential backoff, ETag/If-Modified-Since, background sync with service worker, sync status UI
- [ ] **2.4** Type-safe data models - TypeScript interfaces for Location, JourneyPoint, FamilyPerson, BibleBook, BibleVerse
- [ ] **2.5** Data validation & migration - Schema validation (Zod) for Google Sheets data; auto-migrate legacy formats

### Phase 3: State Management & Modularization
- [ ] **3.1** App State Store (src/stores/app-store.ts) - Reactive state for: current mode, map instance, search state, Bible state, UI visibility
- [ ] **3.2** Mode Controllers - Extract each mode: MapModeController, JourneyModeController, GeoModeController, FamilyModeController, BibleModeController
- [ ] **3.3** Component-based UI - Reusable: SearchBox, Sidebar, Timeline, MapMarker, VerseRow, FamilyNode, JourneyNav
- [ ] **3.4** Event Bus - Replace direct function calls (window.highlightFamilyNode, window.startPersonJourney) with typed event system

### Phase 4: Performance & Offline Experience
- [ ] **4.1** Service Worker v2 with Workbox - stale-while-revalidate for Bible translations, cache-first for app shell, background sync for Google Sheets data
- [ ] **4.2** Lazy loading - Code-split by mode; only load Journey/Geo/Family/Bible code when user enters that mode
- [ ] **4.3** Virtual scrolling - For Bible chapter/verse lists and Family Tree (hundreds of nodes)
- [ ] **4.4** Map tile caching option - With storage quota management for offline map viewing
- [ ] **4.5** Bundle analysis - Target < 200KB initial JS, < 50KB CSS; add vite-bundle-analyzer

### Phase 5: Google Sheets Integration Hardening
- [ ] **5.1** OAuth2 / Service Account access - Replace public CSV URLs; avoids rate limits, enables future admin features
- [ ] **5.2** Sheet schema versioning - Version row in each sheet; validate structure on load; migration UI if schema changes
- [ ] **5.3** Admin sync dashboard - Protected page to trigger manual sync, view last sync time, inspect data counts, force refresh
- [ ] **5.4** Conflict resolution - Last-write-wins with timestamp, or merge strategy for non-overlapping fields

### Phase 6: Developer Experience & Quality
- [ ] **6.1** ESLint + Prettier + TypeScript strict mode - Consistent code style enforcement
- [ ] **6.2** Unit tests (Vitest) - Data service, search logic, Bible reference parsing, family tree algorithms, coordinate calculations
- [ ] **6.3** E2E tests (Playwright) - Mode switching, search, journey playback, Bible reading flow
- [ ] **6.4** CI/CD Pipeline - GitHub Actions: lint → typecheck → test → build → deploy to Netlify (with preview deployments)

### Phase 7: Feature Enhancements (Ongoing)
- [ ] **7.1** Deep linking - URL routes: /map/:locationId, /journey/:journeyId/:step, /family/:personId, /bible/:book/:chapter/:verse
- [ ] **7.2** Search improvements - Fuzzy search (Fuse.js), search history sync across modes, autocomplete with categories
- [ ] **7.3** Journey playback controls - Speed slider, pause/resume, loop, export as GIF/video
- [ ] **7.4** Family tree export - PNG/PDF export, GEDCOM export, shareable link
- [ ] **7.5** Bible reading enhancements - Notes/highlights (IndexedDB), reading plans, cross-references

### 📊 Data Flow (Post-Refactor)

```
App Entry (main.ts)
  → Initialize Stores, Router, Service Worker, Data Service
    │
    ├─── Data Service (Singleton)
    │    └── Google Sheets API Client
    │    └── Bible Version Loader
    │    └── Cache Manager (IndexedDB/Cache API)
    │    └── Sync Scheduler (Background)
    │
    ├─── App Store (Reactive State)
    │    └── Map Store
    │    └── Journey Store
    │    └── Family Store
    │    └── Bible Store
    │
    └─── Event Bus (Typed Events)
         └── Mode Controllers (Lazy-loaded)
              ├── MapModeController
              ├── JourneyModeController
              ├── GeoModeController
              ├── FamilyModeController
              └── BibleModeController
                   └── UI Components (Search, Map, Sidebar, Timeline, Tree, etc.)
```

### 📁 Target File Structure

```
MapBible/
├── .github/workflows/ci.yml
├── .env.example
├── index.html                    # Minimal shell only
├── package.json
├── tsconfig.json
├── vite.config.ts
├── netlify.toml
├── public/
│   ├── _headers
│   ├── _redirects
│   └── manifest.webmanifest
├── src/
│   ├── main.ts                   # App bootstrap
│   ├── app-store.ts              # Central state
│   ├── event-bus.ts              # Typed events
│   ├── router.ts                 # Deep linking
│   ├── config.ts                 # All constants
│   ├── styles/
│   │   ├── main.css
│   │   ├── base.css
│   │   ├── components.css
│   │   ├── modes/
│   │   │   ├── map.css
│   │   │   ├── journey.css
│   │   │   ├── geo.css
│   │   │   ├── family.css
│   │   │   └── bible.css
│   │   └── responsive.css
│   ├── models/
│   │   ├── location.ts
│   │   ├── journey.ts
│   │   ├── family.ts
│   │   └── bible.ts
│   ├── services/
│   │   ├── data-service.ts       # Unified data layer
│   │   ├── google-sheets.ts      # Sheets API client
│   │   ├── bible-loader.ts       # Bible version loading
│   │   ├── cache-manager.ts      # IndexedDB/Cache API
│   │   └── sync-scheduler.ts     # Background sync
│   ├── stores/
│   │   ├── map-store.ts
│   │   ├── journey-store.ts
│   │   ├── family-store.ts
│   │   └── bible-store.ts
│   ├── modes/
│   │   ├── MapModeController.ts
│   │   ├── JourneyModeController.ts
│   │   ├── GeoModeController.ts
│   │   ├── FamilyModeController.ts
│   │   └── BibleModeController.ts
│   ├── components/
│   │   ├── SearchBox.ts
│   │   ├── Sidebar.ts
│   │   ├── Timeline.ts
│   │   ├── MapMarker.ts
│   │   ├── VerseRow.ts
│   │   ├── FamilyNode.ts
│   │   └── JourneyNav.ts
│   ├── utils/
│   │   ├── escape-html.ts
│   │   ├── coordinates.ts
│   │   ├── date-utils.ts
│   │   └── fuzzy-search.ts
│   └── sw/
│       └── service-worker.ts     # Workbox config
├── tests/
│   ├── unit/
│   ├── e2e/
│   └── fixtures/
└── scripts/
    ├── generate-offline-data.ts  # Build-time offline data generation
    └── validate-sheets.ts        # Schema validation
```

### ⚡ Quick Wins (Immediate - Start Here)

1. **Extract CSS** from index.html → src/styles/main.css (1-2 hours)
2. **Create config.ts** for all URLs and constants (30 min)
3. **Add ESLint/Prettier** config (30 min)
4. **Remove duplicate getJsonUrl** (duplicated in main.js and bible.js) (15 min)
5. **Remove duplicate window.escapeHTML** definition (15 min)

### 🚀 Recommended Next Steps (Start Immediately)

1. **Set up Vite + TypeScript + extract CSS** (Phase 1 foundation)
2. **Build unified Data Service** with proper fallback chain (Phase 2 core)
3. **Introduce App Store + Event Bus + Mode Controllers** (Phase 3 architecture)
4. **Add CI/CD, basic tests** (Phase 6 quality gate)

### 📈 Estimated Effort

| Phase | Time Estimate | Risk |
|-------|--------------|------|
| Phase 1 (Build & CSS) | 1-2 weeks | Low |
| Phase 2 (Data Layer) | 2-3 weeks | Medium |
| Phase 3 (State & Modules) | 2-3 weeks | Medium |
| Phase 4 (Performance) | 1-2 weeks | Low |
| Phase 5 (Sheets Hardening) | 1-2 weeks | Medium |
| Phase 6 (DX & Quality) | 1-2 weeks | Low |
| Phase 7 (Features) | Ongoing | Low |
| **Total** | **8-16 weeks** | |

### ✅ Success Metrics

- [ ] Initial bundle < 200KB (gzipped)
- [ ] CSS extracted, no inline styles in HTML
- [ ] All Google Sheets data loads with proper fallback chain
- [ ] All 5 modes work identically or better than before
- [ ] TypeScript types cover 95%+ of code
- [ ] CI/CD passing on every PR
- [ ] Offline functional (app shell + Bible text)
- [ ] Deep links work for all modes
- [ ] No console errors on fresh load
