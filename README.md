# 聖經地理全集 / MapBible

> 探索聖經世界，透過地圖、旅程與人物關係理解經文脈絡。
> Explore the biblical world through maps, journeys, and relationships between people.

## 繁體中文

### 專案簡介

MapBible 是一個以互動地圖輔助閱讀聖經的網頁應用程式。使用者可以探索聖經地點、旅程、歷史勢力範圍及人物族譜，並閱讀多種聖經譯本。

### 主要功能

- **地圖模式**：探索地點、歷史背景及經文參照。
- **旅程模式**：瀏覽聖經人物或事件相關路線與站點。
- **勢力模式**：配合時間軸查看不同時期的歷史疆域。
- **族譜模式**：瀏覽人物及世代關係。
- **聖經研讀**：閱讀和合本、新譯本、KJV 與 BBE，並查看人物或地點標示。

### 架構與離線支援

Vite 將 `index.html` 建置為靜態網站。現行瀏覽器功能仍由傳統 JavaScript 模組執行；`src/` 是執行程式的來源，`json/` 是譯本資料的來源。`prebuild` 和 `pretest` 會透過 `scripts/sync-static-assets.js` 將這些檔案同步至 `public/`。TypeScript 模組可由型別檢查，但尚未取代現行瀏覽器執行入口。

正式 Service Worker 位於 `public/service-worker.js`，Vite 建置時會為每個版本產生獨立的應用程式及譯本快取。安裝時會預先快取應用程式外殼、CUV、KJV，以及地點、旅程和族譜 CSV；NCV、BBE 則在成功載入後快取。參照資料使用以下備援順序：

1. 從 Google Sheets 載入最新資料。
2. 網路失敗時使用先前成功載入的 CacheStorage 副本。
3. 新安裝且離線時使用隨網站發布的 `public/data/` CSV 快照。

執行 `npm run sync:data` 可更新這些 CSV 快照；此命令會下載並驗證已設定的試算表資料。建置本身不會自動下載快照。Service Worker 版本更新會保留參照資料快取；若更新安裝失敗，現有版本仍可繼續使用。重新連線後，瀏覽器才能取得新版網站及快取。

地圖圖磚來自外部 OpenStreetMap 服務，並不保證離線可用；這不影響已快取的應用程式、聖經文字及參照資料。譯本及資料集的來源與再散布條件尚待確認，請勿據此推定其授權。

```text
GitHub 原始碼、譯本與參照資料
  └── Netlify（需連結 GitHub 儲存庫及部署分支）
        └── npm run build → dist/
              ├── 線上：同步資料並更新快取
              └── 離線：Service Worker 提供已快取的網站、譯本與參照資料
```

`netlify.toml` 已設定建置指令 `npm run build` 及發布目錄 `dist`。Netlify 帳戶是否已連結 GitHub，以及推送是否實際觸發部署，需在 Netlify 專案中確認。

### 主要目錄

- `index.html`：網站頁面及目前的 JavaScript 載入入口。
- `src/`：現行 JavaScript 功能、樣式、已型別檢查的 TypeScript 模組及本地前端依賴入口。
- `json/`：四種本地聖經譯本；建置前會同步至 `public/json/`。
- `public/data/`：提供新安裝離線使用的參照 CSV 快照。
- `public/service-worker.js`：正式 Service Worker。
- `scripts/`：同步執行檔案及更新參照資料快照的工具。
- `tests/`：Node.js 測試及 Playwright 瀏覽器端測試。
- `netlify.toml`：Netlify 建置及發布設定。

### 開始使用與檢查

需要 Node.js。在專案根目錄執行：

```bash
npm install
npm run dev
```

若要使用 5500 埠，執行 `npm run dev:5500`，並開啟 `http://127.0.0.1:5500/`。如果 Vite 回報埠號已被佔用，請停止 VS Code Live Server 或選擇其他埠。請使用 Vite 而非 Live Server；Live Server 直接提供原始檔案，無法解析本專案的 npm 模組或 `public/` 資產路徑。

可用的檢查指令：

```bash
npm test
npm run test:e2e
npm run typecheck
npm run lint
npm run format:check
npm run build
```

