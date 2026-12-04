# MapBible — AI 助手交接與協作指引

這份文件記錄 MapBible 的穩定技術脈絡、產品行為與協作慣例，供後續維護者及 AI 助手延續工作。它是專案說明，不取代程式碼、測試、平台政策或使用者當下的明確要求。不要將私人憑證、debug token、`.env` 內容或使用者個人資料寫入本文件。

## 專案概況

MapBible 是以 Vite 建置的聖經地理與讀經網頁應用程式，包含互動地圖、旅程、族譜、生平、聖經研讀、3D 聖城、讀經進度與 AI 聖經問答。主要介面語言為繁體中文，部分操作與文件提供英文。

產品功能、資料來源、離線行為和設定步驟以 [README](../README.md)、[讀經進度指南](progress.md)、[Firebase 設定指南](firebase-setup.md) 及各主題文件為準；若本文與程式或最新文件矛盾，先核對程式和測試，再更新本文。

## 架構與資料持久性

- Vite 將 `index.html` 建置為靜態網站；目前瀏覽器執行功能主要是傳統 JavaScript 模組。`src/` 是執行程式的來源，`json/` 是譯本資料來源；TypeScript 尚未取代現行瀏覽器入口。
- `pretest` 和 `prebuild` 會執行 `scripts/sync-static-assets.js`，將列入同步清單的執行程式、譯本與圖示複製至 `public/`。修改需要發布的執行程式時，確認它已納入正確同步清單，且不要直接編輯產生的鏡像檔。
- Service Worker 負責離線應用程式外殼與資料快取。讀經進度和遊戲資源儲存在同源 `localStorage` 的 `mapbible-reading-progress`，不是 Service Worker 快取；正常網站部署或 Service Worker 更新不應清除此資料。清除網站資料、改變網域或更換瀏覽器仍可能無法存取原本的本機副本。
- Firebase Google 登入與 Firestore 是可選的跨裝置同步及備份；未登入時仍可用本機訪客進度。若本機與雲端資料不同，應保留使用者的選擇和既有備份流程，不要靜默覆寫其中一份。
- 修改 Sheets 參照資料時，區分來源試算表與 `public/data/` 離線快照；需要更新快照時使用 `npm run sync:data`，不要假設一般建置會下載最新資料。離線地圖資料由 `npm run sync:map` 更新。

## 重要產品行為與內容規範

### 讀經、成就與儲存

- 章節完成狀態、一次性章節獎勵、成就、升級和離線資源補算彼此相關。取消勾選章節不會追回已領取的獎勵；修改進度時維持既有防重複領取與同步語意。
- 手機聖城面板與系統設定視窗的互動不同：人物／小遊戲／成就等聖城面板要保留底部 dock 可操作，以便切換面板；「系統」使用原生 modal，開啟時會阻擋 dock 操作。不要把兩種行為合併，除非需求明確變更。
- 系統設定已有「設定 → 介面與畫質 → 鳴謝」分頁；手機視窗需保留標題列的關閉空間、正確安全區與內部捲動。非聖城模式視窗頂端位於主選單下方；聖城模式則避開底部 dock。
- AI 助手在電腦版預設靠右下；手機版非聖城模式亦靠右下，聖城模式需讓出 dock 空間。手機與電腦版拖曳位置分開儲存，避免跨尺寸共用座標。
- 手機鍵盤開啟時，AI 聊天面板上緣維持固定，依 Visual Viewport 將下緣移至鍵盤上方；不要讓鍵盤遮住輸入列。
- 3D 聖城相機限制最大俯仰，避免接近水平的角度看見地平線或地形邊界；更動 OrbitControls 的 polar-angle 限制時，驗證桌機與手機預設視角仍可正常操作。
- 3D 城牆的區域判定仍使用封閉多邊形；渲染時只有外圍城牆閉合，舊城南北牆和大衛城內牆採開放路徑。共用的牆段只在外圍繪製一次，城門投影至實際繪製的牆線。
- 讀經進度更新重建設施時，保留城門與固定建築的點擊範圍。城門提示按住時持續顯示，放開後五秒關閉。

### 聖經資料與配對

- 章節摘要使用原創內容，按「概述 → 多行分段大綱 → 整章經文參照」排列；保留儲存格內的實際換行。分段需完整涵蓋章節、互不重疊，並使用可連回讀經畫面的完整繁體中文書名及章:節格式。不要複製未確認授權的譯文或查經摘要。詳見 [聖經資料規範](bible.md)。
- 模糊的人物／地點名稱配對必須保守處理：單字漢字別名需在對齊的 CUV/KJV 對應經文中由英文名稱佐證；若經文節數無法對齊或證據不足，應停止該配對，不要猜測。詳見 [族譜資料規範](family.md) 及 `src/bible.js`。
- 資料來源、授權及出處需按實際採用的資料集核對；不可因資料已存在於網站就推定其授權可再散布。

## Firebase AI 與 App Check

