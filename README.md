# 聖經地理全集 / MapBible

> 探索聖經世界，透過地圖、旅程與人物關係理解經文脈絡。
> Explore the biblical world through maps, journeys, and relationships between people.

## 繁體中文

### 專案簡介

MapBible 是一個以互動地圖輔助閱讀聖經的網頁應用程式。使用者可以探索聖經地點、旅程、歷史勢力範圍及人物族譜，並閱讀多種聖經譯本。

### 主要功能

- **磐石聖城 3D（預設首頁）**：全螢幕 Three.js 互動場景，以耶路撒冷真實經緯度與海拔比例建構（橄欖山、汲淪溪谷、欣嫩子谷、聖殿山高台、錫安山與俄斐勒山脊，正北朝上）。城牆設有 10 座歷史與古門（大馬士革門、希律門、獅子門、金門、胡爾達門、古水門、糞廠門、錫安門、雅法門、新門），居民會自由進出城門。支援拖曳旋轉、滾輪縮放、點擊 7 座資源設施查看與升級，並可透過選單或地圖按鈕與 2D 耶路撒冷地圖平滑切換。
- **讀經進度、使徒先知與聖經小遊戲**：在讀經畫面勾選已完成章節，追蹤 1,189 章閱讀進度；收集香柏木、石材、他連得、金幣、嗎哪與活水（支援最高 8 小時離線收成），達成章節里程碑即可將聖殿由棚屋升級為金色聖殿、解鎖 17 位聖經人物進駐聖城（具專屬服飾、元素特效與正向信心／幽默廣東話對話），並透過離線聖經小遊戲與經文大綱成就卡獲得額外資源。
- **地圖模式**：探索聖經地點、歷史背景及經文參照；放大至耶路撒冷一帶時可點擊「🏰 進入 3D 聖城」按鈕平滑進入 3D 場景。
- **旅程模式**：瀏覽聖經人物或事件相關路線與站點。
- **勢力模式**：配合時間軸查看不同時期的歷史疆域。
- **族譜模式**：切換路加與馬太家譜，瀏覽人物及世代關係。路加家譜以亞當為主軸起點，馬太家譜以亞伯拉罕為起點。
- **生平模式**：依族譜人物查看簡介、生平內容及可點擊的經文索引，並可切換人物或使用左右滑動瀏覽。
- **聖經研讀**：閱讀和合本、新譯本、KJV 與 BBE，或切換至信息頁查看全書背景、大綱、主題及逐章摘要；經文參照可返回對應章節。
- **系統設定**：可於主選單或側邊欄開啟，管理 Google 雲端進度同步、互動音效與背景琴聲音樂音量、預設介面語言（預設繁體中文／English）與開啟應用程式時的預設首頁。
- **聖經小幫手**：使用 Firebase AI Logic（`gemini-3.5-flash-lite`），搭配本機逐章摘要回答問題並提供可點擊章節參照；經文查找及介面指令仍在本機處理。使用者問題、最近對話及相關摘要會傳送至 Gemini，離線或無法連線時會自動回退至本機摘要搜尋。

### 架構與離線支援

Vite 將 `index.html` 建置為靜態網站。現行瀏覽器功能仍由傳統 JavaScript 模組執行；`src/` 是執行程式的來源，`json/` 是譯本資料的來源。`prebuild` 和 `pretest` 會透過 `scripts/sync-static-assets.js` 將這些檔案同步至 `public/`。TypeScript 模組可由型別檢查，但尚未取代現行瀏覽器執行入口。

正式 Service Worker 位於 `public/service-worker.js`，Vite 建置時會為每個版本產生獨立的應用程式快取。安裝時會預先快取應用程式外殼，以及地點、旅程、族譜和聖經書卷信息 CSV；參照資料使用以下備援順序：

1. 從 Google Sheets 載入最新資料。
2. 網路失敗時使用先前成功載入的 CacheStorage 副本。
3. 新安裝且離線時使用隨網站發布的 `public/data/` CSV 快照。

執行 `npm run sync:data` 可更新這些 CSV 快照；此命令會下載並驗證已設定的試算表資料。建置本身不會自動下載快照。Service Worker 版本更新會保留參照資料快取；若更新安裝失敗，現有版本仍可繼續使用。重新連線後，瀏覽器才能取得新版網站及快取。

主選單底部的「離線存取」核取方塊預設啟用。啟用時，Service Worker 會下載和合本、KJV 及離線底圖；新譯本與 BBE 則在成功開啟後快取。取消勾選會刪除已快取的譯本和底圖，但保留應用程式及參照 CSV 快取。下載狀態會顯示於選單中；首次下載需要網路連線及足夠的瀏覽器儲存空間。

