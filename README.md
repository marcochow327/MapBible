# 聖經地理全集 / MapBible

> 探索聖經世界，透過地圖、旅程與人物關係理解經文脈絡。
> Explore the biblical world through maps, journeys, and relationships between people.

## 繁體中文

### 專案簡介

MapBible 是一個以互動地圖輔助閱讀聖經的網頁應用程式。使用者可以探索聖經地點、旅程、歷史勢力範圍及人物族譜，並閱讀多種聖經譯本。

### 主要功能

- **首次使用導覽**：首次進入全地圖、聖城 3D、旅程、勢力、族譜、人物生平或聖經研讀時，逐步標示該頁主要功能。每個模式各自記住完成或跳過的狀態，亦可從系統設定重看。詳見[快速入門](docs/0.%20guide.md)。
- **聖城 3D（地圖優先首頁）**：全螢幕 Three.js 互動場景；所有裝置預設先顯示 2D 地圖，地圖啟動後延遲至瀏覽器閒置時，才透過 [`src/zion-3d-loader.js`](src/zion-3d-loader.js) 背景載入 3D，使用者也可隨時切換。以耶路撒冷經緯度與海拔比例建構，設有 10 座可點擊查看資訊的城門（9 座開放通行、金門封閉）、連續城牆、7 座可升級建築及獨立的村民招募設施；僅按需串流已解鎖的聖經人物 3D 模型。鏡頭內有已解鎖人物時至少顯示一則語錄氣泡；聚焦人物後語錄輪替更頻繁，並優先由該人物發言。支援旋轉、縮放、點擊建築或人物聚焦，以及與 2D 耶路撒冷地圖平滑切換。手機單指從畫布上方 60% 開始拖曳可向任意方向平移；從下方 40% 開始拖曳時會平移，水平滑動也會旋轉場景；雙指縮放／旋轉維持不變。
- **我的進度與聖經小遊戲**：在讀經畫面按章勾選完成狀態；進度頁整合完成百分比、陪伴時間、最近完成書卷及近期章節。首次完成章節可領取一次性資源，並依閱讀里程碑升級聖殿、解鎖 17 位聖經人物及六座城市設施；新角色以可翻開的角色卡依序揭示。食物與活水會隨線上停留時間累積，離線最多補算 8 小時；點擊資源列可查看每小時產量。三種小遊戲、經文大綱成就、人物移動與城內對話讓閱讀進度反映在聖城中。詳細規則見[我的進度指南](docs/1.%20progress.md)。
- **故事模式與回合制戰役**：在聖城子介面遊玩以聖經事件為背景的戰役；目前「過紅海」關卡使用手繪地圖底圖與 CSV 格線邏輯，Script／Map 工作表分別管理劇情規則及地圖結構。關卡目標可用三星任務評估。載入戰場時仍停留在故事頁，按鈕顯示「加載戰場中」。詳見[回合制戰役指南](docs/1.%20Turnbase.md)、[Script 指南](docs/1.%20Script.md)與[Map 指南](docs/1.%20Map.md)。
- **地圖模式**：探索聖經地點、歷史背景及經文參照；地圖底部常駐「🏰 聖城 3D」按鈕，不論目前縮放位置都可進入 3D 場景。
- **旅程模式**：瀏覽聖經人物或事件相關路線與站點。
- **勢力模式**：配合時間軸查看不同時期的歷史疆域。
- **族譜與時間軸模式**：切換路加與馬太家譜瀏覽人物及世代關係（路加家譜以亞當為主軸起點，馬太家譜以亞伯拉罕為起點）；亦可切換至「時間軸」與「在生年齡時間軸」，支援依螢幕寬度動態計算時間刻度、點擊篩選後 1 秒平滑縮放過渡、六大歷史時代與人物群組（彌賽亞主軸、亞倫的後裔、士師、君王、先知、門徒／使徒）雙向篩選，以及白色不透明人物詳情卡（含「首次出現」與「生平」跳轉按鈕）。詳見[時間軸說明](docs/1.%20timeline.md)。
- **生平模式**：依族譜人物查看簡介、生平內容、`Source` 資料來源及可點擊的經文索引，人物標題列右上角提供「📖 首次出現」按鈕，並可切換人物或使用左右滑動瀏覽。
<<<<<<< Updated upstream
- **聖經研讀**：閱讀和合本（CUV）、KJV、BBE、WEB 及 WLC／OpenGNT 原文，或切換至信息頁查看全書背景、大綱、主題及逐章摘要；單章閱讀與跨譯本錨點驗證改為按書卷載入拆分後的 `public/json/books/<version>/<bookId>.json`，經文中的人物／地點超連結優先套用 `exclusions` 排除詞檢查，並對所有人物執行 CUV ↔ KJV 雙向跨譯本確認；經文參照可返回對應章節。
=======
- **聖經研讀**：閱讀和合本、KJV、BBE 與 WEB，或切換至信息頁查看全書背景、大綱、主題及逐章摘要；經文中的人物／地點超連結優先套用 `exclusions` 排除詞檢查，並對所有人物執行 CUV ↔ KJV 雙向跨譯本確認；經文參照可返回對應章節。
>>>>>>> Stashed changes
- **系統設定**：視窗標題為「系統」，提供「設定」與「鳴謝」分頁；可管理 Google 雲端進度同步、音效與背景琴聲、介面語言及預設首頁。
- **聖經小幫手**：排除介面指令與直接經文參照後，透過本機多語言語意模型 `Xenova/paraphrase-multilingual-MiniLM-L12-v2` 結合關鍵詞與 IDF 檢索 `FAQ` CSV（無符合條目時回退至本機聖經摘要），並可透過 OpenRouter 免費模型代理進行對話；經文查找及介面指令仍在本機處理。

