# MapBible 系統架構與變更護欄 (`architecture.md`)

> **每次修改程式碼前必讀（Mandatory Pre-Edit Reference）**
> 本文件是 MapBible 專案的單一架構真理來源，記錄「各檔案的實際職責」、「執行期與靜態鏡像邊界」、「不可破壞的產品不變條件（Guardrails）」，以及「歷次重大變更的原因（Why）」，避免後續修改時重蹈覆轍或誤刪既有功能。
>
> **維護規則**：凡新增模組、調整載入管線、修改資料結構／安全邊界、或刻意改變既有功能行為時，必須於同一個 PR 同步更新本文件的對應章節與文末「關鍵變更紀錄（Change Log）」。

---

## 1. 系統總覽與執行期拓撲

MapBible 是一個以 **Vite 8** 建置、部署於 **Netlify** 的離線優先（Offline-First）聖經地理與互動讀經網頁應用程式，目前採**混合式架構**：

- **主核心（地圖／旅程／勢力／族譜／生平／讀經／進度／聊天）**：以 `index.html` 載入傳統全域腳本（透過 `scripts/sync-static-assets.js` 鏡像至 `public/src/`）搭配 Vite ESM 模組，彼此透過 `window.*` 全域介面協作。
- **3D 錫安聖城**：由 `src/zion-3d-loader.js` 於地圖首頁載入後在瀏覽器閒置時動態匯入 Three.js 場景（`src/zion-3d-scene.js`）。
- **回合制出埃及戰役**：獨立的 **React 19 + TypeScript + Zod** 子系統（`src/exodus/`），由 `src/turnbased-game-loader.js` 按需動態載入。
- **無伺服器後端（Netlify Functions）**：處理 Inferway LLM 代理、FAQ 管理寫入與 Netlify Forms 回饋同步。
- **資料來源**：Google Sheets 發佈 CSV（線上）→ Service Worker CacheStorage（離線快取）→ `public/data/*.csv`（隨網站部署的快照備援）。

```mermaid
flowchart TD
    Browser["index.html (Map-First 入口)"]
    Legacy["傳統全域腳本 (public/src/*.js)\nmain.js / bible.js / family.js / Geo.js / journey.js / Bio.js / bible-chatbot.js"]
    ESM["Vite ESM 模組\nvendor.js / utils.js / app-settings.js / reading-progress.js / firebase-progress-sync.js"]
    Zion3D["延遲載入 3D 聖城\nzion-3d-loader.js -> zion-3d-scene.js (Three.js + GLB)"]
    Exodus["延遲載入回合制戰役\nturnbased-game-loader.js -> src/exodus/* (React 19 + TS + Zod)"]
    SW["public/service-worker.js\n四階段漸進快取 + jsDelivr 3D 資產 CDN"]
    Sheets["Google Sheets CSV / public/data/*.csv 快照"]
    Firebase["Firebase Auth + Firestore (users/{uid}/progress)"]
    NetlifyFn["Netlify Functions\ninferway-chat / faq-submit / submission-created"]

    Browser --> Legacy
    Browser --> ESM
    ESM --> Zion3D
    ESM --> Exodus
    Browser --> SW
    Legacy --> Sheets
    Exodus --> Sheets
    ESM --> Firebase
    Legacy --> NetlifyFn
```

---

## 2. 目錄與檔案職責總覽

### 2.1 根目錄與建置／部署設定

| 檔案 | 職責 | 注意事項 |
| --- | --- | --- |
| `index.html` | 網站主入口、所有模式 DOM 容器、腳本載入順序與 `__APP_VERSION__` 佔位符 | 不可隨意打亂 `<script>` 與 `<script type="module">` 的載入順序；版本號由 `vite.config.ts` 依 Git commit 數注入 |
| `vite.config.ts` | Vite 建置設定、`inferwayDevProxy()` 本機代理、`settingsVersion()`、`pruneRedundantOnnxWasm()`（移除 `dist/` 中未使用的 26.8 MB ONNX WASM，由 jsDelivr CDN 按需載入）、`versionServiceWorker()`（注入 `__BUILD_ID__` 與 `__ZION_ASSET_COMMIT__`） | 本機 dev proxy 必須轉發真實 `req.headers.host` 以配合同源檢查 |
| `package.json` | 專案依賴與所有開發／同步／測試／建置指令 | `pretest` 與 `prebuild` 會自動執行 `scripts/sync-static-assets.js` |
| `netlify.toml` | Netlify 建置指令（`npm run build`）、發佈目錄（`dist`）、Functions 目錄與安全／快取回應標頭 | 全站啟用 `X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy`、`Permissions-Policy`（保留麥克風供語音輸入）、`Strict-Transport-Security` 與 `Content-Security-Policy-Report-Only`；`/service-worker.js` 與 `/index.html` 設 `Cache-Control: no-cache` |
| `firestore.rules` | Firestore 安全規則：嚴格限制本人讀寫 `users/{uid}/progress/current` 與 `progressBackups/{id}` | 要求 `schemaVersion == 1`、`progress.size() <= 50`、`updatedAt == request.time`，其餘路徑預設拒絕 |
| `.gitignore` | 忽略建置產物、依賴、生成報告（`reports/`）與「純鏡像」目錄（`public/json/`、`public/src/` 與 3 個 marker PNG） | **嚴禁**將整個 `public/asset/` 加入 `.gitignore`（詳見第 3 節護欄 #1） |
| `tsconfig.json` / `eslint.config.js` | TypeScript 型別檢查與 ESLint/Prettier 設定 | `npm run lint` 涵蓋 `src/**/*.{ts,tsx,js}`、`netlify/functions/**/*.mjs`、`scripts/**/*.js` 與 `public/service-worker.js`；`format:check` 涵蓋 `src/**/*.{ts,tsx}` |
| `.github/workflows/ci.yml` | GitHub Actions CI（Node 24）：`npm ci` → `typecheck` → `lint` → `format:check` → `test` → `build` | 任何 PR 必須讓全部步驟綠燈 |

