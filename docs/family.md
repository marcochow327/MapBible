# 家譜 CSV 欄位參考（繁體中文）

## 來源與執行方式

- 主試算表：[Bible Map Apps－Family 工作表](https://docs.google.com/spreadsheets/d/1XyB4R7emKGLbF3Bu6Jp8gBNsn9fA7Lco12cG01RP98w/edit?gid=1671657344#gid=1671657344)。
- 本機快照：[`public/data/family.csv`](../public/data/family.csv)。
- 資料來源及最低必要標頭：[`public/reference-data-config.js`](../public/reference-data-config.js)。
- 族譜建構及顯示：[`buildFamilyDataMap`](../src/family.js#L19)。
- 族譜人物的聖經名稱／經文比對：[`flattenTree`](../src/bible.js#L1090) 和 [`buildBibleLinkSearchIndex`](../src/bible.js#L1110)。

設定的同步檢查要求 `Name`、`PersonID`、`Main_Matthew`、`SourceView` 和 `Biography`。現行族譜建構程式也需要有效的 `PersonID`，並使用 `Main`、`Main_Matthew`、`SourceView`、`ParentID` 和 `Generation` 排列兩條家譜。其他欄位會保留在人物物件中，其中部分欄位會用於聖經文字標示。

## 欄位

| CSV 欄位 | 意義與目前用途 |
| --- | --- |
| `Generation` | 數字型世代編號。用於排序主線人物及計算／顯示世代層級。 |
| `Main` | 主線標記。值為 `Y`（不區分大小寫）時，人物會被選為族譜主線節點。其他值不會選為主線根節點；若與主線相連，仍可能以旁支或手足身分顯示。 |
| `Main_Matthew` | 馬太福音 1 章的獨立主線標記。值為 `Y` 時會選入「馬太福音 1 章」分頁；`Main` 保留作為預設的路加福音 3 章主線。 |
| `OT_NT` | 新約／舊約標記，通常填 `OT` 或 `NT`。當人物名稱重複，且經文參照無法判定對象時，聖經文字比對會用它作為備用判斷依據。 |
| `ParentID` | 父母／上代人物的 `PersonID`。用來建立親子及手足關係。根節點留白。 |
| `SourceView` | 可選的來源分頁限制。填 `Luke` 或 `Matthew` 時，該列只在相符的家譜分頁顯示；留白時兩個分頁都可見。來源互有差異的人物使用不同 `PersonID`，不可合併。 |
| `MotherName` | 母親姓名。會複製到族譜節點，並在有值時顯示母親標籤。族譜關係由 `ParentID` 決定，不由此欄決定。 |
| `Gender` | 人物性別資料。值為 `F`（不分大小寫）時，族譜人物節點會使用淡紅色背景；其他值維持原有背景色。 |
| `Name` | 中文／顯示姓名。用於族譜顯示及聖經文字名稱比對。 |
| `Name_also` | 其他名稱／別名。聖經文字比對時，會與 `Name`、`en` 一起作為名稱來源。 |
| `exclusions` | 經文人名比對排除詞清單（以逗號、頓號或分號分隔，例如 `平安,安息,安息日`）。優先權**高於**跨譯本確認：若經文或跨譯本對照文本中匹配到的字詞落在此欄任一排除詞組內，即略過該匹配，避免「安」／「On」或「多加」等誤連。 |
| `en` | 英文姓名。`Name` 留白時作為顯示名稱替代值，也用於聖經文字比對。 |
| `PersonID` | 穩定的人物識別碼，例如 `Adam001`。用作族譜節點識別碼、DOM ID、連結目標，以及其他資料列 `ParentID` 的參照。不可留白或重複。 |
| `Spouse` | 配偶姓名，顯示在族譜人物卡片上。 |
| `verse_ref` | 與人物相關的經文參照。連結聖經文字中找到的人名時，用來選擇最合適的人物。 |
| `first_appearance_ref` | 雙擊族譜節點時要開啟的首次出現經文，使用完整繁體中文書名，書名與章節之間不留空格，例如 `創世記5:18`。若人物名稱與其他 `PersonID` 重複，必須填寫此欄，避免跳到同名人物的經文；唯一名稱仍可自動搜尋。 |
| `Birth_Year` | 出生年份資料，現有資料中的負數代表公元前。族譜卡片顯示的年期文字由 `Desc` 提供；目前快照中的 `Desc` 已包含有填寫年份人物的格式化出生年份。渲染程式不會直接讀取此欄。 |
| `Death_Year` | 死亡年份資料，現有資料中的負數代表公元前。族譜卡片顯示的年期文字由 `Desc` 提供；目前快照中的 `Desc` 已包含有填寫年份人物的格式化死亡年份。渲染程式不會直接讀取此欄。 |
| `locName` | 與人物相關的地點名稱。部分人物的 `Desc` 文字也提及此地點；節點直接顯示的是 `Desc`，不會另外讀取 `locName` 欄輸出。 |
| `JourneyID` | 對應 Journey CSV `names` 欄位的旅程識別碼。有值時會顯示按鈕，可開啟此人物的旅程。 |
| `Desc` | 人物描述，顯示於族譜人物姓名下方。 |
| `Biography` | 生平模式顯示的繁體中文人物簡介、待補充方向及參考來源。內容以既有 `Desc`、家譜欄位和經文參照為基礎；後續網上研究應補上作者、標題、網址和查閱日期，並區分經文明載、後世傳統與學術推論。 |
| `Source` | 人物資料來源（Column W）。有值時，生平模式會在「建議研究來源」上方顯示「資料來源」區塊。 |
| `Core_Figure` | 核心人物標記（例如 `Y`），供聖城／進度或核心人物資料標示使用。 |
| `Group` *(規劃新增)* | 結構化人物身分／王國分類欄（如 `統一王國君王`、`南國猶大王`、`北國以色列王`、`士師`、`亞倫的後裔`、`先知`、`門徒`），供時間軸無歧義辨識南北國同名君王（如約蘭、亞哈謝、約阿施、約哈斯）與右側人物群組篩選使用。 |

家譜介面預設顯示「路加福音 3 章」，也可切換至「馬太福音 1 章」、「時間軸」或「在生年齡時間軸」（支援動態時間刻度、1 秒平滑縮放動畫、六大時代與人物群組雙向篩選，詳見 [`timeline.md`](./timeline.md)）。共享祖先可沿用同一列；來源記載不同的支系及人物必須分列，並以 `SourceView` 限制顯示。馬太家譜的約瑟至耶穌連結代表家譜承接；描述須註明耶穌由馬利亞所生，避免誤表示約瑟是生物學父親。

族譜建構程式會先保留原始欄位，再加入 `name`、`personID`、`parentID`、`desc`、`isMain`、`motherName`、`journeyID` 等正規化屬性。族譜卡片顯示 `Desc` 文字；目前快照中的描述已包含格式化年份，部分也提及 `locName`。渲染程式直接使用 `Desc`，不會另外讀取 `Birth_Year`、`Death_Year` 或 `locName`（這兩欄主要用於時間軸與在生年齡時間軸）。雙擊人物節點時會優先開啟 `first_appearance_ref`；若未填且名稱沒有重複，則依 CUV 經文順序搜尋首次出現的位置，並透過 KJV 英文名稱交叉確認。若名稱重複但未提供此欄，程式會停止搜尋並提示補上人物專屬參照。聖經比對會使用 `Name`、`en`、`Name_also`、`exclusions`、`verse_ref` 和 `OT_NT`，除了家譜樹狀節點外也會納入 `familyDataRows` 中的獨立人物（如非主線的新約人物），所有人物均須先通過 `exclusions` 排除檢查並完成 CUV ↔ KJV 雙向跨譯本確認，點擊後可選擇跳轉「人物（族譜）」、「地點（地圖）」或「生平」。

主選單的「生平模式」讀取同一份 Family 資料，提供人物搜尋、`Biography` 簡介、`Source` 資料來源、家譜上代、人物標題列右上角「📖 首次出現」跳轉按鈕、經文連結（支援簡稱如 `創2:21-23、3:20` 與連綴節數如 `創4:1-2, 25；5:4` 自動轉成完整中文書名跳轉讀經畫面）和研究來源。建議來源包括 BibleGateway（經文）、Bible Odyssey（學術聖經背景）、Encyclopaedia Britannica（如有相關歷史條目）及 BibleProject（經文脈絡）；引用時應記錄具體條目與作者，不應把一般網站首頁當成某項主張的證據。`Biography` 是可編輯的摘要，不取代經文或來源查核。

## 編輯建議

- `PersonID` 必須唯一且穩定。每個非空白的 `ParentID` 都必須與某個 `PersonID` 完全相同。
- 主線人物使用 `Y`；不要依賴其他任意的非空值。同一個 `ParentID` 在同一條家譜（`Main = Y` 或 `Main_Matthew = Y`）底下只能有一位子代標記為 `Y`，避免手足互相參照造成遞迴錯誤。
- `Main` 用於路加福音 3 章主線，`Main_Matthew` 用於馬太福音 1 章主線；來源不同的人物須使用不同 `PersonID`，並以 `SourceView` 標記。
- `JourneyID` 必須與 Journey CSV 的 `names` 識別碼同步。
- 統一使用 `OT`／`NT`。`verse_ref` 的經文格式應與聖經資料一致，才能進行正確比對。
- 若不同 `PersonID` 共用姓名或別名，請在 Family 工作表加入 `first_appearance_ref` 欄，並為每人填寫有效的繁體中文書名與 `chapter:verse`；書名與章節之間不可有空格，例如 `創世記5:18`。否則雙擊時程式會避免猜測。
- 女性人物的 `Gender` 填 `F`，節點會顯示淡紅色背景；男性或空白值維持原本配色。
- 族譜卡片從 `Desc` 顯示年份及描述，部分內容也提及 `locName`；要更新卡片文字時，請確認 `Desc` 一併更新。
- 在 `Biography` 填寫簡潔、可核查的生平摘要；補上經文脈絡、家庭關係、時代／地點及人物影響。網上資料請記錄具體條目、作者、網址和查閱日期，並標明哪些內容屬經文、傳統或學術推論。
- 保持標頭拼法及大小寫一致。現行解析器及使用程式會區分大小寫。

## 透過 Apps Script 更新主試算表

主試算表可透過已部署的 Google Apps Script Web App 以 JSON `POST` 更新。將部署網址及有效 token 設為本機環境變數 `MAPBIBLE_SHEETS_SCRIPT_URL` 和 `MAPBIBLE_SHEETS_TOKEN`；不要將 token 寫入文件、程式碼或版本控制。

以下 PowerShell 範例會更新一列兩欄。將範圍及值換成已確認的目標；`range` 和 `values` 的列／欄數必須相符。`mode: update` 會覆寫指定範圍，勿用標題列做測試。程式會跟隨 Apps Script 重新導向，並檢查 JSON 回應的 `ok`，因為錯誤也可能以 HTTP 200 回傳。

```powershell
$endpoint = $env:MAPBIBLE_SHEETS_SCRIPT_URL
$token = $env:MAPBIBLE_SHEETS_TOKEN
if ([string]::IsNullOrWhiteSpace($endpoint) -or [string]::IsNullOrWhiteSpace($token)) {
    throw 'Set MAPBIBLE_SHEETS_SCRIPT_URL and MAPBIBLE_SHEETS_TOKEN locally first.'
}

$body = [ordered]@{
    token = $token
    sheetName = 'Family'
    mode = 'update'
    range = 'REPLACE_WITH_EXACT_RANGE'
    values = ,@('REPLACE_WITH_VALUE_1', 'REPLACE_WITH_VALUE_2')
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

更新成功後，Apps Script 應回傳 `{"ok":true}`。確認主試算表內容後，執行 `npm run sync:data` 更新本機 CSV 快照，並檢查變更。

---

# Family CSV field reference

## Source and runtime

- Master workbook: [Bible Map Apps — Family tab](https://docs.google.com/spreadsheets/d/1XyB4R7emKGLbF3Bu6Jp8gBNsn9fA7Lco12cG01RP98w/edit?gid=1671657344#gid=1671657344).
- Local snapshot: [`public/data/family.csv`](../public/data/family.csv).
- Feed and minimum required headers: [`public/reference-data-config.js`](../public/reference-data-config.js).
- Tree construction and rendering: [`buildFamilyDataMap`](../src/family.js#L19).
- Bible name/reference matching over family-tree nodes: [`flattenTree`](../src/bible.js#L1090) and [`buildBibleLinkSearchIndex`](../src/bible.js#L1110).

The configured sync check requires `Name`, `PersonID`, `Main_Matthew`, `SourceView`, and `Biography`. The active tree builder also requires usable `PersonID` values and uses `Main`, `Main_Matthew`, `SourceView`, `ParentID`, and `Generation` to arrange both genealogies. Other columns are retained on each person object and some are used by Bible-text highlighting.

## Columns

| CSV column | Meaning and current use |
| --- | --- |
| `Generation` | Numeric generation number. Used to order main-line people and to calculate/display generation levels. |
| `Main` | Main-line marker. A value of `Y` (case-insensitive) selects the person as a main-line tree node. Other values do not select a main-line root; such a person may still appear as a branch or sibling when connected to the main line. |
| `Main_Matthew` | Separate main-line marker for Matthew 1. A value of `Y` selects the person in the “Matthew 1” tab; `Main` remains the default Luke 3 line. |
| `OT_NT` | Testament label, normally `OT` or `NT`. Used by Bible-text matching as a fallback to choose the appropriate person when names overlap and a verse reference does not decide the match. |
| `ParentID` | `PersonID` of the person's parent. Builds the parent/child and sibling relationships. Leave blank for a root person. |
| `SourceView` | Optional genealogy-tab restriction. `Luke` or `Matthew` limits a row to the matching view; blank rows are shared across both. Keep source-conflicting people as separate `PersonID` records. |
| `MotherName` | Mother's name. Copied to the tree node and displayed as a mother label when present. It does not determine the tree relationship; `ParentID` does. |
| `Gender` | Person gender metadata. A value of `F` (case-insensitive) gives the family-tree node a pale red background; other values keep the existing background. |
| `Name` | Chinese/display name. Used as the person's displayed name and as a Bible-text matching name. |
| `Name_also` | Alternate names/aliases. Used by Bible-text matching in addition to `Name` and `en`. |
| `exclusions` | Comma-, enumeration-comma-, or semicolon-separated exclusion phrases for Bible-text person linking (for example, `平安,安息,安息日`). Evaluated with **higher priority than cross-version confirmation** in `src/bible.js`: if a match in the verse or anchor translation falls inside any excluded phrase, it is skipped to prevent false positives such as `安`/`On` or `多加`. |
| `en` | English name. Used as a fallback display name if `Name` is empty and as a Bible-text matching name. |
| `PersonID` | Stable person identifier, such as `Adam001`. Used as the tree node key, DOM identifier, link target, and reference for other rows' `ParentID`. Must be non-empty and unique. |
| `Spouse` | Spouse name displayed with the person in the family tree. |
| `verse_ref` | Scripture references associated with the person. Used to select the best matching person when linking names found in Bible text. |
| `first_appearance_ref` | Reference opened when double-clicking the family node, formatted with the full Traditional Chinese book name and chapter/verse, with no space between them (for example, `創世記5:18`). Required when a person's name is shared by multiple `PersonID` values; unique names can still be searched automatically. |
| `Birth_Year` | Birth year metadata; negative values represent BCE. The family card gets its displayed date text from `Desc`, and the current snapshot's `Desc` contains formatted birth years for people with this field populated. The renderer does not read this column directly. |
| `Death_Year` | Death year metadata; negative values represent BCE. The family card gets its displayed date text from `Desc`, and the current snapshot's `Desc` contains formatted death years for people with this field populated. The renderer does not read this column directly. |
| `locName` | Location associated with the person. Some `Desc` text also mentions this location; the node displays `Desc` and does not separately render this column. |
| `JourneyID` | Journey key matching the Journey CSV's `names` column. A non-empty value adds a button that opens that person's journey. |
| `Desc` | Descriptive text shown under the person's name. |
| `Biography` | Traditional Chinese summary, research recommendations, and source references displayed in Bio mode. Entries are grounded in existing `Desc`, family fields, and Bible references. Future web research should record author, title, URL, and access date, and distinguish scripture, later tradition, and scholarly interpretation. |
| `Source` | Person reference sources (Column W). When present, Bio mode renders a “資料來源” section above the suggested research links. |
| `Core_Figure` | Core figure marker (such as `Y`) used for Zion/progress and core-character metadata. |
| `Group` *(planned)* | Structured role/kingdom classification column (such as `統一王國君王`, `南國猶大王`, `北國以色列王`, `士師`, `亞倫的後裔`, `先知`, `門徒`) for unambiguous identification of shared-name kings (e.g., Joram, Ahaziah, Joash, Jehoahaz) and timeline group filtering. |

The family view defaults to “Luke 3” and can switch to “Matthew 1,” “Timeline,” or “Lifespan Timeline” (with dynamic tick intervals, 1-second smooth filter zoom transitions, 6 historical era filters, and role-group filters; see [`timeline.md`](./timeline.md)). Shared ancestors may use the same row; source-specific branches and conflicting identities must remain separate and use `SourceView`. The Joseph-to-Jesus link in Matthew's genealogy represents genealogical succession; its description must clarify that Jesus was born of Mary, not imply Joseph was his biological father.

The family builder preserves original columns on each node before adding normalized properties such as `name`, `personID`, `parentID`, `desc`, `isMain`, `motherName`, and `journeyID`. Family cards display `Desc`; in the current snapshot, it includes formatted year ranges and sometimes mentions `locName`. The renderer reads `Desc` rather than reading `Birth_Year`, `Death_Year`, or `locName` directly. Double-clicking a person node opens `first_appearance_ref` when supplied. Otherwise it searches CUV Bible order for the first matching verse and corroborates it with the English name in the corresponding KJV verse. If the person's name is shared by multiple `PersonID` values and no explicit reference is provided, the app stops and requests one rather than opening a potentially incorrect person. Bible-text matching uses `Name`, `en`, `Name_also`, `exclusions`, `verse_ref`, and `OT_NT` across both tree nodes and standalone rows in `familyDataRows`; all people require `exclusions` filtering first and bidirectional CUV ↔ KJV cross-version confirmation.

The main menu's “Bio mode” reads the same Family data and provides person search, a top-right “📖 首次出現” jump button alongside the person's name, `Biography`, family-line context, `Source` citations, interactive Bible-reference links (normalizing abbreviated books and chained references such as `創2:21-23、3:20` and `創4:1-2, 25；5:4` to full book names), and research sources. Suggested resources include BibleGateway (scripture), Bible Odyssey (academic biblical context), Encyclopaedia Britannica (relevant historical entries), and BibleProject (scripture context). Cite the specific item and author rather than treating a site's homepage as evidence for a claim. `Biography` is an editable summary, not a substitute for checking its sources.

## Editing guidance

- Keep `PersonID` values unique and stable. Every non-empty `ParentID` should exactly match a `PersonID`.
- Use `Y` for main-line people; do not rely on arbitrary truthy values.
- Use `Main` for the Luke 3 line and `Main_Matthew` for the Matthew 1 line; give source-conflicting people separate `PersonID` values and mark them with `SourceView`.
- Keep `JourneyID` synchronized with the Journey CSV's `names` key.
- Use `OT`/`NT` consistently. References in `verse_ref` should use the same reference spelling as the Bible data so matching can resolve them.
- Add the optional `first_appearance_ref` header to the master Family tab and fill a valid Traditional Chinese book name and `chapter:verse` without an intervening space (for example, `創世記5:18`) for each person whose name or alias is shared by multiple `PersonID` values. Without it, the app refuses to guess.
- Set `Gender` to `F` for female people to show the pale red node background; male or blank values keep the existing colors.
- The displayed date and location wording comes from `Desc` in the current runtime. The snapshot's `Desc` values contain year ranges and sometimes repeat `locName`; update the description text when those details should change.
- Keep `Biography` concise and verifiable. Include scripture context, family relationships, time/place, and the person's role or impact as relevant. For online research, record the specific item, author, URL, and access date, and distinguish scripture from tradition and scholarly interpretation.
- Preserve exact header spelling and capitalization. The current parser and consumers are case-sensitive.

## Updating the master workbook via Apps Script

The master workbook can be updated by sending JSON with `POST` to the deployed Google Apps Script web app. Set its deployment URL and valid token in local environment variables named `MAPBIBLE_SHEETS_SCRIPT_URL` and `MAPBIBLE_SHEETS_TOKEN`; never put the token in documentation, source code, or version control.

This PowerShell example updates one row of two cells. Replace the range and values with the confirmed target; the dimensions of `range` and `values` must match. `mode: update` overwrites the selected cells, so do not use the header row for testing. The script follows the Apps Script redirect and validates the JSON `ok` field, since an application error may still return HTTP 200.

```powershell
$endpoint = $env:MAPBIBLE_SHEETS_SCRIPT_URL
$token = $env:MAPBIBLE_SHEETS_TOKEN
if ([string]::IsNullOrWhiteSpace($endpoint) -or [string]::IsNullOrWhiteSpace($token)) {
    throw 'Set MAPBIBLE_SHEETS_SCRIPT_URL and MAPBIBLE_SHEETS_TOKEN locally first.'
}

$body = [ordered]@{
    token = $token
    sheetName = 'Family'
    mode = 'update'
    range = 'REPLACE_WITH_EXACT_RANGE'
    values = ,@('REPLACE_WITH_VALUE_1', 'REPLACE_WITH_VALUE_2')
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

On success, Apps Script should return `{"ok":true}`. Verify the master workbook, then run `npm run sync:data` to refresh the local CSV snapshot and inspect the resulting changes.
