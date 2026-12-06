# 聖經地理全集 / MapBible

> 探索聖經世界，透過地圖、旅程與人物關係理解經文脈絡。
> Explore the biblical world through maps, journeys, and relationships between people.

## 繁體中文

### 專案簡介

MapBible 是一個以互動地圖輔助閱讀聖經的網頁應用程式。使用者可以探索聖經地點、旅程、歷史勢力範圍及人物族譜，並閱讀多種聖經譯本。

### 主要功能

- **磐石聖城 3D（預設首頁）**：全螢幕 Three.js 互動場景，以耶路撒冷經緯度與海拔比例建構。設有 10 座可點擊查看資訊的城門（9 座開放通行、金門封閉）、連續城牆、7 座可升級建築及獨立的村民招募設施；居民與聖經人物會在城內活動。支援旋轉、縮放、點擊建築或人物聚焦，以及與 2D 耶路撒冷地圖平滑切換。
- **我的進度與聖經小遊戲**：在讀經畫面按章勾選完成狀態；進度頁整合完成百分比、陪伴時間、最近完成書卷及近期章節。首次完成章節可領取一次性資源，並依閱讀里程碑升級聖殿、解鎖 17 位聖經人物及六座城市設施。食物與活水會隨線上停留時間累積，離線最多補算 8 小時；點擊資源列可查看每小時產量。三種小遊戲、經文大綱成就、人物移動與城內對話讓閱讀進度反映在聖城中。詳細規則見[我的進度指南](docs/progress.md)。
- **地圖模式**：探索聖經地點、歷史背景及經文參照；放大至耶路撒冷一帶時可點擊「🏰 進入 3D 聖城」按鈕平滑進入 3D 場景。
- **旅程模式**：瀏覽聖經人物或事件相關路線與站點。
- **勢力模式**：配合時間軸查看不同時期的歷史疆域。
- **族譜與時間軸模式**：切換路加與馬太家譜瀏覽人物及世代關係（路加家譜以亞當為主軸起點，馬太家譜以亞伯拉罕為起點）；亦可切換至「時間軸」與「在生年齡時間軸」，支援依螢幕寬度動態計算時間刻度、點擊篩選後 1 秒平滑縮放過渡、六大歷史時代與人物群組（彌賽亞主軸、亞倫的後裔、士師、君王、先知、門徒／使徒）雙向篩選，以及白色不透明人物詳情卡（含「首次出現」與「生平」跳轉按鈕）。詳見[時間軸說明](docs/timeline.md)。
- **生平模式**：依族譜人物查看簡介、生平內容、`Source` 資料來源及可點擊的經文索引，人物標題列右上角提供「📖 首次出現」按鈕，並可切換人物或使用左右滑動瀏覽。
- **聖經研讀**：閱讀和合本、新譯本、KJV 與 BBE，或切換至信息頁查看全書背景、大綱、主題及逐章摘要；經文中的人物／地點超連結優先套用 `exclusions` 排除詞檢查，並對所有人物執行 CUV ↔ KJV 雙向跨譯本確認；經文參照可返回對應章節。
- **系統設定**：視窗標題為「系統」，提供「設定」與「鳴謝」分頁；可管理 Google 雲端進度同步、音效與背景琴聲、介面語言及預設首頁。
- **聖經小幫手**：使用 Firebase AI Logic（`gemini-3.5-flash-lite`），搭配本機逐章摘要回答問題並提供可點擊章節參照；經文查找及介面指令仍在本機處理。使用者問題、最近對話及相關摘要會傳送至 Gemini，離線或無法連線時會自動回退至本機摘要搜尋。

### 架構與離線支援

Vite 將 `index.html` 建置為靜態網站。現行瀏覽器功能仍由傳統 JavaScript 模組執行；`src/` 是執行程式的來源，`json/` 是譯本資料的來源。`prebuild` 和 `pretest` 會透過 `scripts/sync-static-assets.js` 將這些檔案同步至 `public/`。TypeScript 模組可由型別檢查，但尚未取代現行瀏覽器執行入口。

正式 Service Worker 位於 `public/service-worker.js`，Vite 建置時會為每個版本產生獨立的應用程式快取。安裝時會預先快取應用程式外殼，以及地點、旅程、族譜、地理勢力和聖經書卷信息 CSV；參照資料使用以下備援順序：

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

