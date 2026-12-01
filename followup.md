# 後續實作清單 / Follow-up Implementation

這份清單整理目前程式檢查後仍未完成或尚未驗證的工作，並以「離線閱讀聖經，推送 GitHub 後由 Netlify 自動建置發布」為目標。未勾選項目不代表一定尚未在 Netlify 控制台設定；凡未能從程式庫驗證者，均標示為待確認。

## 優先處理：安全、離線閱讀與發布

- [x] **停止追蹤本機 `.env`**
  - 已從 Git 索引移除 `.env`，並保留本機檔案；既有 `.gitignore` 規則會避免再次追蹤。

- [ ] **修復並統一 Service Worker**
  - [x] 統一為 `public/service-worker.js`；`index.html` 註冊 `/service-worker.js`，Vite 建置會將檔案複製至 `dist/service-worker.js`。
  - [x] 移除未接入建置且有語法／型別錯誤的重複 Service Worker 實作，並移除指向舊路徑、實際上不需要的根目錄 `_headers`。
  - [x] 將舊版 Workbox 譯本快取列入啟用時清理，避免舊快取長期殘留。
  - [x] 本機 production preview 瀏覽器驗證 worker 已安裝並控制頁面；斷線後重載仍可取得 CUV，譯本 JSON 回應 200 並包含 66 卷。
  - [ ] 在正式發布網站驗證安裝、啟用及更新；若更新安裝失敗，舊版仍應繼續服務線上頁面。

- [ ] **驗證離線閱讀完整流程**
  - [x] 已驗證斷線重載後應用程式外殼、樣式及預設 CUV 可用，讀經面板可顯示經文。
  - [x] 離線時可切換至馬太福音第 2 章並讀取 2:1。
  - [x] 離線策略：CUV 與 KJV 在 Service Worker 安裝時預先快取；NCV、BBE 首次成功載入後按需快取。Production preview 中，斷線後 KJV 檔案仍回傳 HTTP 200（4,855,738 bytes）。
  - [ ] 重新離線開啟後驗證非預設譯本可載入。
  - [x] KJV JSON 已在離線狀態從 Service Worker 可用的資料快取讀取成功；讀經介面重新載入後顯示 KJV 經文仍待獨立確認。
  - [x] 已加入逐本離線狀態標示；瀏覽器確認 CUV、NCV、KJV 顯示可離線，未載入的 BBE 顯示未快取，且成功載入 KJV 後狀態會更新。
  - [ ] 確認必要的地點、旅程與族譜參照資料可離線使用；目前正式入口載入的 `public/src/` 仍直接同步 Google Sheets，`src/offline-data.json` 僅由未接入入口的 TypeScript 資料服務使用，尚未成為正式頁面的備援資料。
  - [ ] 驗證重新連線後可取得新版應用程式及資料；地圖圖磚等外部資源可列為非必要的離線功能。

- [ ] **確認 GitHub → Netlify 自動部署**
  - 確認 Netlify 專案已連結正確 GitHub 儲存庫及正式部署分支。
  - 確認建置指令為 `npm run build`、發布目錄為 `dist`，並實際測試推送後是否自動部署。
  - 檢查正式網站上的頁面、資料檔、Service Worker 與更新流程。
  - [x] 已確認不需要此標頭：worker 位於網站根目錄，預設可控制 `/` 範圍；移除未納入 `dist/` 的舊 `_headers` 檔案。
  - Google 試算表的變更不會因 GitHub 推送以外的事件自動觸發 Netlify 部署；若要自動發布試算表內容，需另設同步或建置觸發流程。

## 優先處理：入口、資料與品質檢查

