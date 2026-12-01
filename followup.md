# 後續實作清單 / Follow-up Implementation

本清單追蹤離線閱讀及 GitHub → Netlify 發布目標的完成情況。程式庫可驗證的工作已標記完成；需要 Netlify 帳戶、正式推送或內容權利人確認的事項仍保留為待辦。

## 已完成

- [x] **提供首次離線使用的參照資料**：將地點、旅程及族譜 CSV 快照納入 `public/data/`，Service Worker 於安裝時快取。E2E 測試確認 Google Sheets 不可用時仍可載入三種資料。
- [x] **建立參照資料更新及備援流程**：`npm run sync:data` 下載並驗證來源 CSV；正式執行路徑依序使用線上試算表、已快取回應及內建快照。Node 與瀏覽器測試涵蓋離線備援。
- [x] **改善 Service Worker 更新安全性**：按建置內容產生獨立快取版本；更新安裝失敗時不會取代既有快取。Node 測試驗證失敗更新後舊快取仍在。
- [x] **提供離線聖經閱讀**：Service Worker 預快取 CUV、KJV；NCV、BBE 成功載入後快取。E2E 測試驗證離線重載後可讀取 CUV。
- [x] **本地建置前端依賴**：地圖、CSV、CSS 相關前端套件由本地依賴建置，不再需要 CDN 才能啟動核心介面。外部地圖圖磚仍需網路。
- [x] **統一正式與開發檔案來源**：`src/` 與 `json/` 為來源；`pretest`、`prebuild` 產生 `public/src/` 及 `public/json/`。測試會檢查產物與來源一致。
- [x] **修復 TypeScript、lint 與格式檢查**：`npm run typecheck`、`npm run lint` 及 `npm run format:check` 均已可執行並通過。TypeScript 模組目前仍未取代傳統 JavaScript 執行入口。
- [x] **建立可重複測試**：`npm test` 執行 Node.js 測試；`npm run test:e2e` 建置並執行 Playwright。瀏覽器測試覆蓋首次離線參照資料、離線 CUV 閱讀，以及成功同步後的離線備援。
- [x] **加入 Netlify 建置設定**：`netlify.toml` 指定 `npm run build` 和 `dist`。
- [x] **加入並驗證 5500 埠的 Vite 開發指令**：`npm run dev:5500` 使用 Vite 的模組轉換及 `public/` 路徑；實測頁面、設定檔及 Service Worker 均成功載入，地圖顯示 426 個地點及標記，CUV 可閱讀。VS Code Live Server 直接提供原始檔案，無法執行這個專案。
- [x] **移除已確認無用的一次性程式**：刪除未接入入口的 lazy-loader，以及空白或不再使用的 CSS／腳本修補工具。

## 尚待完成或確認

### 正式部署與更新

- [ ] 在 Netlify 確認網站已連結正確 GitHub 儲存庫及部署分支。
- [ ] 推送變更並確認 Netlify 自動建置、發布成功；檢查正式網站的頁面、譯本、參照資料與 Service Worker。
- [ ] 在正式網站驗證 Service Worker 安裝、重新連線更新及舊版快取保留。程式庫測試已模擬失敗更新，但不能代替正式環境驗證。
- [x] 已檢查目前公開網站：首頁回傳 HTTP 200，但 `/service-worker.js` 及 `/data/locations.csv` 回傳 HTTP 404。這表示目前線上部署尚未包含本次離線建置；仍需完成推送及部署驗證。
- [ ] 決定 Google Sheets 更新是否需要觸發 Netlify 建置。現況可由執行中的網站線上同步；`npm run sync:data` 則需另行執行後重新發布。

### 內容來源與授權

- [ ] 確認 CUV、NCV、KJV、BBE JSON 的實際來源及其複製、散布條件。
- [ ] 確認 Google Sheets 地點、旅程及族譜資料的來源與使用授權。
- [ ] 確認地圖圖磚服務的使用條款，並決定是否為專案加入 `LICENSE`。目前不應在未確認來源及權利前宣稱資料或專案採用特定授權。

### 架構與效能改善

- [ ] 評估是否逐步將現行 JavaScript 瀏覽器入口遷移至 TypeScript。現有 TypeScript 程式可通過型別檢查，但尚未整合成現行功能的替代執行路徑；遷移須以地圖、旅程、勢力、族譜和讀經功能回歸測試為前提。
- [ ] 評估 3–5 MB 譯本 JSON 的下載及記憶體成本；比較伺服器壓縮與按書卷拆分，同時保留離線閱讀及版本更新行為。
- [ ] 地圖圖磚目前依賴外部 OpenStreetMap 服務。若需要完整離線地圖，需另行評估儲存空間、資料更新與圖磚服務條款。

## 最新驗證結果