### 2.2 前端執行期模組（`src/`）

#### A. 傳統全域腳本（由 `scripts/sync-static-assets.js` 鏡像複製至 `public/src/` 供 `index.html` 直接載入）

> **重要**：修改下列 9 個檔案時，一律編輯 `src/` 原檔，**切勿**手動編輯 `public/src/` 鏡像檔。

| 檔案 | 職責 |
| --- | --- |
| `src/main.js` | 主控制器：Leaflet 地圖初始化、地點標記與聚類、模式切換（地圖／旅程／勢力／族譜／生平／聖經／聖城）、全站搜尋、側邊欄與時間軸 |
<<<<<<< Updated upstream
| `src/bible.js` | 聖經研讀器：多譯本對照（CUV/KJV/BBE/WEB，採按書卷延遲載入 `public/json/books/<version>/<bookId>.json` 並回退全譯本）、原文 WLC/OGNT 與 Strong's 字典、書卷背景與章節摘要、經文人物／地點／族群超連結引擎（`processBibleLinks`、`linkBibleEntitiesInElement`） |
=======
| `src/bible.js` | 聖經研讀器：多譯本對照（CUV/KJV/BBE/WEB）、原文 WLC/OGNT 與 Strong's 字典、書卷背景與章節摘要、經文人物／地點／族群超連結引擎（`processBibleLinks`、`linkBibleEntitiesInElement`） |
>>>>>>> Stashed changes
| `src/family.js` | 路加／馬太雙家譜樹狀圖、時間軸與「在生年齡時間軸」、六大時代與角色群組雙向篩選、人物詳情彈窗 |
| `src/Bio.js` | 人物生平檢視頁、經文索引連結、「📖 首次出現」跳轉與左右滑動切換 |
| `src/Geo.js` | 歷史勢力範圍模式：時間軸階段切換、疆域多邊形繪製與來源署名彈窗 |
| `src/geo-coordinate-data.js` | 從 `geo-coordinates.csv` 還原與驗證 GeoJSON 幾何座標的工具模組 |
| `src/journey.js` | 聖經旅程路線繪製、站點導覽與人物關聯旅程啟動 |
| `src/bible-chatbot.js` | 聖經小幫手 UI、快捷指令、直接經文跳轉、FAQ／摘要混合檢索、語音輸入與 Inferway 雲端對話呼叫 |
| `src/translation.js` | 介面雙語（繁體中文／英文）字典載入輔助 |

#### B. Vite ESM 模組與延遲載入子系統（由 Vite 打包）

| 檔案 | 職責 |
| --- | --- |
| `src/vendor.js` | 打包並掛載 `window.L`（Leaflet + MarkerCluster）、`window.Papa` 與 CSV Web Worker（`src/chat-csv-worker.js`），發出 `mapbible:vendor-ready` 事件 |
| `src/utils.js` | 全站共用工具函式（如 `window.escapeHTML`、年份格式化、日期／時間軸輔助） |
| `src/app-settings.js` | 系統設定視窗（設定／介面與畫質／鳴謝分頁）、裝置效能分級（`detectDeviceTier`）、FPS 上限、離線存取開關、音效與背景音樂管理 |
| `src/reading-progress.js` / `src/reading-progress-entry.js` | 讀經進度系統（1,189 章打卡、schema v5）、資源累積（上限 8 小時離線補算）、17+ 人物解鎖與圖鑑卡翻牌、成就系統與聖城建築升級 |
| `src/bible-minigames.js` / `src/bible-quiz-bank.js` | 經文脈絡、地理尋蹤、人物猜謎三種小遊戲與每區 500 題題庫 |
| `src/firebase-progress-sync.js` | Firebase Auth Google 登入、Firestore 進度同步、衝突偵測與 `progressBackups` 自動備份、App Check 初始化 |
| `src/bible-chat-model.js` | 桌面端本機多語言語意模型（`Xenova/paraphrase-multilingual-MiniLM-L12-v2`）向量計算與快取（ONNX WASM 由 jsDelivr CDN 按需載入）；行動／低階裝置自動跳過 |
| `src/bible-chat-persona.js` | 聊天室情緒語氣判定、分段打字機與追問建議生成 |
| `src/site-feedback.js` | 「改善建議」表單驗證、照片上限（5 MiB）檢查與 Netlify Forms 提交 |
| `src/page-tour.js` | 各模式首次進入之分步功能導覽與完成狀態記錄 |
| `src/zion-3d-loader.js` | 3D 聖城延遲載入器：地圖啟動後閒置背景預載、載入遮罩切換與 45 秒隱藏後 WebGL 釋放 |
| `src/zion-3d-scene.js` | Three.js 3D 錫安聖城完整場景（耶路撒冷地形、10 座城門、城牆、可升級建築、人物串流、語錄氣泡、觸控手勢、80% 白天／20% 夜晚連續天體軌道） |
| `src/character-animation.js` / `src/props.js` / `src/meshopt-gltf-loader.js` | 3D 角色共用 I-Pose／揮手／歡呼骨架動作、手持道具 `Hand.R` 掛載配置、Meshopt GLTF 解碼載入器 |
| `src/tcg-glb-preview.js` / `src/figure-share-media.js` / `src/components/ShareModal.tsx` | 角色圖鑑 3D 預覽、角色卡分享圖片生成與 React 分享視窗 |
| `src/turnbased-game-loader.js` / `src/turnbased-game.js` | 故事模式入口與回合制戰役動態載入橋接層 |
| `src/services/register-service-worker.js` | 正式環境 Service Worker 註冊、更新監聽與離線下載通訊橋接 |
| `src/utils/GlbSpriteBaker.ts` | 戰役單位 3D GLB 烘培為多方向 2D 精靈圖之工具 |
| `src/styles/main.css` | 全站主樣式表（Tailwind CSS v3 + 自訂元件與行動版安全區規則） |

