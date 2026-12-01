# 聖經地理全集 / MapBible

> 探索聖經世界，透過地圖、旅程與人物關係理解經文脈絡。  
> Explore the biblical world through maps, journeys, and relationships between people.

## 繁體中文

### 專案簡介

MapBible 是一個以互動地圖輔助閱讀聖經的網頁應用程式。使用者可以探索聖經地點、查看旅程與歷史勢力範圍、瀏覽人物族譜，並在閱讀多種譯本時參照相關人物與地點。

### 主要功能

- **全地圖模式**：在地圖上探索地點、歷史背景與經文參照。
- **旅程模式**：依序瀏覽聖經人物或事件相關的路線與站點。
- **勢力模式**：配合時間軸查看不同時期的歷史疆域。
- **族譜模式**：瀏覽聖經人物與世代關係。
- **聖經研讀**：閱讀和合本、新譯本、KJV 與 BBE，並切換人物或地點標示。

### 架構與離線目標

#### 目前程式結構

目前瀏覽器由 `index.html` 載入傳統 JavaScript 功能模組；`src/modes/`、`src/components/`、`src/services/` 等 TypeScript 模組尚未完全接入這條執行路徑。Vite 以 `index.html` 為建置入口，`npm run build` 產生 `dist/` 靜態網站。

`index.html` 註冊唯一正式 Service Worker：`public/service-worker.js`；Vite 會將它複製到 `dist/service-worker.js`。安裝時會快取應用程式外殼、CUV 與 KJV；NCV 和 BBE 則在成功載入後按需快取。離線重載及 CUV 閱讀已通過瀏覽器驗證；目前 Google Sheets 的地點、旅程及族譜資料仍未接入離線備援，因此完整離線功能尚未完成。

#### 目標架構

目標是讓使用者至少能在離線時開啟應用程式並閱讀已隨網站發布或已下載快取的聖經譯本。應用程式外殼、閱讀所需資料及基本參照資料應由正式建置提供，並由 Service Worker 快取；地圖圖磚等非閱讀核心資源可列為選擇性離線支援。

```text
GitHub（應用程式原始碼、本地譯本與離線資料）
  └── 推送至 Netlify 已連結的部署分支
        ↓ 自動建置與發布
      Netlify：npm run build → dist/
        ↓ HTTPS 網站
      index.html + JavaScript/CSS + 本地 JSON 資料
        ├── 線上：載入網站、同步可更新資料並更新快取
        └── 離線：Service Worker 提供已快取的應用程式與閱讀資料
```

GitHub 推送可觸發 Netlify 建置與部署；要啟用此流程，Netlify 專案需連結 GitHub 儲存庫，並設定建置指令 `npm run build` 與發布目錄 `dist`。放在 GitHub 並隨建置發布的譯本或資料，會在部署後供使用者取得。若資料只在 Google 試算表更新，該變更不會單靠 GitHub 推送觸發 Netlify 部署，必須另以應用程式線上同步或自動化建置流程處理。

離線可讀的核心資料應避免依賴 CDN 或即時 API。現有地圖圖磚來自外部服務，離線時不保證可用；這不應阻止已快取的聖經文字與基本參照資料繼續閱讀。Service Worker 更新亦需在使用者重新連線後取得新版本，才能更新離線快取。

### 主要目錄

- `index.html`：頁面結構、外部前端資源與目前的 JavaScript 載入入口。
- `src/main.js`、`src/bible.js`、`src/Geo.js`、`src/journey.js`、`src/family.js`：目前的主要 JavaScript 功能模組。
- `src/main.ts`、`src/stores/`、`src/modes/`、`src/components/`：TypeScript 啟動及模組化程式碼，仍待與現行載入路徑整合。
- `src/services/`、`src/utils/`：資料服務、Google 試算表整合及資料驗證工具。
- `src/offline-data.json`：地點、旅程與族譜的離線資料。
- `src/styles/`：應用程式樣式。
- `public/service-worker.js`：唯一正式 Service Worker 原始檔；Vite 會複製到發布目錄根層，供 `index.html` 註冊。
- `json/`：本地聖經譯本資料。
- `asset/`：圖示、地圖背景與分享預覽圖片。
- `tests/`：Node.js 結構測試與 Playwright E2E 測試檔案。

### 開始使用

需要安裝 Node.js，於專案根目錄執行：

```bash
npm install
npx vite
```

Vite 開發伺服器預設會開啟瀏覽器。其他目前可用的檢查指令：

```bash
npm run build
npm test
npm run lint
npm run format:check
```

`npm test` 執行 Node.js 結構測試；Playwright E2E 測試尚未接入統一的測試指令。

### 後續實作方向

建議依下列順序推進，先完成可驗證的離線閱讀與部署流程，再擴充使用者功能：

1. **統一應用程式入口**：將目前由 `index.html` 載入的 JavaScript 功能逐步整合至 Vite／TypeScript 模組，並移除重複或未使用的啟動路徑。
2. **完成離線閱讀**：將必要地點、旅程及族譜資料接入離線備援，並測試非預設譯本離線重載及重新連線更新。
3. **設定 GitHub → Netlify 部署**：連結儲存庫與部署分支，確認 `npm run build`、`dist` 發布目錄及推送後的自動部署。
4. **完成測試工作流程**：設定有效的 `npm test`、單元測試與 Playwright E2E 指令，讓建置及離線閱讀流程可重複驗證。
5. **收斂資料介面**：讓現行功能統一使用資料服務及結構驗證，明確測試 Google 試算表、GitHub 發布資料與本地離線資料之間的更新及備援行為。
6. **補齊來源與授權資訊**：記錄聖經譯本、地圖及其他外部資料的來源、使用條件與專案授權。
7. **再擴充閱讀體驗**：在離線閱讀與部署流程穩定後，評估深層連結、進階搜尋、讀經筆記與標記、讀經計畫，以及旅程和族譜匯出等功能。














