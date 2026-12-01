# 後續實作清單 / Follow-up Implementation

這份清單整理目前程式檢查後仍未完成或尚未驗證的工作，並以「離線閱讀聖經，推送 GitHub 後由 Netlify 自動建置發布」為目標。未勾選項目不代表一定尚未在 Netlify 控制台設定；凡未能從程式庫驗證者，均標示為待確認。

## 優先處理：安全、離線閱讀與發布

- [x] **停止追蹤本機 `.env`**
  - 已從 Git 索引移除 `.env`，並保留本機檔案；既有 `.gitignore` 規則會避免再次追蹤。
- [ ] **私下檢查憑證與 Git 歷史**
  - 本次沒有讀取 `.env` 內容；請自行確認其中沒有私人金鑰、服務帳戶憑證或其他秘密。
  - 若有效憑證曾提交至 Git，撤銷並輪替；只停止追蹤檔案不會清除既有提交歷史。
  - 將本機設定與部署環境變數分開管理，不把秘密放進前端建置產物。

- [ ] **修復並統一 Service Worker**
  - `index.html` 目前註冊 `/service-worker.js`，但 `public/service-worker.js` 有語法錯誤。
  - `src/service-worker.js` 亦有語法錯誤；`src/sw/service-worker.ts` 是另一套尚未接入建置流程的實作，且目前無法通過型別檢查。
  - 選定一份正式實作，確保註冊 URL、Vite 輸出檔案、快取名稱與更新策略一致。
  - 確認正式發布後 Service Worker 可安裝、啟用、更新，且更新失敗時不會阻斷線上使用。

- [ ] **驗證離線閱讀完整流程**
  - 首次連線後可載入應用程式外殼及預設聖經譯本。
  - 斷線並重新開啟頁面後，仍可開啟聖經、切換書卷／章節並閱讀已快取資料。
  - 決定其他譯本的離線策略：選取並成功載入後快取，或首次安裝時下載全部譯本；介面應能辨識哪些譯本可離線。
  - 確認必要的地點、旅程與族譜參照資料可離線使用。
  - 重新連線後可取得新版應用程式及資料；地圖圖磚等外部資源可列為非必要的離線功能。

- [ ] **確認 GitHub → Netlify 自動部署**
  - 確認 Netlify 專案已連結正確 GitHub 儲存庫及正式部署分支。
  - 確認建置指令為 `npm run build`、發布目錄為 `dist`，並實際測試推送後是否自動部署。
  - 檢查正式網站上的頁面、資料檔、Service Worker 與更新流程。
  - 根目錄 `_headers` 未出現在目前的 Vite `dist/` 輸出中；確認是否仍需要該標頭。若需要，將其放入會被複製至發布目錄的位置或改用 Netlify 設定。
  - Google 試算表的變更不會因 GitHub 推送以外的事件自動觸發 Netlify 部署；若要自動發布試算表內容，需另設同步或建置觸發流程。

## 優先處理：入口、資料與品質檢查

- [ ] **統一開發與正式環境的程式來源**
  - 目前 `index.html` 載入傳統 JavaScript；TypeScript 的模式控制器、元件、狀態庫、事件匯流排及資料服務尚未接入目前執行入口。
  - 開發環境使用 `src/`，正式建置則會複製 `public/src/`；兩邊的 `main.js` 與 `Geo.js` 內容不同。
  - 決定唯一來源，逐步遷移功能並以實際瀏覽器測試確認地圖、旅程、勢力、族譜及聖經研讀均未退化，再移除舊實作。

- [ ] **修復 TypeScript 與建置檢查**
  - `tsconfig.json` 的 `useUnknownInConstraintVariables` 不是目前 TypeScript 支援的選項。
  - 修正兩份 Service Worker 的語法問題，讓 `npx tsc --noEmit` 可執行並檢查預期程式碼。
  - `src/services/google-sheets.ts` 使用 `papa-parse` 匯入名稱；確認套件名稱、依賴宣告與實際匯入一致。
  - `src/sw/service-worker.ts` 的 Workbox 匯入路徑使用空格，且 Workbox 依賴尚未明確納入專案依賴；修正後才納入建置。
  - Vite 建置目前成功，但不會自動替未接入入口的 TypeScript 模組執行型別檢查。

- [ ] **建立可重複的測試流程**
  - `npm test` 目前是固定失敗訊息。
  - `tests/priority3.test.js` 使用 CommonJS `require`，但專案設定為 ESM，需統一模組格式。
  - 更新測試中過期的 Service Worker 路徑與斷言。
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

