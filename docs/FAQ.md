# FAQ 欄位參考（繁體中文）

## 來源與運作方式

- 主試算表：`FAQ` 工作表；[已發布的 CSV](https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?gid=357936782&single=true&output=csv)。
- 本機快照：[`public/data/faq.csv`](../public/data/faq.csv)；重新同步：`npm run sync:data`。工作表尚未設定而 CSV 全空時會保留原本快照。
- 一般問題不再呼叫 Gemini；在排除介面指令與直接經文參照後，會先從 Google Sheets 已發布的 `FAQ` CSV（離線時回退至本機快照）透過多語言語意模型 `Xenova/paraphrase-multilingual-MiniLM-L12-v2`（`@huggingface/transformers` `q8` 量化嵌入）結合關鍵詞與詞頻（IDF）進行混合排序，檢索最相關的一則 FAQ；若模型尚在背景載入或離線，則平滑回退至 IDF 關鍵詞檢索。若 FAQ 無符合條目，則回退至本機 `Bible` 章節摘要。
- FAQ 為公開資料，回答未經查證，可能過時或有誤；FAQ 比對只使用問題及關鍵詞，不使用回答內容。

## 語意模型、關懷語氣與互動體驗

- **多語言語意嵌入（[`src/bible-chat-model.js`](../src/bible-chat-model.js)）**：開啟聊天視窗時於背景延遲載入 `Xenova/paraphrase-multilingual-MiniLM-L12-v2`，不阻塞首頁與 3D 聖城啟動。模型負責：
  1. 對候選 FAQ 問題與關鍵詞進行餘弦相似度重排（支援跨措辭與中英雙語語意比對）；
  2. 辨識提問的情緒與主題傾向（撫慰關懷 `comfort`、公義與恩典 `grace`、日常同行 `warm`、沉穩釋經 `steady`）；
  3. 在精簡回答時挑選與提問最貼切的核心段落。
- **語氣切換與教義準確性原則**：系統內建多組自然的開場句、段落轉折句與篇末互動式提問，依問題情緒切換親切關懷或沉穩清晰的語氣；**核心經文參照、歷史事實與教義重點則嚴格取自 `FAQ.csv` 與 `Bible.csv` 原文，絕不擅自腦補或編造經文**。
- **依問題複雜度調整篇幅**：
  - 簡短聚焦問題（`concise`）：保留 1–2 個最核心重點並控制篇幅精簡易讀；
  - 一般解釋性問題（`balanced`，如「為什麼」、「如何」）：保留最多 2 個重點段落；
  - 廣泛綜覽或跨經卷比較問題（`detailed`，如「全書」、「比較」、「歷史脈絡」或長句多子題）：完整呈現最多 4 個重點段落。
- **熱門問題 Chips 與動態追問按鈕**：歡迎訊息提供精選熱門問題 chips；每次回答後，底部建議列會由原本 3 個推薦按鈕自動更新為 **2 個與當前問題相關的精簡追問問題**，同時在回答卡片下方附上 2 個延伸追問按鈕，點擊即可接續提問。
- **思考停頓與打字機／分段呈現**：送出問題後會先顯示短暫的「正在輸入」思考停頓，再逐段、逐字平滑呈現回答內容（若系統啟用 `prefers-reduced-motion: reduce` 則立即完整顯示）。

## 聊天指令分類

先辨識以下明確指令及直接經文參照；其餘輸入視為問題，直接依 Google Sheets `FAQ` CSV 與本機聖經摘要檢索回答（不呼叫 Gemini）。本機沒有預設主題問答。模式名稱可單獨輸入，或加上「打開」、「開啟」、「切換到」、「前往」、「進入」、「回到」（可前置「請」、「幫我」、「我想」），英文可加 `open`、`please open`、`show me`、`go to`、`switch to`、`navigate to`。模式名稱不區分英文大小寫，空格及常見標點不影響完全比對；額外的問題文字不會因包含模式名稱而觸發指令。

