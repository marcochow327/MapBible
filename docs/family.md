# 家譜 CSV 欄位參考（繁體中文）

## 來源與執行方式

- 主試算表：[Bible Map Apps－Family 工作表](https://docs.google.com/spreadsheets/d/1XyB4R7emKGLbF3Bu6Jp8gBNsn9fA7Lco12cG01RP98w/edit?gid=1671657344#gid=1671657344)。
- 本機快照：[`public/data/family.csv`](../public/data/family.csv)。
- 資料來源及最低必要標頭：[`public/reference-data-config.js`](../public/reference-data-config.js)。
- 族譜建構及顯示：[`buildFamilyDataMap`](../src/family.js#L19)。
- 族譜人物的聖經名稱／經文比對：[`flattenTree`](../src/bible.js#L1090) 和 [`buildBibleLinkSearchIndex`](../src/bible.js#L1110)。

設定的同步檢查要求 `Name` 和 `PersonID`。現行族譜建構程式也需要有效的 `PersonID`，並使用 `Main`、`ParentID` 和 `Generation` 排列族譜。其他欄位會保留在人物物件中，其中部分欄位會用於聖經文字標示。

## 欄位

| CSV 欄位 | 意義與目前用途 |
| --- | --- |
| `Generation` | 數字型世代編號。用於排序主線人物及計算／顯示世代層級。 |
| `Main` | 主線標記。值為 `Y`（不區分大小寫）時，人物會被選為族譜主線節點。其他值不會選為主線根節點；若與主線相連，仍可能以旁支或手足身分顯示。 |
| `OT_NT` | 新約／舊約標記，通常填 `OT` 或 `NT`。當人物名稱重複，且經文參照無法判定對象時，聖經文字比對會用它作為備用判斷依據。 |
| `ParentID` | 父母／上代人物的 `PersonID`。用來建立親子及手足關係。根節點留白。 |
| `MotherName` | 母親姓名。會複製到族譜節點，並在有值時顯示母親標籤。族譜關係由 `ParentID` 決定，不由此欄決定。 |
| `Gender` | 人物性別資料。值為 `F`（不分大小寫）時，族譜人物節點會使用淡紅色背景；其他值維持原有背景色。 |
| `Name` | 中文／顯示姓名。用於族譜顯示及聖經文字名稱比對。 |
| `Name_also` | 其他名稱／別名。聖經文字比對時，會與 `Name`、`en` 一起作為名稱來源。 |
| `exclusions` | 已棄用。執行程式會忽略此欄位；單一漢字人名改以 CUV／KJV 對應經文中的英文名稱交叉確認。若兩譯本章節經節數不同或無法載入錨定譯本，則不標示該名稱。可從主試算表移除此欄。 |
| `en` | 英文姓名。`Name` 留白時作為顯示名稱替代值，也用於聖經文字比對。 |
| `PersonID` | 穩定的人物識別碼，例如 `Adam001`。用作族譜節點識別碼、DOM ID、連結目標，以及其他資料列 `ParentID` 的參照。不可留白或重複。 |
| `Spouse` | 配偶姓名，顯示在族譜人物卡片上。 |
| `verse_ref` | 與人物相關的經文參照。連結聖經文字中找到的人名時，用來選擇最合適的人物。 |
| `first_appearance_ref` | 雙擊族譜節點時要開啟的首次出現經文，格式為完整中文書名加章節和節數，例如 `創世記5:18`。若人物名稱與其他 `PersonID` 重複，必須填寫此欄，避免跳到同名人物的經文；唯一名稱仍可自動搜尋。 |
| `Birth_Year` | 出生年份資料，現有資料中的負數代表公元前。族譜卡片顯示的年期文字由 `Desc` 提供；目前快照中的 `Desc` 已包含有填寫年份人物的格式化出生年份。渲染程式不會直接讀取此欄。 |
| `Death_Year` | 死亡年份資料，現有資料中的負數代表公元前。族譜卡片顯示的年期文字由 `Desc` 提供；目前快照中的 `Desc` 已包含有填寫年份人物的格式化死亡年份。渲染程式不會直接讀取此欄。 |
| `locName` | 與人物相關的地點名稱。部分人物的 `Desc` 文字也提及此地點；節點直接顯示的是 `Desc`，不會另外讀取 `locName` 欄輸出。 |
| `JourneyID` | 對應 Journey CSV `names` 欄位的旅程識別碼。有值時會顯示按鈕，可開啟此人物的旅程。 |
| `Desc` | 人物描述，顯示於族譜人物姓名下方。 |

族譜建構程式會先保留原始欄位，再加入 `name`、`personID`、`parentID`、`desc`、`isMain`、`motherName`、`journeyID` 等正規化屬性。族譜卡片顯示 `Desc` 文字；目前快照中的描述已包含格式化年份，部分也提及 `locName`。渲染程式直接使用 `Desc`，不會另外讀取 `Birth_Year`、`Death_Year` 或 `locName`。雙擊人物節點時會優先開啟 `first_appearance_ref`；若未填且名稱沒有重複，則依 CUV 經文順序搜尋首次出現的位置，單一漢字名稱還需通過 KJV 英文名稱交叉確認。若名稱重複但未提供此欄，程式會停止搜尋並提示補上人物專屬參照。聖經比對會使用 `Name`、`en`、`Name_also`、`verse_ref` 和 `OT_NT`；`exclusions` 不再使用。

## 編輯建議

- `PersonID` 必須唯一且穩定。每個非空白的 `ParentID` 都必須與某個 `PersonID` 完全相同。
- 主線人物使用 `Y`；不要依賴其他任意的非空值。
- `JourneyID` 必須與 Journey CSV 的 `names` 識別碼同步。
- 統一使用 `OT`／`NT`。`verse_ref` 的經文格式應與聖經資料一致，才能進行正確比對。
- 若不同 `PersonID` 共用姓名或別名，請在 Family 工作表加入 `first_appearance_ref` 欄，並為每人填寫有效的完整中文書名與 `chapter:verse`；否則雙擊時程式會避免猜測。
- 女性人物的 `Gender` 填 `F`，節點會顯示淡紅色背景；男性或空白值維持原本配色。
- 族譜卡片從 `Desc` 顯示年份及描述，部分內容也提及 `locName`；要更新卡片文字時，請確認 `Desc` 一併更新。
- 保持標頭拼法及大小寫一致。現行解析器及使用程式會區分大小寫。

---

# Family CSV field reference

## Source and runtime

- Master workbook: [Bible Map Apps — Family tab](https://docs.google.com/spreadsheets/d/1XyB4R7emKGLbF3Bu6Jp8gBNsn9fA7Lco12cG01RP98w/edit?gid=1671657344#gid=1671657344).
- Local snapshot: [`public/data/family.csv`](../public/data/family.csv).
- Feed and minimum required headers: [`public/reference-data-config.js`](../public/reference-data-config.js).
- Tree construction and rendering: [`buildFamilyDataMap`](../src/family.js#L19).
- Bible name/reference matching over family-tree nodes: [`flattenTree`](../src/bible.js#L1090) and [`buildBibleLinkSearchIndex`](../src/bible.js#L1110).

The configured sync check requires `Name` and `PersonID`. The active tree builder also requires usable `PersonID` values and uses `Main`, `ParentID`, and `Generation` to arrange the tree. Other columns are retained on each person object and some are used by Bible-text highlighting.

## Columns

| CSV column | Meaning and current use |
| --- | --- |
| `Generation` | Numeric generation number. Used to order main-line people and to calculate/display generation levels. |
| `Main` | Main-line marker. A value of `Y` (case-insensitive) selects the person as a main-line tree node. Other values do not select a main-line root; such a person may still appear as a branch or sibling when connected to the main line. |
| `OT_NT` | Testament label, normally `OT` or `NT`. Used by Bible-text matching as a fallback to choose the appropriate person when names overlap and a verse reference does not decide the match. |
| `ParentID` | `PersonID` of the person's parent. Builds the parent/child and sibling relationships. Leave blank for a root person. |
| `MotherName` | Mother's name. Copied to the tree node and displayed as a mother label when present. It does not determine the tree relationship; `ParentID` does. |
| `Gender` | Person gender metadata. A value of `F` (case-insensitive) gives the family-tree node a pale red background; other values keep the existing background. |
| `Name` | Chinese/display name. Used as the person's displayed name and as a Bible-text matching name. |
| `Name_also` | Alternate names/aliases. Used by Bible-text matching in addition to `Name` and `en`. |
| `exclusions` | Deprecated and ignored by the runtime. One-character Han person names are instead corroborated by the person's English name in the corresponding CUV/KJV verse. They are not highlighted if the anchor translation cannot load or the chapter verse counts differ. This column can be removed from the master workbook. |
| `en` | English name. Used as a fallback display name if `Name` is empty and as a Bible-text matching name. |
| `PersonID` | Stable person identifier, such as `Adam001`. Used as the tree node key, DOM identifier, link target, and reference for other rows' `ParentID`. Must be non-empty and unique. |
| `Spouse` | Spouse name displayed with the person in the family tree. |
| `verse_ref` | Scripture references associated with the person. Used to select the best matching person when linking names found in Bible text. |
| `first_appearance_ref` | Reference opened when double-clicking the family node, formatted with the full Chinese book name, chapter, and verse (for example, `創世記5:18`). Required when a person's name is shared by multiple `PersonID` values; unique names can still be searched automatically. |
| `Birth_Year` | Birth year metadata; negative values represent BCE. The family card gets its displayed date text from `Desc`, and the current snapshot's `Desc` contains formatted birth years for people with this field populated. The renderer does not read this column directly. |
| `Death_Year` | Death year metadata; negative values represent BCE. The family card gets its displayed date text from `Desc`, and the current snapshot's `Desc` contains formatted death years for people with this field populated. The renderer does not read this column directly. |
| `locName` | Location associated with the person. Some `Desc` text also mentions this location; the node displays `Desc` and does not separately render this column. |
| `JourneyID` | Journey key matching the Journey CSV's `names` column. A non-empty value adds a button that opens that person's journey. |
| `Desc` | Descriptive text shown under the person's name. |

The family builder preserves original columns on each node before adding normalized properties such as `name`, `personID`, `parentID`, `desc`, `isMain`, `motherName`, and `journeyID`. Family cards display `Desc`; in the current snapshot, it includes formatted year ranges and sometimes mentions `locName`. The renderer reads `Desc` rather than reading `Birth_Year`, `Death_Year`, or `locName` directly. Double-clicking a person node opens `first_appearance_ref` when supplied. Otherwise it searches CUV Bible order for the first matching verse; one-character Han names must be corroborated by the English name in the corresponding KJV verse. If the person's name is shared by multiple `PersonID` values and no explicit reference is provided, the app stops and requests one rather than opening a potentially incorrect person. The Bible matcher uses `Name`, `en`, `Name_also`, `verse_ref`, and `OT_NT`; `exclusions` is no longer used.

## Editing guidance

- Keep `PersonID` values unique and stable. Every non-empty `ParentID` should exactly match a `PersonID`.
- Use `Y` for main-line people; do not rely on arbitrary truthy values.
- Keep `JourneyID` synchronized with the Journey CSV's `names` key.
- Use `OT`/`NT` consistently. References in `verse_ref` should use the same reference spelling as the Bible data so matching can resolve them.
- Add the optional `first_appearance_ref` header to the master Family tab and fill a valid full Chinese book name and `chapter:verse` for each person whose name or alias is shared by multiple `PersonID` values. Without it, the app refuses to guess.
- Set `Gender` to `F` for female people to show the pale red node background; male or blank values keep the existing colors.
- The displayed date and location wording comes from `Desc` in the current runtime. The snapshot's `Desc` values contain year ranges and sometimes repeat `locName`; update the description text when those details should change.
- Preserve exact header spelling and capitalization. The current parser and consumers are case-sensitive.
