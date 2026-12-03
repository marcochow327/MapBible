# 3D 磐石聖城地形、城門與環境架構

> 更新日期：2026-12-03。本文記錄 3D「磐石聖城」（[`src/zion-3d-scene.js`](../src/zion-3d-scene.js)）的真實地理座標投影、耶路撒冷高程模型、城門配置、汲淪溪水流物理、寫實材質與離線快取架構。

## 地理投影與延伸地平線平移限制

- **投影基準**：以聖殿山與舊城中心 `[31.7767, 35.2345]` 為世界原點 `(0, 0)`，採等距比例 `1 世界單位 = 12 公尺`，並以正北朝 `-Z`、正東朝 `+X` 對齊。
- **核心高精度地形**：`180 × 180` 世界單位（約 `2.16 × 2.16 公里`，`96 × 96` 網格）完整涵蓋耶路撒冷舊城、聖殿山、錫安山、欣嫩子谷、汲淪溪谷與橄欖山。
- **延伸地平線與平移限制**：核心地形外圍銜接 `12000 × 12000`（`256 × 256` 網格）綿延猶大山地延伸層。相機平移目標限制在安全範圍內，使外緣位於 `2400` 單位遠裁切面之外，並保留最大相機距離與緩衝；指數霧氣漸進淡化遠方地形與物件。

## 耶路撒冷高程模型與設施分布

`getElevationMeters(x, z)` 依真實海拔（換算基準 `700m`）建構耶路撒冷山脈與谷地：

| 地理區域 | 對應海拔／特性 | 對應聖城設施 |
|---|---|---|
| 聖殿山（摩利亞山） | 平坦高台 `743m` | 聖殿山中心（主聖殿 Lv.0–4）、聖殿金庫（畢士大北側） |
| 橄欖山與客西馬尼西麓 | 東側山脊高至 `826m` | 橄欖園與磨坊梯田（食物設施） |
| 汲淪溪谷與基訓泉／西羅亞 | 北至南由 `690m` 降至 `615m` | 活水花園與生命溪（活水設施） |
| 錫安山與上城西坡 | 西南高地 `762m–765m` | 他連得市集廣場（銀幣）、利巴嫩香柏木坊（木材） |
| 北面城牆與大馬士革門 | 北側防禦高牆 `754m` | 磐石採石場與城牆（擴充村民上限） |

## 耶路撒冷（約主前 34 年）三區城牆與 10 座城門互動

依主前 34 年希律時期耶路撒冷格局，城牆連續無縫連接（重疊分段並僅於城門拱門處留出通道），涵蓋三大城區：

- **上城與舊城主牆（Upper City & First Wall）**：圍繞聖殿山、錫安山高地與提羅波安谷西側。
- **下城與大衛城（Lower City / City of David）**：沿聖殿山南側延伸至基訓泉與西羅亞池。
- **新城／伯賽大（New City / Bezetha）**：北面第三道城牆所圍繞的新擴建城區。
- **可點擊城門資訊（10 座）**：點擊任一城門可平滑聚焦並顯示歷史與聖經背景介紹（`#zionGateDialog`）：
  - **開放通行城門（9 座）**：大馬士革門、希律門、獅子門（羊門）、胡爾達門（古雙門）、古水門（基訓泉門）、糞廠門、錫安門、雅法門、新門。
  - **歷史封閉城門（1 座）**：金門（美門・古封閉雙拱門）。
- **紅瓦屋與村民招募**：城內紅瓦屋由城中心向外依序隨村民數（1–14）顯示，點擊紅瓦屋可開啟獨立的「招募村民」視窗；點擊其他設施則平滑縮放聚焦並可自由環繞旋轉。

## 汲淪溪水流物理與寫實環境

- **地形淹水與立體水體**：依汲淪溪谷的實際高程找出低於水位的地形範圍，以南北開放的水體填滿低窪處，而非使用固定寬度的河面帶；水位自北方高處向南方低處下降。
- **北向南水流與噴泉**：流紋與泡沫由北向南移動，並隨下坡加速；活水花園另有動態噴泉水柱、飛濺水珠與擴散漣漪。
- **精細城區建築與樹木**：舊城四區配置 4 款地中海石造與泥灰建築（石基座、女兒牆、圓拱門、雙層階梯、木造涼棚、陶瓦屋頂與夜間暖光窗戶），並於背景非同步載入 Quaternius（CC0-1.0）高多邊形橄欖樹、柏樹與棕櫚樹，及 Poly Haven（CC0-1.0）1K PBR 石灰岩／泥灰／地形／陶瓦材質。
- **自動日夜、獨立降雨與人物對話**：預設使用「自動天氣」，日出、正午、日落、夜晚四個階段各約 40 秒，完整循環約 160 秒；每個自動日夜循環以 `7/365` 的機率安排一次降雨，每次持續約 18–30 秒，不會改變日夜循環。手動「細雨」會持續下雨，黎明／正午／黃昏／夜晚則可與自動降雨並行。聖經人物對話約每 5–7 秒更新，每次最多兩位人物同時發言。畫面亦支援微風搖曳樹冠、盤旋白鴿與陽光微塵；「系統」設定提供自動偵測／高／中／低畫質，啟用離線存取時會由 Service Worker 背景快取 3D 資產。

