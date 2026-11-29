# 聖經地理全集 / MapBible
> 探索聖經世界，追蹤先祖與使徒的蹤跡。  
> Explore the biblical world and trace the footsteps of patriarchs and apostles.

## 繁體中文
### 專案簡介
閱讀聖經若只有文字，可能較難產生興趣，也不容易掌握經文中的地理脈絡。本專案以地圖與地點資料作為閱讀輔助，幫助讀者在閱讀聖經時理解相關地點、人物關係與歷史背景。

### 專案現狀（重構與開發進度）
本專案已完成從傳統單體架構轉型為 **Vite + TypeScript** 模組化漸進式網頁應用程式（PWA）的核心重構：

- **Phase 1：架構與建置系統** ✅ 已完成
  - 建立 Vite + TypeScript 建置流程、ES Modules 模組化與嚴格型別檢查
  - 從 `index.html` 抽離 1,300+ 行內嵌 CSS 至 `src/styles/`
  - 建立集中式設定檔（`src/config.ts`）與環境變數（`.env`）管理
  - 設定 ESLint + Prettier 程式碼規範，並移除重複全域函式
- **Phase 2：資料層統一** ✅ 已完成
  - 將舊版 `locations_offline.js`、`journey_offline.js`、`family_offline.js` 整併為單一 `src/offline-data.json`
  - 建立統一資料服務（`src/services/data-service.ts`），支援 Google 試算表 CSV 解析、速率限制與指數退避重試（Exponential Backoff）、ETag 條件請求
  - 整合 Zod Schema 資料驗證與舊格式自動遷移（`validate-sheets.ts`）
  - 實作完整離線備援鏈：**Google Sheets → GitHub → 本地 JSON / `offline-data.json`**
- **Phase 3：狀態管理與模組化** ✅ 已完成
  - 建立集中式響應式狀態管理（`src/stores/app-store.ts`）與型別化事件匯流排（`src/event-bus.ts`）
  - 拆分為五大模式控制器（`src/modes/`）與七大可重用 UI 元件（`src/components/`）
- **Phase 4：效能與離線體驗** ✅ 核心完成
  - 導入 Workbox Service Worker v2（應用程式外殼預快取、和合本快取優先、其他譯本 Stale-While-Revalidate、儲存配額管理）
  - 支援依模式延遲載入（Lazy Loading）、長列表虛擬捲動（Virtual Scrolling）與打包體積分析
- **Phase 5：Google 試算表整合強化** ✅ 核心完成
  - 支援 Service Account 驗證設定、試算表結構版本檢查（Schema Versioning）與時間戳記衝突解決（Last-Write-Wins）；管理員同步介面持續完善中
- **Phase 6：開發體驗與品質** ✅ 核心完成（E2E 測試待執行）
  - 完成 ESLint + Prettier + TypeScript Strict Mode、Vitest 單元測試框架與 GitHub Actions CI/CD 自動部署至 Netlify
  - Playwright 端對端（E2E）測試腳本已建立，待執行驗證
- **Phase 7：進階功能增強** 🚧 規劃與開發中
  - 深層連結路由（Deep Linking：`/map/:locationId`、`/journey/:journeyId/:step` 等）
  - 模糊搜尋（Fuse.js）、跨模式搜尋紀錄與分類自動補全
  - 旅程播放控制（速度滑桿、暫停／繼續、循環播放、匯出 GIF／影片）
  - 家譜匯出（PNG／PDF、GEDCOM 格式、分享連結）
  - 聖經閱讀增強（IndexedDB 筆記與畫線標記、讀經計畫、串珠交叉參照）

### 功能模式

- **完整地圖模式（Full Map Mode）**：在地圖上探索聖經地點與歷史背景。
- **旅程模式（Journey Mode）**：查看聖經人物或事件相關的移動路線與站點。
- **勢力範圍模式（Sphere of Influence）**：搭配時間軸查看不同歷史時期的疆域與勢力範圍。
- **家譜／祖先模式（Family Tree / Ancestor Mode）**：探索聖經人物家譜與世代關係。
- **聖經閱讀模式（Bible Reading）**：搭配地圖與地點／人物經文參照閱讀聖經。