- [ ] **統一開發與正式環境的程式來源**
  - 目前 `index.html` 載入傳統 JavaScript；TypeScript 的模式控制器、元件、狀態庫、事件匯流排及資料服務尚未接入目前執行入口。
  - 開發環境使用 `src/`，正式建置則會複製 `public/src/`；兩邊的 `main.js` 與 `Geo.js` 內容不同。
  - 決定唯一來源，逐步遷移功能並以實際瀏覽器測試確認地圖、旅程、勢力、族譜及聖經研讀均未退化，再移除舊實作。

- [ ] **修復 TypeScript 與建置檢查**
  - `tsconfig.json` 的 `useUnknownInConstraintVariables` 不是目前 TypeScript 支援的選項。
  - 正式入口已不再包含未使用且損壞的 Service Worker TypeScript 實作；TypeScript 組態和其他程式碼的檢查仍待修復。
  - `src/services/google-sheets.ts` 使用 `papa-parse` 匯入名稱；確認套件名稱、依賴宣告與實際匯入一致。
  - Vite 建置目前成功，但不會自動替未接入入口的 TypeScript 模組執行型別檢查。

- [ ] **建立可重複的測試流程**
  - [x] `npm test` 已接上 Node.js 測試執行器；將結構測試改為 ESM 並更新為驗證正式 Service Worker 路徑。
  - `tests/e2e/map-flow.e2e.ts` 的 `data-mode`、`data-testid` 選擇器與現有頁面不一致；補上穩定選擇器或更新測試，並設定 Playwright 執行方式。
  - 加入離線啟動、譯本讀取及 Service Worker 更新的端對端測試。

- [ ] **讓 lint 與格式檢查回到可用狀態**
  - 目前 `npm run lint` 回報 1,438 個錯誤及 91 個警告，其中 1,427 個錯誤來自 Prettier 規則。
  - 先統一格式，再處理剩餘 lint 錯誤與警告；避免把格式修正誤當成功能驗證。
  - 考慮在 `package.json` 加入明確的開發伺服器指令，並統一文件中的執行方式。

## 後續改善

- [ ] **統一資料來源與更新責任**
  - 確認目前執行中的 JavaScript 如何載入 Google 試算表、GitHub 與本地資料；再逐步接入共用資料服務及結構驗證。
  - 明確定義線上資料更新失敗時，何時使用內建資料，以及快取資料如何更新。
  - 將重複的 `json/` 與 `public/json/` 譯本維持為單一來源，透過建置流程產生正式網站所需檔案。

- [ ] **評估聖經資料載入效能**
  - 每個譯本 JSON 約 3.3–4.9 MB，目前載入一個譯本時會下載並保留整份資料。
  - 評估按書卷拆分或伺服器壓縮；維持離線可讀的同時，降低首次下載量與記憶體用量。
  - 評估將關鍵前端資源從 CDN 移至本地建置，避免離線閱讀依賴外部資源可達性。

- [ ] **清理確認不再需要的程式**
  - `src/main.js.lazy-loader.js` 未由目前入口載入；`fix_script.py` 為空檔。
  - `extract_css.py`、`remove_duplicate.py` 未由 npm scripts 呼叫，確認不再需要後再移除或標註用途。
  - 先完成入口遷移及功能回歸測試，再移除任何舊版程式或靜態副本。

- [ ] **補齊內容來源與授權**
  - 記錄各聖經譯本、地圖圖磚及其他外部資料的來源、授權及使用限制。
  - 明確標示專案本身的授權方式。

## 最近一次檢查結果

- `npm run build`：成功；產物包含 `dist/service-worker.js` 與公開的本地譯本檔案，但不代表正式網站更新流程已驗證。
- `node --check public/service-worker.js`：成功。
- 離線瀏覽器測試：應用程式外殼、樣式、預設 CUV、書卷／章節切換及馬太福音 2:1 均可使用。
- KJV 已隨 Service Worker 安裝預快取，且斷線時由頁面請求回傳 HTTP 200；NCV 的重新離線讀經畫面仍待確認。Google Sheets 同步與 OpenStreetMap 圖磚離線不可用，屬預期限制。
- 譯本狀態標示已在瀏覽器驗證：已快取譯本與未快取譯本能正確區分，載入新譯本後會更新。
- `npm run lint`：失敗，1,438 個錯誤、91 個警告。
- `npx tsc --noEmit`：仍失敗；包含無效 TypeScript 選項及多項既有 TypeScript 模組錯誤，已移除的 Service Worker 不再出現在診斷中。
- `npm test`：6 項 Node.js 測試全部通過，包含正式 Service Worker 來源、註冊路徑及預快取資料檢查。