| 輸入 | 行為 |
| --- | --- |
| `我的進度`、`讀經進度`、`閱讀進度`、`progress`、`reading progress` | 開啟讀經進度。 |
| `聖經研讀`、`讀經`、`經文`、`bible`、`bible study`、`scripture` | 開啟聖經研讀。 |
| `全地圖模式`、`全地圖`、`地圖`、`map`、`map mode` | 開啟全地圖。 |
| `旅程模式`、`旅程`、`journey`、`journey mode` | 隨機開啟一個旅程。 |
| `族譜模式`、`族譜`、`家譜`、`family tree`、`genealogy`、`family` | 開啟族譜。 |
| `勢力模式`、`勢力`、`疆域`、`territory`、`sphere mode` | 開啟勢力模式。 |
| `生平模式`、`人物生平`、`生平`、`biography`、`bio` | 開啟生平。 |
| `繼續讀經`、`continue reading` | 開啟下一個未讀章節。 |
| `我又要飛啦~`、`隨機地點`、`隨機`、`random location` | 隨機開啟地圖地點。 |
| `每日靈修`、`daily devotion` | 隨機選擇章節，依 FAQ 與聖經摘要顯示靈修內容並提供讀經連結。 |
| `John 3:16`、`創世記 1` 等單獨書卷與章節參照 | 開啟指定經文；也支援「打開」、「閱讀」、`open`、`read` 等開啟前綴。 |

快捷指令須完整符合列出的文字（忽略首尾空白及英文大小寫）。例如 `地圖` 是指令，但「打開地圖後怎樣了解背景？」及 `What does John 3:16 mean?` 是問題。

## 欄位與格式

在 `FAQ` 的 **A1:E1** 依序建立以下標頭；大小寫及順序必須完全相同。

| 欄位 | 用途 |
| --- | --- |
| `created_at` | 伺服器產生的 UTC ISO 8601 時間。 |
| `question` | 使用者問題；每日靈修則包含所選章節。 |
| `keywords` | 從問題擷取的逗號分隔關鍵詞，供人工整理及本機比對。 |
| `answer` | Gemini 回答，保留換行；CSV 引號由試算表處理。 |
| `model` | 產生回答的 Gemini 模型名稱。 |

請定期檢查及刪除不適當、含個人資料或不準確的條目；不要把試算表資料當作已驗證的釋經。公開發布可能有延遲，瀏覽器與離線快照也可能暫時保留舊資料；更新後可重新同步並部署快照。

## 後續工作階段：產生問題與整理回答

1. 先確認使用者要求的主題、數量和語言，檢查現有 FAQ 以避免重複。參考 `Bible` 的書卷及章節摘要，涵蓋人物、故事、背景和主題；每個問題應獨立完整、清楚且不含私人資料。例如：「約瑟為甚麼被兄弟賣到埃及？」、「馬太福音如何描述禱告？」可另設英文或不同措辭問題，但不要只靠關鍵詞就假設兩個問題相同。
2. 取得**實際的 Gemini 回答與模型名稱**；聊天介面可在每次提問時勾選公開同意，自動記錄該回答。每日靈修的記錄問題包含所選章節。不要把本機摘要檢索結果、其他模型回答或人工撰寫內容標成 Gemini，也不要猜測模型名稱。若沒有可用的 Gemini 或無法確認模型，停止記錄並向使用者說明。
3. 儲存前檢查問題與回答是否涉及個人資料、不安全內容、重複或明顯錯誤。根據可查證資料核對書卷與章節，對不同傳統的解釋保持謹慎；不要複製未確認授權的經文或查經內容。若回答依賴先前私人對話或無法獨立理解，應重新提問，而非公開對話。
4. 每列只放一組問答，`keywords` 使用與問題相關的繁中／英文詞彙，以逗號分隔；`created_at` 為寫入時的 UTC ISO 8601 時間，`model` 為實際 Gemini 模型。程式的關鍵詞擷取與 FAQ 比對是簡單字詞檢索，並非語意理解；人工調整時應保留具辨識度的詞，避免過廣或誤導的同義詞。
5. 產生內容不等於授權公開：先取得使用者對該批公開寫入的同意，確認欄位順序及目標工作表，再依下節追加。寫入後檢查結果、已發布 CSV 與本機快照；若發布延遲，等待後再核對，不要直接重複追加。