### 專案架構與資料流程

`index.html` 作為精簡的應用程式外殼，透過 Vite ES Modules 入口 `src/main.ts` 啟動。主程式初始化響應式狀態庫（`app-store.ts`）、事件匯流排（`event-bus.ts`）、資料服務（`data-service.ts`）與 Leaflet 地圖，先以內建離線資料快速渲染介面，再非同步從 Google 試算表同步最新地點、旅程與家譜資料；若同步失敗則自動降級保留離線資料。

地圖地點、旅程站點與家譜人物透過共通的名稱、座標、經文與歷史描述相互串連。聖經閱讀模組優先讀取線上（GitHub）譯本資料，失敗時自動改用 `json/` 本地資料，並在資料更新時重建人物與地點別名索引供經文高亮標記使用。五大模式控制器（地圖、旅程、勢力範圍、家譜、聖經閱讀）採用模組化架構與按需載入設計。

```text
App Entry (src/main.ts)
  → 初始化 App Store、Event Bus、Service Worker 與 Data Service
    │
    ├─── Data Service（單例資料層）
    │    ├── Google Sheets API / CSV 同步
    │    ├── 聖經譯本載入器（GitHub → 本地 json/）
    │    └── 快取與離線備援（Cache API / offline-data.json）
    │
    ├─── App Store（響應式狀態）
    │    └── Map / Journey / Family / Bible 狀態管理
    │
    └─── Event Bus（型別化事件）
         └── Mode Controllers（五大模式控制器）
              └── UI Components（SearchBox, Sidebar, Timeline, MapMarker, VerseRow, FamilyNode, JourneyNav）
```

### 發佈與離線使用

本專案透過 GitHub Actions CI/CD 流程執行 `npm run build` 打包至 `dist/`，並自動部署至 Netlify。Service Worker 會快取應用程式外殼與預設的和合本譯本；其他譯本會在使用者選取並成功載入後快取。地點、旅程與家譜模式均內建 `src/offline-data.json` 離線資料。

> **離線注意事項**：OpenStreetMap 地圖圖磚不會預先下載，離線時底圖可能無法完整顯示。Service Worker 需在 HTTPS 或 `localhost` 環境下運作，且需透過 `public/_headers` 套用根範圍權限（Netlify 會自動套用）；直接以 `file://` 開啟 HTML 不支援離線快取。

### 專案檔案結構

- `index.html`：精簡網頁外殼與 Vite 模組入口。
- `vite.config.ts` / `tsconfig.json` / `package.json`：Vite 打包、TypeScript 嚴格模式與專案腳本設定。
- `netlify.toml` 與 `public/_headers`、`public/_redirects`：Netlify 部署、路由與 Service Worker 標頭設定。
- `src/main.ts`：應用程式啟動入口、地圖初始化與各模組整合。
- `src/config.ts`：集中式設定（Google Sheets ID、GitHub 來源、譯本對照、模式與時間軸常數）。
- `src/app-store.ts` / `src/event-bus.ts`：集中式狀態管理與事件匯流排。
- `src/services/data-service.ts`：統一資料層、快取、重試與離線備援鏈。
- `src/modes/`：五大模式控制器（`MapModeController`、`JourneyModeController`、`GeoModeController`、`FamilyModeController`、`BibleModeController`）。
- `src/components/`：可重用 UI 元件（`SearchBox`、`Sidebar`、`Timeline`、`MapMarker`、`VerseRow`、`FamilyNode`、`JourneyNav`）。
- `src/styles/`：模組化樣式表（`main.css`、`base.css`、`components.css`、`responsive.css` 與 `modes/*.css`）。
- `src/offline-data.json`：整合後的離線地點、旅程與家譜資料。
- `src/utils/validate-sheets.ts`：Zod Schema 驗證與資料遷移工具。
- `src/sw/service-worker.ts`：Workbox 離線快取與資源策略。
- `json/`：本地聖經譯本 JSON 檔，供離線閱讀與線上載入失敗時備援。
- `tests/`：Vitest 單元測試、Playwright E2E 測試與整合檢查腳本。
- `asset/`：地圖背景、Favicon、社群分享預覽圖等靜態素材。

