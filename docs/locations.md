# 地點 CSV 欄位參考（繁體中文）

## 來源與執行方式

- 主試算表：[Bible Map Apps－Locations 工作表](https://docs.google.com/spreadsheets/d/1XyB4R7emKGLbF3Bu6Jp8gBNsn9fA7Lco12cG01RP98w/edit?gid=1825372662#gid=1825372662)。
- 新增地點資料來源：[OpenBible.info Bible Geocoding Data](https://github.com/openbibleinfo/Bible-Geocoding-Data)，採用 CC BY 4.0；本次使用 Wikidata 來源的點座標。該資料集另含 OpenStreetMap 衍生資料（ODbL 1.0），本次不使用該類座標。
- 座標交叉參考：[聖經地理資訊網－聖經地名簡介](https://biblegeography.holylight.org.tw/index/condensedbible_list)。此頁僅供查核；新增資料不從該頁批次複製。
- 本機快照：[`public/data/locations.csv`](../public/data/locations.csv)。
- 資料來源及最低必要標頭：[`public/reference-data-config.js`](../public/reference-data-config.js)。
- 執行時資料轉換：[`syncLocationData`](../src/main.js#L157)。
- 搜尋及聖經連結比對：[`buildBibleLinkSearchIndex`](../src/bible.js#L1110) 和 [`src/bible.js`](../src/bible.js#L1278) 中的地點經文檢查。

實際上 CSV 標頭會區分大小寫。目前資料來源設定只檢查是否有 `id`、`name`、`lat`、`lng`，不會驗證以下所有欄位或其值。

## 欄位

| CSV 欄位 | 意義與目前用途 |
| --- | --- |
| `id` | 數字型地點識別碼。執行程式會以 `parseInt` 轉換並保留在地點物件中。應保持穩定且唯一；目前載入程式不會檢查是否重複。 |
| `name` | 主要中文／顯示名稱。用於地圖資訊及聖經文字比對時的標準地點名稱。 |
| `name_also` | 別名及其他名稱。聖經連結搜尋會將這些名稱加入地點比對清單。別名以逗號分隔；若欄位含逗號，CSV 儲存格必須正確加上引號。 |
| `exclusions` | 已棄用。主 CSV 匯出中可能仍有此欄位，但目前執行程式會忽略它；方便時可從工作簿刪除。 |
| `en` | 英文名稱。顯示於地點資訊，也會用於聖經文字比對。 |
| `lat` | 十進位角度的緯度。會轉成浮點數，並放在執行時座標陣列的第一個位置。 |
| `lng` | 十進位角度的經度。會轉成浮點數，並放在執行時座標陣列的第二個位置。 |
| `history` | 地點的歷史或背景描述，顯示於地點資訊面板。 |
| `verse_confirm` | 已棄用。目前執行程式不再讀取人工維護的經文確認清單；單一漢字別名改由對應的 CUV／KJV 經文交叉核對。 |
| `verse_ref` | 此地點相關的經文參照，用於資訊面板，並與 `verse_text` 配對。 |
| `verse_text` | `verse_ref` 對應的經文文字，顯示於地點資訊。CSV 可以留白，但介面雖嘗試從快取取得文字，未經測試前不應依賴該備援。 |

載入程式會將 `lat` 和 `lng` 組成 `pos: [lat, lng]`，並將 `verse_ref`／`verse_text` 組成巢狀的 `verse` 物件。`name_also` 會提供其他可搜尋名稱。單一漢字的人名或地名只有在其英文別名出現在對應錨定譯本經文中才會標示；CUV／KJV 經節數不同或無法載入錨定譯本時，會採取保守策略，不標示這些容易混淆的別名。

## 編輯建議

- 即使部分儲存格留白，也要保留所有仍在使用的標頭。
- `id` 使用數字；`lat`／`lng` 使用數字，並依緯度、經度順序填寫。
- `name_also` 使用逗號分隔別名；欄位內容本身含逗號時，CSV 儲存格必須正確加上引號。
- 執行程式已不再需要 `exclusions` 和 `verse_confirm`，可從主試算表移除。
- 除非同步修改載入程式及比對邏輯，否則不要重新命名標頭或更改大小寫。

## 透過 Apps Script 更新主試算表

主試算表可透過已部署的 Google Apps Script Web App 以 JSON `POST` 更新。將部署網址及有效 token 設為本機環境變數 `MAPBIBLE_SHEETS_SCRIPT_URL` 和 `MAPBIBLE_SHEETS_TOKEN`；不要將 token 寫入文件、程式碼或版本控制。

以下 PowerShell 範例會更新一列兩欄。將工作表、範圍及值換成已確認的目標；`range` 和 `values` 的列／欄數必須相符。`mode: update` 會覆寫指定範圍，勿用標題列做測試。程式會跟隨 Apps Script 重新導向，並檢查 JSON 回應的 `ok`，因為錯誤也可能以 HTTP 200 回傳。

```powershell
$endpoint = $env:MAPBIBLE_SHEETS_SCRIPT_URL
$token = $env:MAPBIBLE_SHEETS_TOKEN
if ([string]::IsNullOrWhiteSpace($endpoint) -or [string]::IsNullOrWhiteSpace($token)) {
    throw 'Set MAPBIBLE_SHEETS_SCRIPT_URL and MAPBIBLE_SHEETS_TOKEN locally first.'
}

$body = [ordered]@{
    token = $token
    sheetName = 'Locations'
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

# Locations CSV field reference

## Source and runtime

- Master workbook: [Bible Map Apps — Locations tab](https://docs.google.com/spreadsheets/d/1XyB4R7emKGLbF3Bu6Jp8gBNsn9fA7Lco12cG01RP98w/edit?gid=1825372662#gid=1825372662).
- Added-place data source: [OpenBible.info Bible Geocoding Data](https://github.com/openbibleinfo/Bible-Geocoding-Data), licensed under CC BY 4.0. The imported coordinates use Wikidata-sourced points. The dataset also contains OpenStreetMap-derived data under ODbL 1.0; those coordinates are not used here.
- Coordinate cross-reference: [Bible Geography — Condensed Bible Place List](https://biblegeography.holylight.org.tw/index/condensedbible_list). This page is for checking only; additions are not bulk-copied from it.
- Local snapshot: [`public/data/locations.csv`](../public/data/locations.csv).
- Feed and minimum required headers: [`public/reference-data-config.js`](../public/reference-data-config.js).
- Runtime conversion: [`syncLocationData`](../src/main.js#L157).
- Search and Bible-link matching: [`buildBibleLinkSearchIndex`](../src/bible.js#L1110) and the location-reference checks in [`src/bible.js`](../src/bible.js#L1278).

The CSV header is case-sensitive in practice. The current feed configuration only checks that `id`, `name`, `lat`, and `lng` exist; it does not validate every value or every column below.

## Columns

| CSV column | Meaning and current use |
| --- | --- |
| `id` | Numeric location identifier. The runtime converts it with `parseInt` and carries it into the location object. Keep it stable and unique; the current loader does not validate uniqueness. |
| `name` | Primary Chinese/display name. Used in map information and as the canonical location name for Bible-text matching. |
| `name_also` | Alternate names and aliases. The Bible-link search adds these to the location match list. Separate aliases with commas; quote the CSV cell if it contains commas. |
| `exclusions` | Deprecated. It may still appear in the master CSV export, but the current runtime ignores it. Ambiguous one-character person and location names are checked against an English alias in the matching CUV/KJV verse instead. Remove this column from the workbook when convenient. |
| `en` | English name. Shown with the location and included in Bible-text matching. |
| `lat` | Latitude in decimal degrees. Parsed as a floating-point number and placed first in the runtime coordinate pair. |
| `lng` | Longitude in decimal degrees. Parsed as a floating-point number and placed second in the runtime coordinate pair. |
| `history` | Descriptive historical/context text shown in the location information panel. |
| `verse_confirm` | Deprecated. The current runtime no longer reads manual verse-confirmation lists. One-character Han aliases are instead checked against the corresponding CUV/KJV verse. |
| `verse_ref` | Scripture reference associated with this location. Used in the information panel and paired with `verse_text`. |
| `verse_text` | Scripture text for `verse_ref`, shown with the location. Empty text is allowed by the CSV shape, though the UI's attempted cached-text fallback should not be relied on without testing. |

The loader maps `lat` and `lng` to `pos: [lat, lng]`, and maps `verse_ref`/`verse_text` to a nested `verse` object. `name_also` contributes alternate searchable names. One-character Han person and location aliases are highlighted only when an English alias for the same entity appears in the corresponding anchor-translation verse. Missing anchor data or chapters whose CUV/KJV verse counts differ fail closed for these ambiguous aliases.

## Editing guidance

- Keep all headers that are still in use, even when some cells are blank.
- Keep `id` numeric, `lat`/`lng` numeric, and coordinates in latitude-then-longitude order.
- Keep `name_also` as a comma-separated alias list; quote the CSV cell if an alias itself contains commas.
- `exclusions` and `verse_confirm` are no longer used by the runtime and can be removed from the master workbook.
- Don't rename headers or change capitalization without updating the loader and matching logic.

## Updating the master workbook via Apps Script

The master workbook can be updated by sending JSON with `POST` to the deployed Google Apps Script web app. Set its deployment URL and valid token in local environment variables named `MAPBIBLE_SHEETS_SCRIPT_URL` and `MAPBIBLE_SHEETS_TOKEN`; never put the token in documentation, source code, or version control.

This PowerShell example updates one row of two cells. Replace the sheet, range, and values with the confirmed target; the dimensions of `range` and `values` must match. `mode: update` overwrites the selected cells, so do not use the header row for testing. The script follows the Apps Script redirect and validates the JSON `ok` field, since an application error may still return HTTP 200.

```powershell
$endpoint = $env:MAPBIBLE_SHEETS_SCRIPT_URL
$token = $env:MAPBIBLE_SHEETS_TOKEN
if ([string]::IsNullOrWhiteSpace($endpoint) -or [string]::IsNullOrWhiteSpace($token)) {
    throw 'Set MAPBIBLE_SHEETS_SCRIPT_URL and MAPBIBLE_SHEETS_TOKEN locally first.'
}

$body = [ordered]@{
    token = $token
    sheetName = 'Locations'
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

On success, Apps Script should return `{"ok":true}`. Verify the master workbook, then run `npm run sync:data` to refresh the local CSV snapshots and inspect the resulting changes.


亞伯林山
薩利但
亞伯登
基隆河
各各哈
恩多
基列拉末
米底亞
喀爾基米施
疏崙平原
克列歐
比路斯
波斯波利斯
特哥亞
摩利沙迦特
亞利馬太約瑟墳墓
阿伯拉
基底倫溪
賽普勒斯
亞歷山卓
敍拉古
烏加列
毘土耳
亞卡巴灣
別什提拉
哈羅設
伯示他
拉末·利希
基多倫溪
歌善河
麥底巴
哥羅西
亞馬拿
普特
枯骨谷
孟斐斯
基列·雅比
八福山
馬卡魯斯要塞
花園塚
苦路
比提尼亞
馬耳他
克里特
馬里