- `npm test`：9 項 Node.js 測試全部通過。
- `npm run test:e2e`：3 項 Playwright Chromium 測試通過。
- `npm run typecheck`、`npm run lint`、`npm run format:check`：通過。
- `npm run build`：通過；Netlify 發布目錄為 `dist/`。
- 公開網站檢查：首頁 HTTP 200；`/service-worker.js` 與 `/data/locations.csv` HTTP 404，尚未發布本次離線建置。

---

## English

This checklist tracks the offline-reading and GitHub-to-Netlify goals. Repository-verifiable work is marked complete. Items requiring access to the Netlify account, a production push, or confirmation from content rights holders remain open.

### Completed

- [x] **Bundle references for first-time offline use**: Location, journey, and family CSV snapshots are included in `public/data/` and precached by the Service Worker. E2E tests confirm all three datasets load when Google Sheets is unavailable.
- [x] **Add reference-data update and fallback**: `npm run sync:data` downloads and validates source CSVs. The runtime falls back from live spreadsheets to cached responses and then bundled snapshots. Node and browser tests cover offline fallback.
- [x] **Make Service Worker updates safer**: Build-content-specific caches isolate versions. A failed update installation does not replace existing caches; a Node test verifies the previous cache remains available.
- [x] **Support offline Bible reading**: CUV and KJV are precached; NCV and BBE are cached after successful use. E2E tests verify CUV reading after an offline reload.
- [x] **Bundle front-end dependencies locally**: The map, CSV, and CSS-related libraries are built from local dependencies, so core UI startup no longer requires a CDN. External map tiles still require network access.
- [x] **Synchronize development and production files**: `src/` and `json/` are canonical; `pretest` and `prebuild` generate `public/src/` and `public/json/`. Tests verify generated files match their sources.
- [x] **Restore TypeScript, lint, and formatting checks**: `npm run typecheck`, `npm run lint`, and `npm run format:check` are working and passing. TypeScript has not yet replaced the legacy JavaScript runtime entry.
- [x] **Establish repeatable tests**: `npm test` runs Node.js tests; `npm run test:e2e` builds the site and runs Playwright. Browser tests cover bundled offline references, offline CUV reading, and offline fallback after a successful sync.
- [x] **Add Netlify build settings**: `netlify.toml` sets `npm run build` and `dist`.
- [x] **Add and verify a Vite development command for port 5500**: `npm run dev:5500` handles npm module transformation and `public/` paths. Browser checks confirmed the page, config, and Service Worker load, all 426 locations and markers render, and CUV is readable. VS Code Live Server only serves source files and cannot run this project.
- [x] **Remove confirmed-unused one-off code**: Deleted the disconnected lazy-loader and empty or obsolete CSS/script repair utilities.

### Remaining or Unverified

#### Production Deployment and Updates

- [ ] Confirm in Netlify that the site is linked to the correct GitHub repository and deployment branch.
- [ ] Push the changes and verify that Netlify automatically builds and publishes them. Check the live page, translations, reference data, and Service Worker.
- [ ] Verify Service Worker installation, reconnect updates, and cache preservation on the live site. The repository test simulates a failed update but cannot replace production verification.
- [x] Checked the current public site: the homepage returns HTTP 200, but `/service-worker.js` and `/data/locations.csv` return HTTP 404. The live deployment does not yet include this offline build; a push and deployment verification are still required.
- [ ] Decide whether Google Sheets changes should trigger a Netlify build. The current site can synchronize online at runtime; `npm run sync:data` must be run separately and followed by a deployment to publish updated snapshots.

#### Content Sources and Licensing

- [ ] Confirm the actual sources and redistribution terms for the CUV, NCV, KJV, and BBE JSON files.
- [ ] Confirm the source and usage terms for the Google Sheets location, journey, and family datasets.
- [ ] Confirm map-tile terms and decide whether to add a project `LICENSE`. Do not claim a particular license for the project or its content before verifying provenance and rights.

#### Architecture and Performance

- [ ] Decide whether to migrate the active JavaScript browser entry point to TypeScript incrementally. Existing TypeScript code passes type-checking but has not been integrated as a replacement runtime; migration should preserve map, journey, sphere, family, and Bible-reading behavior through regression tests.
- [ ] Evaluate download and memory costs of the 3–5 MB translation JSON files. Compare server compression with splitting by book while preserving offline reading and update behavior.
- [ ] Map tiles currently depend on the external OpenStreetMap service. Fully offline maps require a separate evaluation of storage, data updates, and tile-service terms.

### Latest Validation

- `npm test`: all 9 Node.js tests passed.
- `npm run test:e2e`: all 3 Playwright Chromium tests passed.
- `npm run typecheck`, `npm run lint`, and `npm run format:check`: passed.
- `npm run build`: passed; the Netlify publish directory is `dist/`.
- Public-site check: homepage HTTP 200; `/service-worker.js` and `/data/locations.csv` HTTP 404, so this offline build is not deployed yet.