### 開發與測試指令

需先安裝 Node.js，並在專案根目錄執行：

```bash
# 安裝依賴套件
npm install

# 啟動本機開發伺服器
npm run dev

# 執行單元測試（Vitest）
npm test

# 執行舊版資源與結構測試
node --test tests/priority3.test.js

# 打包正式環境產物至 dist/
npm run build
```

### 資料來源與授權

- **主要線上內容來源**：Google 試算表與 GitHub 聖經譯本資料庫（詳細資料來源與授權資訊待補充）。
- **專案授權**：待補充。

---

## English

### Overview

Bible reading can be difficult to engage with when presented only as text, and the geographical context can be hard to follow. MapBible uses interactive maps, historical timelines, and structured location/genealogy data to help readers interpret biblical places, relationships, and historical context while reading.

### Project Status

The project has completed its core modernization from a legacy monolithic setup to a modular **Vite + TypeScript** Progressive Web App (PWA):

- **Phase 1: Architecture & Build System** ✅ Complete
  - Vite + TypeScript setup with ES Modules, HMR, and strict type safety
  - Extracted 1,300+ lines of inline CSS from `index.html` into modular `src/styles/` files
  - Centralized configuration (`src/config.ts`) and environment variable support (`.env`)
  - Configured ESLint + Prettier and eliminated duplicate global helpers
- **Phase 2: Data Layer Unification** ✅ Complete
  - Consolidated legacy `locations_offline.js`, `journey_offline.js`, and `family_offline.js` into a unified `src/offline-data.json`
  - Built unified `DataService` (`src/services/data-service.ts`) with Google Sheets CSV parsing, rate limiting, exponential backoff with jitter, and ETag/If-Modified-Since conditional requests
  - Integrated Zod schema validation and legacy format migration (`validate-sheets.ts`)
  - Implemented full offline fallback chain: **Google Sheets → GitHub → local JSON / `offline-data.json`**
- **Phase 3: State Management & Modularization** ✅ Complete
  - Implemented reactive state management (`src/stores/app-store.ts`) and a typed Event Bus (`src/event-bus.ts`)
  - Extracted 5 dedicated mode controllers (`src/modes/`) and 7 reusable UI components (`src/components/`)
- **Phase 4: Performance & Offline Experience** ✅ Core Complete
  - Workbox Service Worker v2 with app-shell precaching, cache-first assets, stale-while-revalidate Bible translations, and storage quota management
  - Mode-based lazy loading, virtual scrolling for long lists, and bundle size analysis
- **Phase 5: Google Sheets Integration Hardening** ✅ Core Complete
  - Service Account authentication support, sheet schema versioning checks, and timestamp-based conflict resolution (last-write-wins); admin sync UI in progress
- **Phase 6: Developer Experience & Quality** ✅ Core Complete (E2E Pending Execution)
  - ESLint + Prettier + TypeScript strict mode, Vitest unit tests, and GitHub Actions CI/CD pipeline deploying to Netlify
  - Playwright E2E test suite scaffolded and ready for execution
- **Phase 7: Feature Enhancements** 🚧 Planned / In Progress
  - Deep linking routes (`/map/:locationId`, `/journey/:journeyId/:step`, `/family/:personId`, `/bible/:book/:chapter/:verse`)
  - Fuzzy search (Fuse.js), cross-mode search history sync, and categorized autocomplete
  - Journey playback controls (speed slider, pause/resume, loop, GIF/video export)
  - Family tree export (PNG/PDF, GEDCOM format, shareable links)
  - Bible reading enhancements (IndexedDB notes & highlights, reading plans, cross-references)

### Modes

- **Full Map Mode**: Explore biblical locations and historical context on an interactive map.
- **Journey Mode**: Follow routes and stops associated with biblical figures and events.
- **Sphere of Influence**: Explore historical territories and areas of influence across eras via a timeline.
- **Family Tree / Ancestor Mode**: Explore biblical genealogies and ancestral relationships.
- **Bible Reading**: Read Scripture alongside interactive map, person, and location references.

