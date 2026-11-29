# 聖經地理全集

> 探索聖經世界，追蹤先祖與使徒的蹤跡。

## 繁體中文

### 專案簡介

閱讀聖經若只有文字，可能較難產生興趣，也不容易掌握經文中的地理脈絡。本專案以地圖與地點資料作為閱讀輔助，幫助讀者在閱讀聖經時理解相關地點與歷史背景。

### 專案現狀

**Phase 1: Architecture & Build System** ✅ 100% Complete
- Vite + TypeScript setup
- CSS extraction from index.html
- Centralized configuration (config.ts)
- Environment variables
- ESLint + Prettier configuration
- Duplicate removal (getJsonUrl, window.escapeHTML)

**Phase 2: Data Layer Unification** ✅ ~85% Complete
- Consolidated 3 duplicate offline files into single offline-data.json
- Implemented Google Sheets CSV parsing in data-service.ts
- Added exponential backoff with jitter for rate limit handling
- Integrated Zod schema validation with migration functions
- Data service falls back to offline-data.json when Sheets and GitHub fail

**目前實作的功能：**
- Google Sheets CSV 解析與驗證
- 離線備援資料 fallback chain (Sheets → GitHub → offline-data.json)
- Zod schema 驗證與資料遷移
- 離線資料一致性與錯誤處理

### 功能模式

- **完整地圖模式（Full Map Mode）**：在地圖上探索聖經地點。
- **旅程模式（Journey Mode）**：查看聖經人物或事件相關的旅程。
- **勢力範圍模式（Sphere of Influence）**：查看不同時期的勢力範圍。
- **家譜／祖先模式（Family Tree / Ancestor Mode）**：探索人物家譜與祖先關係。
- **聖經閱讀模式（Bible Reading）**：搭配地圖與地點參照閱讀聖經。

- **勢力範圍模式（Sphere of Influence）**：查看不同時期的勢力範圍。
- **家譜／祖先模式（Family Tree / Ancestor Mode）**：探索人物家譜與祖先關係。
- **聖經閱讀模式（Bible Reading）**：搭配地圖與地點參照閱讀聖經。

### 專案架構與資料流程

`index.html` 先載入第三方前端程式庫，再依序載入 `src/` 中的共用工具、離線資料與功能模組，最後載入 `src/main.js`。主程式建立 Leaflet 地圖、管理模式切換與搜尋，並以內建資料先啟動介面，再從 Google 試算表非同步同步地點、旅程和家譜資料；同步失敗時保留離線資料。`src/service-worker.js` 透過根目錄的 `_headers` 設定取得網站根範圍，才能控制整個網站。

地圖地點、旅程站點與家譜人物使用共通的名稱、座標、經文與歷史描述來連接閱讀體驗。`src/bible.js` 載入使用者選取的證本，優先讀取 GitHub 線上版本，失敗時使用 `json/` 本地資料；人物和地點別名索引會在資料更新時重建，供經文標記使用。`src/Geo.js` 呈現分時期勢力範圍，`src/journey.js` 管理旅程路線與站點，`src/family.js` 建立並繪製人物家譜。Service worker 快取應用程式外殼、預設和合本及已成功讀取的線上資源；其他證本在選取後才載入與快取。

### 發佈與離線使用

預定將完成的網站檔案打包為 ZIP，並上傳至 Netlify 發佈。Service worker 會快取網站程式與預設的和合本證本；其他證本會在使用者選取並成功載入後快取。聖經閱讀會先嘗試線上證本，連線失敗時改用本地 JSON。地點、旅程和家譜則有隨專案提供的離線資料。

OpenStreetMap 地圖圖磚不會由本專案預先下載或快取，因此離線時地圖底圖不會顯示。Service worker 需透過 HTTPS 或 localhost 使用，且伺服器必須套用 `_headers` 中的根範圍權限；Netlify 會套用此設定，基本的 `python -m http.server` 不會。直接以 `file://` 開啟 HTML 不支援離線快取。

### 專案檔案

- `index.html`：網站頁面與介面。
- `src/main.js`：主要應用程式邏輯、地圖初始化、模式切換、搜尋與線上資料同步。
- `src/Geo.js`：地理勢力範圍與時間軸功能。
- `src/bible.js`：聖經閱讀、證本載入與人物／地點經文連結。
- `src/family.js`：家譜資料整理、版面配置與互動。
- `src/journey.js`：旅程路線、地圖標記與行進動畫。
- `src/offline-data.json`：統一的離線資料檔案 (原 locations_offline.js, journey_offline.js, family_offline.js 已合併)
- `src/utils.js`：共用 HTML 文字跳脫工具。
- `src/service-worker.js`：網站程式、證本及可快取線上資源的離線快取。
- `_headers`：允許位於 `src/` 的 service worker 控制網站根範圍。
- `json/`：本地聖經證本，供離線閱讀及線上載入失敗時備援。
- `src/utils/validate-sheets.ts`：Zod schema 驗證與遷移函數 (locationSchema, journeyPointSchema, familyPersonSchema)
- `tests/priority3.test.js`：Node.js 內建測試，檢查資源路徑、離線快取、證本資料及搜尋索引。
- `asset/`：地圖背景、favicon、社群分享預覽圖與其他素材。