- `npm run build`：成功；但不代表 TypeScript、Service Worker 或離線流程已驗證。
- `npm run lint`：失敗，1,438 個錯誤、91 個警告。
- `npx tsc --noEmit`：失敗，包含無效 TypeScript 選項與 Service Worker 程式錯誤。
- `node --test tests/priority3.test.js`：失敗，測試尚未開始執行斷言。
- `node --check public/service-worker.js`：失敗，正式頁面目前註冊的 Service Worker 無法通過語法檢查。

---

## English

This checklist records issues found during the project review that remain unresolved or unverified. The target is **offline Bible reading, with GitHub pushes triggering automatic Netlify builds and deployments**. An unchecked item means it has not been completed or verified from the repository; Netlify dashboard settings may exist but were not confirmed here.

### Priority: Security, Offline Reading, and Deployment

- [x] **Stop tracking the local `.env` file**
  - `.env` has been removed from the Git index while the local file is preserved; the existing `.gitignore` rule prevents it from being tracked again.
- [ ] **Privately review credentials and Git history**
  - The `.env` contents were not inspected. Confirm privately that it contains no private keys, service-account credentials, or other secrets.
  - If valid credentials were committed, revoke and rotate them; untracking the file does not erase existing Git history.
  - Keep local configuration and deployment environment variables separate; never put secrets in client-side build output.

- [ ] **Repair and consolidate the Service Worker**
  - `index.html` currently registers `/service-worker.js`, but `public/service-worker.js` has a JavaScript syntax error.
  - `src/service-worker.js` also has a syntax error. `src/sw/service-worker.ts` is a separate implementation that is not integrated into the build and currently fails type-checking.
  - Choose one production implementation and align its registration URL, Vite output, cache names, and update strategy.
  - Verify that the worker installs, activates, and updates in production without blocking online use if an update fails.

- [ ] **Verify the complete offline-reading flow**
  - After the first online visit, the app shell and default Bible translation are available.
  - After disconnecting and reopening the page, users can open the Bible, navigate books and chapters, and read cached content.
  - Decide how other translations become available offline: cache each after it has loaded successfully, or download all translations during setup. Show which translations are ready for offline use.
  - Verify that essential location, journey, and family references are available offline.
  - After reconnecting, the app and data can update. Map tiles and other external resources may remain optional offline features.

- [ ] **Verify GitHub-to-Netlify automatic deployment**
  - Confirm the Netlify site is connected to the correct GitHub repository and production branch.
  - Confirm the build command is `npm run build`, the publish directory is `dist`, and a push actually triggers deployment.
  - Verify the deployed page, data files, Service Worker, and update flow.
  - The root `_headers` file is absent from the current Vite `dist/` output. Confirm whether the header is still needed; if so, place it where it is copied into the publish directory or configure it through Netlify.
  - Google Sheets changes do not trigger a Netlify deployment by themselves. Automating publication of sheet content requires a separate sync or build-trigger workflow.

### Priority: Entry Point, Data, and Quality Checks

- [ ] **Unify code sources for development and production**
  - `index.html` currently loads legacy JavaScript. The TypeScript mode controllers, components, store, event bus, and data service are not connected to the current runtime entry.
  - Development uses `src/`, while production copies `public/src/`; the `main.js` and `Geo.js` copies differ.
  - Choose one source of truth and migrate incrementally. Use browser tests to verify map, journey, sphere-of-influence, family, and Bible-reading features before removing legacy implementations.

- [ ] **Repair TypeScript and build checks**
  - `useUnknownInConstraintVariables` in `tsconfig.json` is not a valid option for the installed TypeScript compiler.
  - Fix the syntax errors in both Service Worker files so `npx tsc --noEmit` can validate the intended code.
  - `src/services/google-sheets.ts` imports `papa-parse`; align the package name, dependency declaration, and import.
  - `src/sw/service-worker.ts` uses Workbox import paths containing spaces, and Workbox dependencies are not explicitly declared; correct these before integrating it into the build.
  - Vite currently builds successfully, but does not automatically type-check TypeScript modules that are not connected to its entry.

- [ ] **Establish a repeatable test workflow**
  - `npm test` currently exits with a fixed failure message.
  - `tests/priority3.test.js` uses CommonJS `require` in an ESM project; standardize its module format.
  - Update stale Service Worker paths and assertions in the test.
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

- `npm run build`: passed; this does not verify TypeScript, the Service Worker, or offline behavior.
- `npm run lint`: failed with 1,438 errors and 91 warnings.
- `npx tsc --noEmit`: failed due to an invalid TypeScript option and Service Worker errors.
- `node --test tests/priority3.test.js`: failed before running assertions.
- `node --check public/service-worker.js`: failed; the Service Worker currently registered by the page does not pass syntax validation.