聊天問答目前不呼叫 Gemini：排除介面指令與直接經文參照後，會透過多語言語意模型 `Xenova/paraphrase-multilingual-MiniLM-L12-v2` 結合關鍵詞與 IDF 對 Google Sheets 的 `FAQ` CSV 進行混合檢索（無符合條目時回退至本機聖經摘要），依問題情緒切換親切關懷或沉穩語氣、按問題複雜度調整篇幅，並提供熱門問題 chips、2 個動態精簡追問按鈕與分段打字機呈現；核心經文與教義內容嚴格忠於資料來源、不擅自腦補。詳見 [FAQ 欄位參考](docs/FAQ.md)。Firebase AI Logic/App Check 設定仍適用於其他已啟用該服務的功能。

### 主要目錄

- `index.html`：網站頁面及目前的 JavaScript 載入入口。
- `src/`：現行 JavaScript 功能（`main.js`、`zion-3d-scene.js`、`reading-progress.js`、`bible-minigames.js`、`app-settings.js`、`firebase-progress-sync.js`、`bible.js`、`journey.js`、`Geo.js`、`family.js`、`bio.js`）、樣式、已型別檢查的 TypeScript 模組及本地前端依賴入口。
- `json/`：四種本地聖經譯本；建置前會同步至 `public/json/`。
- `public/data/`：地點、旅程、族譜、地理勢力、聖經書卷信息與 FAQ CSV 快照，以及預先快取的 Natural Earth 離線國界資料。
- `public/service-worker.js`：正式 Service Worker。
- `scripts/`：同步執行檔案、參照資料快照及離線地圖資料的工具。
- `tests/`：Node.js 測試及 Playwright 瀏覽器端測試。
- `docs/`：聖經、家譜、時間軸、FAQ、旅程、地點、地理勢力、讀經進度、3D 聖城及 Firebase 設定指南。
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

若要在本機測試 Firebase AI 問答與雲端同步，請在專案根目錄建立已被 `.gitignore` 忽略的 `.env.local`，填入 `VITE_FIREBASE_API_KEY`、`VITE_FIREBASE_AUTH_DOMAIN`、`VITE_FIREBASE_PROJECT_ID`、`VITE_FIREBASE_APP_ID` 等設定。第一次送出 AI 問題時，`localhost` / `127.0.0.1` 會啟用 App Check debug provider，並在瀏覽器開發者工具 Console 印出 debug token。將目前 token 註冊至 Firebase Console 的 **Security -> App Check -> Apps -> 對應 Web app -> Manage debug tokens**；401 或 invalid token 通常表示 token 尚未註冊，或註冊至不同 Web app。正式環境需設定 `VITE_FIREBASE_APPCHECK_RECAPTCHA_KEY`，不可使用 debug token。離線時會自動回退至本機摘要搜尋。請勿把 `.env.local` 提交至 Git。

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