## English

### Overview

Bible reading can be difficult to engage with when presented only as text, and the geographical context can be hard to follow. This project uses maps and location references to help readers interpret biblical places and better understand the context while reading.

### Project Status

**Phase 1: Architecture & Build System** ✅ 100% Complete
- Vite + TypeScript setup
- CSS extraction from index.html
- Centralized configuration (config.ts)
- Environment variables
- ESLint + Prettier configuration
- Duplicate removal (getJsonUrl, window.escapeHTML)

**Phase 2: Data Layer Unification** ✅ ~85% Complete
- Consolidated 3 duplicate offline files into single offline-data.json
- Implemented Google Sheets CSV parsing in data-service.ts
- Added exponential backoff with jitter for rate limit handling
- Integrated Zod schema validation with migration functions
- Data service falls back to offline-data.json when Sheets and GitHub fail

**Current Implementation:**
- Google Sheets CSV parsing and validation
- Offline fallback chain (Sheets → GitHub → offline-data.json)
- Zod schema validation and data migration functions
- Error handling and offline data consistency

### Modes

- **Full Map Mode**: Explore biblical locations on a map.
- **Journey Mode**: Follow journeys associated with biblical people or events.
- **Sphere of Influence**: Explore areas of influence across different periods.
- **Family Tree / Ancestor Mode**: Explore family trees and ancestral relationships.
- **Bible Reading**: Read the Bible alongside map and location references.

### Architecture And Data Flow

`index.html` loads third-party libraries, then the shared utilities, offline data, and feature modules from `src/`, with `src/main.js` last. The main module initializes the Leaflet map, coordinates mode switching and search, and starts with bundled data before asynchronously syncing locations, journeys, and family records from Google Sheets. If synchronization fails, the bundled offline data remains available. `src/service-worker.js` uses the root `_headers` configuration to request control over the whole site.

Map locations, journey stops, and family members connect through shared names, coordinates, Bible references, and historical descriptions. `src/bible.js` loads the translation selected by the reader, preferring GitHub and falling back to local files in `json/`. Its person/location alias index is rebuilt when source data changes and reused while highlighting verses. `src/Geo.js` renders historical influence areas, `src/journey.js` manages routes and stops, and `src/family.js` builds and draws family trees. The service worker caches the app shell, the default Chinese Union Version, and successfully loaded online resources; other translations are fetched and cached when selected.

### Deployment and Offline Use

The intended release workflow is to package the site as a ZIP and upload it to Netlify. A service worker caches the app shell and the default Chinese Union Version. Other translations are cached after the user selects and successfully loads them. Bible reading tries the online translation first and falls back to local JSON files. Google Sheets data and CDN resources can use cached responses after they have loaded successfully online. Locations, journeys, and family-tree modes also include offline data.

OpenStreetMap tiles are not prefetched or cached, so the map baselayer is unavailable offline. Service workers require HTTPS or localhost, and the server must apply the root-scope permission in `_headers`. Netlify applies this configuration; Python's basic `http.server` does not. Opening the page directly with `file://` does not provide offline caching.

### Project Files

- `index.html`: Website page and interface.
- `src/main.js`: Main application logic, map initialization, mode switching, search, and online data synchronization.
- `src/Geo.js`: Historical influence areas and timeline.
- `src/bible.js`: Bible reading, translation loading, and people/location references.
- `src/family.js`: Family data processing, layout, and interactions.
- `src/journey.js`: Journey routes, map markers, and movement animation.
- `src/offline-data.json`: Unified offline data file (original locations_offline.js, journey_offline.js, family_offline.js consolidated)
- `src/utils.js`: Shared HTML-escaping helper.
- `src/service-worker.js`: Offline caching for the app shell, translations, and eligible online resources.
- `_headers`: Allows the worker in `src/` to control the site root.
- `json/`: Local Bible translations for offline reading and online-load fallback.
- `src/utils/validate-sheets.ts`: Zod schema validation and migration functions (locationSchema, journeyPointSchema, familyPersonSchema)
- `tests/priority3.test.js`: Node.js built-in tests for asset paths, offline cache, translation data, and the search index.
- `asset/`: Map background, favicons, social preview image, and other site assets.

### Tests

Requires Node.js. Run from this directory:

```sh
node --test tests/priority3.test.js
```

### Data Sources and License

Primary online content source: Google Sheets (specific source details and data licensing are to be added).

Project license: To be specified.
### 執行測試

需要安裝 Node.js，然後在此資料夾執行：

```sh
node --test tests/priority3.test.js
```

### 資料來源與授權

主要線上內容來源：Google 試算表（詳細來源與資料授權待補充）。

專案授權：待補充。