#### C. 回合制出埃及戰役（`src/exodus/` — React 19 + TypeScript + Zod）

| 檔案 | 職責 |
| --- | --- |
| `src/exodus/Campaign.tsx` | 戰役 React 根元件：狀態管理、回合推進、自動存檔／檢查點、知識點載入與鏡頭控制 |
| `src/exodus/GameCanvas.tsx` | 戰場 2D/2.5D Canvas 渲染、單位移動／攻擊／紅海奇蹟動畫、小地圖與觸控／滑鼠事件 |
| `src/exodus/HUD.tsx` | 戰役操作介面、單位卡片、技能列、事件對話框、任務目標與結算畫面 |
| `src/exodus/battle.ts` | 純函式戰鬥核心引擎（移動範圍、補給消耗、技能 SP、紅海分開／合攏、敵軍增援、三星評價） |
| `src/exodus/scriptLoader.ts` | 以 Zod 驗證並解析 `script.csv` 與 `map.csv`（含安全底圖 URL 驗證） |
| `src/exodus/mapData.ts` / `hdMap.ts` / `projection.ts` / `terrainPainter.ts` | 72×48 格線模型、高畫質地圖投影、2.5D 視角轉換與地形繪製除錯工具 |
| `src/exodus/units.ts` / `unitSprites.ts` / `events.ts` / `art.ts` / `decor.ts` | 單位數值、精靈圖繪製、預設劇情事件、美術風格與場景裝飾 |
| `src/exodus/campaignMeta.ts` / `foilTiers.ts` / `knowledgePoints.ts` | 戰役存檔序列化與版本相容、卡牌閃箔等級（S/A/B）、聖經地理知識點聚合 |
| `src/exodus/openfxPlayer.ts` / `pixelfx.ts` / `pixelStyle.ts` / `battleSound.ts` / `campaign.css` | OpenFX 技能特效圖集播放、像素特效引擎、戰鬥音效與戰役專屬樣式 |

> **註**：先前存在於 `src/modes/`、`src/stores/`、`src/components/*.ts` 等未接線 TypeScript 死碼骨架已於 Phase 3 移除，目前 `src/` 下所有 `.ts`/`.tsx` 檔案皆為實際執行期程式。

### 2.3 無伺服器後端（`netlify/functions/`）

| 檔案 | 職責 | 安全機制 |
| --- | --- | --- |
| `netlify/functions/inferway-chat.mjs` | 轉發聖經小幫手對話至 Inferway（固定 `qwen/qwen4-35b-a3b-uncensored` + `opencc-js` 轉臺灣繁體、預設 100 字簡答／要求清單或表格時放寬） | 強制伺服器端 `SYSTEM_PROMPT`、Origin 同源檢查、每 IP 速率限制（12/min）、8 KiB 與字數上限、20s timeout、`no-store` |
| `netlify/functions/faq-submit.mjs` | 管理員寫入新條目至 Google Sheets `FAQ` 分頁 | `timingSafeEqual` Bearer token 驗證、CSV 公式注入跳脫（`sheetText`）、`Range`＋串流僅讀第 1 列檢查表頭、40 KB 上限、Apps Script URL 白名單 |
| `netlify/functions/submission-created.mjs` | 監聽 Netlify Forms `site-feedback` 提交並寫入私人 Google Sheets | 欄位白名單與長度驗證、`sheetText` 公式注入跳脫、HTTPS 照片網址驗證、Apps Script URL 驗證 |

### 2.4 資料、資產與鏡像邊界（`json/`、`asset/`、`public/`）

| 路徑 | 性質 | 同步來源／備註 |
| --- | --- | --- |
<<<<<<< Updated upstream
| `json/*.json`（10 檔，約 30 MB） | **權威來源**（聖經譯本 CUV/KJV/BBE/WEB、原文 WLC/OGNT、Strong's 與 UI 翻譯；已移除受版權保護之 `ncv.json`） | `scripts/sync-static-assets.js` 同步至 `public/json/` 並按書卷拆分為 `public/json/books/<version>/<bookId>.json`（由 `.gitignore` 忽略） |
=======
| `json/*.json`（10 檔，約 32 MB） | **權威來源**（聖經譯本 CUV/KJV/BBE/WEB、原文 WLC/OGNT、Strong's 與 UI 翻譯） | `scripts/sync-static-assets.js` 複製至 `public/json/`（後者由 `.gitignore` 忽略） |
>>>>>>> Stashed changes
| `asset/`（favicon、og-image、map_bg、3 張 Leaflet marker） | **權威來源** | 3 張 marker PNG 複製至 `public/asset/`（僅此 3 檔由 `.gitignore` 忽略） |
| `public/asset/`（140 個檔案：`audio/`、`zion3d/`、`chatbot-icon.png`、`bible-chatbot-icon.png`、`og-image.jpg`） | **權威來源（必須納入 Git！）** | 直接隨 Vite 輸出至 `dist/asset/`，亦為 `public/service-worker.js` jsDelivr CDN 的檔案來源 |
| `public/assets/`（`images/`、`maps/`、`openfx/`） | **權威來源** | 戰役手繪底圖、知識點圖示與 OpenFX 特效圖集 |
| `public/data/` | **離線備援快照** | 由 `npm run sync:data` / `npm run sync:campaign-data` / `npm run sync:map` 更新 |
| `public/reference-data-config.js` | **Google Sheets Feed 清單與必要欄位設定** | 同時被前端執行期與 `scripts/sync-reference-data.js` 讀取 |
| `public/service-worker.js` | **正式版 Service Worker** | 建置時由 `vite.config.ts` 取代 `'__BUILD_ID__'` 與 `__ZION_ASSET_COMMIT__` |

