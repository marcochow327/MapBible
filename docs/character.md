# 聖經人物圖鑑與 3D 資產製作基準（Chibi Clay 標準）

> 更新日期：2026-12-07。本文為 MapBible 3D「磐石聖城」（[`src/zion-3d-scene.js`](../src/zion-3d-scene.js)）與聖經人物圖鑑（[`src/reading-progress.js`](../src/reading-progress.js)）的資產製作總基準，涵蓋 **1. 角色定位**、**2. 製造 2D 圖紙**、**3. 生成 3D 模型** 與網站整合 SOP，並以「**Q 版黏土風（Chibi Clay）**」亞伯拉罕作為鎖定母版風格。

---

## 一、角色定位（現有 17 位使徒與先知圖鑑基準）

目前遊戲內「閱讀進度／磐石聖城」系統已建置 **17 位核心聖經人物**，定義於 [`BIBLICAL_FIGURES`](../src/reading-progress.js#L114-L608)。每位人物皆具備專屬讀經解鎖條件、常駐聖城設施、主輔代表色、專屬道具與角色語錄：

| # | `id` | 人物／稱號 | 定位 | 常駐設施（`homeFacility`） | 代表色（主 / 輔） | 專屬道具（`prop`） | 解鎖條件 | 3D 模型狀態 |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `abraham` | 亞伯拉罕（信心之父） | 先祖 | `grove`（橄欖園） | `#d4a373` / `#f4e285` | `staff`（牧羊杖） | 創世記 5 章 | **已完成 Chibi Clay**（[`Abraham.glb`](../public/asset/zion3d/characters/Abraham.glb)） |
| 2 | `moses` | 摩西（律法領袖） | 先知 | `garden`（活水花園） | `#5c6f68` / `#e9c46a` | `staff`（手杖／法版） | 摩西五經 10 章 | 待製 Chibi Clay |
| 3 | `david` | 大衛（合神心意的王） | 君王與詩人 | `sanctuary`（聖殿山） | `#6d3b47` / `#f6bd60` | `harp`（豎琴） | 撒母耳記上下／詩篇 12 章 | 待製 Chibi Clay |
| 4 | `elijah` | 以利亞（烈火先知） | 先知 | `walls`（磐石城牆） | `#8c4a27` / `#f28482` | `flame`（火焰杖） | 列王紀上下 8 章 | 待製 Chibi Clay |
| 5 | `isaiah` | 以賽亞（彌賽亞先知） | 先知 | `treasury`（聖殿金庫） | `#3d5a80` / `#e0fbfc` | `scroll`（先知書卷） | 以賽亞／耶利米／以西結書 12 章 | 待製 Chibi Clay |
| 6 | `daniel` | 但以理（異象先知） | 先知 | `treasury`（聖殿金庫） | `#4a4e69` / `#f2cc8f` | `lamp`（金燈） | 但以理書 6 章 | 待製 Chibi Clay |
| 7 | `peter` | 彼得（磐石使徒） | 使徒 | `garden`（活水花園） | `#2a6f97` / `#a9d6e5` | `keys`（天國鑰匙） | 福音書／彼得書信 12 章 | 待製 Chibi Clay |
| 8 | `paul` | 保羅（外邦使徒） | 使徒 | `plaza`（他連得廣場） | `#7f4f24` / `#dde5b6` | `scroll`（書信卷軸） | 使徒行傳／保羅書信 12 章 | 待製 Chibi Clay |
| 9 | `john` | 約翰（愛的使徒） | 使徒 | `sanctuary`（聖殿山） | `#52796f` / `#cad2c5` | `star`（啟示星杖） | 約翰福音／書信／啟示錄 10 章 | 待製 Chibi Clay |
| 10 | `noah` | 挪亞（方舟義人） | 先祖 | `lumberyard`（香柏木坊） | `#6c584c` / `#a98467` | `staff`（木工長杖） | 創世記 9 章 | 待製 Chibi Clay |
| 11 | `joshua` | 約書亞（剛強領袖） | 領袖 | `walls`（磐石城牆） | `#7f3c2d` / `#e9c46a` | `staff`（帥杖／盾） | 約書亞記／士師記 8 章 | 待製 Chibi Clay |
| 12 | `ruth` | 路得（忠誠拾穗者） | 信心典範 | `grove`（橄欖園） | `#bc6c25` / `#fefae0` | `scroll`（麥穗／卷軸） | 路得記 4 章 | 待製 Chibi Clay |
| 13 | `solomon` | 所羅門（智慧之王） | 君王 | `treasury`（聖殿金庫） | `#5e3a6e` / `#ffd166` | `lamp`（智慧燈） | 箴言／傳道書／雅歌 10 章 | 待製 Chibi Clay |
| 14 | `esther` | 以斯帖（勇敢王后） | 王后 | `plaza`（他連得廣場） | `#9b2226` / `#ee9b00` | `star`（金杖／星飾） | 以斯帖記 5 章 | 待製 Chibi Clay |
| 15 | `nehemiah` | 尼希米（重建省長） | 領袖 | `walls`（磐石城牆） | `#3a5a40` / `#dad7cd` | `keys`（重建鑰匙） | 以斯拉記／尼希米記 8 章 | 待製 Chibi Clay |
| 16 | `jonah` | 約拿（尼尼微先知） | 先知 | `garden`（活水花園） | `#1d3557` / `#a8dadc` | `scroll`（書卷） | 小先知書 4 章 | 待製 Chibi Clay |
| 17 | `mary` | 馬利亞（順服的器皿） | 信心典範 | `sanctuary`（聖殿山） | `#457b9d` / `#f1faee` | `lamp`（油燈） | 路加福音 6 章 | 待製 Chibi Clay |

### 擴充至 100 位角色的試算表欄位規劃

配合主試算表（`Bible Map Apps (1).xlsx` / Google Sheets），建議建立獨立工作表管理後續角色生成參數：

| 試算表欄位 | 說明與範例 |
| :--- | :--- |
| `ID` | 對應程式碼 `figure.id`（全小寫英數字，如 `moses`、`david`） |
| `CHARACTER_NAME` | 角色英文名（如 `Moses`、`Queen Esther`） |
| `AGE_GENDER_EXPRESSION` | 年齡／性別／神情（如 `Elderly resolute yet gentle man`） |
| `HAIR_AND_BEARD` | 髮型／鬍鬚（如 `a long flowing sculpted silver-gray beard and shoulder-length hair`） |
| `HEADWEAR` | 頭飾／頭巾／王冠（如 `a weathered olive-beige linen headscarf with a dark woven cord`） |
| `TUNIC_COLOR_AND_STYLE` | 主長袍顏色與樣式（如 `rough off-white desert tunic`） |
| `OUTER_WRAP_OR_VEST` | 外罩披肩／背心（如 `a deep indigo-blue draped shoulder shawl tucked neatly away from the arms`） |
| `BELT_AND_DETAILS` | 腰帶與細節（如 `a wide dark leather belt`） |
| `FOOTWEAR` | 鞋履（如 `simple brown leather sandals`） |
| `PROP_DESCRIPTION` | 獨立道具描述（供 `--mode prop` 分開生成，如 `a tall gnarled wooden shepherd staff`） |

---

## 二、製造 2D 圖紙（Q 版黏土風 Chibi Clay 標準）

本專案已選用 **Q 版黏土風（Chibi Clay）** 作為全系列角色與道具的統一美術基準。

### 1. 人物標準 Prompt 模板（複製替換 `{變數}`）

```text
Full-body 3D character design of biblical figure {CHARACTER_NAME} in cute chibi claymation style, strictly matching the exact 2.5-head proportions, handmade matte polymer clay texture, soft sculpted edges, simple dark bead eyes, and lighting of the reference image. {AGE_GENDER_EXPRESSION}, with {HAIR_AND_BEARD}. Wearing {HEADWEAR}, a {TUNIC_COLOR_AND_STYLE}, {OUTER_WRAP_OR_VEST}, and {BELT_AND_DETAILS}. The tunic/dress ends at mid-calf so both legs and {FOOTWEAR} are clearly visible and separated. Standing in a clean symmetrical front-facing A-pose with both arms naturally angled down 35 degrees away from the body, empty open hands with relaxed fingers, legs straight and slightly apart. No staff, no handheld props, no stand or base. Solid plain light-gray studio background, completely flat even soft diffuse lighting, no cast shadows, centered full-body view optimized for 3D modeling.
```

#### 填寫範例：`Moses`（摩西）
- `{CHARACTER_NAME}`：`Moses`
- `{AGE_GENDER_EXPRESSION}`：`Elderly resolute yet gentle man`
- `{HAIR_AND_BEARD}`：`a long flowing sculpted silver-gray beard and shoulder-length hair`
- `{HEADWEAR}`：`a weathered olive-beige linen headscarf with a dark woven cord`
- `{TUNIC_COLOR_AND_STYLE}`：`rough off-white desert tunic`
- `{OUTER_WRAP_OR_VEST}`：`a deep indigo-blue draped shoulder shawl tucked neatly away from the arms`
- `{BELT_AND_DETAILS}`：`a wide dark leather belt`
- `{FOOTWEAR}`：`simple brown leather sandals`

### 2. 獨立道具 Prompt 模板（手杖、石版、豎琴、劍盾等）

所有武器、手杖、樂器、卷軸皆**不與人物一起生成**，必須單獨生成 2D 圖紙後以 `--mode prop` 轉為 `.glb` 再掛載至遊戲右手骨骼（`Hand.R`）：

```text
Standalone 3D game prop of {PROP_DESCRIPTION}, matching the exact same cute chibi claymation art style, handmade matte polymer clay texture, chunky rounded sculpted proportions, and warm muted color palette as the character in the reference image. Do NOT include any character or hands; show ONLY the prop positioned cleanly upright and centered in full view. Solid plain light-gray studio background, completely flat even soft diffuse lighting, no cast shadows, no base, optimized for Image-to-3D generation.
```

### 3. 量產 100 位角色的標準流程（SOP）

1. **鎖定母版參考圖（防止畫風飄移）**
   - 將第一版 Q 版黏土風亞伯拉罕圖片（`.local-tools/asset-furnace/asset/images/abraham_ChibiClay.jpg`）存成 `MASTER_STYLE_REF.png`。
   - 之後每次生成新角色或新道具時，固定附上這張母版圖作為 Image Reference，只替換 Prompt 裡的 `{變數}`，確保第 1 隻到第 100 隻的 **2.5 頭身比、豆豆眼大小、手工黏土粗糙度與棚拍背景灰階** 完全一致。
2. **試算表批次套版**
   - 於 Excel / CSV 填妥每位角色與道具欄位後，批次代入上述兩組 Prompt 模板產出 2D 圖紙，統一存入 `.local-tools/asset-furnace/asset/images/`。
3. **特殊角色防破圖規則**
   - **女性角色（撒拉、以斯帖、馬利亞、路得）**：裙擺同樣收在小腿肚以上露出雙腳與涼鞋；頭紗自然貼肩垂於背後，不可覆蓋手臂。
   - **君王與戰士（大衛、所羅門、約書亞、歌利亞）**：王冠、胸甲做成圓潤厚實的黏土塊；披風設計為短披肩或緊貼背後，避免與腋下黏連導致自動綁骨失敗。
   - **天使角色**：人物本體先不畫翅膀，將翅膀作為獨立道具以 `--mode prop` 生成 `.glb`，進 Three.js 後直接掛載於 `Chest` / `Spine` 骨骼上，避免手臂或背部蒙皮拉扯變形。
4. **進 3D 管線前的 5 秒抽檢（缺一直接重抽）**
   - ✅ **手臂**：是否自然張開約 35°、未貼身或與袍子黏連？
   - ✅ **雙手**：是否完全空手、五指放鬆清晰？
   - ✅ **雙腿**：袍擺是否收在小腿肚以上、雙腳清楚分開？
   - ✅ **背景**：是否為純淺灰無陰影、無地面底座？

### 4. 現有其餘 16 位角色 2D Prompt 變數速查

| `id` | `{CHARACTER_NAME}` | 建議 `{HEADWEAR}` 與髮鬚重點 | 建議 `{TUNIC_COLOR_AND_STYLE}` ＋ `{OUTER_WRAP_OR_VEST}` | 獨立道具 `{PROP_DESCRIPTION}` |
| :--- | :--- | :--- | :--- | :--- |
| `moses` | `Moses` | 橄欖米亞麻頭巾＋深色編織頭繩、銀灰長鬚 | 粗糙米白沙漠長袍＋深靛藍短肩披巾 | 牧羊木杖或雙石版 |
| `david` | `King David` | 圓潤厚實小金冠、暖褐短捲髮與短鬚 | 酒紅長袍＋金色邊飾短背心 | 掌上型小金豎琴 |
| `elijah` | `Elijah` | 蓬鬆灰褐髮鬚（可不戴頭巾或深褐披帽） | 粗毛褐長袍＋深棕皮毛短披肩 | 頂端帶黏土火焰的木杖 |
| `isaiah` | `Isaiah` | 雅緻深藍捲布頭巾、整潔白鬚 | 深海藍長袍＋象牙白短領巾 | 綁紅繩的羊皮書卷 |
| `daniel` | `Daniel` | 波斯貴族藍金束帶軟帽、整齊深棕短鬚 | 灰紫宮廷長袍＋暖金刺繡背心 | 小型青銅金燈 |
| `peter` | `Peter` | 漁夫淺藍布頭巾或短捲髮＋濃密灰白短鬚 | 海洋藍長袍＋粗麻繩腰帶 | 一串復古大銅鑰匙 |
| `paul` | `Paul` | 旅人微禿額髮與深棕鬍鬚（無帽或簡約頭帶） | 大地棕長袍＋米綠旅行短披肩 | 展開的小書信卷軸 |
| `john` | `John` | 柔和及肩深褐長髮、無鬚或極短青年鬚 | 苔綠長袍＋灰白肩布 | 頂端帶八角金星的細杖 |
| `noah` | `Noah` | 深棕麻布頭巾、極長濃密雪白鬍鬚 | 焦茶粗布長袍＋原木棕工具背心 | 粗實方舟木匠長杖 |
| `joshua` | `Joshua` | 青銅圓頭箍／布帽、整齊深棕短鬚 | 赤陶紅長袍＋圓潤黏土青銅短胸甲 | 圓潤黏土小圓盾或領袖杖 |
| `ruth` | `Ruth` | 暖米色貼肩頭紗（垂於背後）、深褐編髮 | 麥穗橘長裙（及小腿）＋米白圍裙背心 | 一小束金黃大麥穗 |
| `solomon` | `Solomon` | 華麗厚實黃金王冠、深黑修剪整齊鬍鬚 | 皇家紫長袍＋金邊短披肩 | 精緻小金油燈 |
| `esther` | `Queen Esther` | 精巧黃金小王冠搭配貼肩透氣背紗 | 緋紅長禮服（及小腿）＋金橘腰封 | 波斯金王杖 |
| `nehemiah` | `Nehemiah` | 旅人麻布軟帽、整齊褐鬚 | 松林綠長袍＋灰米工作背心 | 泥水匠小鐵鏝刀與城門鑰匙 |
| `jonah` | `Jonah` | 漁夫深藍頭巾、微亂深褐鬍鬚 | 深海軍藍長袍＋海鹽白短披肩 | 捲起的尼尼微書卷 |
| `mary` | `Mary` | 柔和天空藍貼肩長頭紗（垂於背後） | 柔藍長裙（及小腿）＋純白內袍 | 小巧陶土油燈 |

---

## 三、生成 3D 模型與網站整合流程

所有 3D 生成工具、Python 環境與中繼檔皆隔離安裝於 `.local-tools/asset-furnace/`（不進 Git、不隨網站打包）。詳細工具說明亦可參考 [`.local-tools/asset-furnace/README.md`](../.local-tools/asset-furnace/README.md)。

### 1. 本機生成指令（於專案根目錄執行）

1. **角色圖紙 → Rigged `.glb`（先輸出到 `asset/3D/` 驗收）**：
   ```powershell
   .\.local-tools\asset-furnace\.venv\Scripts\python.exe .local-tools\asset-furnace\bible_export.py `
     --mode character `
     --input .local-tools\asset-furnace\asset\images\<figure_id>_ChibiClay.jpg `
     --output .local-tools\asset-furnace\asset\3D\<figure_id>.glb `
     --target-tris 6000 `
     --tex-size 1024 `
     --strip-animations
   ```
2. **獨立道具圖紙 → 靜態 `.glb`**：
   ```powershell
   .\.local-tools\asset-furnace\.venv\Scripts\python.exe .local-tools\asset-furnace\bible_export.py `
     --mode prop `
     --input .local-tools\asset-furnace\asset\images\<prop_name>.png `
     --output .local-tools\asset-furnace\asset\3D\<prop_name>.glb `
     --target-tris 1500 `
     --tex-size 512
   ```
3. **（可選）匯出共用骨架動畫檔 `common_anims.glb`**：
   ```powershell
   .\.local-tools\asset-furnace\.venv\Scripts\python.exe .local-tools\asset-furnace\bible_export.py `
     --mode shared-anims `
     --input <含動畫的已綁骨角色.glb> `
     --output public\asset\zion3d\common_anims.glb
   ```

### 2. 技術驗收標準（由 `validate_glb.py` 自動把關）

| 項目 | 角色（`character`） | 道具（`prop`） |
| :--- | :--- | :--- |
| **格式與解碼** | 核心二進位 `.glb`（`extensionsRequired: []`，免額外 Draco/KTX2 解碼器） | 核心二進位 `.glb` |
| **三角面預算** | `5,000–8,000` tris（預設目標 `6,000`） | `1,000–2,500` tris（預設目標 `1,500`） |
| **貼圖上限** | `1024×1024`（JPEG 壓縮，含 albedo / normal / metallic-roughness） | `512×512` |
| **標準高度與原點** | 高度 `1.8`、腳底中心 `(0, 0, 0)`（`min_y = 0 ± 0.02`） | 中心 `(0, 0, 0)` |
| **骨架規範（`bible_game`）** | 必含 `UpperLeg.L/R`、`LowerLeg.L/R`、`UpperArm.L/R`、`LowerArm.L/R`、`Hand.R`（並建議含 `Hand.L`、`Foot.L/R`、`Hips`、`Spine`、`Chest`、`Neck`、`Head`），所有頂點皆有有效蒙皮權重 | 無骨架 |

### 3. 上線到 MapBible 網站的 4 步檢查清單

當在 `.local-tools/asset-furnace/asset/3D/` 確認模型外觀與 `.validation.json` 皆通過後：

1. **放入靜態資源目錄**：將最終 `.glb` 複製到 [`public/asset/zion3d/characters/`](../public/asset/zion3d/characters)（或 `props/`），注意檔名大小寫需與程式一致（例如 `Abraham.glb`）。
2. **註冊角色模型路徑**：更新 [`src/zion-3d-scene.js`](../src/zion-3d-scene.js)：
   - 於 `CHARACTER_MODEL_PATHS` 新增或確認模型路徑。
   - 於 `FIGURE_MODEL_MAP` 將該人物 `id` 對應到該模型鍵值。
   - 將該人物 `id` 加入 `CUSTOM_GLB_FIGURES` 集合（系統會自動保留其烘焙貼圖原色，並以四元數世界軸增量驅動行走動畫，不套用舊版程式染色與浮空積木道具）。
3. **加入離線快取清單**：於 [`public/service-worker.js`](../public/service-worker.js#L24) 的 `PRE_CACHED_ZION3D_ASSETS` 加入新 `.glb` 路徑。
4. **執行建置與畫面驗收**：執行 `npm run build` 與 `npm test` 確認通過後，開啟 3D「磐石聖城」確認貼圖色調、腳底貼地高度、手臂與雙腿前後擺動方向正常。
