# 旅程 CSV 欄位參考（繁體中文）

## 來源與執行方式

- 主試算表：[Bible Map Apps－Journey 工作表](https://docs.google.com/spreadsheets/d/1XyB4R7emKGLbF3Bu6Jp8gBNsn9fA7Lco12cG01RP98w/edit?gid=1925847178#gid=1925847178)。
- 本機快照：[`public/data/journeys.csv`](../public/data/journeys.csv)。
- 資料來源及最低必要標頭：[`public/reference-data-config.js`](../public/reference-data-config.js)。
- CSV 載入：[`syncJourneyData`](../src/main.js#L175)。
- 資料列分組及路線點轉換：[`buildJourneyDataMap`](../src/journey.js#L6)。

資料來源設定只檢查 `name` 和 `locations`；路線建構程式還依賴 `names`、`period` 和座標等欄位。請保持標頭及拼法穩定。

## 欄位

| CSV 欄位 | 意義與目前用途 |
| --- | --- |
| `names` | 用於將資料列分組為同一旅程的旅程識別碼／slug。執行程式會轉成小寫；若留白則使用 `id` 作為替代值。Family 的 `JourneyID` 應與此欄位相符，才能將人物連到旅程。 |
| `name` | 易讀的旅程標題。同一 `names` 的第一列會提供路線標題；若 `locations` 留白，也會作為停靠點名稱的替代值。 |
| `emoji` | 旅程圖示。同一旅程的第一列會提供圖示；若留白，會使用步行圖示作為預設值。 |
| `category` | 旅程分類。執行程式依資料中首次出現的順序記錄分類；留白時使用 `其他`。 |
| `locations` | 此路線停靠點的顯示名稱。雖然欄名是複數，每列實際代表一個停靠點，不是多個停靠點清單。 |
| `en` | 目前資料中的英文停靠點名稱。現行路線建構程式不讀取此欄位；它會保留在 CSV 中，但目前不影響路線顯示或搜尋。 |
| `location_search` | 目前資料中的輔助地點／搜尋文字。現行路線建構程式不讀取此欄位；新增其他使用程式前，應視為尚未實作的欄位。 |
| `period` | 此停靠點的歷史年份。會轉成整數；負數代表公元前，正數代表公元後。留白或無效值會變成未設定年份。 |
| `lat` | 停靠點的十進位角度緯度，會轉成浮點數。 |
| `lng` | 停靠點的十進位角度經度，會轉成浮點數。 |
| `history` | 附加在此路線停靠點上的背景／歷史說明。 |
| `verse_ref` | 附加在此停靠點上的經文參照，並放入其 `verse` 物件。 |
| `verse_text` | 此停靠點 `verse_ref` 對應的經文文字。 |

資料列以 `names` 分組。若某列的緯度或經度不是有效數字，該列不會成為路線點。每個旅程的 `name`、`emoji`、`category` 會從該旅程的第一列初始化，因此同一旅程的所有停靠點列應保持這些值一致。

## 編輯建議

- 每個路線停靠點使用一列，並在整條路線中重複使用穩定的 `names` 識別碼。
- 若 Family 的 `JourneyID` 要開啟某旅程，請確保其值與該旅程的 `names` 相同。
- `lat` 和 `lng` 分欄填入數字；執行程式會使用 `[lat, lng]` 順序。
- 現行路線建構程式不使用 `en` 和 `location_search`；修改這些欄位不一定會改變介面。
- 將旅程資料與停靠點拆分可減少重複，但必須修改執行程式；目前程式預期每個停靠點列都包含旅程資料。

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
    sheetName = 'Journey'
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

# Journey CSV field reference

## Source and runtime

- Master workbook: [Bible Map Apps — Journey tab](https://docs.google.com/spreadsheets/d/1XyB4R7emKGLbF3Bu6Jp8gBNsn9fA7Lco12cG01RP98w/edit?gid=1925847178#gid=1925847178).
- Local snapshot: [`public/data/journeys.csv`](../public/data/journeys.csv).
- Feed and minimum required headers: [`public/reference-data-config.js`](../public/reference-data-config.js).
- CSV loading: [`syncJourneyData`](../src/main.js#L175).
- Row grouping and route-point conversion: [`buildJourneyDataMap`](../src/journey.js#L6).

The feed configuration only checks for `name` and `locations`; the route builder also relies on fields such as `names`, `period`, and coordinates. Keep the header row and spelling stable.

## Columns

| CSV column | Meaning and current use |
| --- | --- |
| `names` | Journey key/slug used to group rows into one route. The runtime lowercases it; if it is blank, it falls back to `id`. Family `JourneyID` values should match this key to connect a person to a route. |
| `name` | Human-readable journey title. The first row encountered for a `names` key supplies the route title. It is also a fallback stop label if `locations` is blank. |
| `emoji` | Icon associated with the route. The first row encountered supplies the route icon; a walking icon is used if blank. |
| `category` | Journey grouping/category. The runtime records categories in the order they first occur and defaults a blank value to `其他`. |
| `locations` | Display name of this route stop. Despite the plural column name, each row represents one stop, not a list of stops. |
| `en` | English stop name in the current data. The active route builder does not read it; it is retained in the CSV but has no current route-display or search effect. |
| `location_search` | Auxiliary location/search text in the current data. The active route builder does not read it; treat its behavior as unimplemented unless another consumer is added. |
| `period` | Historical year for this stop. Parsed as an integer; negative values represent BCE and positive values CE. A blank or invalid value becomes no year. |
| `lat` | Stop latitude in decimal degrees. Parsed as a floating-point number. |
| `lng` | Stop longitude in decimal degrees. Parsed as a floating-point number. |
| `history` | Context/history text attached to this route stop. |
| `verse_ref` | Scripture reference attached to this stop and placed in its `verse` object. |
| `verse_text` | Scripture text associated with `verse_ref` for this stop. |

Rows are grouped by `names`. A row without valid numeric latitude or longitude is skipped as a route point. Route-level fields (`name`, `emoji`, `category`) are initialized from the first row for each journey key, so keep those values consistent across all stops in that journey.

## Editing guidance

- Use one row per route stop, with a stable `names` key repeated across the route.
- Keep `names` aligned with any Family `JourneyID` that should open this route.
- Keep `lat` and `lng` numeric and in separate columns; the runtime uses `[lat, lng]`.
- `en` and `location_search` are not currently consumed by the active route builder. Don't assume changes to those columns will change the UI.
- Splitting route metadata from stop rows could reduce repetition, but requires a runtime change; the current code expects route metadata on the stop rows.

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
    sheetName = 'Journey'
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