### 2.5 腳本與測試（`scripts/`、`tests/`）

| 檔案 | 用途 |
| --- | --- |
| `scripts/sync-static-assets.js` | 複製 9 份傳統 JS、11 份 JSON 與 3 張 marker 至 `public/`，並清除過時鏡像 |
| `scripts/sync-reference-data.js` | 從 Google Sheets 下載並驗證 9 份 CSV 快照至 `public/data/` |
| `scripts/audit-location-links.js` / `scripts/geo-csv.js` / `scripts/optimize-geo-data.js` | 地點連結審計、Geo 座標匯出匯入與資料最佳化 |
| `scripts/sync-offline-map-data.js` / `scripts/sync-offline-map-relief.py` / `scripts/sync-bible-word-data.js` | 離線 Natural Earth 地圖、地形陰影與原文詞彙資料同步 |
| `scripts/compress-zion-glb.js` / `scripts/build-openfx-sheets.mjs` | 3D GLB Meshopt 壓縮與戰役 OpenFX 精靈圖集建置 |
| `tests/priority3.test.js` | 主功能回歸測試集（進度、3D 角色動畫／道具、Service Worker、經文配對、家譜、聊天室、預算檢查） |
| `tests/geo-data.test.js` | 歷史勢力 GeoJSON／AWMC／OHM 來源、多邊形有效性與座標還原測試 |
| `tests/turnbased-game.test.js` | 出埃及戰役規則、Script/Map CSV 驗證、存檔相容與 OpenFX 測試 |
| `tests/feedback-sync.test.js` / `tests/inferway-chat.test.js` | Netlify Functions 回饋同步與 Inferway 代理安全測試 |
| `tests/e2e/*.e2e.ts` | Playwright 瀏覽器端整合與視覺回歸測試（地圖流程與戰役 Stage 0–4） |

---

## 3. 核心不變條件與禁止回歸護欄（Do Not Break）

修改程式碼時，必須嚴格遵守以下 10 條護欄，避免把之前修好的功能改壞：

1. **靜態鏡像與 `.gitignore` 邊界**：
   - `public/json/` 與 `public/src/` 是純生成鏡像，可由 `.gitignore` 忽略。
   - `public/asset/` 下**僅** `marker-icon.png`、`marker-icon-2x.png`、`marker-shadow.png` 是鏡像；其餘 `audio/`、`zion3d/**`、`chatbot-icon.png`、`bible-chatbot-icon.png`、`og-image.jpg` 皆為**唯一原始檔**，**絕對不可**將整個 `public/asset/` 加入 `.gitignore`。
   - 嚴禁直接編輯 `public/src/*.js` 或 `public/json/*.json`（下次建置會被覆寫）。
2. **地圖優先首頁與 3D 效能預算**：
   - 所有裝置預設先開 2D 地圖，再由 `src/zion-3d-loader.js` 於閒置時背景預載 3D。
   - 勿將角色 `.glb` 加入 `PRE_CACHED_ZION3D_ASSETS`（需維持已解鎖角色執行期按需串流）。
   - 非高階裝置隱藏 3D 場景 45 秒後自動釋放 WebGL 記憶體；重入時顯示 `#zion3DLoadingOverlay` 防閃現。
3. **3D 聖城操作手勢與幾何規則**：
   - 觸控單指從畫布上方 60% 拖曳＝任意方向平移；下方 40% 拖曳＝平移且水平滑動旋轉場景；雙指縮放／旋轉不變。
   - 自動天氣維持 80% 白天／20% 夜晚連續天體軌道，不可出現地平線瞬移。
   - 城牆區域判定用封閉多邊形，渲染時僅外牆閉合、內牆開放路徑。
4. **聖經經文超連結規則（`src/bible.js`）**：
   - 優先序：`exclusions` 排除詞 → 明確 `verse_confirm`／`verse_exclusion` → 最長匹配優先（`longest-match-wins`）。
   - 長度 `<= 3` 的英文別名（如 `On`、`Ai`、`Ur`）維持**區分大小寫**（`gu`），防止誤配英文介系詞（如 `on`）。
   - 單漢字人物／模糊英文別名必須通過對齊章節的 **CUV ↔ KJV 雙向跨譯本驗證**，未對齊時寧可不連、不可猜測。
   - 族群／支派語境（如「以色列人」「摩押人」）標記為 `.ethnic-link`／`person-ethnic` 而非個人本人。
5. **家譜防無窮遞迴（`src/family.js`、`src/main.js`）**：
   - 樹狀遍歷與搜尋必須防範共用父母主線手足與資料環路（visited set），避免 `RangeError: Maximum call stack size exceeded`。
