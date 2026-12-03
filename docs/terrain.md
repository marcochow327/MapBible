# 3D 磐石聖城地形、城門與環境架構

> 更新日期：2026-12-03。本文記錄 3D「磐石聖城」（[`src/zion-3d-scene.js`](../src/zion-3d-scene.js)）的真實地理座標投影、耶路撒冷高程模型、城門配置、汲淪溪水流物理、寫實材質與離線快取架構。

## 地理投影與無邊界地平線

- **投影基準**：以聖殿山與舊城中心 `[31.7767, 35.2345]` 為世界原點 `(0, 0)`，採等距比例 `1 世界單位 = 12 公尺`，並以正北朝 `-Z`、正東朝 `+X` 對齊。
- **核心高精度地形**：`180 × 180` 世界單位（約 `2.16 × 2.16 公里`，`96 × 96` 網格）完整涵蓋耶路撒冷舊城、聖殿山、錫安山、欣嫩子谷、汲淪溪谷與橄欖山。
- **無邊界延伸地平線**：核心地形外圍銜接 `3200 × 3200`（`128 × 128` 網格）綿延猶大山地延伸層，內圈接縫下沉 `5` 單位後平滑過渡至外圈山丘，搭配大氣霧氣融合遠景，避免在低角度平視時看到地圖邊界或山谷破面。

## 耶路撒冷高程模型與設施分布

`getElevationMeters(x, z)` 依真實海拔（換算基準 `700m`）建構耶路撒冷山脈與谷地：

| 地理區域 | 對應海拔／特性 | 對應聖城設施 |
|---|---|---|
| 聖殿山（摩利亞山） | 平坦高台 `743m` | 聖殿山中心（主聖殿 Lv.0–4）、聖殿金庫（畢士大北側） |
| 橄欖山與客西馬尼西麓 | 東側山脊高至 `826m` | 橄欖園與磨坊梯田（嗎哪設施） |
| 汲淪溪谷與基訓泉／西羅亞 | 北至南由 `690m` 降至 `615m` | 活水花園與生命溪（活水設施） |
| 錫安山與上城西坡 | 西南高地 `762m–765m` | 他連得市集廣場（銀幣）、利巴嫩香柏木坊（木材） |
| 北面城牆與大馬士革門 | 北側防禦高牆 `754m` | 磐石採石場與城牆（擴充村民上限） |

## 耶路撒冷 10 座城門與行人動線

舊城牆依真實多邊形頂點圍繞，並於 10 座歷史與古城門位置切開實質拱門通道，供村民與動畫毛驢往返進出：

- **開放通行城門（9 座）**：大馬士革門、希律門、獅子門（羊門）、胡爾達門（古雙門）、古水門（基訓泉門）、糞廠門、錫安門、雅法門、新門。
- **歷史封閉城門（1 座）**：金門（美門・古封閉雙拱門）。

## 汲淪溪水流物理與寫實環境

- **連續河道網格**：以 `72` 段連續彎曲 `BufferGeometry` 河面沿 `getKidronCenterX(z)` 貼合汲淪溪谷最低谷線，隨地形由北向南自然加寬流淌。
- **重力水流與水花粒子**：結合動態水流紋理捲動與 110 顆受重力加速度（`-9.8 m/s²`）與實際地形坡度（`slope = hNow - hNext`）驅動的水滴粒子，於溪谷落差處加速並反彈飛濺水花。
- **精細城區建築與樹木**：舊城四區配置 4 款地中海石造與泥灰建築（石基座、女兒牆、圓拱門、雙層階梯、木造涼棚、陶瓦屋頂與夜間暖光窗戶），並於背景非同步載入 Quaternius（CC0-1.0）高多邊形橄欖樹、柏樹與棕櫚樹，及 Poly Haven（CC0-1.0）1K PBR 石灰岩／泥灰／地形／陶瓦材質。
- **日夜天色、飛鳥與畫質設定**：預設為「☀️ 正午」高空日光，亦可於頂部切換「自動日夜／黎明／黃昏／夜晚／細雨」；支援微風搖曳樹冠、盤旋白鴿、陽光微塵，並於「⚙️ 系統設定」提供自動偵測／高／中／低畫質與背景 Service Worker 離線快取。