---

# 3D Zion Terrain, Gates, and Environment Architecture

> Updated: 2026-12-03. Documents the geographic projection, Jerusalem elevation model, city gates, Kidron River flow physics, PBR materials, and offline caching implemented in [`src/zion-3d-scene.js`](../src/zion-3d-scene.js).

## Geographic Projection and Extended Horizon Pan Bounds

- **Projection Origin**: Centered at `[31.7767, 35.2345]` (Old City / Temple Mount) at `1 world unit = 12 meters`, with True North along `-Z` and East along `+X`.
- **High-Detail Core Terrain**: `180 × 180` world units (`~2.16 × 2.16 km`, `96 × 96` grid) covering the Old City, Temple Mount, Mount Zion, Hinnom Valley, Kidron Valley, and Mount of Olives.
- **Extended Horizon and Pan Bounds**: A `12000 × 12000` (`256 × 256` grid) rolling Judean Hills skirt surrounds the high-detail core. Camera pan targets are clamped to keep its outer edge beyond the `2400`-unit far plane, accounting for maximum camera distance and an additional margin. Exponential haze gradually softens distant terrain and objects.

## Jerusalem Elevation Model and Facility Placement

`getElevationMeters(x, z)` models historical Jerusalem topography relative to a `700m` datum:

| Region | Elevation / Profile | Zion Facility |
|---|---|---|
| Temple Mount (Moriah) | Flattened esplanade at `743m` | Central Sanctuary (Lv.0–4) & Temple Treasury |
| Mount of Olives & Gethsemane | Eastern ridge rising to `826m` | Olive Grove & Mill Terraces (Food) |
| Kidron Valley, Gihon & Siloam | Drops North → South (`690m` to `615m`) | Living Water Garden & Stream (Seeds/Water) |
| Mount Zion & Western Hill | Southwestern ridge (`762m–765m`) | Talent Market Plaza (Silver) & Cedar Workshop (Wood) |
| North Wall & Damascus Gate | Northern fortification (`754m`) | Quarry & Watchtower Walls (Villager Cap) |

## Jerusalem (c. 34 BC) City Districts, Continuous Walls & Gate Info

Modeled after Herodian Jerusalem (c. 34 BC), continuous perimeter walls (with overlapped segments meeting each gatehouse seamlessly) enclose three districts:

- **Upper City & First Wall**: Surrounds the Temple Mount, Mount Zion, and the western ridge.
- **Lower City (City of David)**: Extends south from the Temple Mount toward the Gihon Spring and Pool of Siloam.
- **New City (Bezetha)**: Northern expansion enclosed by the Third Wall.
- **Interactive Gate Info (10 Gates)**: Clicking any gatehouse smoothly focuses the camera and opens `#zionGateDialog` with its era, status, and historical/biblical description:
  - **Open Walkable Gates (9)**: Damascus Gate, Herod's Gate, Lions' Gate, Huldah Gates (ancient double gate), ancient Water/Gihon Gate, Dung Gate, Zion Gate, Jaffa Gate, and New Gate.
  - **Sealed Historic Gate (1)**: Golden Gate (Eastern Gate).
- **Red-Roof Houses & Villager Recruitment**: Terracotta red-roof houses appear from the town center outward in sync with the villager count (`1–14`); clicking a red-roof house opens the separate villager recruitment dialog, while clicking any facility smoothly eases the camera and allows free orbit rotation.

## Kidron River Physics and Realistic Atmosphere

- **Terrain-Filled Water Body**: An open-ended water volume fills terrain below the Kidron waterline instead of drawing a fixed-width ribbon. The water surface follows the low terrain contour and descends from the northern high source toward the south.
- **North-to-South Flow & Fountain**: Flow streaks and foam move downstream and accelerate with the slope. The Living Water Garden retains its animated fountain jet, spray droplets, and expanding pool ripples.
- **Detailed Architecture, Foliage & Characters**: 4 distinct Mediterranean limestone/plaster house archetypes (stone plinths, parapets, arched doors, two-story stairs, wooden pergolas, terracotta roofs, night-lit windows), paired with CC0-1.0 Quaternius high-poly trees and rigged humanoid/donkey GLBs plus CC0-1.0 Poly Haven 1K PBR textures.
- **Independent Day/Night and Rain, Character Murmurs**: **Auto Weather** is the default. Dawn, noon, sunset, and night each occupy about 40 seconds in a 160-second cycle. Each simulated day independently has a `7/365` chance of rain, lasting about 18–30 seconds without changing the day cycle. Manual Rain stays continuous; Dawn/Noon/Sunset/Night can coexist with automatic rain. Biblical-character dialogue updates about every 5–7 seconds, with at most two speakers at once. The scene also includes wind-swayed foliage, circling doves, and sunlight motes. Device-aware Auto/High/Medium/Low graphics profiles live in System settings; the Service Worker background-caches 3D assets when Offline Access is enabled.