- AI 問答使用 Firebase AI Logic；本機 AI 呼叫 App Check 會延遲至第一次送出 AI 問題時初始化。於 `localhost`／`127.0.0.1`，Firebase SDK 會在瀏覽器開發者工具 Console 印出 debug token。
- 本機 debug token 必須由使用者到 Firebase Console **Security → App Check → Apps → 對應 Web app → Manage debug tokens** 登記。Web app 必須與前端的 `VITE_FIREBASE_PROJECT_ID`、`VITE_FIREBASE_APP_ID` 相符；登記後重新載入。換瀏覽器設定檔可能產生新 token。
- Debug token 能繞過裝置驗證，應視同敏感憑證：不可提交 Git、寫入文件或公開分享。不要讀取或輸出 `.env`、`.env.local` 內容；它們應維持在 Git 忽略範圍內。
- 正式網站不可使用 debug token。Netlify 應設定該 Web app 的 reCAPTCHA Enterprise site key：`VITE_FIREBASE_APPCHECK_RECAPTCHA_KEY`，更新環境變數後重新部署。聊天介面的失敗提示統一為「系統線路暫時繁忙」，詳細錯誤記錄在瀏覽器 Console；維護者可參考 Firebase 設定指南排查。
- Firebase Console 的註冊、專案設定和 Netlify 環境變數需由有權限的使用者操作；程式碼變更無法代替這些外部設定。
- AI 請求會將使用者問題、近期對話及相關摘要送至 AI 服務；離線或服務不可用時使用本機摘要搜尋。涉及資料流或隱私的行為改動應同步更新說明文件。
- 聖經小幫手在排除介面指令與直接經文參照後，使用 `Xenova/paraphrase-multilingual-MiniLM-L12-v2`（[`src/bible-chat-model.js`](../src/bible-chat-model.js)）搭配關鍵詞 IDF 檢索 `FAQ.csv` 與 `Bible.csv`；語氣開場、段落轉折、依複雜度調整篇幅、熱門問題與 2 個精簡追問按鈕、分段打字機呈現皆不得竄改或腦補核心經文與教義重點。詳見 [FAQ 指南](FAQ.md)。

## 修改與驗證慣例

- 先讀取直接相關程式、測試和文件，再做範圍最小的修改；保留工作樹中與當前工作無關的變更，不要重設或清理使用者檔案。
- 延續既有命名、UI 文案、CSS 響應式模式與本機化方式。避免無關重構；需要新增行為時，同步更新直接相關的測試及文件。
- `src/styles/main.css` 使用 Tailwind CSS v3 的 `@tailwind` 指令，由 `postcss.config.js` 編譯；VS Code 內建 CSS 語言服務不認得這些指令，因此工作區忽略 unknown-at-rule lint。多行截斷同時保留標準 `line-clamp` 與 `-webkit-line-clamp`，以兼顧編輯器診斷和瀏覽器相容性。
- 優先以小型針對性測試驗證行為；專案完整測試為 `npm test`。此命令會先同步靜態資產。
- 建置使用 `npm run build`，同樣會先同步靜態資產。若出現大型 chunk 警告，需如實記錄；不能把警告說成建置失敗。
- 本機 Vite 預覽可用 `npm run dev:5500`，固定綁定 `127.0.0.1:5500`。其他可用命令見 [package.json](../package.json)；例如 `npm run test:e2e`、`npm run typecheck`、`npm run lint`。
- 不在範圍內的 Firebase、Sheets、Netlify 或瀏覽器設定無法只靠本機程式碼測試；明確區分「程式已修正」與「外部設定已完成」。

## 近期工作狀態

- 已完成系統設定的「介面與畫質」分頁、標題列關閉按鈕、鳴謝區域伸展與內部捲動，以及聖城／非聖城模式下的手機視窗定位。
- 已完成手機聖城面板共用視窗界線、底部 dock 切換行為，以及 AI 助手預設位置調整；系統設定仍是會阻擋 dock 的原生 modal。
- App Check 與其他聊天錯誤的細節記錄於 Console，介面顯示統一的繁忙提示；設定與排查步驟見 Firebase 設定文件。
- 最近一次驗證：`npm test` 91 項通過；`npm run build` 成功，Vite 顯示 bundle chunk 超過 500 kB 的警告。
- **尚需外部確認：** 若目前網站仍回報 App Check 401，請確認目前瀏覽器 Console 的 debug token 已註冊至正確 Firebase 專案及 Web app，或確認正式站的 site key 已設定並重新部署。不要只根據程式建置成功就宣稱 Firebase Console 端問題已解決。

## 常用檔案索引

- [主要頁面與 UI 結構](../index.html)
- [主要樣式與手機面板](../src/styles/main.css)
- [讀經進度與資源互動](../src/reading-progress.js)
- [設定與聖城面板行為](../src/app-settings.js)
- [聖經名稱配對](../src/bible.js)
- [AI 聊天與錯誤呈現](../src/bible-chatbot.js)
- [Firebase AI／進度同步與 App Check](../src/firebase-progress-sync.js)
- [靜態資產同步](../scripts/sync-static-assets.js)
- [主要回歸測試](../tests/priority3.test.js)