### Architecture and Data Flow

`index.html` serves as a minimal HTML shell that loads the Vite ES Module entry `src/main.ts`. On startup, the application initializes the reactive store (`app-store.ts`), typed event bus (`event-bus.ts`), `DataService`, and Leaflet map, rendering immediately with bundled offline data while asynchronously syncing locations, journeys, and family records from Google Sheets. If online synchronization fails, bundled offline data remains seamlessly available.

Map locations, journey stops, and family members connect through shared identifiers, coordinates, Scripture references, and historical descriptions. The Bible reader prefers online translations from GitHub and falls back to local files in `json/`, rebuilding person/location alias indexes whenever source data updates.

```text
App Entry (src/main.ts)
  → Initialize App Store, Event Bus, Service Worker & Data Service
    │
    ├─── Data Service (Singleton)
    │    ├── Google Sheets API / CSV Client
    │    ├── Bible Version Loader (GitHub → local json/)
    │    └── Cache & Offline Fallback (Cache API / offline-data.json)
    │
    ├─── App Store (Reactive State)
    │    └── Map / Journey / Family / Bible State
    │
    └─── Event Bus (Typed Events)
         └── Mode Controllers
              └── UI Components (SearchBox, Sidebar, Timeline, MapMarker, VerseRow, FamilyNode, JourneyNav)
```

### Deployment and Offline Use

Production builds run `npm run build` via GitHub Actions CI/CD to output `dist/` and deploy automatically to Netlify. The Service Worker caches the app shell and the default Chinese Union Version; additional translations are cached once selected and loaded online. Location, journey, and family modes include bundled offline data in `src/offline-data.json`.

> **Offline Note**: OpenStreetMap tiles are not prefetched, so basemap tiles may not appear when offline. Service Workers require HTTPS or `localhost` and root-scope headers (`public/_headers`), which Netlify applies automatically; opening HTML directly via `file://` does not support offline caching.

### Project Files

- `index.html`: Minimal application shell and Vite module entry.
- `vite.config.ts` / `tsconfig.json` / `package.json`: Vite build configuration, TypeScript strict settings, and npm scripts.
- `netlify.toml`, `public/_headers`, `public/_redirects`: Netlify deployment, routing, and Service Worker scope headers.
- `src/main.ts`: Application bootstrap, map initialization, and module coordination.
- `src/config.ts`: Centralized configuration (Google Sheets IDs, GitHub repo, Bible versions, modes, timeline bounds).
- `src/app-store.ts` / `src/event-bus.ts`: Reactive state store and typed event bus.
- `src/services/data-service.ts`: Unified data service with caching, retries, and offline fallback chain.
- `src/modes/`: Mode controllers (`MapModeController`, `JourneyModeController`, `GeoModeController`, `FamilyModeController`, `BibleModeController`).
- `src/components/`: Reusable UI components (`SearchBox`, `Sidebar`, `Timeline`, `MapMarker`, `VerseRow`, `FamilyNode`, `JourneyNav`).
- `src/styles/`: Modular CSS stylesheets (`main.css`, `base.css`, `components.css`, `responsive.css`, `modes/*.css`).
- `src/offline-data.json`: Consolidated offline dataset for locations, journeys, and family trees.
- `src/utils/validate-sheets.ts`: Zod schema validation and data migration utilities.
- `src/sw/service-worker.ts`: Workbox offline caching and runtime caching strategies.
- `json/`: Local Bible translation JSON files for offline reading and fallback.
- `tests/`: Vitest unit tests, Playwright E2E tests, and asset/integration checks.
- `asset/`: Map backgrounds, favicons, social preview graphics, and static assets.

### Development & Tests

Requires Node.js. Run from the project root directory:

```bash
# Install dependencies
npm install

# Start local dev server
npm run dev

# Run unit tests (Vitest)
npm test

# Run legacy asset & structure test
node --test tests/priority3.test.js

# Build production bundle to dist/
npm run build
```

### Data Sources and License

- **Primary Online Content Source**: Google Sheets and GitHub Bible datasets (detailed source attribution and data licensing to be added).
- **Project License**: To be specified.