---

## English

This checklist records issues found during the project review that remain unresolved or unverified. The target is **offline Bible reading, with GitHub pushes triggering automatic Netlify builds and deployments**. An unchecked item means it has not been completed or verified from the repository; Netlify dashboard settings may exist but were not confirmed here.

### Priority: Security, Offline Reading, and Deployment

- [x] **Stop tracking the local `.env` file**
  - `.env` has been removed from the Git index while the local file is preserved; the existing `.gitignore` rule prevents it from being tracked again.

- [ ] **Repair and consolidate the Service Worker**
  - [x] Consolidated on `public/service-worker.js`; `index.html` registers `/service-worker.js`, and Vite copies it to `dist/service-worker.js`.
  - [x] Removed the unused, broken duplicate worker implementations and the obsolete root `_headers` file, which pointed to the old path and was unnecessary for a root-level worker.
  - [x] Added the old Workbox translation cache to activation cleanup.
  - [x] A local production-preview browser test confirmed the worker installed and controlled the page; after taking the page offline, reload succeeded and the cached CUV returned HTTP 200 with all 66 books.
  - [ ] Verify installation, activation, and update behavior on the deployed site; confirm that a failed update leaves the prior worker serving pages.

- [ ] **Verify the complete offline-reading flow**
  - [x] An offline reload loads the app shell and styles; the Bible reader opens and shows cached CUV text.
  - [x] While offline, navigating to Matthew chapter 2 and reading verse 1 succeeds.
  - [x] Offline policy: precache CUV and KJV during Service Worker installation; cache NCV and BBE after their first successful load. In the production preview, the KJV request returned HTTP 200 while offline (4,855,738 bytes).
  - [ ] Verify that a non-default translation can be loaded after an offline reload.
  - [x] The KJV JSON was successfully read from the Service Worker’s data cache while offline; verifying that the reader UI renders KJV after an offline reload remains separate.
  - [x] Added per-translation offline status indicators. The browser showed CUV, NCV, and KJV as ready, BBE as uncached, and updated KJV after it loaded successfully.
  - [ ] Verify essential location, journey, and family references offline. The active `public/src/` runtime still syncs Google Sheets directly; `src/offline-data.json` is only used by the TypeScript data service, which is not connected to the entry point, so it is not yet a production fallback.
  - [ ] Verify app/data updates after reconnecting. Map tiles and other external resources may remain optional offline features.

- [ ] **Verify GitHub-to-Netlify automatic deployment**
  - Confirm the Netlify site is connected to the correct GitHub repository and production branch.
  - Confirm the build command is `npm run build`, the publish directory is `dist`, and a push actually triggers deployment.
  - Verify the deployed page, data files, Service Worker, and update flow.
  - [x] Confirmed the header is unnecessary: a worker served at the site root can control `/` by default. Removed the old `_headers` file, which was not copied into `dist/`.
  - Google Sheets changes do not trigger a Netlify deployment by themselves. Automating publication of sheet content requires a separate sync or build-trigger workflow.

### Priority: Entry Point, Data, and Quality Checks

- [ ] **Unify code sources for development and production**
  - `index.html` currently loads legacy JavaScript. The TypeScript mode controllers, components, store, event bus, and data service are not connected to the current runtime entry.
  - Development uses `src/`, while production copies `public/src/`; the `main.js` and `Geo.js` copies differ.
  - Choose one source of truth and migrate incrementally. Use browser tests to verify map, journey, sphere-of-influence, family, and Bible-reading features before removing legacy implementations.