讀經進度與資源會儲存在同源瀏覽器的 `localStorage`（固定鍵 `mapbible-reading-progress`，資料含 schema 版本），而非 Service Worker 的 CacheStorage，因此一般推送新版或更新 Service Worker 不會清除它。設定 Firebase 後，玩家可選擇使用 Google 登入，並以 Firestore 同步進度；未登入時仍可用訪客模式。兩端進度不一致時會要求選擇並備份另一份。Firebase 設定步驟見 [Google 登入與進度同步](docs/firebase-setup.md)。本機資料仍只屬於目前瀏覽器設定檔及網站來源；清除網站資料、換瀏覽器／裝置或更改網域時，可使用已登入的雲端進度延續。

新增地點資料採用 [OpenBible.info Bible Geocoding Data](https://github.com/openbibleinfo/Bible-Geocoding-Data)，依 CC BY 4.0 授權並附來源標示；本專案只採用該資料集標示為 Wikidata 來源的點座標。該資料集另含 ODbL 1.0 的 OpenStreetMap 衍生資料，本次未採用其座標。 [聖經地理資訊網－聖經地名簡介](https://biblegeography.holylight.org.tw/index/condensedbible_list)僅作地名及座標交叉查核，不批次複製其內容。3D 聖城之 PBR 材質貼圖採用 [Poly Haven](https://polyhaven.com/)（CC0-1.0），3D 骨架人物與毛驢模型採用 [Quaternius](https://quaternius.com/)（CC0-1.0），於啟用離線存取時於背景自動快取。

離線底圖使用 Natural Earth 國界資料：50m 全球圖層在地圖初始化時載入，10m 聖經地區圖層則在介面就緒後延遲渲染，或於使用者放大地圖時載入。勾選離線存取時，兩種資料都會快取供離線使用。底圖提供國界與區域色彩，沒有道路及詳細地名；網路可用時，OpenStreetMap 圖磚會顯示在離線底圖之上。OpenStreetMap 標準圖磚服務禁止批次下載供離線使用，因此本專案不預先下載該服務的圖磚，並保留地圖來源標示。執行 `npm run sync:map` 可從 Natural Earth 更新離線地圖資料；Natural Earth 資料屬公有領域。譯本及其他資料集的來源與再散布條件尚待確認，請勿據此推定其授權。更多來源與授權資訊請見應用程式選單中的「致謝與授權」。

```text
GitHub 原始碼、譯本與參照資料
  └── Netlify（需連結 GitHub 儲存庫及部署分支）
        └── npm run build → dist/
              ├── 線上：同步參照資料；勾選離線存取時下載譯本及底圖
              └── 離線：Service Worker 提供網站、已快取譯本、參照資料及底圖
```

`netlify.toml` 已設定建置指令 `npm run build` 及發布目錄 `dist`。Netlify 帳戶是否已連結 GitHub，以及推送是否實際觸發部署，需在 Netlify 專案中確認。

AI 問答由前端透過 Firebase AI Logic（`firebase/ai`，預設模型 `gemini-3.5-flash-lite`）直接呼叫 Google AI，並搭配 Firebase App Check（本機開發使用 debug token，正式環境使用 reCAPTCHA Enterprise）進行驗證。設定方式請在 `.env` 填入 `VITE_FIREBASE_*` 與 `VITE_FIREBASE_APPCHECK_RECAPTCHA_KEY`（詳見 [Google 登入與進度同步](docs/firebase-setup.md)）。若 AI 暫時不可用或離線，聊天會自動回退到本機摘要搜尋。

### 主要目錄

- `index.html`：網站頁面及目前的 JavaScript 載入入口。
- `src/`：現行 JavaScript 功能（`main.js`、`zion-3d-scene.js`、`reading-progress.js`、`bible-minigames.js`、`app-settings.js`、`firebase-progress-sync.js`、`bible.js`、`journey.js`、`Geo.js`、`family.js`、`Bio.js`）、樣式、已型別檢查的 TypeScript 模組及本地前端依賴入口。
- `json/`：四種本地聖經譯本；建置前會同步至 `public/json/`。
- `public/data/`：地點、旅程、族譜和聖經書卷信息 CSV 快照，以及預先快取的 Natural Earth 離線國界資料。
- `public/service-worker.js`：正式 Service Worker。
- `scripts/`：同步執行檔案、參照資料快照及離線地圖資料的工具。
- `tests/`：Node.js 測試及 Playwright 瀏覽器端測試。
- `netlify.toml`：Netlify 建置及發布設定。

### 開始使用與檢查

需要 Node.js。在專案根目錄執行：

```bash
npm install
npm run dev
```

若要使用 5500 埠，請改用以下指令啟動 Vite：

```bash
npm run dev:5500
```

接著開啟 `http://127.0.0.1:5500/`。如果 Vite 回報埠號已被佔用，請停止 VS Code Live Server 或選擇其他埠。請使用 Vite 而非 Live Server；Live Server 直接提供原始檔案，無法解析本專案的 npm 模組或 `public/` 資產路徑。

若要在本機測試 Firebase AI 問答與雲端同步，請在專案根目錄建立已被 `.gitignore` 忽略的 `.env`，填入 `VITE_FIREBASE_API_KEY`、`VITE_FIREBASE_AUTH_DOMAIN`、`VITE_FIREBASE_PROJECT_ID`、`VITE_FIREBASE_APP_ID` 等設定。在 `localhost` / `127.0.0.1` 執行 `npm run dev` 或 `npm run dev:5500` 時，App Check 會自動啟用 debug provider 並於瀏覽器 Console 印出 debug token，請將該 token 註冊至 Firebase Console 的 **App Check -> Apps -> Manage debug tokens**。離線時會自動回退至本機摘要搜尋。請勿把 `.env` 提交至 Git。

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

- **Zion 3D City (default landing page)**: Full-screen Three.js scene projected to real Jerusalem lat/lng and elevation (Mount of Olives, Kidron & Hinnom valleys, Temple Mount plateau, Mount Zion, and Ophel spur, True North up). Features 10 historic and ancient gates (Damascus, Herod's, Lions', Golden, Huldah, ancient Water/Fountain, Dung, Zion, Jaffa, and New Gate) with open archways for residents walking in and out, 7 clickable upgradable resource facilities, orbit/pan/zoom controls, and smooth transitions into and out of the 2D Jerusalem map via the menu or map buttons.
- **Reading Progress, Biblical Figures & Mini-Games**: Track all 1,189 chapters in the Bible reader, gather cedar wood, stone, talents, gold, manna, and living water (with up to 8-hour offline catch-up), upgrade the Sanctuary through chapter milestones into a Golden Temple, unlock 17 biblical figures (with custom attire, elemental VFX, and faithful/playful murmurs), play offline Bible mini-games, and unlock Scripture `Outline` achievements.
- **Map mode**: Explore biblical locations, historical context, and Scripture references; zooming near Jerusalem reveals an **Enter 3D Zion** button to transition into the 3D scene.
- **Journey mode**: Browse routes and stops associated with biblical people and events.
- **Sphere mode**: View historical territories across periods using a timeline.
- **Family mode**: Switch between Luke's and Matthew's genealogies and browse people and generations. Luke's tree starts from Adam; Matthew's starts from Abraham.
- **Bio mode**: Read family members' biographies and follow linked Scripture references. Select people or swipe left and right to browse.
- **Bible study**: Read CUV, NCV, KJV, and BBE, or switch to book information for background, outline, themes, and chapter summaries. Scripture references link back to the relevant passage.
- **Settings**: Manage Google Cloud progress sync, Web Audio sound effects and background harp loop volume, default UI language (`zh-TW` default / `en`), and default landing page (`mapbible-app-settings` in `localStorage`).
- **Bible helper**: Uses Firebase AI Logic (`gemini-3.5-flash-lite`) with local chapter summaries to answer questions and provide clickable chapter references. Scripture lookup and app-mode commands remain local, and offline or failed requests fall back to local summary search.

### Architecture and Offline Support

Vite builds `index.html` into a static website. The active browser features still run through legacy JavaScript modules; `src/` is the runtime source and `json/` is the translation-data source. The `prebuild` and `pretest` hooks use `scripts/sync-static-assets.js` to synchronize these files into `public/`. The TypeScript modules are type-checked but have not replaced the active browser entry point.

The production Service Worker is `public/service-worker.js`. Each build receives a separate application cache. Installation precaches the app shell and the location, journey, family, and Bible information CSV files. Reference data follows this fallback order:

1. Load the latest data from Google Sheets.
2. If the network fails, use the last successful CacheStorage copy.
3. On a fresh offline installation, use the CSV snapshots shipped in `public/data/`.

Run `npm run sync:data` to refresh the CSV snapshots. The command downloads and validates the configured spreadsheet data; the build does not download new snapshots automatically. Service Worker updates preserve the reference-data cache. If an update installation fails, the existing version remains available. The browser must reconnect to receive a new site version and refresh its caches.

The **Offline Access** checkbox at the bottom of the main menu is enabled by default. When enabled, the Service Worker downloads CUV, KJV, and the offline basemap; NCV and BBE are cached after successful use. Unchecking it deletes cached Bible translations and map data while retaining the app shell and reference CSV cache. The menu shows download status; the initial download requires a network connection and sufficient browser storage.

Reading progress and rewards are stored in origin-scoped browser `localStorage` under the stable key `mapbible-reading-progress`, with a schema version. They are separate from Service Worker CacheStorage, so normal app deployments and Service Worker cache updates do not remove them. After Firebase is configured, players can optionally sign in with Google to sync progress through Firestore; guest mode and local saves remain available. Divergent local and cloud progress prompts the player to choose, with a backup of the other copy. See [Google sign-in and progress sync](docs/firebase-setup.md) for setup. Local data remains tied to the current browser profile and site origin; a signed-in cloud copy can be used after clearing site data or switching browsers/devices/domains.

New place records use [OpenBible.info Bible Geocoding Data](https://github.com/openbibleinfo/Bible-Geocoding-Data), licensed under CC BY 4.0 with attribution. This project uses only point coordinates marked as Wikidata-sourced; the dataset also contains OpenStreetMap-derived data under ODbL 1.0, whose coordinates are not used here. [Bible Geography — Condensed Bible Place List](https://biblegeography.holylight.org.tw/index/condensedbible_list) is used only for cross-checking names and coordinates, not for bulk copying. 3D Zion PBR material textures are sourced from [Poly Haven](https://polyhaven.com/) (CC0-1.0) and rigged 3D character/donkey models from [Quaternius](https://quaternius.com/) (CC0-1.0), cached in the background when Offline Access is enabled.

Offline maps use Natural Earth country-boundary data: the 50m global layer loads during map initialization, while the 10m biblical-region layer is rendered after the interface is ready or when the user zooms in. Both datasets are cached for offline use when Offline Access is enabled. They provide country borders and colored territories, not roads or detailed place labels. When online, OpenStreetMap tiles render above this offline base. The standard OpenStreetMap tile service prohibits bulk downloading tiles for offline use, so this project does not prefetch its tiles and keeps the required map attribution visible. Run `npm run sync:map` to refresh the offline map data from Natural Earth, which is public domain. Sources and licensing notes are available in the app’s **Acknowledgements & Licenses** menu item. The sources and redistribution terms for Bible translations still need confirmation; do not infer their licenses from this repository.

```text
GitHub source, translations, and reference data
  └── Netlify (requires a linked GitHub repository and deployment branch)
        └── npm run build → dist/
              ├── Online: synchronize references; download translations and basemap when Offline Access is enabled
              └── Offline: Service Worker serves the app, cached translations, references, and basemap
```

`netlify.toml` sets the build command to `npm run build` and the publish directory to `dist`. Whether the Netlify account is linked to GitHub and whether pushes trigger deployments must be verified in the Netlify project.

AI answers call Google AI directly from the frontend via Firebase AI Logic (`firebase/ai`, default model `gemini-3.5-flash-lite`), protected by Firebase App Check (debug token for local development, reCAPTCHA Enterprise in production). Configure `VITE_FIREBASE_*` and `VITE_FIREBASE_APPCHECK_RECAPTCHA_KEY` in `.env` (see [Google sign-in and progress sync](docs/firebase-setup.md)). When AI is unavailable or offline, chat automatically falls back to local summary search.

### Key Directories

- `index.html`: Website markup and current JavaScript loading entry.
- `src/`: Active JavaScript features (`main.js`, `zion-3d-scene.js`, `reading-progress.js`, `bible-minigames.js`, `app-settings.js`, `firebase-progress-sync.js`, `bible.js`, `journey.js`, `Geo.js`, `family.js`, and `Bio.js`), styles, type-checked TypeScript modules, and local front-end dependency entry.
- `json/`: The four local Bible translations, synchronized to `public/json/` before builds.
- `public/data/`: Location, journey, family, and Bible-information CSV snapshots, plus Natural Earth offline country boundaries.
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

To use port 5500, start Vite with:

```bash
npm run dev:5500
```

Then open `http://127.0.0.1:5500/`. If Vite reports that the port is already in use, stop VS Code Live Server or choose another Vite port. Use Vite rather than Live Server: Live Server serves the source files directly and cannot resolve this project's npm modules or `public/` asset paths.

To test Firebase AI chat and cloud sync locally, create a `.env` file in the project root (ignored by `.gitignore`) with your `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, etc. When running `npm run dev` or `npm run dev:5500` on `localhost` / `127.0.0.1`, App Check automatically enables the debug provider and prints a debug token in the browser console; register it under **App Check -> Apps -> Manage debug tokens** in Firebase Console. Offline requests automatically fall back to local summary search. Never commit `.env`.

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