`npm run test:e2e` 會建置網站並以 Chromium 執行 Playwright 測試；若本機尚未安裝瀏覽器，請先執行 `npx playwright install chromium`。

### 後續實作

目前主要待辦是確認正式 Netlify 部署與 Service Worker 更新、補齊譯本及資料來源和授權資訊，以及評估是否逐步將現行 JavaScript 執行入口遷移至 TypeScript。詳見 [`followup.md`](./followup.md)。

---

## English

### Overview

MapBible is a web application that supports Bible reading with an interactive map. Users can explore biblical locations, journeys, historical territories, and family trees, and read several Bible translations.

### Features

- **Map mode**: Explore locations, historical context, and Scripture references.
- **Journey mode**: Browse routes and stops associated with biblical people and events.
- **Sphere mode**: View historical territories across periods using a timeline.
- **Family mode**: Browse people and generational relationships.
- **Bible study**: Read CUV, NCV, KJV, and BBE, with optional highlighting of people and places.

### Architecture and Offline Support

Vite builds `index.html` into a static website. The active browser features still run through legacy JavaScript modules; `src/` is the runtime source and `json/` is the translation-data source. The `prebuild` and `pretest` hooks use `scripts/sync-static-assets.js` to synchronize these files into `public/`. The TypeScript modules are type-checked but have not replaced the active browser entry point.

The production Service Worker is `public/service-worker.js`. Each build receives separate application and translation caches. Installation precaches the app shell, CUV, KJV, and the location, journey, and family CSV files. NCV and BBE are cached after successful use. Reference data follows this fallback order:

1. Load the latest data from Google Sheets.
2. If the network fails, use the last successful CacheStorage copy.
3. On a fresh offline installation, use the CSV snapshots shipped in `public/data/`.

Run `npm run sync:data` to refresh the CSV snapshots. The command downloads and validates the configured spreadsheet data; the build does not download new snapshots automatically. Service Worker updates preserve the reference-data cache. If an update installation fails, the existing version remains available. The browser must reconnect to receive a new site version and refresh its caches.

Map tiles come from an external OpenStreetMap service and are not guaranteed to work offline. This does not prevent access to the cached app, Bible text, or reference data. The sources and redistribution terms for translations and datasets still need confirmation; do not infer their licenses from this repository.

```text
GitHub source, translations, and reference data
  └── Netlify (requires a linked GitHub repository and deployment branch)
        └── npm run build → dist/
              ├── Online: synchronize data and refresh caches
              └── Offline: Service Worker serves cached app, translations, and references
```

`netlify.toml` sets the build command to `npm run build` and the publish directory to `dist`. Whether the Netlify account is linked to GitHub and whether pushes trigger deployments must be verified in the Netlify project.

### Key Directories

- `index.html`: Website markup and current JavaScript loading entry.
- `src/`: Active JavaScript features, styles, type-checked TypeScript modules, and local front-end dependency entry.
- `json/`: The four local Bible translations, synchronized to `public/json/` before builds.
- `public/data/`: Reference CSV snapshots for fresh offline installations.
- `public/service-worker.js`: Production Service Worker.
- `scripts/`: Runtime/data synchronization utilities.
- `tests/`: Node.js and Playwright browser tests.
- `netlify.toml`: Netlify build and publish settings.

### Getting Started and Checks

Install Node.js, then run these commands from the project root:

```bash
npm install
npm run dev
```

To use port 5500, run `npm run dev:5500` and open `http://127.0.0.1:5500/`. If Vite reports that the port is already in use, stop VS Code Live Server or choose another Vite port. Use Vite rather than Live Server: Live Server serves the source files directly and cannot resolve this project's npm modules or `public/` asset paths.

Available checks:

```bash
npm test
npm run test:e2e
npm run typecheck
npm run lint
npm run format:check
npm run build
```

`npm run test:e2e` builds the site and runs Playwright tests in Chromium. If the browser is not installed locally, run `npx playwright install chromium` first.

### Follow-up Implementation

The main remaining tasks are to verify the live Netlify deployment and Service Worker updates, confirm translation and data sources and licensing, and decide whether to migrate the active JavaScript entry point to TypeScript. See [`followup.md`](./followup.md).
