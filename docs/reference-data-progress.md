# 參照資料：來源、格式與更新進度（繁體中文）

## 目前資料流程

主試算表為 [Bible Map Apps](https://docs.google.com/spreadsheets/d/1XyB4R7emKGLbF3Bu6Jp8gBNsn9fA7Lco12cG01RP98w/edit)。六個資料工作表會匯出為 CSV，並以兩種方式使用：

1. 執行中的網站會讀取 [`public/reference-data-config.js`](../public/reference-data-config.js) 所設定的已發布 CSV 資料來源。
2. `npm run sync:data` 會下載這些資料來源，更新本機的 `public/data/` 快照。

瀏覽器會優先讀取線上資料來源，其次使用 CacheStorage 中先前成功載入的副本，最後才使用隨網站發布的快照。因此快照是供部署及離線使用的副本；修改試算表儲存格本身不會更新已提交的快照，也不會自動觸發部署。

| 資料集 | 試算表工作表／`gid` | 必要欄位 | 快照 | 執行時使用方式 |
| --- | --- | --- | --- | --- |
| 地點 | Locations／`1825372662` | `id`、`name`、`lat`、`lng` | [`public/data/locations.csv`](../public/data/locations.csv) | `src/main.js` 將 `lat`／`lng` 轉成 `pos`，並將經文欄位組成 `verse`。 |
| 旅程 | Journey／`1925847178` | `name`、`locations` | [`public/data/journeys.csv`](../public/data/journeys.csv) | `src/journey.js` 以 `names` 分組，並使用地點、年代、座標、歷史及經文欄位建立路線點。 |
| 家譜 | Family／`1671657344` | `Name`、`PersonID` | [`public/data/family.csv`](../public/data/family.csv) | `src/family.js` 使用 `PersonID`、`ParentID`、`Main` 及其他人物欄位建立族譜。 |
| 地理勢力 | Geo／`1958212770` | `id`、`StartYear`、`EndYear`、`Name`、`nation`、`type`；`featureId` 用於對應 GeoJSON 邊界 | [`public/data/geo.csv`](../public/data/geo.csv) | `src/Geo.js` 將試算表中的時期與勢力資訊連結至 GeoJSON。 |
| 聖經書卷信息 | Bible／`1533549894` | `books`、`CNname`、八個全書信息欄、`Chapter 1`–`Chapter 150`（共 160 欄） | [`public/data/bible.csv`](../public/data/bible.csv) | `src/bible.js` 以每卷一列呈現全書信息，並依選定章節顯示摘要。 |
| 常見問答 | FAQ／見 `reference-data-config.js` | 問答與關鍵字欄位（見 [`FAQ.md`](./FAQ.md)） | [`public/data/faq.csv`](../public/data/faq.csv) | `src/main.js` 結合語意向量與關鍵字檢索回答使用者提問。 |

六個資料來源、快照及執行時用途由 [`public/reference-data-config.js`](../public/reference-data-config.js) 與上表統一列出。各資料集的欄位契約及編輯規則見對應的 Bible、Family、Journey、Locations、Geo 和 FAQ 指南。

## 格式建議

- 目前建議繼續使用 CSV 作為交換格式。它可在 Sheets 中編輯、網站可直接讀取，且執行程式已支援。
- 將標頭列視為資料契約，保持欄名及大小寫穩定。目前不同工作表採用不同慣例（Journey 使用 `names`，Family 使用 `PersonID` 和 `Name`）；若要統一成 `snake_case`，必須同步修改試算表標頭與對應的 JavaScript 使用程式。
- Locations 每列放一個地點、Journey 每列放一個路線停靠點、Family 每列放一個人物。ID 應維持穩定；Family 的 `PersonID` 必須唯一，`ParentID` 應指向某個 `PersonID`。
- 座標使用分開的 `lat` 與 `lng` 欄，值為十進位數字；年代也使用數字。可選的描述及經文欄位若無資料就留白，不必填入虛構的預設值。
- Journey 的旅程名稱、emoji 及類別等旅程層級資料會重複放在每個停靠點列中。現有程式可以直接處理；若要把旅程資料與停靠點拆成不同工作表，必須修改程式，並非單純調整格式。
- Bible 每列代表一卷書；兩個書名欄及八個全書信息欄後接 `Chapter 1` 至 `Chapter 150`，共 160 欄，不存在的章節留白。摘要應為原創文字，作者或年代有爭議時應標示推測或交代不同觀點。
- 同步程式以 CSV parser 讀取記錄，因此 Bible 章節儲存格可用多行文字分隔摘要、重點、經文參照及來源；保持 CSV 引號格式有效。

## 更新資料

### 更新本機快照

在專案根目錄執行：

```text
npm run sync:data
```

此指令會從 `public/reference-data-config.js` 讀取資料來源網址及必要標頭，並覆寫 `public/data/` 中對應的檔案。提交前請檢查 CSV 差異並執行相關測試。建置程序不會自動執行此同步。

可要求：「從主試算表更新六個參照資料 CSV 快照，並顯示差異。」公開 CSV 資料來源足以讀取資料；請勿在聊天中分享試算表密碼或 API 機密。

### 編輯主試算表

本專案中的 CSV 資料來源只能讀取。試算表連結或公開匯出網址可讓代理程式取得資料，但不代表有權限修改工作簿。若要讓自動化程序寫入 Google Sheets，專案必須設定經核准的 Google Sheets API OAuth／服務帳戶整合，並授予編輯權限；憑證應存放於機密管理系統，絕不可提交到程式庫。另一種方式是由代理程式準備 CSV 供審核，再由工作簿擁有者匯入或貼上核准的變更。

## 維護流程

- 六個 CSV feed 及最低必要標頭以 `public/reference-data-config.js` 為準。
- 執行 `npm run sync:data` 更新本機快照；檢查差異並執行相關測試，再提交資料變更。
- 更新 Google Sheets 本身須有工作簿擁有者授權；此專案不應假設公開 CSV 讀取權限也包含寫入權限。
- 更新快照不會自行部署網站；部署狀態須另行確認。

---

# Reference Data: Source, Format, and Update Progress

## Current data flow

The master workbook is [Bible Map Apps](https://docs.google.com/spreadsheets/d/1XyB4R7emKGLbF3Bu6Jp8gBNsn9fA7Lco12cG01RP98w/edit). Its six data tabs are exported as CSV and are used in two ways:

1. The running site fetches the published CSV feeds configured in [`public/reference-data-config.js`](../public/reference-data-config.js).
2. `npm run sync:data` downloads those feeds into the local snapshots in `public/data/`.

The browser uses the online feeds first, then its CacheStorage copy, then the bundled snapshots. The snapshot files are therefore deployment/offline copies; changing a workbook cell does not itself update a checked-in snapshot or trigger a deployment.

| Dataset | Workbook tab / `gid` | Required columns | Snapshot | Runtime consumer |
| --- | --- | --- | --- | --- |
| Locations | Locations / `1825372662` | `id`, `name`, `lat`, `lng` | [`public/data/locations.csv`](../public/data/locations.csv) | `src/main.js` maps `lat`/`lng` to `pos` and verse columns to `verse`. |
| Journey | Journey / `1925847178` | `name`, `locations` | [`public/data/journeys.csv`](../public/data/journeys.csv) | `src/journey.js` groups rows by `names` and builds route points from location, period, coordinates, history, and verse columns. |
| Family | Family / `1671657344` | `Name`, `PersonID` | [`public/data/family.csv`](../public/data/family.csv) | `src/family.js` builds the tree using `PersonID`, `ParentID`, `Main`, and related person fields. |
| Geo | Geo / `1958212770` | `id`, `StartYear`, `EndYear`, `Name`, `nation`, `type`, `featureId` (G) | [`public/data/geo.csv`](../public/data/geo.csv) | `src/Geo.js` joins section/faction metadata to GeoJSON boundaries by feature ID. |
| Bible book information | Bible / `1533549894` | `books`, `CNname`, eight book-information columns, `Chapter 1`–`Chapter 150` (160 columns total) | [`public/data/bible.csv`](../public/data/bible.csv) | `src/bible.js` renders book information per row and the selected chapter summary. |
| FAQ | FAQ / see `reference-data-config.js` | Question, answer, and keyword columns (see [`FAQ.md`](./FAQ.md)) | [`public/data/faq.csv`](../public/data/faq.csv) | `src/main.js` ranks FAQ entries via semantic embeddings and lexical IDF for chatbot answers. |

The six source feeds, local snapshots, and runtime consumers are listed in [`public/reference-data-config.js`](../public/reference-data-config.js) and the table above. See the Bible, Family, Journey, Locations, Geo, and FAQ guides for each dataset's column contract and editing rules.

## Format guidance

- Keep CSV as the interchange format for now. It is editable in Sheets, directly fetchable by the site, and already supported by the runtime.
- Treat the header row as a contract. Keep names and capitalization stable; the current code expects different conventions across sheets (`names` in Journey, `PersonID` and `Name` in Family). If standardizing to `snake_case`, change the workbook headers and corresponding JavaScript consumers together.
- Keep one location per Locations row, one route stop per Journey row, and one person per Family row. Keep IDs stable; Family `PersonID` values should be unique, and `ParentID` should refer to a `PersonID`.
- Keep coordinates as numeric decimal degrees in separate `lat` and `lng` columns, and years as numeric values. Keep optional descriptive and verse fields blank rather than inventing placeholder values.
- Journey-level values such as journey name, emoji, and category are repeated on route-stop rows. This is straightforward for the existing runtime; splitting journey metadata and stops into separate tabs would require a code change and is not recommended as a format-only cleanup.
- Bible uses one row per book, with two book-name columns, eight whole-book information columns, and `Chapter 1` through `Chapter 150` (160 columns total); leave nonexistent chapters blank. Summaries should be original, and disputed authorship or dates should be labeled as estimates or described as differing views.
- The sync process uses a CSV parser, so Bible chapter cells may contain multiple lines for summaries, key points, Scripture references, and sources; keep CSV quoting valid.

## Updating the data

### Refresh the local snapshots

From the repository root, run:

```text
npm run sync:data
```

The script reads the feed URLs and required headers from `public/reference-data-config.js`, then overwrites the corresponding files in `public/data/`. Review the resulting CSV diff and run the relevant tests before committing. A build does not run this sync automatically.

Ask to “refresh the six reference-data CSV snapshots from the master workbook and show me the diff.” The public CSV feeds are sufficient for read access; no workbook password or API secret should be shared in chat.

### Editing the master workbook

The CSV feeds are read-only from this project. A spreadsheet link or public export URL lets an agent fetch data, but does not grant permission to edit the workbook. To have an automated process write changes into Google Sheets, the project would need an approved Google Sheets API OAuth/service-account integration with Editor access, with credentials held in a secret manager and never committed. Otherwise, an agent can prepare a CSV for review and the workbook owner can import or paste the approved changes.

## Maintenance workflow

- The six CSV feeds and their minimum required headers are defined in `public/reference-data-config.js`.
- Run `npm run sync:data` to refresh local snapshots. Review the diff and run relevant tests before committing data changes.
- Updating Google Sheets requires authorization from the workbook owner; public CSV read access does not imply write permission.
- Refreshing snapshots does not deploy the site; verify deployment separately.