6. **讀經進度與雲端同步語意（`src/reading-progress.js`、`src/firebase-progress-sync.js`）**：
   - `localStorage` 固定鍵為 `mapbible-reading-progress`（與 SW CacheStorage 分離，SW 更新不可清除）。
   - 取消勾選章節**不會**追回已領取的一次性獎勵。
   - 本機與雲端進度分歧時，必須讓使用者選擇並將另一份備份至 `progressBackups`，不可靜默覆寫。
   - Firestore payload 必須符合 `firestore.rules`（`schemaVersion === 1`、`progress` 鍵數 `<= 50`、`updatedAt == request.time`）。
7. **行動版 UI 階層差異（`src/app-settings.js`、`src/styles/main.css`）**：
   - 聖城子面板（人物／小遊戲／成就）開啟時必須保留底部 dock 可點擊切換。
   - 「系統」設定使用原生 modal，開啟時阻擋 dock；不可將兩者行為混為一談。
   - 聖城模式隱藏 AI 浮動按鈕時，外層 `.bible-chat-widget` 必須停用指標事件以免遮擋 dock，面板開啟時再單獨恢復。
8. **聊天室定位與鍵盤行為（`src/bible-chatbot.js`）**：
   - `#bibleChatToggle` 初始化時固定重置於預設角落位置（`widget.classList.remove('is-positioned')`），同時保留 `clampChatTogglePosition` 與 `getChatTogglePositionKey` 工具函式。
   - 手機鍵盤彈出時，聊天面板上緣固定、下緣依 `visualViewport` 上移至鍵盤上方。
   - 本機快捷指令（「每日靈修」「繼續讀經」「我又要飛啦~」）、介面切換指令與直接經文跳轉不應被雲端 LLM 搶先攔截。
9. **Inferway Serverless 代理安全邊界（`netlify/functions/inferway-chat.mjs`）**：
   - 永遠忽略前端傳入的 `system`/`developer` 訊息，由後端注入固定 `SYSTEM_PROMPT`。
   - 維持 Origin 同源檢查、每 IP 速率限制、請求大小／字數上限、白名單模型清單與上游 timeout，切勿退回無保護開放代理。
10. **離線與檔案大小紀律**：
    - `public/service-worker.js` 所列每個資產路徑皆須存在於建置產物中，且 `test` 會驗證行動裝置貼圖／GLB／icon 大小預算。

---

## 4. 關鍵變更紀錄與原因（Change Log & Why）

> 依時間倒序記錄，方便未來每次改動前快速掌握歷史脈絡。

<<<<<<< Updated upstream
### 2027-01-01 — `feat/p0-p3-realign-hardening-ci`（重新對齊 PR #9 至 `main` ＋ P1/P2/P3 安全、離線配額與 CI 強化）
- **改了什麼**：
  1. **P0 對齊**：將先前誤合入舊分支的 PR #9（`3130f97`：移除 `json/ncv.json`、補上 MIT `LICENSE`、330 檔聖經單卷 JSON 拆分）cherry-pick 至最新 `main`（`a2293cf`），完整保留 `508dc16` 與 `a2293cf` 的修改。
  2. **P1 安全強化**：`netlify/functions/submission-created.mjs` 補上 `sheetText()` 公式注入跳脫；`netlify/functions/faq-submit.mjs` 改以 `Range` + `readFirstCsvLine()` 串流僅讀第 1 列檢查表頭（避免下載整份 5.5 MB `faq.csv`）；`src/zion-3d-scene.js` 移除 3 處未跳脫的 `innerHTML` 改用 DOM `textContent`；`netlify.toml` 加入 `Strict-Transport-Security` 與 `Content-Security-Policy-Report-Only`。
  3. **P2 離線配額校正**：因應 `faq.csv` 成長至 ~5.5 MB 及新增 `exodus_hd_map.jpg`（離線包＋`locations.csv` 實測約 31.50 MiB），將 `public/service-worker.js` 的 `OFFLINE_CACHE_BASE_BUDGET` 由 `35 MiB` 調升至 `40 MiB` 並同步更新 `docs/0. offline.md` 與單元測試。
  4. **P3 品質與 CI**：擴充 `eslint.config.js` 與 `package.json` 的 `lint` 指令涵蓋 `src/**/*.js`、`netlify/functions/**/*.mjs`、`scripts/**/*.js` 與 `public/service-worker.js`；移除 `scripts/geo-csv.js` 未使用的 `copyFile` 匯入；`.github/workflows/ci.yml` 加入 `npm run format:check`。
- **為什麼改**：確保 NCV 移除與 MIT `LICENSE` 真正落地 `main`、補齊無伺服器安全與效能防線、消除離線配額漂移並擴大靜態分析覆蓋面。
- **防重蹈覆轍**：合併堆疊 PR 時應確認目標基底分支為 `main`（或合併前先行 rebase）；新增外部資源網域時需同步核對 `netlify.toml` 的 `Content-Security-Policy-Report-Only`。

### 2026-12-30 — `a2293cf`（改善聖經小幫手回應格式、繁中轉換與固定模型）
- **改了什麼**：將 `inferway-chat.mjs` 與 `src/bible-chatbot.js` 固定為 `qwen/qwen4-35b-a3b-uncensored`，新增 `opencc-js` 轉臺灣繁體、預設 100 字簡答（明確要求清單／表格時放寬至 1,400 tokens），並以安全 DOM API 渲染 Markdown 標題與表格、送出提問時預熱備援參考資料。
- **為什麼改**：統一繁中用語、提升回答可讀性與表格呈現，並避免開啟聊天面板時過早預載資料。