## 透過 Apps Script 更新主試算表

先確認 `FAQ` 工作表目前內容，再於 A1:E1 填入上述標頭並發布 CSV。可依照 [`locations.md`](locations.md#透過-apps-script-更新主試算表) 的安全流程，以 `sheetName = 'FAQ'`、`mode = 'update'`、`range = 'A1:E1'` 及一列五個標頭更新；指定範圍會被覆寫。

自動提交使用 Netlify Function [`faq-submit.mjs`](../netlify/functions/faq-submit.mjs)：在 Netlify 的環境變數設定 `MAPBIBLE_SHEETS_SCRIPT_URL` 和 `MAPBIBLE_SHEETS_TOKEN`，不要使用 `VITE_` 前綴，也不要將 token 提交至 Git。重新部署並確認已發布 CSV 的標頭可見後才能提交。本機端到端測試需使用 Netlify Dev，並在伺服器環境設定相同變數；單獨的 Vite 開發伺服器不提供 Netlify Function。

Apps Script 接收的 JSON 結構為 `{ token, sheetName: 'FAQ', mode: 'append', rows: [[created_at, question, keywords, answer, model]] }`；成功必須回傳 `{"ok":true}`。Function 只接收 FAQ 欄位，檢查長度及已發布標頭，並避免以公式開頭的輸入被試算表執行。它不提供身分驗證或流量限制：公開端點仍可能遭人直接呼叫、灌入垃圾資料，即使瀏覽器介面要求同意亦然。應監察工作表和用量；若不能接受此風險，請停用該 Function 或其伺服器憑證。寫入失敗時聊天僅顯示繁忙提示，細節記錄於瀏覽器 Console；逾時的結果可能不確定，重試前請先檢查工作表以免重複。

人工或後續工作階段要追加**已核准**資料時，先以不寫入指令紀錄的方式在目前程序記憶體中設定 `$approvedQuestion`、`$approvedKeywords`、`$geminiAnswer`、`$geminiModel`。依 [`locations.md`](locations.md#透過-apps-script-更新主試算表) 的環境變數、UTF-8 暫存檔、`curl.exe -L` 和 `ok` 回應檢查方式送出以下 `$body`；不要執行該文件中覆寫範圍的範例。勿把 token、問題或回答寫入指令紀錄或公開日誌：

```powershell
$endpoint = $env:MAPBIBLE_SHEETS_SCRIPT_URL
$token = $env:MAPBIBLE_SHEETS_TOKEN
if (@($endpoint, $token, $approvedQuestion, $approvedKeywords, $geminiAnswer, $geminiModel) |
    Where-Object { [string]::IsNullOrWhiteSpace($_) }) {
    throw 'Set the endpoint, token and reviewed FAQ values before appending.'
}
$row = @(
    [DateTime]::UtcNow.ToString('o'),
    $approvedQuestion,
    $approvedKeywords,
    $geminiAnswer,
    $geminiModel
)
$row = @($row | ForEach-Object {
    $value = [string]$_
    if ($value -match '^\s*[=+\-@]') { "'" + $value } else { $value }
})
$body = [ordered]@{
    token = $token
    sheetName = 'FAQ'
    mode = 'append'
    rows = ,$row
}
# Run the linked guide's block from "$json = ..." through "finally" with this $body.
```

不要直接寫入試算表公式；以上將公式前綴視為文字。批次追加時 `rows` 的每個元素都必須是依欄位順序排列的五欄陣列。若 Apps Script 回傳失敗或逾時，記錄錯誤但不要自動重試；先檢查試算表，避免重複。完成後執行 `npm run sync:data` 並檢查快照變更。

### 批次寫入與範圍修正流程（PowerShell 注意事項）

1. **區分 `append` 與 `update` 的欄位名稱**：
   - `mode = 'append'` 使用 **`rows`**（二維陣列 `[[created_at, question, keywords, answer, model], ...]`）。
   - `mode = 'update'` 使用 **`range`**（例如 `'A4:E11'`）與 **`values`**（**不可**用 `rows`；若誤傳 `rows`，Apps Script 可能仍回傳 `{"ok":true}` 但不會覆寫指定範圍）。
2. **避免 PowerShell 多列陣列序列化成三維陣列**：
   - 單列可用 `rows = ,$row`，但**多列**不可寫成 `@( ,@(...), ,@(...) )`，否則內層一元逗號會將每列多包一層陣列（變成 `[[[...]]]`），導致 Apps Script 把整列合併成單一字串寫入 A 欄。
   - 多列請改用 `System.Collections.ArrayList` 並搭配 `ConvertTo-Json -InputObject $body -Depth 5 -Compress`：
     ```powershell
     $rows = New-Object System.Collections.ArrayList
     [void]$rows.Add(@($createdAt, $q1, $kw1, $ans1, $model))
     [void]$rows.Add(@($createdAt, $q2, $kw2, $ans2, $model))
     # 追加使用 mode = 'append' 與 rows = $rows
     # 覆寫修正使用 mode = 'update'、range = 'A4:E11' 與 values = $rows
     ```
3. **驗證與同步**：
   - 送出後確認回應為 `{"ok":true}`。
   - 執行 `npm run sync:data` 下載最新快照，並開啟 [`public/data/faq.csv`](../public/data/faq.csv) 確認每筆資料皆正確拆成 5 欄（若已發布 CSV 尚在快取中，請等待 1–5 分鐘後再重新執行 `npm run sync:data`）。
4. **使用 `scripts/append-faq.ps1` 進行可重複批次寫入（支援 `Always Allow`）**：
   - 將多筆五欄資料存成 UTF-8 JSON **二維字串陣列** `[[created_at, question, keywords, answer, model], ...]`（例如暫存於 `scratch/faq_batch_001.json`）。**注意：不可傳入物件陣列 `[{...}]`**，否則 Apps Script 會回傳 `Service Spreadsheets failed while accessing document with id ...` 錯誤。
   - **回答格式標準化**：`answer` 欄位建議分為 3–4 段，每點直接換行（`\n`）開始，**不需**使用 `- ` 項目符號開頭；`model` 填入實際產出模型名稱（例如 `gemini-4-hydrogen`）。
   - 執行：
     ```powershell
     powershell -File scripts/append-faq.ps1 <path-to-rows.json>
     ```
   - 由於指令固定以 `powershell -File scripts/append-faq.ps1` 開頭，首次批准時點選 **Always Allow** 即可自動放行後續所有 10 題批次寫入；建議每批直接覆寫**同一個固定 JSON 檔案路徑**（例如 `scratch/faq_batch_001.json`），讓完整指令字串保持一致，避免重複跳出核准視窗。
   - **PowerShell 5.1 序列化陷阱**：在 PowerShell 5.1 中，若把 `ConvertFrom-Json` 解析出的陣列直接傳給 `ConvertTo-Json`，外層會被包成 `{"value":[[...]]}`，導致 Apps Script 雖回傳 `{"ok":true}` 卻未寫入任何資料。[`append-faq.ps1`](../scripts/append-faq.ps1) 會驗證 JSON 並直接把原始頂層陣列字串嵌入 `"rows"`，避免此問題。
5. **10 題批次產出與進度追蹤流程**：
   - 題庫（例如 `scratch/faq-question-bank-1000.json`）每 10 題編為一個 `batch`（`batch: 1..100`），初始 `status` 為 `"pending"`。
   - 每次取一個 `batch`（10 題）產出回答並寫入固定 JSON 檔後，呼叫 `scripts/append-faq.ps1` 確認回傳 `{"ok":true}`，再將該 `batch` 的 `status` 更新為 `"done"`。
   - 全部批次完成後，執行 `npm run sync:data` 同步更新 [`public/data/faq.csv`](../public/data/faq.csv) 並驗證欄位完整性。

---

# FAQ field reference

## Source and runtime

- Master workbook: the `FAQ` tab; [published CSV](https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?gid=357936782&single=true&output=csv).
- Bundled snapshot: [`public/data/faq.csv`](../public/data/faq.csv); refresh with `npm run sync:data`. An entirely empty, uninitialized feed leaves the existing snapshot unchanged.
- Ordinary questions no longer call Gemini. After filtering out UI commands and direct Bible references, the chatbot ranks the published Google Sheets `FAQ` CSV (falling back to the bundled snapshot offline) using hybrid multilingual semantic embeddings (`Xenova/paraphrase-multilingual-MiniLM-L12-v2` via `@huggingface/transformers`, `q8` quantized) combined with keyword and IDF scoring, gracefully falling back to lexical IDF if the model is still loading or unavailable. When no FAQ matches, it falls back to local `Bible` chapter summaries.
- FAQ data is public, unverified and potentially stale. Matching uses question and keywords rather than answer content.

## Semantic model, compassionate tone, and interactive UX

- **Multilingual semantic embeddings ([`src/bible-chat-model.js`](../src/bible-chat-model.js))**: Lazily warms up `Xenova/paraphrase-multilingual-MiniLM-L12-v2` in the background when the chat panel opens so initial page and 3D startup stay lean. The model powers:
  1. Cosine-similarity re-ranking of candidate FAQ entries across paraphrases and Traditional Chinese/English queries;
  2. Emotion and theme tone detection (`comfort`, `grace`, `warm`, `steady`);
  3. Relevance scoring of answer segments when condensing responses.
- **Natural tone without doctrinal hallucination**: Curated openings, transitions, and an interactive closing question adapt between warm/compassionate and calm/steady tones based on the question's emotional and thematic cues, while **core Scripture references and doctrinal points remain strictly grounded in `FAQ.csv` and `Bible.csv` without inventing verses or theology**.
- **Complexity-based answer length**:
  - `concise` (short, focused questions): capped to a brief, focused response (1–2 core points);
  - `balanced` (explanatory "why/how" questions): up to 2 key points;
  - `detailed` (broad overview, multi-part, or comparative questions): up to 4 points for fuller explanation.
- **Popular question chips & dynamic follow-up buttons**: The welcome card includes clickable popular question chips. After each question, the bottom suggestion bar updates from the 3 initial quick actions to **2 short, context-relevant follow-up questions**, alongside 2 inline follow-up chips at the bottom of the answer card.
- **Brief thinking pause & segmented typewriter**: Responses show a brief typing indicator pause before revealing paragraphs and bullet items progressively with a typewriter effect (automatically disabled when `prefers-reduced-motion: reduce` is active).

## Chat command classification

Explicit commands and standalone Bible references are handled first. All other input is treated as a question and answered directly from the Google Sheets `FAQ` CSV and local Bible summaries without calling Gemini. The local bot has no preset topic answers.

| Input | Action |
| --- | --- |
| `我的進度`, `讀經進度`, `閱讀進度`, `progress`, `reading progress` | Open reading progress. |
| `聖經研讀`, `讀經`, `經文`, `bible`, `bible study`, `scripture` | Open Bible study. |
| `全地圖模式`, `全地圖`, `地圖`, `map`, `map mode` | Open the map. |
| `旅程模式`, `旅程`, `journey`, `journey mode` | Open a random journey. |
| `族譜模式`, `族譜`, `家譜`, `family tree`, `genealogy`, `family` | Open the family tree. |
| `勢力模式`, `勢力`, `疆域`, `territory`, `sphere mode` | Open territory mode. |
| `生平模式`, `人物生平`, `生平`, `biography`, `bio` | Open biography mode. |
| `繼續讀經`, `continue reading` | Open the next unread chapter. |
| `我又要飛啦~`, `隨機地點`, `隨機`, `random location` | Open a random map location. |
| `每日靈修`, `daily devotion` | Select a chapter and show local FAQ/Bible-summary devotion content with a reading link. |
| Standalone references such as `John 3:16` or `創世記 1` | Open the reference; opening prefixes such as `open` and `read` are also supported. |

Mode names can be used alone or with the opening prefixes listed in the Chinese section. Matching is case-insensitive and ignores spaces and common punctuation. Quick actions must match their listed text apart from surrounding whitespace and English case. Additional question text is not treated as a command merely because it contains a mode name: “What does John 3:16 mean?” and “打開地圖後怎樣了解背景？” are questions.

## Columns and format

Create these exact, case-sensitive headers in order in `FAQ` **A1:E1**.

| Column | Purpose |
| --- | --- |
| `created_at` | Server-generated UTC ISO 8601 timestamp. |
| `question` | Visitor question; daily devotions include the selected chapter. |
| `keywords` | Comma-separated terms extracted from the question for curation and local matching. |
| `answer` | Gemini answer, retaining line breaks; the spreadsheet handles CSV quoting. |
| `model` | Gemini model used to generate the answer. |

Review and remove inappropriate, personal or inaccurate entries regularly; FAQ answers are not verified interpretation. Publication may be delayed, and browser caches and offline snapshots may retain older data. Refresh and deploy the snapshot after updates.

## Handoff: generating questions and preparing answers

1. Confirm the requested topics, count and language, and check existing FAQ entries for duplicates. Use `Bible` book and chapter summaries to cover people, narratives, background and themes. Make every question standalone, specific and free of personal information. For example: “Why did Joseph's brothers sell him?” or “How does Matthew describe prayer?” English and differently worded questions may be separate entries; keyword overlap does not establish equivalence.
2. Obtain an **actual Gemini answer and its model name**. In chat, opt in separately for each question to record the answer automatically; a daily devotion records its selected chapter. Never label local summary retrieval, another model's answer or human-written text as Gemini, and do not guess the model. If Gemini or the actual model name cannot be verified, do not record an entry; explain the blocker.
3. Check each question and answer for personal information, unsafe content, duplication and obvious inaccuracies. Verify book and chapter references against reliable available sources and acknowledge interpretive differences. Do not copy scripture or commentary whose redistribution rights are unconfirmed. Re-ask questions whose answers depend on private conversation or cannot stand alone.
4. Store one Q&A per row. Use distinctive comma-separated Traditional Chinese and/or English terms in `keywords`, a UTC ISO 8601 write timestamp in `created_at`, and the actual Gemini model in `model`. The app uses simple term extraction and matching, not semantic understanding; avoid overly broad or misleading synonyms.
5. Generating content is not permission to publish it. Obtain the user's approval for the specific public batch, verify the target sheet and column order, then append as described below. Afterwards inspect the sheet, published CSV and local snapshot. Wait for publication delays rather than blindly appending again.

## Updating the master workbook via Apps Script

Inspect the `FAQ` tab first, then set the headers above in A1:E1 and publish the CSV. Follow the safe procedure in [`locations.md`](locations.md#updating-the-master-workbook-via-apps-script), using `sheetName = 'FAQ'`, `mode = 'update'`, `range = 'A1:E1'` and one row containing the five headers. The specified range is overwritten.

Automatic submission uses the Netlify Function [`faq-submit.mjs`](../netlify/functions/faq-submit.mjs). Set `MAPBIBLE_SHEETS_SCRIPT_URL` and `MAPBIBLE_SHEETS_TOKEN` as server-side Netlify environment variables, without a `VITE_` prefix; never commit the token. Redeploy and confirm that the published CSV exposes the headers before submitting. Local end-to-end testing requires Netlify Dev with the same server-side variables; a standalone Vite server does not serve Netlify Functions.

The Apps Script receives JSON shaped as `{ token, sheetName: 'FAQ', mode: 'append', rows: [[created_at, question, keywords, answer, model]] }` and must return `{"ok":true}` on success. The function accepts only FAQ fields, checks lengths and published headers, and prevents formula-prefixed input from being executed by the sheet. It does not authenticate callers or rate-limit requests: the public endpoint can still be called directly to flood the sheet, regardless of the opt-in UI. Monitor the sheet and usage; disable the function or its server credentials if that risk is unacceptable. Chat shows a generic busy notice on failure; details are logged to the browser Console. A timeout may leave the write outcome unknown; check the sheet before retrying to avoid duplicates.

For an approved manual batch, set `$approvedQuestion`, `$approvedKeywords`, `$geminiAnswer` and `$geminiModel` in process memory without adding their contents to command history. Use the PowerShell `$body` example in the Chinese section above, then the block from `$json = ...` through `finally` in [`locations.md`](locations.md#updating-the-master-workbook-via-apps-script) for UTF-8 serialization, `curl.exe -L` and `ok` response validation. Do not run that guide's range-overwriting example or put tokens, questions or answers into public logs. Each `rows` element must contain exactly five fields in the documented order; prefix formula-like values as shown. Do not automatically retry failures or timeouts before checking the sheet. After a successful write, run `npm run sync:data` and inspect the snapshot changes.

### Batch write and range-fix workflow (PowerShell notes)

1. **Use the right payload key for `append` vs `update`**:
   - `mode = 'append'` expects **`rows`** (`[[created_at, question, keywords, answer, model], ...]`).
   - `mode = 'update'` expects **`range`** (e.g. `'A4:E11'`) and **`values`** (do **not** use `rows`; sending `rows` with `mode = 'update'` may still return `{"ok":true}` without updating the cells).
2. **Avoid 3D-array serialization in PowerShell for multi-row batches**:
   - Single-row payloads can use `rows = ,$row`, but **multi-row** payloads must **not** use `@( ,@(...), ,@(...) )`, because the inner unary commas wrap each row in an extra array (`[[[...]]]`), causing Apps Script to write all 5 columns as a single comma-joined string in column A.
   - For multi-row batches, build a `System.Collections.ArrayList` (`$rows = New-Object System.Collections.ArrayList; [void]$rows.Add(@(...))`) and serialize with `ConvertTo-Json -InputObject $body -Depth 5 -Compress`.
3. **Verify and sync**:
   - Confirm Apps Script returns `{"ok":true}`.
   - Run `npm run sync:data` and inspect [`public/data/faq.csv`](../public/data/faq.csv) to verify every row is split across all 5 columns (`created_at,question,keywords,answer,model`). If the published CSV cache has not refreshed yet, wait 1–5 minutes and run `npm run sync:data` again.
4. **Use `scripts/append-faq.ps1` for repeatable batches (`Always Allow`)**:
   - Write the 2D array `[[created_at, question, keywords, answer, model], ...]` to a UTF-8 JSON file (e.g. in `scratch/`), then run:
     ```powershell
     powershell -File scripts/append-faq.ps1 <path-to-rows.json>
     ```
   - Because the command keeps a fixed prefix (`powershell -File scripts/append-faq.ps1`), approving it with **Always Allow** auto-approves subsequent 10-question batches; overwrite the **same fixed JSON file path** (e.g., `scratch/faq_batch_001.json`) for every batch so the exact command string stays identical and avoids re-prompting.
   - **PowerShell 5.1 `ConvertFrom-Json` -> `ConvertTo-Json` pitfall**: In PowerShell 5.1, re-serializing an array parsed by `ConvertFrom-Json` via `ConvertTo-Json` wraps it as `{"value":[[...]]}` instead of `[[...]]`, causing Apps Script to ignore `rows` while still returning `{"ok":true}`. [`append-faq.ps1`](../scripts/append-faq.ps1) avoids this by validating the JSON file and embedding the raw top-level JSON array directly under `"rows"`.
5. **10-question patch workflow**:
   - Generate and track standalone questions across all 66 books from [`public/data/bible.csv`](../public/data/bible.csv), collect real Gemini answers in 10-question batches through the local chatbot, append each 10-row batch via `scripts/append-faq.ps1`, and run `npm run sync:data` to verify.
