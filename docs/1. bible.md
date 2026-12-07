# 聖經書卷資料參考（繁體中文）

## 來源與執行方式

- 主試算表：[Bible Map Apps](https://docs.google.com/spreadsheets/d/1XyB4R7emKGLbF3Bu6Jp8gBNsn9fA7Lco12cG01RP98w/edit)，工作表名稱為 `Bible`。
- 網站即時 CSV 匯出：[Bible 工作表 CSV](https://docs.google.com/spreadsheets/d/1XyB4R7emKGLbF3Bu6Jp8gBNsn9fA7Lco12cG01RP98w/gviz/tq?tqx=out:csv&gid=1533549894)。
- 原先提供的[已發布 CSV 匯出](https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?gid=1533549894&single=true&output=csv)仍顯示舊的兩欄；網站已改用上方即時匯出。
- 應用程式使用的 CSV 匯出網址及必要標頭：[`public/reference-data-config.js`](../public/reference-data-config.js)。
- 每列代表一卷書；工作表有 160 個欄位：兩個書名欄、八個全書資料欄，以及 `Chapter 1` 至 `Chapter 150`。
- 聖經選書及書名對應：[`BIBLE_BOOK_GROUPS`](../src/bible.js#L51)、[`BIBLE_ID_MAP`](../src/bible.js#L104) 和 [`getFullBookName`](../src/bible.js#L896)。
- 聖經文本參考來源：[bible-sources](https://github.com/tobias-graf-p/bible-sources)；備用來源：[bible](https://github.com/thiagobodruk/bible/tree/master)。匯入或散佈任何文本前，須先核對具體譯本、檔案及其授權與署名要求。

`Bible` 工作表已設定為參照資料來源，並透過 `src/bible.js` 的資料模式載入。66 卷聖經書卷均已填入全書資料、逐章原創摘要及經文參照；創世記資料已重新編訂，猶大書與啟示錄亦已完成。書卷全名已對齊聖經讀經程式使用的標準名稱。網站使用 Google Sheets 的 CSV 匯出，離線時使用 [`public/data/bible.csv`](../public/data/bible.csv) 快照。修改試算表不會自動更新快照或部署；完成編輯後，執行 `npm run sync:data` 並檢查快照差異。

## 資料畫面

- 「全書」分為三組：全書概要、背景、主要主題及全書大綱；成書時期、作者及原始讀者；資料來源。第一組依此順序顯示；只有「全書大綱」欄位會在中文分號「；」後換行。
- 開啟資料模式時預設顯示「全書」；「本章」只顯示目前選定書卷與章節的摘要及經文參照。
- 「全書大綱」中每個章節範圍的起始經文會連結至讀經畫面。
- 書卷與章節摘要底部會連至對應的 CCBibleStudy 頁面：一般書卷全書為 `CT00.htm`、本章為 `CT` 加兩位數章碼；詩篇使用三位數章碼（全書 `CT000.htm`、本篇 `CT001.htm` 等）。66 卷書的路徑依該站查經索引整理。來源欄及章節資料中的網址會顯示為可點擊連結。來源欄只記錄本頁聖經摘要所用資料，不需加入地圖來源。

## 經文人物／地點超連結與跳轉

- **排除詞優先權**：讀經畫面與生平文字標示人名時，會先檢查 `family.csv` 的 `exclusions` 欄位（`isMatchExcluded`）。若在經文或跨譯本對照經文中匹配到的字詞落於任一排除詞組內（例如「安」於「安息」中），即略過該匹配。
- **全人物雙向跨譯本確認**：所有人物（含單漢字與多字名、英文名）均須通過 CUV ↔ KJV 雙向跨譯本確認（`requiresCrossVersionConfirmation: true`），中文譯本（`cuv`／`ncv`）須在對應 KJV 經文找到英文名稱，英文譯本（`kjv`／`bbe`）須在對應 CUV 經文找到中文名稱，且兩邊都不落入 `exclusions` 才會建立超連結。
- **經文跳轉正規化**：`openBibleWithVerse` 會透過 `getFullBookName` 將書卷簡稱（例如 `創1:1`、`民16:1`）轉換為完整繁體中文書名後再載入對應書卷與節數。

## 欄位

| 欄位 | 意義與使用方式 |
| --- | --- |
| `books` | 書卷簡稱，例如 `創`、`出`。應與聖經選書介面使用的簡稱一致；此欄會用來辨識或顯示書卷。 |
| `CNname` | 書卷的繁體中文全名，例如 `創世記`、`出埃及記`。若接入讀經功能，名稱必須與 `BIBLE_ID_MAP` 的書名完全相符，才能對應到譯本中的書卷 ID。 |
| `BookSummary` | 原創的全書主旨摘要。 |
| `Background` | 背景與脈絡；避免將有爭議的資料寫成定論。 |
| `KeyThemes` | 全書重要主題。 |
| `Outline` | 全書大綱，可標示章節範圍及主題。 |
| `DateWritten` | 成書時期；不確定的日期應標示為推測或約略年代。 |
| `Author` | 作者資料；如有爭議，請在此欄簡要標示傳統歸屬或學術觀點。 |
| `Audience` | 原始讀者或主要對象。 |
| `Source` | 全書概要與背景的聖經研究來源。逐章特定來源可記在該章欄位內，網址會顯示為連結；只列相關資料，不加查閱日期或通用原創聲明。 |
| `Chapter 1`–`Chapter 150` | 每章一欄，依本文件「逐章摘要格式」記錄原創概述、分段大綱和整章經文參照；章節不存在時留白。 |

## 編輯建議

- 標頭須保持為 `books` 和 `CNname`，並保留大小寫。
- 每列代表一卷書；預期涵蓋新舊約共 66 卷，並依聖經正典次序排列。
- `books` 和 `CNname` 都不可留白或重複；書卷簡稱須與介面中的簡稱一致，全名則須使用繁體中文。
- `CNname` 不要自行改成別名或簡稱。現行讀經資料以完整書名對應書卷 ID。
- 保持八個全書欄位及 `Chapter 1` 至 `Chapter 150` 的欄名與順序；同步程式會驗證全部 160 個欄位。
- 摘要請使用原創文字，勿複製未確認授權的譯本文字。經文參照請使用完整中文書名及章:節格式，例如 `創世記1:1-31`；網站會將可識別的參照連結至經文。
- 作者與年代若有爭議，請在各自欄位標示為推測或概述不同觀點。
- 除非同步修改網站的載入及驗證程式，否則不要重新命名欄位或更改大小寫。

### 逐章摘要格式（以創世記為範例）

所有書卷的章節欄都使用以下順序和標籤，並以試算表儲存格內的實際換行分隔：

1. `概述：` 用一至兩句交代本章主要事件、發展及其在上下文中的作用。
2. `分段大綱：` 按敘事或論述的自然轉折分段；通常三至五段，依章節長度和內容調整。
3. 每段各佔一行，格式為 `完整書名章:起節-終節｜本段摘要`。摘要用一句原創文字說明該段的主要事件、人物行動或論點。
4. `經文：完整書名章:1-末節` 標示整章範圍。
5. 只有章節需要額外、特定的資料來源時，才加上來源網址；應使用相關的聖經研究來源，不必重複應用程式自動附加的 CCBibleStudy 章節連結。

分段應依內容而非固定節數決定，涵蓋全章且不可重疊或漏節；第一段由第 1 節開始，最後一段到本章末節。所有經文參照都使用與 `CNname` 完全相同的繁體中文書名及 `章:節` 格式，讓網站能連結至讀經畫面。保持內容簡明、忠於經文脈絡並使用原創文字；不要複製譯本文字或查經網站的摘要。不存在的章節欄維持空白。

創世記第一章示例：

```text
概述：上帝以話語使天地逐步成形，安排光暗、天體、動植物，最後創造男女並託付管理大地。
分段大綱：
創世記1:1-5｜天地起初受造；上帝命光出現，分開光暗，稱光為晝、暗為夜。
創世記1:6-13｜穹蒼分隔上下之水；旱地與海洋各有位置，地上長出植物。
創世記1:14-19｜日月星辰安置在穹蒼，標記晝夜、節期與年日。
創世記1:20-25｜水中、空中及地上的生物各從其類受造並蒙福。
創世記1:26-31｜人按上帝形像受造，承擔管理受造界的責任；上帝看一切甚好。
經文：創世記1:1-31
```

## 透過 Apps Script 更新主試算表

主試算表可透過已部署的 Google Apps Script Web App 以 JSON `POST` 更新。將部署網址及有效 token 設為本機環境變數 `MAPBIBLE_SHEETS_SCRIPT_URL` 和 `MAPBIBLE_SHEETS_TOKEN`；不要將 token 寫入文件、程式碼或版本控制。

以下 PowerShell 範例示範更新 `Bible` 工作表的一列兩欄。將範圍和值替換為已確認的目標；`range` 和 `values` 的列／欄數必須相符。`mode: update` 會覆寫指定範圍，勿使用標題列做測試。程式會跟隨 Apps Script 重新導向，並檢查 JSON 回應的 `ok`，因為錯誤也可能以 HTTP 200 回傳。

```powershell
$endpoint = $env:MAPBIBLE_SHEETS_SCRIPT_URL
$token = $env:MAPBIBLE_SHEETS_TOKEN
if ([string]::IsNullOrWhiteSpace($endpoint) -or [string]::IsNullOrWhiteSpace($token)) {
    throw 'Set MAPBIBLE_SHEETS_SCRIPT_URL and MAPBIBLE_SHEETS_TOKEN locally first.'
}

$body = [ordered]@{
    token = $token
    sheetName = 'Bible'
    mode = 'update'
    range = 'REPLACE_WITH_EXACT_RANGE'
    values = ,@('REPLACE_WITH_BOOK_ABBREVIATION', 'REPLACE_WITH_TRADITIONAL_CHINESE_BOOK_NAME')
}
$json = ConvertTo-Json -InputObject $body -Depth 5 -Compress
$tempFile = Join-Path $env:TEMP ([guid]::NewGuid().ToString() + '.json')
try {
    [System.IO.File]::WriteAllText(
        $tempFile,
        $json,
        (New-Object System.Text.UTF8Encoding($false))
    )
    $payloadFile = '@' + $tempFile
    $responseText = & curl.exe -sS -L $endpoint `
        -H 'Content-Type: application/json' `
        --data-binary $payloadFile
    if ($LASTEXITCODE -ne 0) {
        throw "curl.exe failed with exit code $LASTEXITCODE."
    }

    $response = $responseText | ConvertFrom-Json
    if ($response.ok -ne $true) {
        throw "Apps Script rejected the update: $responseText"
    }
    $response
}
finally {
    if (Test-Path -LiteralPath $tempFile) {
        Remove-Item -LiteralPath $tempFile -Force
    }
}
```

更新成功後，Apps Script 應回傳 `{"ok":true}`。新增欄位時請只更新確認過的標頭範圍；本次使用該介面加入全書欄位及 150 個章節欄位。`npm run sync:data` 現在會同步 `Bible` 工作表，並驗證所有必要標頭。

---

# Bible Book Data Reference

## Source and runtime

- Master workbook: [Bible Map Apps](https://docs.google.com/spreadsheets/d/1XyB4R7emKGLbF3Bu6Jp8gBNsn9fA7Lco12cG01RP98w/edit), tab name `Bible`.
- Live site CSV feed: [Bible tab CSV](https://docs.google.com/spreadsheets/d/1XyB4R7emKGLbF3Bu6Jp8gBNsn9fA7Lco12cG01RP98w/gviz/tq?tqx=out:csv&gid=1533549894).
- The originally supplied [published CSV export](https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?gid=1533549894&single=true&output=csv) still shows the old two columns; the site now uses the live export above.
- The tab has 160 columns: two book-name columns, eight whole-book information columns, and `Chapter 1` through `Chapter 150`; each row represents one book.
- The application feed URL and required headers are configured in [`public/reference-data-config.js`](../public/reference-data-config.js).
- Bible book selection and name mapping: [`BIBLE_BOOK_GROUPS`](../src/bible.js#L51), [`BIBLE_ID_MAP`](../src/bible.js#L104), and [`getFullBookName`](../src/bible.js#L896).
- Bible text references for future research: [bible-sources](https://github.com/tobias-graf-p/bible-sources); backup: [bible](https://github.com/thiagobodruk/bible/tree/master). Before importing or redistributing any text, verify the specific translation, file, license, and attribution requirements.

The `Bible` tab is configured as a reference-data feed and is loaded by the information view in `src/bible.js`. All 66 canonical books now have whole-book information, original chapter summaries, and Scripture references. Genesis has been refreshed, and Jude and Revelation are complete. Book names are aligned with the canonical names used by the Bible reader. The site uses the live Google Sheets CSV export online and [`public/data/bible.csv`](../public/data/bible.csv) offline. Spreadsheet edits do not automatically refresh the snapshot or deploy the site; run `npm run sync:data` and review the snapshot diff after editing.

## Data view

- The “Whole Book” tab groups the book summary, background, key themes, and outline; authorship/date/audience details; and sources into three sections. The first section displays fields in that order; only the outline field starts a new line after each Chinese semicolon (“；”).
- The “Whole Book” tab is selected by default when opening Data mode. “This Chapter” shows only the selected book and chapter summary with Scripture references.
- Each outline range links its starting verse to the Bible reader.
- Links below each summary point to its matching CCBibleStudy page: most whole-book links use `CT00.htm`, and chapter links use `CT` plus a two-digit chapter number. Psalms is the exception, using three-digit numbers (`CT000.htm` for the whole book and `CT001.htm` for Psalm 1). The 66 book paths were taken from that site's study index. URLs in source and chapter data are clickable; keep the sources relevant to Bible summaries, not maps.

## Verse entity hyperlinking and reference jumping

- **Exclusions precedence**: Before cross-version confirmation runs, `isMatchExcluded` checks `family.csv`'s `exclusions` column in both the verse text and the anchor translation; any match inside an excluded phrase (such as `安` inside `安息`) is skipped.
- **Bidirectional cross-version confirmation for all people**: Every person entry in `buildBibleLinkSearchIndex` sets `requiresCrossVersionConfirmation: true`. Chinese translations (`cuv`/`ncv`) verify the person's English aliases in the aligned KJV verse, and English translations (`kjv`/`bbe`) verify the Chinese aliases in the aligned CUV verse.
- **Reference normalization**: `openBibleWithVerse` normalizes abbreviated Chinese book names via `getFullBookName` (for example, `創1:1` → `創世記`) before resolving book IDs and scrolling to the target verse.

## Fields

| Field | Meaning and usage |
| --- | --- |
| `books` | Short book label, such as `創` or `出`. Keep it consistent with the abbreviation used by the Bible book picker. |
| `CNname` | Full Traditional Chinese book name, such as `創世記` or `出埃及記`. If connected to Bible reading, it must exactly match a name in `BIBLE_ID_MAP` so the app can resolve the translation's book ID. |
| `BookSummary` | Original summary of the book's main message. |
| `Background` | Historical and literary context; avoid presenting disputed details as certain. |
| `KeyThemes` | Important themes of the book. |
| `Outline` | Book outline, optionally grouped by chapter ranges and themes. |
| `DateWritten` | Date or period of composition; label uncertain dates as estimates. |
| `Author` | Author information; briefly label traditional attribution or scholarly views if disputed. |
| `Audience` | Original or primary audience. |
| `Source` | Bible-study sources for the book summary and background. Record chapter-specific sources in the relevant chapter cell; URLs are clickable. List relevant sources only, without access dates or generic originality disclaimers. |
| `Chapter 1`–`Chapter 150` | One column per chapter, following the “Chapter-summary format” below. Leave nonexistent chapters blank. |

## Editing guidance

- Keep the headers exactly as `books` and `CNname`, including capitalization.
- Use one row per book. The expected list contains all 66 Old and New Testament books in canonical order.
- Neither field should be blank or duplicated. Abbreviations must match the UI; full names should use Traditional Chinese.
- Do not replace `CNname` with an alias or abbreviation. The current Bible data lookup uses full book names to resolve book IDs.
- Keep all eight whole-book headers and `Chapter 1` through `Chapter 150` in their current order; the sync process validates all 160 headers.
- Write original summaries rather than copying translation text whose reuse rights have not been confirmed. Use full Traditional Chinese book names and chapter:verse notation for references, e.g. `創世記1:1-31`; the site links recognized references to the passage.
- Clearly label disputed authorship or dates as estimates or summarize differing views in their respective fields.
- Do not rename headers or change capitalization without updating the website's loader and validation.

### Chapter-summary format (Genesis example)

Use the following order and labels in every populated chapter cell. Separate each item with an actual newline in the spreadsheet cell:

1. `概述：` One or two sentences covering the chapter's main events or argument and its role in the surrounding context.
2. `分段大綱：` Divide the chapter at natural narrative or discourse transitions, usually into three to five sections; adjust to the chapter's length and content.
3. Put each section on its own line using `FullBookNameChapter:StartVerse-EndVerse｜Section summary`. Write one original sentence describing the section's main events, actions, or argument.
4. `經文：FullBookNameChapter:1-LastVerse` gives the reference for the complete chapter.
5. Add a source URL only when the chapter needs an additional, specific reference. Use Bible-related sources and do not duplicate the CCBibleStudy chapter link appended automatically by the app.

Choose ranges based on the content, not a fixed number of verses. Together they must cover the whole chapter without gaps or overlaps: the first range starts at verse 1 and the final range ends at the chapter's last verse. Use the exact Traditional Chinese book name from `CNname` and `chapter:verse` notation for every reference so the app can link it to Bible reading. Keep summaries concise, grounded in context, and original; do not copy Bible-translation wording or study-site summaries. Leave nonexistent chapter columns blank.

Genesis chapter 1 example:

```text
概述：上帝以話語使天地逐步成形，安排光暗、天體、動植物，最後創造男女並託付管理大地。
分段大綱：
創世記1:1-5｜天地起初受造；上帝命光出現，分開光暗，稱光為晝、暗為夜。
創世記1:6-13｜穹蒼分隔上下之水；旱地與海洋各有位置，地上長出植物。
創世記1:14-19｜日月星辰安置在穹蒼，標記晝夜、節期與年日。
創世記1:20-25｜水中、空中及地上的生物各從其類受造並蒙福。
創世記1:26-31｜人按上帝形像受造，承擔管理受造界的責任；上帝看一切甚好。
經文：創世記1:1-31
```

## Updating the master workbook via Apps Script

The master workbook can be updated by sending JSON with `POST` to the deployed Google Apps Script web app. Set its deployment URL and valid token in local environment variables named `MAPBIBLE_SHEETS_SCRIPT_URL` and `MAPBIBLE_SHEETS_TOKEN`; never put the token in documentation, source code, or version control.

The PowerShell example above updates one row of two cells in the `Bible` tab. Replace the range and values with the confirmed target; the dimensions of `range` and `values` must match. `mode: update` overwrites the selected cells, so do not use the header row for testing. The script follows the Apps Script redirect and validates the JSON `ok` field, since an application error may still return HTTP 200.

On success, Apps Script should return `{"ok":true}`. For header changes, update only a confirmed header range; this change added the whole-book fields and 150 chapter columns. `npm run sync:data` now synchronizes the `Bible` tab and validates all required headers.