### 2026-12-30 — `508dc16`（Dev Proxy 環境變數重載與地點資料更新）
- **改了什麼**：調整 `vite.config.ts` 於處理聊天請求時重載 Inferway 環境變數；更新 `public/data/family.csv` 與 `public/data/locations.csv`（補上 6 處約略座標）；移除舊有 `.antigravityrules`。
- **為什麼改**：改善本機開發體驗與聖經地名資料完整度。

### 2026-12-30 — `feat/remove-ncv-license-split-books`（移除 NCV、補上 MIT `LICENSE`、聖經譯本按書卷拆分）
- **改了什麼**：
  1. 自儲存庫移除受版權保護之 `json/ncv.json`（新譯本），並清理 `src/bible.js`、`src/main.js`、`public/service-worker.js`、`scripts/sync-static-assets.js`、單元／E2E 測試與文件內之 NCV 參照。
  2. 新增根目錄 MIT `LICENSE`（涵蓋專案原始碼並附第三方資料與資產授權聲明），並於 `package.json` 標記 `"license": "MIT"`。
  3. 擴充 `scripts/sync-static-assets.js` 於建置／同步時為 6 份聖經文本（`cuv`、`kjv`、`bbe`、`web`、`wlc`、`ognt`）自動產生按書卷拆分的精簡 JSON（`public/json/books/<version>/<bookId>.json`）；於 `src/bible.js` 新增 `loadBibleBookData(version, bookId)` 並接入 `loadBibleContent()`、`renderVerseList()` 與 `processBibleLinks()`（CUV↔KJV 跨譯本錨點驗證），單章載入量從 3.2–7.9 MB 降至約 60–120 KB，同時保留完整譯本供全經搜尋、題庫與離線回退。
- **為什麼改**：消除公開儲存庫再散布受版權保護譯本的法律風險、明確專案開源授權，並大幅降低日常讀經的下載與 JSON 解析記憶體成本。
- **防重蹈覆轍**：不要重新引入無授權譯本；修改 `src/bible.js` 載入邏輯時須保留 `loadBibleBookData` → CacheStorage 完整譯本 → `loadBibleVersionData` 的雙層離線回退順序。
=======
### 2027-01-03 — P0–P3 專案健檢優化（安全標頭、PWA、繁中字體／搜尋容錯、i18n 與 JS Lint）
- **改了什麼**：
  1. **P0（無障礙與安全標頭）**：移除 `index.html` 的 `user-scalable=no` 與假 `fb:app_id`，更新 `AD 2027`；於 `netlify.toml` 加入 `Strict-Transport-Security`、`Content-Security-Policy-Report-Only` 與 `/assets/*` 長效快取；更新 `netlify/functions/faq-submit.mjs` 模型白名單；對齊 `README.md` 與 `docs/0. offline.md`。
  2. **P1（PWA）**：新增 `public/manifest.webmanifest` 並納入 `public/service-worker.js` 的 `REQUIRED_ASSETS`。
  3. **P2（繁中體驗與 i18n）**：於 `src/styles/main.css` 補齊跨平台繁體中文字體回退鏈與 `#map { touch-action: none }`；於 `src/utils.js` 新增 `normalizeChineseSearchText` 並在 `src/main.js` 搜尋流程套用繁簡／異體字容錯；擴充 `src/app-settings.js` 與 `index.html` 雙語 `data-i18n` 覆蓋率。
  4. **P3（程式碼品質）**：移除 `src/Bio.js` 未使用變數 `sourceLinks`，並於 `eslint.config.js`／`package.json` 擴大 ESLint 檢查至 `src/*.js` 與 `netlify/functions/*.mjs`。

### 2027-01-02 — 移除 `ncv.json` 與切換 Inferway 至 DeepSeek Flash
- **改了什麼**：
  1. **移除受版權保護的新譯本（`json/ncv.json`）**：刪除 `json/ncv.json`、`public/json/ncv.json` 及 `src/bible.js`、`src/main.js`、`public/service-worker.js`、`scripts/sync-static-assets.js`、測試與文件中的 NCV 參照（`json/` 由 11 檔減為 10 檔）。
  2. **切換 Inferway 聊天模型**：將 `netlify/functions/inferway-chat.mjs`（`DEFAULT_MODEL`）與 `src/bible-chatbot.js`（`INFERWAY_MODEL`）由 `qwen/qwen4-35b-a3b-uncensored` 切換為 `deepseek/deepseek-v4.1-flash-1214`，提升繁體中文聖經問答回應速度與品質。

### 2027-01-02 — 超連結剩餘修正、故事模式整合（Phase 0 + v1.0.97 + B–E／SP／評級開關）與 v1.0.94 修復
- **改了什麼**：
  1. **超連結（`src/bible.js`、`src/styles/main.css`）**：同步 `family.csv`（1,083 人）與 `locations.csv`（946 地點，尼希蘭 `31.7400, 35.2400`）；實作人物 AC 欄 `verse_exclusion` 40 節回歸名單黑名單、創49／民26 邊界雙重個人＋民族連結（`.dual-ethnic-link`）、創14:2「比拉」occurrence 層消歧、全本 69 節「有古卷」變體註釋（含 12 處跨節開括號）不連結、撒上17:4「迦特」改回 `location-link`。
  2. **故事模式（`src/exodus/*`、`src/turnbased-game*.js`、`index.html`）**：補齊 Phase 0 稽核報告（[`docs/2. story-mode-phase0-report.md`](docs/2.%20story-mode-phase0-report.md)）；修復 v1.0.97 名牌與地標重疊、卡片／按鈕遮擋及經文按鈕跳出無得返（`#btnReturnToStory`）；新增像素風格 B–E 切換（A 預設）、SP 平衡與評級預覽開關（預設維持原數值／關閉）、手機降級模式；保留現有 4 個 `pixelfx` 與 `0.72` 格水牆，Sheets 零改動。
  3. **Strong's `json/translation.json`**：驗證 16,274 / 16,274 筆 `translated` 且 `gloss` 與 `strongs-lexicon.json` 100% 一致。
  4. **v1.0.94 修復隊列（`src/bible.js`、`src/main.js`、`src/Bio.js`、`src/family.js`、`src/Geo.js`）**：修正 `openBibleWithVerse` 雙重載入與非同步競態、補齊 `Bio.js` 與 `family.js` 在生年齡彈窗 `SamePersonID` 雙向跳轉、支援 `Geo.js` 複合首都多地點連結。