### 架構與離線支援

Vite 將 `index.html` 建置為靜態網站。`src/` 是執行程式的來源，`json/` 是譯本資料的來源。`prebuild` 和 `pretest` 會透過 `scripts/sync-static-assets.js` 將既有靜態腳本與譯本同步至 `public/`，同時按書卷拆分產生 `public/json/books/<version>/<bookId>.json`；故事模式的 React／TypeScript 戰役則由 Vite 打包。戰役在玩家首次啟動時才動態載入；Script／Map 已發布 CSV 是線上來源，`public/data/script.csv` 和 `public/data/map.csv` 是隨網站部署的備援快照，使用 `npm run sync:campaign-data` 同步。

正式 Service Worker 位於 `public/service-worker.js`，採四階段漸進快取：安裝時僅預先快取應用程式外殼與 `locations.csv`；其餘參照資料（旅程、族譜、地理勢力、聖經書卷信息與 FAQ CSV）於首次使用時按需快取，並依以下備援順序運作：

1. 從 Google Sheets 載入最新資料。
2. 網路失敗時使用先前成功載入的 CacheStorage 副本。
3. 新安裝且離線時使用隨網站發布的 `public/data/` CSV 快照。

執行 `npm run sync:data` 可更新這些 CSV 快照；此命令會下載並驗證已設定的試算表資料。建置本身不會自動下載快照。Service Worker 版本更新會保留參照資料快取；若更新安裝失敗，現有版本仍可繼續使用。重新連線後，瀏覽器才能取得新版網站及快取。

<<<<<<< Updated upstream
系統設定內的「離線存取」在桌機寬頻環境預設啟用，在手機、低階或省流量網路預設由使用者按需手動開啟。啟用時，Service Worker 會檢查剩餘儲存空間並下載和合本、KJV、簡化後之離線底圖、其餘參照資料與 3D 基礎景觀貼圖／樹木／毛驢；BBE、WEB 與已解鎖的 3D 人物 `.glb` 則在使用時於執行期自動快取。取消勾選會刪除離線快取內容。效能預算與資產製作規範請見[效能與資產 SOP](docs/0.%20Optimization.md)。
=======
系統設定內的「離線存取」在桌機寬頻環境預設啟用，在手機、低階或省流量網路預設由使用者按需手動開啟。啟用時，Service Worker 會檢查剩餘儲存空間並下載和合本、KJV、簡化後之離線底圖、其餘參照資料、45 個解鎖角色卡 `.glb` 模型與 3D 基礎景觀貼圖／樹木／毛驢；BBE、WEB 與手持道具 `.glb` 則在使用時於執行期自動快取。取消勾選會刪除離線快取內容。效能預算與資產製作規範請見[效能與資產 SOP](docs/0.%20Optimization.md)。
>>>>>>> Stashed changes

讀經進度與資源會儲存在同源瀏覽器的 `localStorage`（固定鍵 `mapbible-reading-progress`，資料含 schema 版本），而非 Service Worker 的 CacheStorage，因此一般推送新版或更新 Service Worker 不會清除它。設定 Firebase 後，玩家可選擇使用 Google 登入，並以 Firestore 同步進度；未登入時仍可用訪客模式。兩端進度不一致時會要求選擇並備份另一份。Firebase 設定步驟見 [Google 登入與進度同步](docs/2.%20firebase-setup.md)。本機資料仍只屬於目前瀏覽器設定檔及網站來源；清除網站資料、換瀏覽器／裝置或更改網域時，可使用已登入的雲端進度延續。