---

## English

### Overview

MapBible is a web application that uses interactive maps to support Bible reading. Users can explore biblical locations, follow journeys and historical territories, browse genealogies, and reference related people and places while reading multiple translations.

### Features

- **Full Map**: Explore locations, historical context, and Scripture references on a map.
- **Journey**: Follow routes and stops associated with biblical people and events.
- **Sphere of Influence**: View historical territories across periods using a timeline.
- **Family Tree**: Browse biblical people and generational relationships.
- **Bible Study**: Read the Chinese Union Version, New Chinese Version, KJV, and BBE, with optional highlighting of people and places.

### Architecture and Offline Goal

#### Current Implementation

The browser currently loads the legacy JavaScript feature modules directly from `index.html`; the TypeScript modules in `src/modes/`, `src/components/`, and `src/services/` are not fully connected to this runtime path. Vite uses `index.html` as its build entry, and `npm run build` generates the static site in `dist/`.

`index.html` registers one production Service Worker, `public/service-worker.js`, which Vite copies to `dist/service-worker.js`. Installation caches the app shell, CUV, and KJV; NCV and BBE are cached on successful use. Offline reload and CUV reading have been browser-verified. Google Sheets location, journey, and family data are not yet integrated with an offline fallback, so complete offline functionality remains unfinished.

#### Target Architecture

The goal is to let users open the application and read Bible translations that are bundled with the deployed site or have already been downloaded and cached, even when offline. The app shell, reading content, and essential reference data should be available from the production build and cached by a Service Worker. Map tiles and other non-essential resources can remain optional offline features.

```text
GitHub (application source, local translations, and offline data)
  └── Push to the deployment branch connected to Netlify
        ↓ Automatic build and deployment
      Netlify: npm run build → dist/
        ↓ HTTPS website
      index.html + JavaScript/CSS + local JSON data
        ├── Online: load the site, sync updateable data, and refresh caches
        └── Offline: Service Worker serves the cached app and reading data
```

A push to GitHub can trigger a Netlify build and deployment. To enable this flow, the Netlify site must be connected to the repository and configured with `npm run build` as the build command and `dist` as the publish directory. Translations and data included in the GitHub build become available to users after deployment. Changes made only in Google Sheets do not trigger a Netlify deployment by themselves; they need runtime synchronization or an additional automated build workflow.

Core offline reading data should not depend on a CDN or a live API. Current map tiles come from an external service and are not guaranteed to work offline; this should not prevent users from reading cached Bible text and essential reference data. The Service Worker can receive a new version and refresh offline caches after the user reconnects.

### Key Directories

- `index.html`: Page structure, external front-end assets, and the current JavaScript loading entry.
- `src/main.js`, `src/bible.js`, `src/Geo.js`, `src/journey.js`, `src/family.js`: Main JavaScript feature modules currently loaded by the page.
- `src/main.ts`, `src/stores/`, `src/modes/`, `src/components/`: TypeScript bootstrap and modular code still being integrated with the current loading path.
- `src/services/`, `src/utils/`: Data services, Google Sheets integration, and validation utilities.
- `src/offline-data.json`: Offline locations, journeys, and family data.
- `src/styles/`: Application styles.
- `public/service-worker.js`: the single production Service Worker source, copied by Vite to the root of the publish directory and registered by `index.html`.
- `json/`: Local Bible translation data.
- `asset/`: Icons, map background, and social preview images.
- `tests/`: Node.js structural tests and Playwright E2E test files.

### Getting Started

Install Node.js, then run these commands from the project root:

```bash
npm install
npx vite
```

The Vite development server opens the browser by default. Other available checks:

```bash
npm run build
npm test
npm run lint
npm run format:check
```

`npm test` runs the Node.js structural tests. Playwright E2E tests are not yet wired into a unified test command.

### Follow-up Implementation

The recommended order is to deliver verifiable offline reading and deployment before expanding user-facing features:

1. **Unify the application entry point**: Gradually integrate the JavaScript features currently loaded by `index.html` into the Vite/TypeScript modules, and remove duplicate or unused startup paths.
2. **Deliver offline reading**: Integrate essential location, journey, and family data with the offline fallback, then verify non-default translation reloads and updates after reconnecting.
3. **Configure GitHub-to-Netlify deployment**: Connect the repository and deployment branch, verify the `npm run build` command and `dist` publish directory, and confirm automatic deployment after pushes.
4. **Complete the test workflow**: Configure working `npm test`, unit-test, and Playwright E2E commands so the build and offline reading flow can be verified repeatedly.
5. **Consolidate data access**: Move active features toward a shared data service and schema validation, and test update and fallback behavior across Google Sheets, GitHub-published data, and bundled offline data.
6. **Document sources and licensing**: Record the sources and usage terms for Bible translations, map data, and other external content, along with the project license.
7. **Expand the reading experience**: Once offline reading and deployment are stable, evaluate deep links, advanced search, Bible notes and highlights, reading plans, and journey or family-tree exports.