- **刻意不改**：Idle game（角色卡掛機）暫緩不動工；Google Sheets 零寫入；`locations.csv` K 欄 `verse_text` 維持清空；不生成耶穌肖像。
>>>>>>> Stashed changes

### 2026-12-30 — `refactor/phase3-cleanup-and-wasm-opt`（Phase 3 死碼清除、建置瘦身與授權盤點）
- **改了什麼**：
  1. 刪除 22 個從未被執行期載入的 TypeScript 重寫死碼骨架（`src/main.ts`、`src/config.ts`、`src/event-bus.ts`、`src/lazy-loader.ts`、`src/stores/`、`src/modes/`、`src/services/{data-service,google-sheets}.ts`、`src/utils/{validate-sheets,virtual-scroll}.ts`、`src/components/*.ts`），保留實際執行期的 `ShareModal.tsx`、`register-service-worker.js` 與 `GlbSpriteBaker.ts`。
  2. 將 24.2 MB 自動產生的 `reports/`（Playwright 階段截圖與地點連結審計 CSV）移出 Git 版控並納入 `.gitignore`。
  3. 於 `vite.config.ts` 加入 `pruneRedundantOnnxWasm()` 插件移除建置產物 `dist/assets/` 中未使用的 26.86 MB `ort-wasm-*.wasm`（`dist/` 體積下降約 32%），並於 `src/bible-chat-model.js` 明確保留 jsDelivr CDN `wasmPaths` 回退。
  4. 移除 `json/ncv.json` 開頭不合標準的 UTF-8 BOM，讓標準 `JSON.parse()` 可直接解析；於 `followup.md` 補上 11 份 `json/` 檔案的授權盤點表（標記 `ncv.json` 新譯本高風險待確認）。
- **為什麼改**：消除「雙軌死碼」造成的維護與 AI 協作誤導，大幅瘦身儲存庫與 Netlify 部署產物，並將譯本法務風險盤點透明化。
- **防重蹈覆轍**：不可將 `reports/` 截圖或 `ort-wasm-*.wasm` 重新納入版本／部署產物；`src/` 下所有 `.ts`/`.tsx` 應維持皆為執行期實際使用的程式碼。

### 2026-12-30 — `982e5bb`（PR #7：建立 `architecture.md` 與全站 Review 修復）
- **改了什麼**：
  1. 建立根目錄 `architecture.md` 並在 `.antigravityrules`、`README.md`、`docs/0. directory.md` 建立必讀指引。
  2. 修正 `src/bible-chatbot.js` 聊天流程：將 `callInferwayChat()` 移入 `respondToChatQuestion()` 內部（置於本機快捷動作、UI 指令、直接經文跳轉之後、本機 FAQ 回退之前），避免雲端 LLM 搶先攔截本機指令。
  3. 修正 `src/family.js` 在生年齡時間軸人物詳情彈窗 `modal.innerHTML` 未跳脫 XSS 風險；將 `index.html` 的 `?debug=1` Eruda 除錯器限制僅於 `localhost`/`127.0.0.1` 載入並鎖定版本 `@3.4.3`。
  4. 於 `netlify.toml` 加入全站安全標頭（`X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy`、`Permissions-Policy`，保留麥克風權限供語音輸入）及 `/service-worker.js`、`/index.html` 的 `Cache-Control: no-cache`。
  5. 移除 `src/styles/main.css` 重複衝突的 `.ethnic-link` 樣式；修復 `README.md` 與 `docs/` 中 15 處斷裂的 `Turnbase.md`／`family-planning.json` 連結；於 `public/service-worker.js` `REQUIRED_ASSETS` 加入 `/asset/bible-chatbot-icon.png`（12 KB）。
  6. 升級 `.github/workflows/ci.yml` 至 Node 24（消除 `firebase@^13.4` 的 `EBADENGINE` 警告）；擴充 `eslint.config.js` 與 `package.json` 讓 lint／format 涵蓋 `.tsx`，並修正 `Campaign.tsx` 與 `HUD.tsx` 的未使用變數。
- **為什麼改**：防止未來改動重蹈覆轍破壞既有功能，並一併清除全站 Re-Review 發現的指令劫持 bug、XSS、快取／安全標頭缺口與文件／CI 漂移。
- **防重蹈覆轍**：所有前端自訂 `innerHTML` 皆須經過跳脫；修改 `Permissions-Policy` 時不可封鎖 `microphone`（聊天室語音輸入需要）；所有本機快捷動作與經文參照必須優先於雲端 LLM 執行。