新增地點資料採用 [OpenBible.info Bible Geocoding Data](https://github.com/openbibleinfo/Bible-Geocoding-Data)，依 CC BY 4.0 授權並附來源標示；本專案只採用該資料集標示為 Wikidata 來源的點座標。該資料集另含 ODbL 1.0 的 OpenStreetMap 衍生資料，本次未採用其座標。 [聖經地理資訊網－聖經地名簡介](https://biblegeography.holylight.org.tw/index/condensedbible_list)僅作地名及座標交叉查核，不批次複製其內容。3D 聖城之 PBR 材質貼圖採用 [Poly Haven](https://polyhaven.com/)（CC0-1.0），3D 骨架人物與毛驢模型採用 [Quaternius](https://quaternius.com/)（CC0-1.0），於啟用離線存取時於背景自動快取。本專案原始碼採用 MIT 授權，詳見 [`LICENSE`](./LICENSE)。

地圖類型選單只保留三種樣式，依序為「衛星地圖」（線上 Esri World Imagery；離線使用快取的 NASA GIBS MODIS Terra）、「地形地圖」（Natural Earth）及「街道地圖」（OpenStreetMap）。衛星地圖是預設底圖；啟用離線存取時會下載聖經地區 NASA GIBS 0–8 級圖磚作離線備援，繼續放大時沿用第 8 級圖磚。線上衛星圖層保留精簡 Esri 來源署名，離線 NASA GIBS 與街道 OpenStreetMap 也依目前圖層顯示來源；Natural Earth 與 Leaflet 授權列於「設定 → 鳴謝」。離線備援固定使用 2026-11-20 快照；街道圖磚僅在連線時載入。地形地圖仍可手動選擇；其 50m 全球國界在地圖顯示時載入，區域地形陰影、10m 國界、主要河流／湖泊及城市標籤則延遲載入。執行 `npm run sync:map` 可更新 Natural Earth 向量資料；執行 `npm run sync:map-relief` 可更新區域地形圖（需要 Python 與 Pillow）。Natural Earth 資料屬公有領域。更多來源與授權資訊請見 [`LICENSE`](./LICENSE) 與應用程式選單中的「致謝與授權」。

```text
GitHub 原始碼、譯本與參照資料
  └── Netlify（需連結 GitHub 儲存庫及部署分支）
        └── npm run build → dist/
              ├── 線上：同步參照資料；勾選離線存取時下載譯本及底圖
              └── 離線：Service Worker 提供網站、已快取譯本、參照資料及底圖
```

`netlify.toml` 已設定建置指令 `npm run build` 及發布目錄 `dist`。Netlify 帳戶是否已連結 GitHub，以及推送是否實際觸發部署，需在 Netlify 專案中確認。

### 接收「改善建議」

主選單的「改善建議」可提交文字、選填的模式分類及一張選填照片（JPG／PNG／WebP，最多 5 MiB），不需要登入。Netlify Forms 會保留經驗證的提交，不會寫入公開 FAQ；設定完成後，新提交亦會由 Netlify Function 同步到私人 Google 試算表的 `Feedback` 分頁。

1. 在 Netlify 專案的 **Forms** 啟用 **Form detection**，然後重新部署。
2. 開啟 **Forms → Submission notifications → Add notification**，建立 `site-feedback` 的 **Email notification**，填入收件電郵，並依提示完成驗證。
3. 從已部署的網站提交一筆不含私人資料的測試建議，確認 **Forms → site-feedback** 有收到內容與照片連結，並檢查通知電郵。電郵不會直接附上照片檔。

僅使用 Vite 預覽時，Netlify 不會處理表單。詳見 [Netlify Forms 設定](https://docs.netlify.com/manage/forms/setup/)及[通知設定](https://docs.netlify.com/manage/forms/notifications/)。

若要把經 Netlify 驗證的新回饋自動寫入私人的 Google 試算表 `Feedback` 分頁，請依照[回饋同步設定](docs/0.%20feedback.md)。同步使用 `netlify/functions/submission-created.mjs`；不需要在 **Forms → Submission notifications** 設定 webhook。設定 Apps Script 與 Netlify 的伺服器環境變數後，必須重新部署才會生效。僅收到 Netlify Forms 成功訊息不代表試算表同步成功；舊提交不會自動補匯。

聊天問答目前不呼叫 Gemini：排除介面指令與直接經文參照後，會透過多語言語意模型 `Xenova/paraphrase-multilingual-MiniLM-L12-v2` 結合關鍵詞與 IDF 對 Google Sheets 的 `FAQ` CSV 進行混合檢索（無符合條目時回退至本機聖經摘要），依問題情緒切換親切關懷或沉穩語氣、按問題複雜度調整篇幅，並提供熱門問題 chips、2 個動態精簡追問按鈕與分段打字機呈現；核心經文與教義內容嚴格忠於資料來源、不擅自腦補。詳見 [FAQ 欄位參考](docs/1.%20FAQ.md)。Firebase AI Logic/App Check 設定仍適用於其他已啟用該服務的功能。

### 主要目錄

- `index.html`：網站頁面及目前的 JavaScript 載入入口。
- `src/`：現行 JavaScript 功能（`main.js`、`zion-3d-loader.js`、`zion-3d-scene.js`、`reading-progress.js`、`bible-minigames.js`、`app-settings.js`、`firebase-progress-sync.js`、`bible.js`、`journey.js`、`Geo.js`、`family.js`、`Bio.js`）、樣式、已型別檢查的 TypeScript 模組及本地前端依賴入口。
<<<<<<< Updated upstream
- `json/`：10 個本地 JSON 資料檔（包含 CUV、KJV、BBE、WEB 聖經譯本、WLC／OGNT 原文經文、Strong's 字典映射與介面翻譯資料）；建置前會同步至 `public/json/` 並按書卷拆分產生 `public/json/books/<version>/<bookId>.json`。
=======
- `json/`：10 個本地 JSON 資料檔（包含 CUV、KJV、BBE、WEB 聖經譯本、WLC／OGNT 原文經文、Strong's 字典映射與介面翻譯資料）；建置前會同步至 `public/json/`。
>>>>>>> Stashed changes
- `public/data/`：地點、旅程、族譜、地理勢力、聖經書卷信息與 FAQ CSV 快照，以及預先快取的 Natural Earth 離線國界資料。
- `public/service-worker.js`：正式 Service Worker。
- `scripts/`：同步執行檔案、參照資料快照及離線地圖資料的工具。
- `tests/`：Node.js 測試及 Playwright 瀏覽器端測試。
- `docs/`：聖經、家譜、時間軸、FAQ、旅程、地點、地理勢力、讀經進度、3D 聖城及 Firebase 設定指南；**AI 與開發者請先讀 [`docs/0. directory.md`](docs/0.%20directory.md)** 依領域轉跳至對應 `.md` 與 `.js` / `.json` / `.csv` 檔案。
- `netlify.toml`：Netlify 建置及發布設定。

#### 文件索引（依層級分類：先看 `0. directory.md` 再轉向各 `.md` 與程式碼）

> AI 快速路由入口：[`architecture.md`](./architecture.md)｜[`docs/0. directory.md`](docs/0.%20directory.md)｜專案待辦追蹤：[`followup.md`](./followup.md)

- **Level `0.`（全專案總覽）**
  - [`architecture.md`](./architecture.md)：系統架構、檔案職責、防回歸護欄與關鍵變更紀錄（修改前必讀）
  - [`docs/0. directory.md`](docs/0.%20directory.md)：文件導覽總樞（任務 → `.md` → `.js` / `.json` / `.csv` / 腳本 / 測試）
  - [`docs/0. Optimization.md`](docs/0.%20Optimization.md)：效能、RAM 與 4 階段載入 SOP（[`src/app-settings.js`](src/app-settings.js)、[`src/zion-3d-loader.js`](src/zion-3d-loader.js)、[`public/service-worker.js`](public/service-worker.js)）
  - [`docs/0. reference-data-progress.md`](docs/0.%20reference-data-progress.md)：Google Sheets 參照資料與離線快照（[`scripts/sync-reference-data.js`](scripts/sync-reference-data.js)、[`src/offline-data.json`](src/offline-data.json)）
  - [`docs/0. render.md`](docs/0.%20render.md)：3D 渲染基準與畫質檔位規格（[`src/app-settings.js`](src/app-settings.js)、[`src/zion-3d-scene.js`](src/zion-3d-scene.js)）
- **Level `1.`（單一子單元／頁面）**
  - [`docs/1. bible.md`](docs/1.%20bible.md)：聖經書卷與譯本（[`src/bible.js`](src/bible.js)、[`public/data/bible.csv`](public/data/bible.csv)、`json/*.json`）
  - [`docs/1. character.md`](docs/1.%20character.md)：人物傳記、3D 角色與聖城語錄氣泡（[`src/Bio.js`](src/Bio.js)、[`src/zion-3d-scene.js`](src/zion-3d-scene.js)、[`src/reading-progress.js`](src/reading-progress.js)）
  - [`docs/1. family.md`](docs/1.%20family.md)：耶穌家譜樹（[`src/family.js`](src/family.js)、[`public/data/family.csv`](public/data/family.csv)）
  - [`docs/1. FAQ.md`](docs/1.%20FAQ.md)：FAQ 與本機語意聊天（[`src/bible-chatbot.js`](src/bible-chatbot.js)、[`src/bible-chat-model.js`](src/bible-chat-model.js)、[`src/bible-chat-persona.js`](src/bible-chat-persona.js)、[`public/data/faq.csv`](public/data/faq.csv)）
  - [`docs/1. geo.md`](docs/1.%20geo.md)：地理勢力與時期疆界（[`src/Geo.js`](src/Geo.js)、[`public/data/geo.csv`](public/data/geo.csv)、[`public/data/geo-coordinates.csv`](public/data/geo-coordinates.csv)）
  - [`docs/1. journey.md`](docs/1.%20journey.md)：聖經旅程與路線（[`src/journey.js`](src/journey.js)、[`public/data/journeys.csv`](public/data/journeys.csv)）
  - [`docs/1. locations.md`](docs/1.%20locations.md)：地圖地點座標（[`src/main.js`](src/main.js)、[`public/data/locations.csv`](public/data/locations.csv)）
  - [`docs/1. progress.md`](docs/1.%20progress.md)：讀經進度、人物解鎖與小遊戲（[`src/reading-progress.js`](src/reading-progress.js)、[`src/zion-3d-scene.js`](src/zion-3d-scene.js)、[`src/bible-minigames.js`](src/bible-minigames.js)）
  - [`docs/1. Script.md`](docs/1.%20Script.md)：戰役劇情、規則、事件、任務與線上發布（[`src/exodus/scriptLoader.ts`](src/exodus/scriptLoader.ts)、[`public/data/script.csv`](public/data/script.csv)）
  - [`docs/1. Map.md`](docs/1.%20Map.md)：戰役格線、地形、地標與底圖資產（[`src/exodus/GameCanvas.tsx`](src/exodus/GameCanvas.tsx)、[`public/data/map.csv`](public/data/map.csv)、[`public/assets/maps/exodus_hand_map.jpg`](public/assets/maps/exodus_hand_map.jpg)）
  - [`docs/1.%20Turnbase.md`](docs/1.%20Turnbase.md)：故事模式載入流程、戰役架構、藝術底圖與格線邏輯（[`src/turnbased-game-loader.js`](src/turnbased-game-loader.js)、[`src/exodus/Campaign.tsx`](src/exodus/Campaign.tsx)）
  - [`docs/1. terrain.md`](docs/1.%20terrain.md)：3D 錫安聖城地形與建築（[`src/zion-3d-scene.js`](src/zion-3d-scene.js)、[`src/zion-3d-loader.js`](src/zion-3d-loader.js)）
  - [`docs/1. timeline.md`](docs/1.%20timeline.md)：聖經事件時間軸（[`src/main.js`](src/main.js)、[`src/utils.js`](src/utils.js)）
- **Level `2.`（支援功能／雲端／交接）**
  - [`docs/2. animation.md`](docs/2.%20animation.md)：角色圖鑑共用動畫、I-Pose 與解鎖卡翻牌火花特效（[`src/character-animation.js`](src/character-animation.js)、[`src/tcg-glb-preview.js`](src/tcg-glb-preview.js)）
  - [`docs/2. ai-assistant-handoff.md`](docs/2.%20ai-assistant-handoff.md)：AI 助理開發交接與核心索引（[`index.html`](index.html)、[`src/main.js`](src/main.js)、[`tests/priority3.test.js`](tests/priority3.test.js)）
  - [`docs/2. firebase-setup.md`](docs/2.%20firebase-setup.md)：Firebase 同步、App Check 與部署（[`src/firebase-progress-sync.js`](src/firebase-progress-sync.js)、[`netlify.toml`](netlify.toml)）

### 開始使用與檢查

需要 Node.js 22.18 或更新版本。在專案根目錄執行：

```bash
npm install
npm run dev
```

若要使用 5500 埠，請改用以下指令啟動 Vite：

```bash
npm run dev:5500
```

接著開啟 `http://127.0.0.1:5500/`。如果 Vite 回報埠號已被佔用，請停止 VS Code Live Server 或選擇其他埠。請使用 Vite 而非 Live Server；Live Server 直接提供原始檔案，無法解析本專案的 npm 模組或 `public/` 資產路徑。

若要在本機測試 OpenRouter 聊天代理，請先在 OpenRouter 撤銷任何曾公開的金鑰，再將新金鑰設為未提交至 Git 的 `OPENROUTER_API_KEY`，並執行 `npm run dev:netlify`；此命令會同時啟動 Vite 與 Netlify Functions，請開啟 `http://localhost:5500/`。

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

若要在 iPhone 上透過同一 Wi-Fi 測試開發版，請在電腦執行：

```bash
npm run dev -- --host --bypass-lock
```

確認 iPhone 與電腦連至同一 Wi-Fi，並在 iPhone 開啟 Vite 終端機顯示的 `Network` 網址；請勿使用 `127.0.0.1`。若要測試 Google 雲端同步，仍需先設定 `.env.local` 中的 Firebase 設定。

`npm run test:e2e` 會建置網站並以 Chromium 執行 Playwright 測試；若本機尚未安裝瀏覽器，請先執行 `npx playwright install chromium`。

### 後續實作

已完成之程式庫與離線優化項目已整理於上方各節及 [`docs/0. Optimization.md`](docs/0.%20Optimization.md)；目前主要待辦是確認正式 Netlify 部署與 Service Worker 更新、補齊譯本及資料來源與授權資訊，以及評估是否逐步將現行 JavaScript 執行入口遷移至 TypeScript 或按書卷拆分譯本 JSON。詳見 [`followup.md`](./followup.md)。

---

## English

### Overview

MapBible is a web application that supports Bible reading with an interactive map. Users can explore biblical locations, journeys, historical territories, and family trees, and read several Bible translations.

### Features

- **Holy City 3D (map-first landing page)**: All devices open in the 2D Map by default. After the map has been visible for a few seconds, the Three.js scene is preloaded during browser idle time via `src/zion-3d-loader.js`; users can switch to 3D anytime. Projected to Jerusalem coordinates and elevation, featuring 10 clickable gates, continuous city walls, seven upgradeable buildings, villager recruitment, and unlocked-only streaming 3D biblical figures. On touch devices, single-finger drags starting in the upper 60% pan in any direction; drags starting in the lower 40% pan, with horizontal movement also rotating the scene. Two-finger dolly/rotation is unchanged.
- **My Progress & Bible Mini-Games**: Check off chapters in the Bible reader and track all 1,189 chapters. The progress page combines completion, companion time, the latest completed book, and recent chapters. First-time chapter rewards, chapter milestones, 17 unlockable biblical figures, six upgradeable city landmarks, capped offline food/water production, and hourly resource-rate notices connect reading to the city. Three mini-games and Scripture-outline achievements provide additional goals. See the [progress guide](docs/1.%20progress.md) for exact rules.
- **Story Mode & Turn-Based Campaigns**: Play Bible stories from the Zion sub-interface. The current “Crossing the Red Sea” campaign uses hand-drawn map artwork with CSV-defined grid and terrain logic; Script and Map sheets manage narrative/rules and map structure separately. Mission objectives can award up to three stars. While the battlefield loads, Story Mode remains visible and the launch button reads **加載戰場中**. See the [turn-based story guide](docs/1.%20Turnbase.md), [Script guide](docs/1.%20Script.md), and [Map guide](docs/1.%20Map.md).
- **Map mode**: Explore biblical locations, historical context, and Scripture references; a persistent **Holy City 3D** button stays at the bottom of the map, regardless of zoom.
- **Journey mode**: Browse routes and stops associated with biblical people and events.
- **Sphere mode**: View historical territories across periods using a timeline.
- **Family & Timeline mode**: Switch between Luke's and Matthew's genealogies (Luke's tree starts from Adam; Matthew's starts from Abraham), or open Timeline and Lifespan Timeline views featuring dynamic horizontal tick intervals, smooth 1-second filter zoom transitions, 6 historical era filters, classifying role-group filters (Messiah Line, Aaron's Descendants, Judges, Kings, Prophets, Disciples/Apostles), and an opaque white person-detail modal with “First Appearance” and “Bio” actions. See the [timeline guide](docs/1.%20timeline.md).
- **Bio mode**: Read family members' biographies, `Source` citations, and linked Scripture references, jump directly via the top-right “📖 首次出現” button, and select people or swipe left and right to browse.
- **Bible study**: Read CUV, KJV, BBE, and WEB, or switch to book information for background, outline, themes, and chapter summaries. In-verse person/location linking enforces `exclusions` precedence and bidirectional CUV ↔ KJV cross-version confirmation for all people; Scripture references link back to the relevant passage.
- **Settings**: The dialog is titled “System” and has “Settings” and “Acknowledgements” tabs. Manage Google progress sync, audio, UI language (`zh-TW` / `en`), and the default landing page. The bottom-left version is `v1.0.<Git commit count>` for the deployed commit; redeploying the same commit keeps the same version.
- **Bible helper**: After filtering UI commands and direct Scripture references, ranks the `FAQ` CSV using the local multilingual semantic model `Xenova/paraphrase-multilingual-MiniLM-L12-v2` + IDF lexical scoring (falling back to local Bible summaries when no FAQ matches), with optional OpenRouter free-model proxy support when configured; Scripture lookup and app-mode commands remain local.

### Architecture and Offline Support

Vite builds `index.html` into a static website. `src/` is the runtime source and `json/` is the translation-data source. The `prebuild` and `pretest` hooks synchronize legacy scripts and translation files into `public/` and generate per-book slices under `public/json/books/<version>/<bookId>.json` so reading individual chapters loads a single book instead of a full 3–5 MB translation; Vite bundles Story Mode's React and TypeScript campaign, which is dynamically loaded when a player starts a battle. Published Script/Map CSVs are the online source; `public/data/script.csv` and `public/data/map.csv` are deployed fallback snapshots, updated with `npm run sync:campaign-data`.

The production Service Worker is `public/service-worker.js`, using staged caching: installation precaches only the app shell and `locations.csv`, while remaining CSV datasets and unlocked 3D character `.glb` assets cache on demand at runtime. Reference data follows this fallback order:

1. Load the latest data from Google Sheets.
2. If the network fails, use the last successful CacheStorage copy.
3. On a fresh offline installation, use the CSV snapshots shipped in `public/data/`.

Run `npm run sync:data` to refresh the CSV snapshots. The command downloads and validates the configured spreadsheet data; the build does not download new snapshots automatically. Service Worker updates preserve the reference-data cache. If an update installation fails, the existing version remains available. The browser must reconnect to receive a new site version and refresh its caches.

<<<<<<< Updated upstream
The **Offline Access** checkbox defaults on for desktop broadband and opt-in on mobile/constrained networks. When enabled, the Service Worker checks storage quota and downloads CUV, KJV, Natural Earth basemaps, 3,244 NASA GIBS offline satellite fallback tiles for the biblical region (zoom 0–8; about 37 MiB budgeted), remaining CSVs, and 3D world textures/nature models; BBE, WEB, and unlocked 3D character `.glb` files cache automatically when opened. Online satellite imagery uses Esri World Imagery; the offline fallback uses a pinned NASA GIBS snapshot dated 2026-11-20. See the [offline resource loading plan](docs/0.%20offline.md) for estimated file sizes and staged-loading priorities, and [Performance & Asset SOP](docs/0.%20Optimization.md) for asset budgets and export standards.
=======
The **Offline Access** checkbox defaults on for desktop broadband and opt-in on mobile/constrained networks. When enabled, the Service Worker checks storage quota and downloads CUV, KJV, Natural Earth basemaps, 3,244 NASA GIBS offline satellite fallback tiles for the biblical region (zoom 0–8; about 37 MiB budgeted), remaining CSVs, 45 character `.glb` models for offline unlock reveals, and 3D world textures/nature models; BBE, WEB, and prop `.glb` files cache automatically when opened. Online satellite imagery uses Esri World Imagery; the offline fallback uses a pinned NASA GIBS snapshot dated 2026-11-20. See the [offline resource loading plan](docs/0.%20offline.md) for estimated file sizes and staged-loading priorities, and [Performance & Asset SOP](docs/0.%20Optimization.md) for asset budgets and export standards.
>>>>>>> Stashed changes

To test Offline Access locally, run `npm run build`, then `npm run preview`. Vite development mode (`npm run dev`) does not register the Service Worker. On the preview origin, wait for the offline-ready status before disconnecting; the download and cache are specific to that browser origin and port.

Reading progress and rewards are stored in origin-scoped browser `localStorage` under the stable key `mapbible-reading-progress`, with a schema version. They are separate from Service Worker CacheStorage, so normal app deployments and Service Worker cache updates do not remove them. After Firebase is configured, players can optionally sign in with Google to sync progress through Firestore; guest mode and local saves remain available. Divergent local and cloud progress prompts the player to choose, with a backup of the other copy. See [Google sign-in and progress sync](docs/2.%20firebase-setup.md) for setup. Local data remains tied to the current browser profile and site origin; a signed-in cloud copy can be used after clearing site data or switching browsers/devices/domains.

New place records use [OpenBible.info Bible Geocoding Data](https://github.com/openbibleinfo/Bible-Geocoding-Data), licensed under CC BY 4.0 with attribution. This project uses only point coordinates marked as Wikidata-sourced; the dataset also contains OpenStreetMap-derived data under ODbL 1.0, whose coordinates are not used here. [Bible Geography — Condensed Bible Place List](https://biblegeography.holylight.org.tw/index/condensedbible_list) is used only for cross-checking names and coordinates, not for bulk copying. 3D Zion PBR material textures are sourced from [Poly Haven](https://polyhaven.com/) (CC0-1.0) and rigged 3D character/donkey models from [Quaternius](https://quaternius.com/) (CC0-1.0), cached in the background when Offline Access is enabled.

The map-type selector keeps three styles, in this order: Satellite map (Esri World Imagery online; NASA GIBS MODIS Terra offline fallback), Terrain map (Natural Earth), and Street map (OpenStreetMap). Satellite is the default basemap; Offline Access downloads NASA GIBS tiles for the biblical region through zoom 8. Closer offline zooms enlarge the zoom-8 tiles without fetching finer imagery. The offline imagery uses a pinned 2026-11-20 snapshot; online satellite tiles use Esri. The Terrain map remains a selectable Natural Earth option; its 50m global country layer loads when shown, while shaded relief, 10m biblical-region boundaries, major rivers/lakes, and city labels load later at regional zoom levels. The relief image communicates relative terrain, not aerial imagery, exact elevations, or contour lines. These Natural Earth datasets are also cached for offline use when Offline Access is enabled. The compact Esri credit remains on the online map, while Natural Earth and Leaflet licensing details are in the app’s **Acknowledgements & Licenses**; NASA GIBS and OpenStreetMap credits remain with their active layers. Run `npm run sync:map` to refresh Natural Earth vector data, or `npm run sync:map-relief` to regenerate the regional terrain image (requires Python and Pillow). Project source code is licensed under the MIT License ([`LICENSE`](./LICENSE)); third-party Bible texts, map layers, and 3D assets remain subject to their respective licenses and attribution terms.

```text
GitHub source, translations, and reference data
  └── Netlify (requires a linked GitHub repository and deployment branch)
        └── npm run build → dist/
              ├── Online: synchronize references; download translations and basemap when Offline Access is enabled
              └── Offline: Service Worker serves the app, cached translations, references, and basemap
```

`netlify.toml` sets the build command to `npm run build` and the publish directory to `dist`. Whether the Netlify account is linked to GitHub and whether pushes trigger deployments must be verified in the Netlify project.

Chat questions do not currently call Gemini: after filtering UI commands and direct Bible references, the chatbot ranks the Google Sheets `FAQ` CSV using `Xenova/paraphrase-multilingual-MiniLM-L12-v2` multilingual embeddings + IDF lexical scoring (falling back to local Bible summaries when no FAQ matches). It adapts answer length to question complexity, frames strictly grounded Scripture/doctrinal points with caring or steady openings and an interactive follow-up prompt, updates the recommendation bar to 2 short follow-up questions, and streams answers segment-by-segment. See the [FAQ field reference](docs/1.%20FAQ.md) for details. Firebase AI Logic/App Check configuration remains relevant to other features that use that service.

### Key Directories

- `index.html`: Website markup and current JavaScript loading entry.
- `src/`: Active JavaScript features (`main.js`, `zion-3d-loader.js`, `zion-3d-scene.js`, `reading-progress.js`, `bible-minigames.js`, `app-settings.js`, `firebase-progress-sync.js`, `bible.js`, `journey.js`, `Geo.js`, `family.js`, and `Bio.js`), styles, type-checked TypeScript modules, and local front-end dependency entry.
<<<<<<< Updated upstream
- `json/`: 10 local JSON data files (Bible translations CUV, KJV, BBE, WEB; original-language texts WLC, OGNT; Strong's lexicon/mappings; and UI translation data), synchronized to `public/json/` and split per book into `public/json/books/<version>/<bookId>.json` before builds.
=======
- `json/`: 10 local JSON data files (Bible translations CUV, KJV, BBE, WEB; original-language texts WLC, OGNT; Strong's lexicon/mappings; and UI translation data), synchronized to `public/json/` before builds.
>>>>>>> Stashed changes
- `public/data/`: Location, journey, family, geo-timeline, Bible-information, FAQ, and campaign Script/Map CSV snapshots, plus Natural Earth offline country boundaries.
- `public/assets/maps/exodus_hand_map.jpg`: Exodus campaign's hand-drawn battle-map artwork; grid and movement data remain in `public/data/map.csv`.
- `public/service-worker.js`: Production Service Worker.
- `scripts/`: Runtime/data synchronization utilities.
- `tests/`: Node.js and Playwright browser tests.
- `docs/`: Bilingual references for Bible, family, timeline, FAQ, journeys, locations, geo data, progress, campaign Script/Map and turn-based gameplay, Zion 3D, and Firebase setup; **AI assistants and developers should start at [`docs/0. directory.md`](docs/0.%20directory.md)** to jump directly to the relevant `.md` and `.js` / `.json` / `.csv` files.
- `netlify.toml`: Netlify build and publish settings.

#### Documentation Index (By Level: Start at `0. directory.md`)

> AI routing hub: [`architecture.md`](./architecture.md) | [`docs/0. directory.md`](docs/0.%20directory.md) | Project follow-up backlog: [`followup.md`](./followup.md)

- **Level `0.` (Whole-Project & Architecture)**
  - [`architecture.md`](./architecture.md): System architecture, file responsibilities, regression guardrails & change log (read before editing)
  - [`docs/0. directory.md`](docs/0.%20directory.md): Master documentation routing hub (task -> `.md` -> `.js` / `.json` / `.csv` / scripts / tests)
  - [`docs/0. Optimization.md`](docs/0.%20Optimization.md): Performance, RAM & 4-stage loading SOP ([`src/app-settings.js`](src/app-settings.js), [`src/zion-3d-loader.js`](src/zion-3d-loader.js), [`public/service-worker.js`](public/service-worker.js))
  - [`docs/0. reference-data-progress.md`](docs/0.%20reference-data-progress.md): Google Sheets reference sync & offline snapshots ([`scripts/sync-reference-data.js`](scripts/sync-reference-data.js), [`src/offline-data.json`](src/offline-data.json))
  - [`docs/0. render.md`](docs/0.%20render.md): 3D rendering benchmark & quality preset metrics ([`src/app-settings.js`](src/app-settings.js), [`src/zion-3d-scene.js`](src/zion-3d-scene.js))
- **Level `1.` (Single Sub-Unit / Page)**
  - [`docs/1. bible.md`](docs/1.%20bible.md): Bible books & translations ([`src/bible.js`](src/bible.js), [`public/data/bible.csv`](public/data/bible.csv), `json/*.json`)
  - [`docs/1. character.md`](docs/1.%20character.md): Character bios, 3D avatars & Zion murmurs ([`src/Bio.js`](src/Bio.js), [`src/zion-3d-scene.js`](src/zion-3d-scene.js), [`src/reading-progress.js`](src/reading-progress.js))
  - [`docs/1. family.md`](docs/1.%20family.md): Genealogy & family tree ([`src/family.js`](src/family.js), [`public/data/family.csv`](public/data/family.csv))
  - [`docs/1. FAQ.md`](docs/1.%20FAQ.md): FAQ & local semantic chatbot ([`src/bible-chatbot.js`](src/bible-chatbot.js), [`src/bible-chat-model.js`](src/bible-chat-model.js), [`src/bible-chat-persona.js`](src/bible-chat-persona.js), [`public/data/faq.csv`](public/data/faq.csv))
  - [`docs/1. geo.md`](docs/1.%20geo.md): Historical geo boundaries & periods ([`src/Geo.js`](src/Geo.js), [`public/data/geo.csv`](public/data/geo.csv), [`public/data/geo-coordinates.csv`](public/data/geo-coordinates.csv))
  - [`docs/1. journey.md`](docs/1.%20journey.md): Biblical journeys & routes ([`src/journey.js`](src/journey.js), [`public/data/journeys.csv`](public/data/journeys.csv))
  - [`docs/1. locations.md`](docs/1.%20locations.md): Map locations & coordinates ([`src/main.js`](src/main.js), [`public/data/locations.csv`](public/data/locations.csv))
  - [`docs/1. progress.md`](docs/1.%20progress.md): Reading progress, figure unlocks & minigames ([`src/reading-progress.js`](src/reading-progress.js), [`src/zion-3d-scene.js`](src/zion-3d-scene.js), [`src/bible-minigames.js`](src/bible-minigames.js))
  - [`docs/1. Script.md`](docs/1.%20Script.md): Campaign scripts, rules, events, objectives & online publishing ([`src/exodus/scriptLoader.ts`](src/exodus/scriptLoader.ts), [`public/data/script.csv`](public/data/script.csv))
  - [`docs/1. Map.md`](docs/1.%20Map.md): Campaign grid, terrain, landmarks & background artwork ([`src/exodus/GameCanvas.tsx`](src/exodus/GameCanvas.tsx), [`public/data/map.csv`](public/data/map.csv), [`public/assets/maps/exodus_hand_map.jpg`](public/assets/maps/exodus_hand_map.jpg))
  - [`docs/1.%20Turnbase.md`](docs/1.%20Turnbase.md): Story Mode loading, campaign architecture, artwork and grid logic ([`src/turnbased-game-loader.js`](src/turnbased-game-loader.js), [`src/exodus/Campaign.tsx`](src/exodus/Campaign.tsx))
  - [`docs/1. terrain.md`](docs/1.%20terrain.md): Zion 3D terrain & architecture ([`src/zion-3d-scene.js`](src/zion-3d-scene.js), [`src/zion-3d-loader.js`](src/zion-3d-loader.js))
  - [`docs/1. timeline.md`](docs/1.%20timeline.md): Biblical events timeline ([`src/main.js`](src/main.js), [`src/utils.js`](src/utils.js))
- **Level `2.` (Supporting Features, Services & Handoff)**
  - [`docs/2. animation.md`](docs/2.%20animation.md): Shared character catalog/unlock animations, I-Pose, and card-flip spark effects ([`src/character-animation.js`](src/character-animation.js), [`src/tcg-glb-preview.js`](src/tcg-glb-preview.js))
  - [`docs/2. ai-assistant-handoff.md`](docs/2.%20ai-assistant-handoff.md): AI assistant handoff & core module index ([`index.html`](index.html), [`src/main.js`](src/main.js), [`tests/priority3.test.js`](tests/priority3.test.js))
  - [`docs/2. firebase-setup.md`](docs/2.%20firebase-setup.md): Firebase sync, App Check & deployment ([`src/firebase-progress-sync.js`](src/firebase-progress-sync.js), [`netlify.toml`](netlify.toml))

### Getting Started and Checks

Install Node.js 22.18 or later, then run these commands from the project root:

```bash
npm install
npm run dev
```

To use port 5500, start Vite with:

```bash
npm run dev:5500
```

Then open `http://127.0.0.1:5500/`. If Vite reports that the port is already in use, stop VS Code Live Server or choose another Vite port. Use Vite rather than Live Server: Live Server serves the source files directly and cannot resolve this project's npm modules or `public/` asset paths.

Only classic scripts are mirrored to `public/src/`. Keep reading progress, figure-card previews, and their ES module dependencies in `src/`: public copies bypass Vite's import rewriting and can cause the browser to fail to resolve `three`. Run `node scripts/sync-static-assets.js` to remove stale generated copies, then reload the Vite page.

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

To test the development site on an iPhone over the same Wi-Fi, run this on your computer:

```bash
npm run dev -- --host --bypass-lock
```

Connect the iPhone and computer to the same Wi-Fi, then open the `Network` URL printed by Vite on the phone; do not use `127.0.0.1`. Testing Google cloud sync still requires the Firebase settings in `.env.local`.

`npm run test:e2e` builds the site and runs Playwright tests in Chromium. If the browser is not installed locally, run `npx playwright install chromium` first.

### Follow-up Implementation

Completed repository and offline-optimization work is documented above and in [`docs/0. Optimization.md`](docs/0.%20Optimization.md); the main remaining tasks are to verify the live Netlify deployment and Service Worker updates, confirm translation and data sources and licensing, and evaluate incremental TypeScript migration or per-book translation JSON splitting. See [`followup.md`](./followup.md).
