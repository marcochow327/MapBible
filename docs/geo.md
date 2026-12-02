# 地理時間軸資料（繁體中文）

Geo 模式的繪圖程式位於 [`src/Geo.js`](../src/Geo.js)。邊界幾何及來源資料記錄在 [`public/data/geo-timeline.geojson`](../public/data/geo-timeline.geojson)；[Bible Map Apps 主試算表](https://docs.google.com/spreadsheets/d/1XyB4R7emKGLbF3Bu6Jp8gBNsn9fA7Lco12cG01RP98w/edit?gid=1958212770#gid=1958212770) 的 `Geo` 工作表則控制時間軸標籤、年份、勢力名稱及 `israel`／`enemy` 顏色分類。

## Google Sheets `Geo` 工作表

網站會讀取已發布的 `Geo` CSV 資料來源，離線時使用隨附的快照。每個顯示的邊界使用一列；同一時期有多個勢力時，重複使用該時期的 `id`。目前工作表有 18 個時期、46 筆邊界資料。若未來資料來源沒有可用的邊界中繼資料，程式會發出警告，並改用 GeoJSON 中的標籤及時期資料。

| 欄位 | 意義 |
| --- | --- |
| `id` | 正整數時期識別碼；同一時期的每個勢力都使用相同值，並用來決定時間軸順序。 |
| `StartYear`、`EndYear` | 民用年份；公元前使用負數、公元後使用正數，不使用公元零。同一時期的所有資料列必須一致。 |
| `Name` | 時期顯示名稱；同一時期的所有資料列必須一致。 |
| `nation` | 地圖上顯示的勢力名稱，例如 `以色列` 或 `猶大`。 |
| `type` | `israel` 或 `enemy`，用來決定勢力顏色。 |
| `featureId`（G 欄） | 對應 GeoJSON Feature `id` 的識別碼，用來取得邊界幾何及其來源資料；每列必須唯一。 |

線上使用時，Google Sheets `Geo` 工作表的已發布 CSV 是資料編輯來源；[`public/data/geo.csv`](../public/data/geo.csv) 只作為離線快照。請在工作表更新標籤、日期、勢力及 `featureId`。新增邊界時，先將有來源依據的幾何加入 GeoJSON，再新增相符的工作表資料列。`featureId` 之後的其他欄位目前保留不用。

### 透過 Apps Script 更新主試算表

請依照 [`family.md`](family.md#透過-apps-script-更新主試算表) 所記載的安全更新流程，並使用 `sheetName = 'Geo'`。目前工作表範圍為一列標頭及 46 列邊界資料（`A1:G47`）；更新後須確認 Apps Script 回傳 `ok`，並檢查已發布的 CSV。部署網址及 token 只可放在本機環境變數。核准工作表更新後，執行 `npm run sync:data` 更新本機快照，並檢查變更。

## GeoJSON 屬性

每個 Feature 代表某時期的一個勢力邊界：

| 屬性 | 意義 |
| --- | --- |
| `periodId` | 同一時期所有勢力共用的穩定識別碼。 |
| `periodOrder` | 時間軸播放順序，從零開始；每個時期必須唯一。 |
| `period` | 時期顯示名稱。 |
| `startYear`、`endYear` | 民用年份；公元前使用負數、公元後使用正數，不使用公元零。 |
| `name`、`type` | 勢力名稱，以及 `src/Geo.js` 使用的樣式類別。 |
| `source` | 邊界的資料集、出版品或有紀錄的編輯性來源。 |
| `sourceUrl`、`license` | 匯入資料的直接來源網址及再利用條款。 |
| `sourceReferences` | 與資料集或來源 Feature 相關的書目參考。 |
| `sourceCommit`、`sourceVersion`、`sourceTimestamp` | 可選的不可變資料集修訂版本或來源 Feature 版本資訊。 |
| `crossCheck` | 可選的候選來源比較說明，包含比較限制。 |
| `confidence` | 歷史邊界精確度的說明。 |
| `dateBasis` | 說明日期是由來源提供，還是編輯者選定的代表性快照日期。 |
| `replacementStatus` | 舊手繪邊界使用 `phase-out`，表示等待有來源依據的替代圖層；替代完成前仍會顯示。 |

使用 UTF-8 GeoJSON，幾何類型可為 `Polygon`、`MultiPolygon`、`LineString` 或 `MultiLineString`。座標順序必須是 `[經度, 緯度]`，多邊形環必須閉合。同一時期所有 Feature 的時期中繼資料必須一致。繁體中文應保留為 Unicode 文字，不可替換成 ASCII 問號；資料測試會檢查匯入標籤。古代邊界皆為近似值，不應呈現為毫無爭議的精確疆界。

## 有來源依據的時期及交叉核對

### AWMC

時間軸使用固定版本的 [AWMC 政治疆界資料集](https://github.com/AWMC/geodata/tree/7ecf8bccea2efe1e1e9df2daf6001942de73fb87/Cultural-Data/political_shading)，包含波斯帝國、亞歷山大帝國、哈斯蒙尼王國及希律王國、約公元前 60 年的羅馬共和國、公元 117 及 200 年的羅馬帝國，以及約公元 200 年的羅馬行省邊界。AWMC 幾何以 *Barrington Atlas of the Greek and Roman World* 為基礎並經 AWMC 修改；其儲存庫採 ODbL 1.0 授權。附於這些 Feature 的地圖集書目為：Talbert, Richard J. A., ed. 2000. *Barrington Atlas of the Greek and Roman World*. Princeton University Press.

公元 200 年的地圖同時使用 AWMC 帝國範圍多邊形及行省界線資料。這能呈現帝國範圍和內部分界，但兩層都來自同一 AWMC 資料集，並非相互獨立的驗證。匯入資料以 `MultiPolygon` 保留多個幾何片段，以 `MultiLineString` 保留行省界線；每個 AWMC Feature 都記錄固定來源網址、commit、授權、信心等級及日期依據。

### OpenHistoricalMap

OHM 提供有日期及來源的腓尼基（公元前 1055–865 年）、新亞述（公元前 858–744 及 743–739 年）、阿爾扎瓦（公元前 1699–1349 年），以及敘利亞和埃及羅馬行省幾何。附於 OHM Feature 的書目資料如下：

- 腓尼基，[relation 2854667](https://www.openhistoricalmap.org/relation/2854667)：Woolmer, M. and G. E. Markoe. 2017. *A Short History of the Phoenicians*. I. B. Tauris, p. xix.
- 新亞述，[relation 2854737](https://www.openhistoricalmap.org/relation/2854737) 及 [relation 2854811](https://www.openhistoricalmap.org/relation/2854811)：Marc van de Mieroop, *A History of the Ancient Near East* (2005), pp. 226, 296。Relation 2854811 亦引用 Karen Radner, “[Tiglath-pileser III, king of Assyria (744–727 BC)](https://www.ucl.ac.uk/sargon/essentials/kings/tiglatpileseriii/),” *Assyrian empire builders*, UCL (2012)。
- 阿爾扎瓦，[relation 2852968](https://www.openhistoricalmap.org/relation/2852968)：Marc van de Mieroop, *A History of the Ancient Near East* (2004)。

OHM 的[著作權政策](https://www.openhistoricalmap.org/copyright)指出，除非個別元素有 `license=*` 標籤，否則資料預設為 CC0。匯入 Feature 的版本、時間戳記、日期、引用及授權檢查均有記錄。OHM 為社群繪製資料，這些形狀只是近似值，尚未逐段與獨立來源核對。敘利亞及埃及行省關係（[2849556](https://www.openhistoricalmap.org/relation/2849556)、[2849193](https://www.openhistoricalmap.org/relation/2849193)）沒有關係層級的歷史引用，因此明確標示為較低信心。

另有一些具引用的 OHM 候選資料曾被檢視，但沒有作為邊界匯入：巴比倫，[relation 2854905](https://www.openhistoricalmap.org/relation/2854905)，引用 Trevor Bryce (2018) 及 Marc van de Mieroop (2007)；米坦尼，[relation 2851223](https://www.openhistoricalmap.org/relation/2851223)，引用 van de Mieroop (2005)。它們的關係幾何遠比目前選用的圖層粗略，且巴比倫標記日期橫跨兩個現有時間軸階段，因此不以詳細邊界呈現。

### 未來地圖工作的來源檢視紀錄

檢視日期：2026-12-02。重複搜尋來源前先查看此表；表中記錄已使用、已拒絕的資料及其原因。

| 資源 | 檢視結果 | 只有在以下情況才重新檢視 |
| --- | --- | --- |
| 固定 commit `7ecf8bc` 的 [AWMC 政治疆界儲存庫](https://github.com/AWMC/geodata/tree/7ecf8bccea2efe1e1e9df2daf6001942de73fb87/Cultural-Data/political_shading) | 用於波斯、亞歷山大、哈斯蒙尼、希律、公元前 60 年羅馬共和國、公元 117 年羅馬帝國及公元 200 年羅馬帝國範圍／行省圖層。採 ODbL 1.0；以 *Barrington Atlas* 為基礎並經 AWMC 修改。 | 新版 commit 加入相關時期／政體，或找到更合適的來源。 |
| [OpenHistoricalMap](https://www.openhistoricalmap.org/) 及其[著作權政策](https://www.openhistoricalmap.org/copyright) | 已使用的關係：腓尼基 `2854667`；新亞述 `2854737`、`2854811`；阿爾扎瓦 `2852968`；敘利亞行省 `2849556`；埃及行省 `2849193`。除非元素有 `license=*`，否則預設 CC0；GeoJSON 中記錄個別 Feature 的版本、日期、來源標籤及授權檢查。 | 發現具有可用引用及不低於現有匯入細節的新相關關係，或已匯入關係的版本／授權有變更。 |
| OHM 候選關係：[巴比倫 `2854905`](https://www.openhistoricalmap.org/relation/2854905) 及[米坦尼 `2851223`](https://www.openhistoricalmap.org/relation/2851223) | 已檢視但未匯入：巴比倫日期為公元前 1879–1761 年，引用 Bryce (2018) 及 van de Mieroop (2007)；米坦尼日期為公元前 1499–1349 年，引用 van de Mieroop (2005)。來源關係分別只有約 340 及 336 個座標位置，且巴比倫日期橫跨兩個現有階段。 | 有更高細節的幾何資料，或時間軸刻意分割為相符日期範圍。 |
| OHM [古希泰王國 `2851224`](https://www.openhistoricalmap.org/relation/2851224) | 未匯入：公元前 1649–1499 年，約 104 個座標位置，檢視時未發現關係層級的歷史引用。 | 找到有引用且更詳細的邊界。 |
| OHM 第一中間期埃及關係 `2852440` 及 `2852441` | 未匯入：檢視時來源標籤指向 Wikipedia，因此不視為足以支持高細節歷史邊界的來源。 | 找到更可靠的學術來源及可用幾何。 |
| [Pleiades 下載資料](https://pleiades.stoa.org/downloads) | 採 CC BY 3.0 的古代地名錄，提供 JSON／CSV／KML／RDF；適合地點位置及背景，不是政治疆界多邊形資料集。 | 找到特定的 Pleiades 連結邊界資料集；不要只為尋找政體多邊形而重查。 |
| [Natural Earth](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-0-countries/) | 僅提供現代實際控制國界，不是歷史邊界來源。 | 只有地圖需要現代地理背景時。 |
| [DARMC](https://darmc.harvard.edu/) 及 [Digital Atlas of the Roman Empire 入口網站](https://dh.gu.se/dare/) | 曾作為研究／目錄資源檢視，但本次匯入未確認到其他可下載的古代邊界幾何。這不代表此類資料絕對不存在。 | 找到特定、可存取的資料集、圖層或下載。 |
| [Cliopatria v0.2.2 固定版本資料](https://raw.githubusercontent.com/Seshat-Global-History-Databank/cliopatria/04b4e06bb4cce4f4834a057efbd23d4453619256/cliopatria.geojson.zip) 及 [方法論論文](https://doi.org/10.1038/s41597-025-04516-9) | 已下載並檢視原始 GeoJSON。涵蓋埃及、赫人、非利士、以色列／猶大、亞述、巴比倫、托勒密／塞琉古、猶太地、拿巴泰及羅馬等資料；例如以色列／猶大各有 29／21 個座標位置，公元 68–77 年羅馬帝國有 1,478 個。資料由世界地圖重新繪製並平滑至 0.07°（約 8 公里）；列級歷史來源不足以支持地方疆界，日期包含年份端點且公元零的慣例仍需釐清。採 CC BY 4.0。未作高解析替代；僅可在明確標為粗略背景並另行核准後作比較。 | 有明確到 Feature 的歷史來源、適合中東區域尺度的原始幾何，以及無年份零疑義的日期慣例。 |
| 固定 commit 的 [Historical Basemaps](https://github.com/aourednik/historical-basemaps/tree/2bc211ee968eef5706857a171e68c199ae47c80f) | 已檢視世界尺度 GeoJSON；公元前 2000 年的迦南／埃及／赫人多邊形分別只有 29／36／48 個位置。資料集明言邊界可能偏移 20 公里；公元前 1500 年「大衛與所羅門王國」幾何亦出現在公元前 1000 及 700 年快照，顯示日期有問題。GPL-3.0。未作替代。 | 有具地方細節及可靠日期／Feature 來源的資料，並完成 GPL-3.0 再散布審查。 |
| 固定 commit 的 [Histmersion Iron Age II GeoJSON](https://raw.githubusercontent.com/histmersion/histmersion/2eccf47c3fdbdcca815ce621f5da3ce93c1affa0/db/places/polities/ia2.geojson) | 已檢視；以色列、猶大、亞蘭大馬士革各約 11 個位置，Neo-Hittite 約 15 個。來源明言這些是 AI agent 粗略繪製、並非依地圖描繪；雖宣告 CC0，仍不作替代。 | 有人工核對、依據可引用歷史地圖／GIS 資料的幾何。 |
| [AtlasPI 以色列](https://atlaspi.it/v1/entities/270)、[赫人](https://atlaspi.it/v1/entities/172) API 紀錄及[方法論](https://github.com/Soil911/AtlasPI/blob/main/docs/METHODOLOGY.md) | 已檢視；以色列邊界是撒馬利亞周圍的近似圓形，不是歷史疆界；赫人幾何源自上述 Historical Basemaps。AtlasPI 的上游授權說明與 Historical Basemaps 的 GPL-3.0 檔案互相矛盾。未作替代。 | 有可核實的來源鏈及授權，且取得非圓形、有史料依據的疆界。 |

### 交叉核對範圍及仍待解決的缺口

公元前 60 年的 OHM 羅馬共和國 relation 2849543（公元前 64–58 年）與 AWMC 邊界範圍大致重疊。但這只比較了範圍框，不代表實際邊界一致，因此仍選用 AWMC 多邊形；不宣稱多來源投票或共識。

[Pleiades](https://pleiades.stoa.org/downloads) 是古代地名錄，不是政治疆界多邊形來源。[Natural Earth](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-0-countries/) 提供現代實際控制國界，不是古代疆界。DARMC 與 Digital Atlas of the Roman Empire 可作為研究／目錄資源，但本次匯入尚未確認到其他可下載的邊界幾何。塞琉古、早期迦南／埃及、猶大省、以色列／猶大，以及猶太地／加利利／低加波利等輪廓，在沒有合適且有日期依據的多邊形時仍屬示意；不可把其座標視為有來源支持的確切國界。

2026-12-02 另檢視了 Cliopatria、Historical Basemaps、Histmersion 及 AtlasPI（詳見來源紀錄）。雖然它們提供可下載的幾何或多邊形，但沒有任何候選資料同時符合中東區域尺度的高細節、清楚的逐 Feature 歷史來源及可靠日期，因此本次沒有匯入新的邊界。

AWMC 的波斯、亞歷山大、哈斯蒙尼及希律資料檔沒有編碼年份；其代表年份是編輯者選定，並在 `dateBasis` 說明。羅馬資料集名稱則提供日期。所有歷史輪廓皆為近似值；政體有書目引用，不代表其疆界走向已獲證實。

## 覆蓋缺口及替換計畫

檢視日期：2026-12-02；根據目前 46 個 GeoJSON Feature 及 18 個時間軸時期整理。時間軸是約公元前 2091 年至公元 200 年的選定快照，不是連續的中東歷史。當中 32 個 Feature 的來源標記為 `Existing hand-drawn MapBible outline; original source not documented`，另有 8 個 AWMC Feature 及 6 個 OHM Feature。這 32 個舊輪廓全是 `Polygon`，每個只有 7–32 個座標位置，沒有原始來源引用。有來源不等於精確：OHM 敘利亞／埃及行省圖層沒有關係層級引用，AWMC 幾何也沒有獨立的多邊形級確認。

### 逐步淘汰清單：舊手繪邊界

下列 Feature ID 的 GeoJSON 屬性均已標記 `replacementStatus: "phase-out"`，表示**逐步淘汰 — 等待替代資料**。在審核完成替代圖層前，舊輪廓可暫時保留顯示，但不得複製到新時期，也不可描述為已獲歷史驗證。同一時期、同一勢力的替代圖層應保留原有 `featureId`，避免中斷 `Geo` 工作表的對應。如果找不到有根據的疆界幾何，應改用清楚標示為示意的戰役路線或聚落標記，不要自行畫出貌似精確的疆界。

| 現有時期 | 逐步淘汰的 Feature ID | 替代目標 |
| --- | --- | --- |
| 先祖／亞伯拉罕進入迦南 | `period-01-faction-01` 至 `period-01-faction-03` | 替換迦南／埃及為有來源依據的時期範圍；亞伯拉罕家應以遷徙路線或地點表示，不應畫成主權領土。 |
| 以色列人在歌珊 | `period-02-faction-01` 至 `period-02-faction-02` | 查找該時期埃及及以色列人定居情況的來源；明確保留出埃及年代的不確定性。 |
| 約書亞征服迦南 | `period-03-faction-01` 至 `period-03-faction-02` | 以謹慎、有來源的戰役區域取代泛稱的以色列／迦南形狀；不可暗示所有城邑在同一日期被征服。 |
| 聯合王國 | `period-04-faction-01` | 尋找有學術依據、明確指定快照日期的以色列／猶大範圍，並交叉核對鄰國。 |
| 亞述擴張前的分裂王國 | `period-05-faction-01` 至 `period-05-faction-04` | 替換以色列、猶大、亞蘭及非利士為有日期及來源的圖層。 |
| 新亞述快照：公元前 858–744 年 | `period-05-assyrian-858-744-faction-01` 至 `period-05-assyrian-858-744-faction-04` | 替換以色列／猶大／亞蘭／非利士的地方輪廓；另行保留有來源的新亞述 Feature，等待進一步核對。 |
| 新亞述快照：公元前 743–739 年 | `period-05-assyrian-743-739-faction-01` 至 `period-05-assyrian-743-739-faction-04` | 同樣替換地方政體輪廓；不可從帝國多邊形推斷地方疆界。 |
| 撒馬利亞陷落前：公元前 738–722 年 | `period-05-late-faction-01` 至 `period-05-late-faction-04` | 加入有日期的亞述壓力／戰役背景及有來源的地方政體輪廓。 |
| 亞述與巴比倫：公元前 722–538 年 | `period-06-faction-01` 至 `period-06-faction-03` | 將長時期分割為有日期的亞述、巴比倫及猶大／被擄快照。 |
| 波斯時期猶大省 | `period-07-faction-01` | 以有來源的省份範圍替換猶大省示意圖，並與波斯帝國範圍區分。 |
| 塞琉古時期 | `period-08-faction-02` | 以指定日期、有來源的希臘化時期控制範圍，替換示意塞琉古多邊形。 |
| 羅馬統治：公元 6–70 年 | `period-09-faction-01` 至 `period-09-faction-03` | 以有日期的行政區或附庸王國疆界，替換猶太地／加利利、羅馬及低加波利形狀。 |

### 歷史及戰爭覆蓋缺口

以下是候選覆蓋缺口，不表示這些時期一定能還原精確疆界。以經文參照確認時期的重要性；以歷史來源決定政體及日期，並記錄不確定性，不要強行把有爭議的聖經年代轉成精確年份。

| 現有時間軸時期 | 缺少或代表不足的聖經相關地理 | 建議繪圖工作 |
| --- | --- | --- |
| 創世記／先祖時代，目前為公元前 2091–1805 年 | 創世記 14 章提及示拿、以拉撒、以攔及戈印的聯軍，但地圖沒有相應政體或戰役背景。埃及及迦南目前只有舊手繪輪廓。地名身分、年代及疆界都有爭議。 | 研究相關地名及候選政體；若證據不足以支持主權多邊形，改畫戰役路線或事件地點。 |
| 出埃及、曠野及定居，目前只以歌珊及公元前 1406–1375 年征服快照代表 | 沒有獨立的出埃及／曠野時期；目前時間軸從公元前 1446 年跳至 1406 年。米甸、亞瑪力、以東、摩押、亞捫及迦南城邦聯盟缺失或被合併為泛稱形狀（出埃及記 17 章；民數記 20–25、31 章；約書亞記 10–11 章）。出埃及日期有爭議。 | 為出埃及／曠野及征服傳統增加以事件為中心的快照；必要時標註不同年代方案，並區分戰役路線與疆界。 |
| 士師及掃羅時代，位於征服快照與大衛／所羅門之間（約公元前 1375–1010 年） | 這是敘事最大的空缺：沒有士師時期，也沒有掃羅時期。缺少摩押（士師記 3 章）、迦南／夏瑣（士師記 4–5 章）、米甸及亞瑪力（士師記 6–8 章）、亞捫（士師記 10–11 章）及非利士（士師記 13–16 章；撒母耳記上 4–7、13–31 章）等衝突。 | 替換舊征服圖層後的最高優先新時期。採用事件日期或明確的寬範圍；不要為整段士師時期畫一條疆界。 |
| 聯合及分裂王國，目前從公元前 1010 年的大衛／所羅門開始 | 掃羅的衝突被省略。摩押、亞捫、以東、瑣巴／大馬士革亞蘭、非利士及埃及，未能與以色列／猶大充分並列（撒母耳記下 8–12 章；列王紀上 11、14–20 章）。目前的亞述 Feature 是帝國快照，不是針對以色列和猶大的戰役；公元前 738–722 年的地方政體時期也沒有亞述圖層。 | 為主要鄰國及亞述戰役增加有日期的衝突快照；優先繪製以色列／猶大、非利士、亞蘭及外約旦諸國。 |
| 亞述及巴比倫時期：公元前 722–538 年 | 目前將不同帝國和事件合併成一個時期。缺少撒馬利亞陷落、辛那基立戰役、公元前 605 年迦基米施戰役、巴比倫遷徙及耶路撒冷圍城的有日期圖層（列王紀下 17–25 章；歷代志下 35 章；耶利米書 46 章）。 | 分割為有歷史意義的快照；將戰役／路線與變化中的帝國範圍及地方疆界分開繪製。 |
| 波斯回歸及被擄後時期，目前以公元前 500 年波斯快照代表 | 猶大省、撒馬利亞、以土買／以東、亞捫及附近行政區未能充分區分。以斯拉記、尼希米記及以斯帖記時期缺少相應的區域變化序列。 | 研究有日期的波斯行省及行政區；只有在引用來源能支持其尺度及疆界時才加入多邊形。 |
| 希臘化／兩約之間時期，目前以亞歷山大、寬泛的塞琉古時期、約公元前 100 年哈斯蒙尼及公元前 60 年羅馬快照代表 | 缺少托勒密控制及托勒密／塞琉古交替；馬加比起義及哈斯蒙尼領土變化只以少數快照代表（但以理書 8、11 章；馬加比一書、二書，視教會正典而定）。但以理書的政體辨認及年代應標示為詮釋，不是已定論的疆界證據。 | 先釐清日期及來源，再加入托勒密／塞琉古交替與哈斯蒙尼快照；相關內容應明確標示次經背景。 |
| 新約／早期羅馬時期：公元 6–70 年 | 目前寬泛圖層沒有區分猶太地、撒馬利亞、加利利、比利亞、以土利亞、低加波利、拿巴泰及希律附庸領地，也未呈現羅馬行省行政變化。OHM 敘利亞／埃及行省缺少關係層級引用，附近猶太地／低加波利多邊形則是示意圖（福音書；使徒行傳 9–28 章）。 | 優先替換地方多邊形；只有在歷史來源支持時才加入有日期的附庸王國／行省及旅程或軍事路線。 |
| 公元 200 年以後 | 目前沒有更晚的中東時間軸。公元 117／200 年的羅馬圖層是歷史背景，不是聖經敘事的延續。 | 除非另行核准教會史範圍，否則羅馬晚期、拜占庭、薩珊、早期伊斯蘭及十字軍時期不納入此聖經時間軸。 |

以上各時期中，赫人／盧維人政體、米甸、亞瑪力、以東、摩押、亞捫及亞蘭皆缺失，或只以沒有來源的泛稱形狀表示；非利士尚無有來源且有日期的序列。先前檢視的 OHM 古希泰王國 relation `2851224` 因幾何粗略且沒有關係層級歷史引用而遭拒。只有在幾何及來源品質改善後才重新檢視。應按上下文理解「赫人」等名稱，不要假定每次聖經提及都指同一個持續存在的國家或疆界。

### 實作順序及接受標準

目前已在 32 個舊手繪 Feature 加上 `replacementStatus: "phase-out"`。截至 2026-12-02 的來源審查尚未找到符合高解析及來源要求的替代多邊形，因此沒有用較粗略或 AI 生成的幾何取代它們，也沒有新增無來源的疆界。其餘替換及補期工作須等待可驗證資料，或取得明確授權以描繪指定學術地圖。

1. **替換核心舊圖層：** 優先處理士師／非利士、君主時期以色列／猶大及鄰國、亞述／巴比倫衝突，以及新約行政區。替代圖層通過審查前，不移除待淘汰 Feature。
2. **補上主要時間軸空缺：** 將出埃及／曠野、士師、掃羅、分裂王國戰役、被擄／回歸及希臘化交替分成獨立時期或有日期的事件快照。公元前年份用負數、不使用公元零，並記錄日期依據。
3. **先研究幾何來源再繪圖：** 重複搜尋前先看上方來源檢視紀錄。只有在 AWMC 有相關新資料集／修訂時才重新檢查；OHM 元素必須具備足夠幾何細節、可用引用及已核實授權才考慮使用。資料未改善前，維持拒絕粗略或無引用的候選圖層。Pleiades 是地名錄，不是邊界來源；Natural Earth 只提供現代背景。
4. **替代圖層的接受條件：** 記錄歷史來源、直接資料網址、版本／日期、授權、信心及日期依據；幾何有效，並在應用程式顯示尺度下有足夠細節；可行時以獨立來源比較。頂點數不代表精確度，範圍框重疊也不代表疆界一致。若沒有可信多邊形，應記錄缺口並使用事件路線／地點，不要自行畫線。
5. **一致發布：** 保留或明確遷移穩定的 GeoJSON Feature ID，更新 `Geo` 工作表中相符的 `featureId`，刷新離線 CSV 快照並執行 Geo 資料測試。保留舊輪廓在逐步淘汰清單中，直到正式地圖及來源資料均完成驗證。

## 驗證及資產流程

執行 `npm test`，驗證 GeoJSON 結構、座標、Feature ID、來源標示及時期中繼資料。執行程式會以 `featureId` 將 `Geo` 工作表資料連接至 GeoJSON，再按時期快取 Leaflet 圖層。GeoJSON 會納入服務工作者的選擇性離線地圖下載；工作表 CSV 快照則納入參考資料快取。

---

# Geo timeline data (English)

The Geo mode renderer lives in [`src/Geo.js`](../src/Geo.js). Boundary geometry and its source provenance stay in [`public/data/geo-timeline.geojson`](../public/data/geo-timeline.geojson); the `Geo` tab in the [Bible Map Apps workbook](https://docs.google.com/spreadsheets/d/1XyB4R7emKGLbF3Bu6Jp8gBNsn9fA7Lco12cG01RP98w/edit?gid=1958212770#gid=1958212770) controls timeline labels, years, faction labels, and the Israel/enemy color category.

## Google Sheets `Geo` tab

The site reads the published `Geo` CSV feed and uses a bundled snapshot when offline. Use one row per displayed boundary, repeating the section ID for multiple entries in one period. The current published sheet contains 46 boundary rows across 18 periods. If a future feed has no usable boundary metadata, the runtime warns and falls back to GeoJSON labels and period data.

| Column | Meaning |
| --- | --- |
| `id` | Positive integer identifying a timeline section; repeated for each faction in that section and also determines timeline order. |
| `StartYear`, `EndYear` | Civil years, with BCE as negative and CE as positive; do not use year zero. Repeat the same values for every row in the section. |
| `Name` | Timeline section label, repeated for each row in the section. |
| `nation` | Faction label displayed on the map, such as `以色列` or `猶大`. |
| `type` | `israel` or `enemy`; controls the faction color. |
| `featureId` (column G) | Exact GeoJSON feature `id` that supplies the boundary geometry and its provenance. Must be unique per row. |

The live Google Sheets `Geo` tab is the authoring source; online, the app reads its published CSV. [`public/data/geo.csv`](../public/data/geo.csv) is only the bundled offline snapshot. Edit labels, dates, factions, and `featureId` values in the sheet. For a new boundary, first add its sourced geometry to GeoJSON, then add a matching sheet row. Additional columns after `featureId` are reserved and ignored by the current renderer.

### Updating the workbook via Apps Script

Follow the safeguarded write procedure in [`family.md`](family.md#透過-apps-script-更新主試算表), using `sheetName = 'Geo'`. The current sheet has one header row and 46 feature rows (`A1:G47`); verify the Apps Script `ok` response and the published CSV after any update. Keep the deployment URL and token in local environment variables only. Run `npm run sync:data` to refresh bundled snapshots after an approved sheet update, then review the changes.

## GeoJSON properties

Each feature represents one faction boundary during one period:

| Property | Meaning |
| --- | --- |
| `periodId` | Stable ID shared by all factions in the period. |
| `periodOrder` | Zero-based playback order; keep it unique per period. |
| `period` | Display label for the period. |
| `startYear`, `endYear` | Civil years, with BCE as negative and CE as positive; do not use year zero. |
| `name`, `type` | Faction label and style key used by `src/Geo.js`. |
| `source` | Dataset, publication, or documented editorial source for the outline. |
| `sourceUrl`, `license` | Direct source and reuse terms for imported data. |
| `sourceReferences` | Bibliographic references attached to the dataset or source feature. |
| `sourceCommit`, `sourceVersion`, `sourceTimestamp` | Optional immutable dataset revision or source-feature version metadata. |
| `crossCheck` | Optional note about a comparison with another candidate source, including its limitations. |
| `confidence` | Qualifier for how precise the historical boundary is. |
| `dateBasis` | Clarifies whether the source provides a date or the displayed snapshot date is editorial. |
| `replacementStatus` | Legacy hand-drawn boundaries use `phase-out` while awaiting sourced replacements; they remain displayed until replacement. |

Use UTF-8 GeoJSON with `Polygon`, `MultiPolygon`, `LineString`, or `MultiLineString` geometries. Coordinate pairs must be `[longitude, latitude]`; polygon rings must be closed. Keep period metadata identical across all features in the same period. Preserve Traditional Chinese as Unicode text (not ASCII `?` replacements); the data test checks imported labels. Ancient boundaries are approximate and should not be presented as certain.

## Sourced periods and cross-checks

### AWMC

The timeline uses pinned [AWMC political-shading datasets](https://github.com/AWMC/geodata/tree/7ecf8bccea2efe1e1e9df2daf6001942de73fb87/Cultural-Data/political_shading) for the Persian Empire, Alexander's Empire, the Hasmonean and Herodian kingdoms, the Roman Republic around 60 BCE, the Roman Empire in 117 and 200 CE, and Roman provincial boundaries around 200 CE. AWMC's geometry is based on the *Barrington Atlas of the Greek and Roman World* with AWMC modifications; the repository is licensed under ODbL 1.0. The atlas citation attached to these features is: Talbert, Richard J. A., ed. 2000. *Barrington Atlas of the Greek and Roman World*. Princeton University Press.

The 200 CE display now combines the AWMC empire-extent polygons with the AWMC province-line dataset. This improves the visible context and internal divisions, but both layers come from the same AWMC collection and are not independent confirmation. The imported data preserves fragments as `MultiPolygon` and province linework as `MultiLineString`; every AWMC feature records its pinned source URL, commit, license, confidence, and date basis.

### OpenHistoricalMap

OHM contributes sourced, dated geometry for Phoenicia (1055–865 BCE), Neo-Assyria (858–744 and 743–739 BCE), Arzawa (1699–1349 BCE), and the Roman provinces of Syria and Egypt. The specific bibliographic references attached to OHM features are:

- Phoenicia, [relation 2854667](https://www.openhistoricalmap.org/relation/2854667): Woolmer, M. and G. E. Markoe. 2017. *A Short History of the Phoenicians*. I. B. Tauris, p. xix.
- Neo-Assyria, [relation 2854737](https://www.openhistoricalmap.org/relation/2854737) and [relation 2854811](https://www.openhistoricalmap.org/relation/2854811): Marc van de Mieroop, *A History of the Ancient Near East* (2005), pp. 226, 296. Relation 2854811 also cites Karen Radner, “[Tiglath-pileser III, king of Assyria (744–727 BC)](https://www.ucl.ac.uk/sargon/essentials/kings/tiglatpileseriii/),” *Assyrian empire builders*, UCL (2012).
- Arzawa, [relation 2852968](https://www.openhistoricalmap.org/relation/2852968): Marc van de Mieroop, *A History of the Ancient Near East* (2004).

OHM's [copyright policy](https://www.openhistoricalmap.org/copyright) says data is CC0 unless an individual feature has a `license=*` tag. The imported relation versions, timestamps, dates, citations, and license checks are recorded per feature. OHM is community-mapped; these shapes are approximate and have not been independently boundary-by-boundary validated. The Syria and Egypt province relations ([2849556](https://www.openhistoricalmap.org/relation/2849556), [2849193](https://www.openhistoricalmap.org/relation/2849193)) have no relation-level historical citations, so they are explicitly lower-confidence.

Some sourced OHM candidates were reviewed but not used as boundaries: Babylonia, [relation 2854905](https://www.openhistoricalmap.org/relation/2854905), cites Trevor Bryce (2018) and Marc van de Mieroop (2007), while Mitanni, [relation 2851223](https://www.openhistoricalmap.org/relation/2851223), cites van de Mieroop (2005). Their relation geometries are much coarser than the layers selected for the map, and Babylonia's tagged dates also cross two existing timeline stages. They are not represented as detailed borders here.

### Source-review ledger for future map work

Reviewed 2026-12-02. Check this ledger before repeating source discovery; it records what was used, what was rejected, and why.

| Resource | Review result | Revisit only when |
| --- | --- | --- |
| [AWMC political-shading repository at pinned commit `7ecf8bc`](https://github.com/AWMC/geodata/tree/7ecf8bccea2efe1e1e9df2daf6001942de73fb87/Cultural-Data/political_shading) | Used for Persia, Alexander, Hasmonean, Herod, Roman 60 BCE, Roman 117 CE, and Roman 200 CE extent/province layers. ODbL 1.0; derived from the *Barrington Atlas* with AWMC modifications. | A newer commit adds a relevant period/polity, or a more suitable source is found. |
| [OpenHistoricalMap](https://www.openhistoricalmap.org/) and its [copyright policy](https://www.openhistoricalmap.org/copyright) | Used relations: Phoenicia `2854667`; Neo-Assyria `2854737` and `2854811`; Arzawa `2852968`; Provincia Syria `2849556`; Provincia Aegypti `2849193`. CC0 is the default unless an element has a `license=*` tag; per-feature versions, dates, source tags, and license checks are in the GeoJSON. | New relevant relations have both a usable source citation and detail comparable to the current imports, or an imported relation changes version/license. |
| OHM candidate relations [Babylonia `2854905`](https://www.openhistoricalmap.org/relation/2854905) and [Mitanni `2851223`](https://www.openhistoricalmap.org/relation/2851223) | Reviewed, not imported: Babylonia is dated 1879–1761 BCE and cites Bryce (2018) and van de Mieroop (2007); Mitanni is dated 1499–1349 BCE and cites van de Mieroop (2005). Their source relations contain only about 340 and 336 coordinate positions, respectively, and Babylonia crosses two existing period stages. | Higher-detail geometry becomes available or the timeline is deliberately split into matching date ranges. |
| OHM [Old Hittite Kingdom `2851224`](https://www.openhistoricalmap.org/relation/2851224) | Not imported: 1649–1499 BCE, about 104 source positions, and no relation-level historical citation was present in the reviewed record. | A cited, more detailed boundary is available. |
| OHM First Intermediate Period Egypt relations `2852440` and `2852441` | Not imported: the reviewed source tags point to Wikipedia, so these were not treated as sufficient provenance for a high-detail historical border. | A stronger scholarly source and usable geometry are identified. |
| [Pleiades downloads](https://pleiades.stoa.org/downloads) | CC BY 3.0 ancient-place gazetteer with JSON/CSV/KML/RDF exports; useful for place locations and context, not a political-boundary polygon dataset. | A specific Pleiades-linked boundary dataset is found; do not re-check it merely for polity polygons. |
| [Natural Earth](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-0-countries/) | Modern de-facto country context only; not a historical border source. | Only if the map needs current geographic context. |
| [DARMC](https://darmc.harvard.edu/) and the [Digital Atlas of the Roman Empire portal](https://dh.gu.se/dare/) | Reviewed as candidate research/catalog resources, but no additional downloadable ancient boundary geometry was verified for this import. This is not proof that no such data exists. | A specific accessible dataset, layer, or download is identified. |
| [Cliopatria v0.2.2 pinned data](https://raw.githubusercontent.com/Seshat-Global-History-Databank/cliopatria/04b4e06bb4cce4f4834a057efbd23d4453619256/cliopatria.geojson.zip) and its [methods paper](https://doi.org/10.1038/s41597-025-04516-9) | Downloaded and inspected the original GeoJSON. It includes Egypt, Hittites, Philistia, Israel/Judah, Assyria, Babylonia, Ptolemaic/Seleucid kingdoms, Judea, Nabataeans, and Rome; e.g. Israel/Judah have 29/21 positions and Roman Empire 68–77 CE has 1,478. Derived from redrawn world maps and smoothed to 0.07° (~8 km); feature-level historical sourcing is insufficient for local borders, and inclusive date endpoints/year-zero convention need clarification. CC BY 4.0. Not accepted as a high-resolution replacement; only consider as explicitly coarse context after approval. | Feature-specific historical sources, original geometry suitable for regional Middle East display, and an unambiguous date convention are provided. |
| Pinned [Historical Basemaps](https://github.com/aourednik/historical-basemaps/tree/2bc211ee968eef5706857a171e68c199ae47c80f) | Inspected world-scale GeoJSON; its 2000 BCE Canaan/Egypt/Hittite polygons have 29/36/48 positions. The project warns of shifts up to 20 km; the “Kingdom of David and Solomon” geometry appears in 1500, 1000, and 700 BCE snapshots, indicating date problems. GPL-3.0. Not accepted. | Locally detailed geometry with reliable dates and feature-level sources is available, and GPL-3.0 redistribution is reviewed. |
| Pinned [Histmersion Iron Age II GeoJSON](https://raw.githubusercontent.com/histmersion/histmersion/2eccf47c3fdbdcca815ce621f5da3ce93c1affa0/db/places/polities/ia2.geojson) | Inspected; Israel, Judah, and Aram-Damascus have about 11 positions each; Neo-Hittite has 15. Metadata explicitly describes rough AI-agent drawings not traced from maps. Despite the declared CC0 license, not accepted. | Human-reviewed geometry based on cited historical maps or GIS is available. |
| [AtlasPI Israel](https://atlaspi.it/v1/entities/270) and [Hittite](https://atlaspi.it/v1/entities/172) API records and its [methodology](https://github.com/Soil911/AtlasPI/blob/main/docs/METHODOLOGY.md) | Inspected; Israel is an approximate circle around Samaria, not a historical border; the Hittite polygon derives from Historical Basemaps above. AtlasPI's upstream license statement conflicts with Historical Basemaps' GPL-3.0 license file. Not accepted. | The source chain and license are reconciled and a non-circular, historically sourced boundary is available. |

### Cross-check scope and remaining gaps

For 60 BCE, OHM's Roman Republic relation 2849543 (64–58 BCE) has a broadly overlapping bounding box with the AWMC outline. This is only an extent check, not evidence that the actual boundaries agree, so AWMC remains the selected polygon. No majority-vote or multi-source consensus is claimed.

[Pleiades](https://pleiades.stoa.org/downloads) is an ancient-place gazetteer, not a political-boundary polygon source. [Natural Earth](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-0-countries/) provides modern de-facto country boundaries, not ancient borders. DARMC and the Digital Atlas of the Roman Empire are useful research/catalog resources, but no additional downloadable boundary geometry was verified for this import. The Seleucid, early Canaan/Egypt, local Yehud, Israel/Judah, and Judea/Galilee/Decapolis outlines remain illustrative where no suitable dated polygon was verified; their coordinates should not be mistaken for sourced borders.

On 2026-12-02, Cliopatria, Historical Basemaps, Histmersion, and AtlasPI were also reviewed (see the source ledger). Although they expose downloadable geometry or polygons, no candidate met all three requirements for this task: high detail at Middle East regional scale, feature-level historical provenance, and reliable dating. No new borders were imported.

AWMC's Persian, Alexander, Hasmonean, and Herodian files do not encode a year. Their representative dates are editorial and called out in `dateBasis`; Roman dataset names provide their dates. All historical outlines are approximations, and a bibliographic citation for a polity does not by itself prove a boundary's exact course.

## Coverage gaps and replacement plan

Reviewed 2026-12-02 against the current 46 GeoJSON features grouped into 18 timeline sections. The timeline is a set of selected snapshots from about 2091 BCE to 200 CE, not continuous coverage of Middle Eastern history. It currently has 32 features whose source is `Existing hand-drawn MapBible outline; original source not documented`, eight AWMC features, and six OHM features. All 32 legacy outlines are `Polygon` geometries with only 7–32 coordinate positions each and no original source citation. Sourced does not automatically mean precise: the OHM Syria/Egypt province layers lack relation-level citations, and the AWMC shapes do not have independent polygon-level confirmation.

### Phase-out register: legacy hand-drawn boundaries

Every feature ID below has GeoJSON property `replacementStatus: "phase-out"`, marking it **PHASE-OUT — replacement pending**. These outlines may remain visible until a reviewed replacement is ready, but must not be copied into new periods or described as historically verified. Keep the existing `featureId` stable when replacing the same faction in the same period; this avoids breaking the `Geo` sheet join. If no defensible border geometry can be sourced, replace the polygon with an explicitly illustrative event route or settlement markers rather than inventing a precise border.

| Current section | Phase-out feature IDs | Replacement target |
| --- | --- | --- |
| Patriarchs / Abraham in Canaan | `period-01-faction-01` through `period-01-faction-03` | Replace Canaan/Egypt with sourced period-appropriate extents; represent Abraham's household as a route or places, not a sovereign territory. |
| Israel in Goshen | `period-02-faction-01` through `period-02-faction-02` | Source Egypt's period and the Israelite settlement depiction; keep Exodus chronology uncertainty explicit. |
| Joshua's conquest | `period-03-faction-01` through `period-03-faction-02` | Replace the generic Israel/Canaan shapes with sourced, cautious campaign regions; do not imply every city was conquered at one date. |
| United monarchy | `period-04-faction-01` | Find a scholarly Israel/Judah extent for a named snapshot date and cross-check neighboring polities. |
| Divided monarchy before Assyrian expansion | `period-05-faction-01` through `period-05-faction-04` | Replace Israel, Judah, Aram, and Philistia with dated, source-backed layers. |
| Neo-Assyrian snapshot 858–744 BCE | `period-05-assyrian-858-744-faction-01` through `period-05-assyrian-858-744-faction-04` | Replace the local Israel/Judah/Aram/Philistia outlines; retain the separately sourced Assyrian feature pending further cross-check. |
| Neo-Assyrian snapshot 743–739 BCE | `period-05-assyrian-743-739-faction-01` through `period-05-assyrian-743-739-faction-04` | Same local-polity replacement; do not infer local borders from the imperial polygon. |
| Samaria's fall, 738–722 BCE | `period-05-late-faction-01` through `period-05-late-faction-04` | Add dated Assyrian pressure/campaign context and sourced local-polity outlines. |
| Assyria and Babylon, 722–538 BCE | `period-06-faction-01` through `period-06-faction-03` | Split the long stage into dated Assyrian, Babylonian, and Judah/exile snapshots. |
| Persian Yehud | `period-07-faction-01` | Replace the local Yehud outline with a sourced province depiction; distinguish it from the Persian imperial extent. |
| Seleucid period | `period-08-faction-02` | Replace the illustrative Seleucid polygon with sourced Hellenistic control at a stated date. |
| Roman rule, 6–70 CE | `period-09-faction-01` through `period-09-faction-03` | Replace the Judea/Galilee, Roman, and Decapolis shapes with dated administrative or client-kingdom boundaries. |

### Historical and warfare coverage gaps

The following are candidate coverage gaps, not claims that exact borders are recoverable. Use the scripture references to define why a period matters; date polities from historical sources and record uncertainty instead of forcing disputed biblical chronologies into exact years.

| Era in the current timeline | Missing or underrepresented Bible-related geography | Suggested map work |
| --- | --- | --- |
| Genesis / patriarchal era, currently 2091–1805 BCE | Genesis 14 names a coalition involving Shinar, Ellasar, Elam, and Goiim, but no corresponding polities or campaign context are mapped. Egypt and Canaan are only legacy outlines. The identities, chronology, and borders are debated. | Research the named places and candidate states; map a campaign route or event locations when evidence does not justify sovereign polygons. |
| Exodus, wilderness, and settlement, currently represented only by Goshen and a 1406–1375 BCE conquest snapshot | There is no separate Exodus/wilderness section, and the current timeline jumps from 1446 to 1406 BCE. Midian, Amalek, Edom, Moab, Ammon, and Canaanite city-state coalitions are absent or collapsed into generic shapes (Exodus 17; Numbers 20–25, 31; Joshua 10–11). The Exodus date itself is disputed. | Add event-centered snapshots for the Exodus/wilderness and conquest traditions, with alternative chronology notes where needed; distinguish campaign routes from borders. |
| Judges and Saul, between the conquest snapshot and David/Solomon (about 1375–1010 BCE) | This is the largest narrative gap: there is no Judges era and no Saul-era section. Missing conflicts include Moab (Judges 3), Canaan/Hazor (Judges 4–5), Midian and Amalek (Judges 6–8), Ammon (Judges 10–11), and Philistia (Judges 13–16; 1 Samuel 4–7, 13–31). | Highest-priority new timeline stages after replacing the legacy conquest layer. Use event-specific dates or explicitly broad ranges; do not draw a single border for the whole Judges period. |
| United and divided monarchies, currently starting with David/Solomon in 1010 BCE | Saul's conflicts are omitted. Moab, Ammon, Edom, Aram-Zobah/Damascus, Philistia, and Egypt are not adequately represented alongside Israel/Judah (2 Samuel 8–12; 1 Kings 11, 14–20). The current Assyrian features show imperial snapshots, not the campaigns against Israel and Judah; the 738–722 BCE local stage lacks an Assyrian layer. | Add dated conflict snapshots for the major neighbors and Assyrian campaigns; prioritize separately mapped Israel/Judah states, Philistia, Aram, and the Transjordan kingdoms. |
| Assyrian and Babylonian periods, 722–538 BCE | The current 722–538 BCE stage merges different empires and events. It lacks dated layers for Samaria's fall, Sennacherib's campaign, Carchemish (605 BCE), the Babylonian deportations, and Jerusalem's sieges (2 Kings 17–25; 2 Chronicles 35; Jeremiah 46). | Split the broad stage into historically meaningful snapshots. Map campaigns/routes separately from changing imperial extents and local borders. |
| Persian return and post-exilic period, currently represented by a 500 BCE Persian snapshot | Yehud, Samaria, Idumea/Edom, Ammon, and neighboring administrations are not sufficiently resolved. Ezra, Nehemiah, and Esther-era settings have no corresponding sequence of regional changes. | Research dated Persian-period provinces and administrative regions; only add polygons where a cited source supports their scale and boundary. |
| Hellenistic / intertestamental period, currently represented by Alexander, a broad Seleucid stage, Hasmonean c.100 BCE, and Rome c.60 BCE | Ptolemaic control and the transition between Ptolemies and Seleucids are absent; the Maccabean revolt and Hasmonean territorial changes are reduced to a few snapshots (Daniel 8, 11; 1–2 Maccabees, depending on canon). Daniel's identifications and chronology must be labeled as interpretation, not settled boundary evidence. | Add Ptolemaic/Seleucid transition and Hasmonean snapshots only after resolving dates and provenance; identify deuterocanonical context explicitly where relevant. |
| New Testament / early Roman period, 6–70 CE | The broad current layer does not distinguish Judea, Samaria, Galilee, Perea, Ituraea, Decapolis, Nabataea, Herodian client territories, or changing Roman provincial administration. The OHM Syria/Egypt provinces are uncited at relation level, while nearby Judea/Decapolis polygons are illustrative (Gospels; Acts 9–28). | Replace local polygons first; add dated client kingdoms/provinces and travel or military routes only where the historical sources support them. |
| After 200 CE | No later Middle Eastern timeline is represented. The Roman 117/200 CE layers are historical context, not a continuation of the biblical narrative. | Keep later Roman, Byzantine, Sasanian, early Islamic, or crusading periods out of this Bible-focused sequence unless a separate church-history scope is approved. |

Across these periods, Hittite/Luwian states, Midian, Amalek, Edom, Moab, Ammon, and Aram are either absent or represented only by unsourced generic shapes; Philistia is not yet a sourced, dated sequence. The previously reviewed OHM Old Hittite relation `2851224` remains rejected because it was coarse and lacked a relation-level historical citation. Revisit it only if better geometry and provenance become available. Treat names such as “Hittites” as context-specific rather than assuming every biblical reference denotes one continuous state or border.

### Implementation order and acceptance criteria

The 32 legacy hand-drawn features now have `replacementStatus: "phase-out"`. As of the 2026-12-02 source review, no replacement polygons meeting the high-resolution and provenance requirements were found. They were not replaced with coarser or AI-generated geometry, and no unsourced borders were added. Remaining replacements and timeline additions are blocked pending verifiable data or explicit permission to digitize specified scholarly maps.

1. **Replace core legacy layers:** prioritize Judges/Philistia, monarchic Israel/Judah and neighbors, the Assyrian/Babylonian conflicts, and the New Testament administrative map. Do not remove a phase-out feature until its replacement passes review.
2. **Fill major timeline gaps:** add the Exodus/wilderness, Judges, Saul, divided-monarchy campaigns, exile/return, and Hellenistic transitions as separate periods or dated event snapshots. Use BCE negative years, no year zero, and record the dating basis.
3. **Research geometry before drawing:** check the source-review ledger above before repeating searches. Revisit AWMC only for a relevant new dataset/revision; use OHM only when the element has adequate geometry, usable citations, and a verified license. Rejected coarse or uncited candidates remain rejected unless their source data improves. Pleiades remains a gazetteer, not a border source; Natural Earth is modern context only.
4. **Accept a replacement only when** its historical source, direct dataset URL, version/date, license, confidence, and date basis are recorded; geometry is valid and detailed at the app's display scale; and independent sources are compared where available. Vertex count alone is not proof of accuracy, and bounding-box overlap is not boundary agreement. If no credible polygon exists, state the gap and use event routes/places rather than inventing a line.
5. **Publish consistently:** preserve or deliberately migrate stable GeoJSON feature IDs, update the matching `featureId` rows in the `Geo` sheet, refresh the offline CSV snapshot, and run Geo data tests. Retain the old outline in the phase-out register until the live map and provenance are verified.

## Validation and asset flow

Run `npm test` to validate GeoJSON structure, coordinates, feature IDs, source attribution, and period metadata. The runtime joins `Geo` sheet rows to GeoJSON by `featureId`, then caches rendered Leaflet layers per period. The GeoJSON is included in the service worker's optional offline map download, and the sheet CSV snapshot is part of the reference-data cache.