### 2026-12-30 — `b225b17`（PR #6：`fix(p0): harden inferway-chat proxy, restore public/asset source files, and fix CI`）
- **改了什麼**：
  1. 加固 `netlify/functions/inferway-chat.mjs`（伺服器端 `SYSTEM_PROMPT`、Origin 檢查、每 IP 速率限制、8 KiB／字數上限、20s timeout、`no-store`），並改寫 `src/bible-chatbot.js` 僅傳送 `{ model, question }` 與 `vite.config.ts` 轉發 `req.headers.host`，新增 `tests/inferway-chat.test.js`。
  2. 將 `.gitignore` 的 `public/asset/` 縮小為僅忽略 3 張鏡像 marker PNG，並從 `285d1d0~1` 還原 140 個 `public/asset/` 原始檔（`audio/`、`zion3d/**`、icon、og-image）。
  3. 修正 `src/exodus/knowledgePoints.ts` 的 2 處 Prettier 錯誤；更新 `tests/priority3.test.js`（3 項）與 `tests/geo-data.test.js`（2 項）以對齊 `285d1d0` 與 `33c6333` 的預期行為。
- **為什麼改**：
  - `inferway-chat.mjs` 原為完全無保護的公開 LLM 代理，存在金鑰額度被盜刷與 system prompt 劫持風險。
  - `285d1d0` 清理鏡像目錄時誤將整個 `public/asset/` 列入 `.gitignore`，導致 46 項單元測試與 jsDelivr CDN 全面失效。
  - CI 在最新 `main` 上因 lint 與過時測試斷言而失敗。
- **防重蹈覆轍**：所有變更合併前必須跑完 `npm run typecheck && npm run lint && npm test && npm run build`；更新 `.gitignore` 時必須核對 `scripts/sync-static-assets.js` 的實際同步清單。

### 2026-12-30 — `33c6333`（`update csv`）
- **改了什麼**：從 Google Sheets 同步更新 `public/data/`（`family.csv`、`geo.csv`、`geo-coordinates.csv`、`journeys.csv`、`locations.csv`），並將 `geo-coordinates.csv` 簡化為更精簡的多邊形頂點（43,399 筆）。
- **為什麼改**：降低歷史勢力地圖的下載與渲染負擔，並同步最新校訂的聖經地點與族譜資料。
- **防重蹈覆轍**：大幅簡化 `geo-coordinates.csv` 後，須同步檢查 `tests/geo-data.test.js` 的頂點數下限斷言。

### 2026-12-30 — `285d1d0`（`fix map, location and names`）
- **改了什麼**：
  1. 在 `src/bible.js` 改用最長匹配優先（longest-match-wins）+ 明確 `exclusions` 取代舊版啟發式漢字邊界檢查；長度 `<= 3` 的英文別名改採區分大小寫（`gu`）；新增族群／支派語境連結（`.ethnic-link`、`person-ethnic`）與 `verse_confirm === '無'` 明確停用連結支援。
  2. 在 `src/bible-chatbot.js` 停用 `#bibleChatToggle` 拖曳並改為固定角落位置；新增 Inferway 雲端模型切換與代理（`netlify/functions/inferway-chat.mjs`）。
  3. 擴充出埃及戰役知識點（`src/exodus/knowledgePoints.ts`）與 Stage 2–4 E2E 測試。
- **為什麼改**：修正古文中文經文相鄰漢字漏連、英文短名誤配介系詞（如 `on`）、族群誤連至個人祖先，以及聊天按鈕拖曳干擾手機操作的體驗問題。
- **防重蹈覆轍**：調整經文配對與 UI 行為時，務必同步執行 `npm test` 與 `npm run lint`（並確認新增的雲端對話不攔截本機快捷指令）。

### 2026-12-30 — `ada41b6`（`Expand Exodus campaigns and battle effects`）
- **改了什麼**：擴充 `src/exodus/` 戰役系統，加入 OpenFX 精靈圖集（`openfxPlayer.ts`）、像素特效（`pixelfx`）、閃箔評級（`foilTiers.ts`）、2.5D 視角（`projection.ts`）、存檔與難度（`campaignMeta.ts`）及 `GlbSpriteBaker.ts`。
- **為什麼改**：提升故事模式回合制戰役的演出品質、操作回饋與進度保存體驗。

### 2026-12-12 — `05d5250`（`optimize geo`）
- **改了什麼**：將原本大型 `geo-timeline.geojson` 拆分為 `geo.csv` + `geo-coordinates.csv` + `geo-feature-metadata.json`，並新增 `src/geo-coordinate-data.js` 與 `scripts/geo-csv.js`。
- **為什麼改**：讓歷史勢力疆界可由 Google Sheets 管理且減少檔案體積、加速載入。

### 2026-12-08 ~ 2026-12-12 — `8801598` ~ `f6f7019`
- **改了什麼**：新增 Netlify Forms 改善建議表單與私人 Sheets 同步（`submission-created.mjs`）、角色圖鑑翻牌與 3D 手持道具（`props.js`、`character-animation.js`、`tcg-glb-preview.js`）、角色預載優化、背景音樂與雙語支援。
- **為什麼改**：建立回饋管道、強化讀經遊戲化獎勵並控制行動裝置記憶體用量。

---

## 5. 延伸文件導覽

- 細部功能規格總樞：[`docs/0. directory.md`](docs/0.%20directory.md)
- 效能與 4 階段載入 SOP：[`docs/0. Optimization.md`](docs/0.%20Optimization.md)
- AI 協作與產品行為細則：[`docs/2. ai-assistant-handoff.md`](docs/2.%20ai-assistant-handoff.md)
- 外部部署、授權與長期技術債清單：[`followup.md`](followup.md)