- **Zion 3D City (default landing page)**: Full-screen Three.js scene projected to Jerusalem coordinates and elevation. It has 10 clickable gates (nine open, the Golden Gate sealed), continuous city walls, seven upgradeable buildings plus a separate villager-recruitment facility, and animated residents and biblical figures. Click a gate, building, or figure to focus the camera; orbit, zoom, and transition smoothly to the 2D Jerusalem map.
- **My Progress & Bible Mini-Games**: Check off chapters in the Bible reader and track all 1,189 chapters. The progress page combines completion, companion time, the latest completed book, and recent chapters. First-time chapter rewards, chapter milestones, 17 unlockable biblical figures, six upgradeable city landmarks, capped offline food/water production, and hourly resource-rate notices connect reading to the city. Three mini-games and Scripture-outline achievements provide additional goals. See the [progress guide](docs/progress.md) for exact rules.
- **Map mode**: Explore biblical locations, historical context, and Scripture references; zooming near Jerusalem reveals an **Enter 3D Zion** button to transition into the 3D scene.
- **Journey mode**: Browse routes and stops associated with biblical people and events.
- **Sphere mode**: View historical territories across periods using a timeline.
- **Family & Timeline mode**: Switch between Luke's and Matthew's genealogies (Luke's tree starts from Adam; Matthew's starts from Abraham), or open Timeline and Lifespan Timeline views featuring dynamic horizontal tick intervals, smooth 1-second filter zoom transitions, 6 historical era filters, classifying role-group filters (Messiah Line, Aaron's Descendants, Judges, Kings, Prophets, Disciples/Apostles), and an opaque white person-detail modal with “First Appearance” and “Bio” actions. See the [timeline guide](docs/timeline.md).
- **Bio mode**: Read family members' biographies, `Source` citations, and linked Scripture references, jump directly via the top-right “📖 首次出現” button, and select people or swipe left and right to browse.
- **Bible study**: Read CUV, NCV, KJV, and BBE, or switch to book information for background, outline, themes, and chapter summaries. In-verse person/location linking enforces `exclusions` precedence and bidirectional CUV ↔ KJV cross-version confirmation for all people; Scripture references link back to the relevant passage.
- **Settings**: The dialog is titled “System” and has “Settings” and “Acknowledgements” tabs. Manage Google progress sync, audio, UI language (`zh-TW` / `en`), and the default landing page.
- **Bible helper**: Uses Firebase AI Logic (`gemini-3.5-flash-lite`) with local chapter summaries to answer questions and provide clickable chapter references. Scripture lookup and app-mode commands remain local, and offline or failed requests fall back to local summary search.

### Architecture and Offline Support

Vite builds `index.html` into a static website. The active browser features still run through legacy JavaScript modules; `src/` is the runtime source and `json/` is the translation-data source. The `prebuild` and `pretest` hooks use `scripts/sync-static-assets.js` to synchronize these files into `public/`. The TypeScript modules are type-checked but have not replaced the active browser entry point.

The production Service Worker is `public/service-worker.js`. Each build receives a separate application cache. Installation precaches the app shell and the location, journey, family, geo-timeline, and Bible-information CSV files. Reference data follows this fallback order:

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

Chat questions do not currently call Gemini: after filtering UI commands and direct Bible references, the chatbot ranks the Google Sheets `FAQ` CSV using `Xenova/paraphrase-multilingual-MiniLM-L12-v2` multilingual embeddings + IDF lexical scoring (falling back to local Bible summaries when no FAQ matches). It adapts answer length to question complexity, frames strictly grounded Scripture/doctrinal points with caring or steady openings and an interactive follow-up prompt, updates the recommendation bar to 2 short follow-up questions, and streams answers segment-by-segment. See the [FAQ field reference](docs/FAQ.md) for details. Firebase AI Logic/App Check configuration remains relevant to other features that use that service.

### Key Directories

- `index.html`: Website markup and current JavaScript loading entry.
- `src/`: Active JavaScript features (`main.js`, `zion-3d-scene.js`, `reading-progress.js`, `bible-minigames.js`, `app-settings.js`, `firebase-progress-sync.js`, `bible.js`, `journey.js`, `Geo.js`, `family.js`, and `bio.js`), styles, type-checked TypeScript modules, and local front-end dependency entry.
- `json/`: The four local Bible translations, synchronized to `public/json/` before builds.
- `public/data/`: Location, journey, family, geo-timeline, Bible-information, and FAQ CSV snapshots, plus Natural Earth offline country boundaries.
- `public/service-worker.js`: Production Service Worker.
- `scripts/`: Runtime/data synchronization utilities.
- `tests/`: Node.js and Playwright browser tests.
- `docs/`: Bilingual references for Bible, family, timeline, FAQ, journeys, locations, geo data, progress, Zion 3D, and Firebase setup.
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

To test Firebase AI chat and cloud sync locally, create a `.env.local` file in the project root (ignored by `.gitignore`) with your `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, etc. The first AI request on `localhost` / `127.0.0.1` enables the App Check debug provider and prints a token in the browser developer-tools Console. Register the current token under **Security -> App Check -> Apps -> matching Web app -> Manage debug tokens** in Firebase Console. A 401/invalid-token response usually means the token is not registered or belongs to a different Web app. Production requires `VITE_FIREBASE_APPCHECK_RECAPTCHA_KEY`; never ship a debug token. Offline requests automatically fall back to local summary search. Never commit `.env.local`.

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