- [ ] **Repair TypeScript and build checks**
  - `useUnknownInConstraintVariables` in `tsconfig.json` is not a valid option for the installed TypeScript compiler.
  - The unused, broken TypeScript Service Worker is no longer part of the project; the TypeScript configuration and remaining source diagnostics still need repair.
  - `src/services/google-sheets.ts` imports `papa-parse`; align the package name, dependency declaration, and import.
  - Vite currently builds successfully, but does not automatically type-check TypeScript modules that are not connected to its entry.

- [ ] **Establish a repeatable test workflow**
  - [x] Connected `npm test` to Node.js; converted the structural test to ESM and updated it to verify the production Service Worker path.
  - Selectors such as `data-mode` and `data-testid` in `tests/e2e/map-flow.e2e.ts` do not match the current page. Add stable selectors or update the tests, then configure Playwright execution.
  - Add end-to-end coverage for offline startup, Bible reading, and Service Worker updates.

- [ ] **Restore usable lint and formatting checks**
  - `npm run lint` currently reports 1,438 errors and 91 warnings; 1,427 errors are from Prettier rules.
  - Normalize formatting, then address remaining lint errors and warnings. Formatting success is not a substitute for functional tests.
  - Consider adding an explicit development-server script to `package.json` and use it consistently in documentation.

### Follow-up Improvements

- [ ] **Consolidate data ownership and update behavior**
  - Verify how the active JavaScript runtime loads Google Sheets, GitHub, and local data before gradually integrating the shared data service and schema validation.
  - Define when bundled data is used after an online update fails, and how cached records are refreshed.
  - Keep duplicate `json/` and `public/json/` translations in one source of truth and generate the production files during the build.

- [ ] **Evaluate Bible data-loading performance**
  - Each translation JSON is approximately 3.3–4.9 MB; loading one translation currently downloads and retains the complete file.
  - Evaluate splitting data by book or enabling server compression while preserving offline reading.
  - Consider bundling essential front-end assets locally so offline reading does not depend on external CDNs.

- [ ] **Remove code only after confirming it is obsolete**
  - `src/main.js.lazy-loader.js` is not loaded by the current entry; `fix_script.py` is empty.
  - `extract_css.py` and `remove_duplicate.py` are not invoked by npm scripts; confirm they are no longer needed before removing them or document their purpose.
  - Complete entry-point migration and regression tests before removing legacy code or static copies.

- [ ] **Document content sources and licensing**
  - Record sources, licenses, and usage restrictions for Bible translations, map tiles, and other external data.
  - Specify the project license.

### Latest Check Results

- `npm run build`: passed; `dist/service-worker.js` and the public translation files are present, but production update behavior is not yet verified.
- `node --check public/service-worker.js`: passed.
- Offline browser test: app shell, styles, default CUV, book/chapter navigation, and Matthew 2:1 worked offline.
- KJV is precached during Service Worker installation, and a page request returned HTTP 200 while offline. Rendering KJV in the reader after an offline reload remains unverified; Google Sheets sync and OpenStreetMap tiles are unavailable offline as expected.
- Translation status indicators correctly distinguished cached from uncached versions and updated after a new version loaded.
- `node --check public/service-worker.js`: passed.
- Offline browser smoke test: app shell, stylesheet, Bible reader, and cached CUV text worked after an offline reload. Google Sheets sync and OpenStreetMap tiles remained unavailable offline as expected.
- `npm run lint`: failed with 1,438 errors and 91 warnings.
- `npx tsc --noEmit`: not rerun yet; `tsconfig.json` still contains an option previously identified as invalid.
- `npm test`: all 6 Node.js tests passed, including checks for the production Service Worker source, registration path, and precache assets.