---

# 3D Zion Terrain, Gates, and Environment Architecture

> Updated: 2026-12-03. Documents the geographic projection, Jerusalem elevation model, city gates, Kidron River flow physics, PBR materials, and offline caching implemented in [`src/zion-3d-scene.js`](../src/zion-3d-scene.js).

## Geographic Projection and Seamless Horizon

- **Projection Origin**: Centered at `[31.7767, 35.2345]` (Old City / Temple Mount) at `1 world unit = 12 meters`, with True North along `-Z` and East along `+X`.
- **High-Detail Core Terrain**: `180 × 180` world units (`~2.16 × 2.16 km`, `96 × 96` grid) covering the Old City, Temple Mount, Mount Zion, Hinnom Valley, Kidron Valley, and Mount of Olives.
- **Endless Horizon Skirt**: Surrounded by a `3200 × 3200` (`128 × 128` grid) rolling Judean Hills skirt tucked `5` units beneath the inner valley floor and smoothly blending upward outside `±90` units, eliminating visible map borders or valley clipping at low camera angles.

## Jerusalem Elevation Model and Facility Placement

`getElevationMeters(x, z)` models historical Jerusalem topography relative to a `700m` datum:

| Region | Elevation / Profile | Zion Facility |
|---|---|---|
| Temple Mount (Moriah) | Flattened esplanade at `743m` | Central Sanctuary (Lv.0–4) & Temple Treasury |
| Mount of Olives & Gethsemane | Eastern ridge rising to `826m` | Olive Grove & Mill Terraces (Manna) |
| Kidron Valley, Gihon & Siloam | Drops North → South (`690m` to `615m`) | Living Water Garden & Stream (Seeds/Water) |
| Mount Zion & Western Hill | Southwestern ridge (`762m–765m`) | Talent Market Plaza (Silver) & Cedar Workshop (Wood) |
| North Wall & Damascus Gate | Northern fortification (`754m`) | Quarry & Watchtower Walls (Villager Cap) |

## Jerusalem Gates and Resident Paths

The Old City perimeter wall opens into real archways at 10 historic and ancient gates so villagers and animated donkeys walk naturally in and out of the city:

- **Open Walkable Gates (9)**: Damascus Gate, Herod's Gate, Lions' Gate, Huldah Gates (ancient double gate), ancient Water/Gihon Gate, Dung Gate, Zion Gate, Jaffa Gate, and New Gate.
- **Sealed Historic Gate (1)**: Golden Gate (Eastern Gate).

## Kidron River Physics and Realistic Atmosphere

- **Continuous Meandering River**: Built from a 72-segment `BufferGeometry` ribbon aligned to `getKidronCenterX(z)` along the lowest Kidron trough, widening organically downstream.
- **Slope-Driven Flow & Splashing**: Combines scrolling water-surface UVs with 110 physics droplets accelerated by the local terrain gradient (`slope = hNow - hNext`) and bouncing under `-9.8 m/s²` gravity at steeper rapids.
- **Detailed Architecture, Foliage & Characters**: 4 distinct Mediterranean limestone/plaster house archetypes (stone plinths, parapets, arched doors, two-story stairs, wooden pergolas, terracotta roofs, night-lit windows), paired with CC0-1.0 Quaternius high-poly trees and rigged humanoid/donkey GLBs plus CC0-1.0 Poly Haven 1K PBR textures.
- **Atmosphere & Quality Profiles**: Defaults to crisp **Noon** daylight with one-click switching between Auto Cycle, Dawn, Sunset, Night (moonlight + gate torches + sanctuary glow), and Rain; device-aware Auto/High/Medium/Low graphics profiles live in Settings, and all 3D textures/models are background-cached by `public/service-worker.js` when Offline Access is enabled.
