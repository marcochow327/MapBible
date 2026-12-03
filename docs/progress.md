# 我的進度：玩法與資料保存

> 更新日期：2026-12-03。本文集中記錄讀經進度、磐石聖城升級、資源產量、小遊戲及本機／雲端保存規則。

## 讀經進度與摘要

- 聖經共有 1,189 章。讀經畫面可逐章勾選已完成狀態；進度頁顯示完成百分比、陪伴時間、最近完成書卷及近期完成章節。
- 每章首次勾選完成時獲得木材 +5、石材 +3、銀幣 +1、食物 +5、活水 +1；每累積 10 個首次領獎章節，另獲金幣 +1。取消勾選不會收回已領資源，重新勾選亦不會重複領獎。
- 經文大綱成就會按已完成章節解鎖。成就章節範圍超過 10 章時才會顯示逐章閱讀提示；10 章或以下只顯示一般評語。

## 聖殿與聖城建設

聖殿升級同時需要完成章數里程碑及支付資源：

| 等級 | 建築階段 | 累積完成章數 |
| ---: | --- | ---: |
| 0 | 風雨棚屋 | 起始 |
| 1 | 磐石木屋 | 60 |
| 2 | 石造聖所 | 298 |
| 3 | 錫安會堂 | 536 |
| 4 | 金色聖殿 | 833 |

四次升級的資源總成本為木材 480、石材 360、銀幣 178、金幣 20、食物 430。完成 833 章（約全本 70%）才可達到最高階段。

六座可升級地標各有三個等級：

| 地標 | 每級效果 |
| --- | --- |
| 活水花園與生命溪 | 活水產量 +20% |
| 橄欖園與磨坊梯田 | 食物產量 +20% |
| 利巴嫩香柏木坊 | 每次正確的小遊戲額外獲得木材 +2 |
| 磐石採石場與城牆 | 村民上限 +2；由基礎 8 位提高至最高 14 位 |
| 他連得市集與廣場 | 小遊戲資源獎勵 +25% |
| 聖殿金庫與燈臺閣 | 食物及活水產量 +10%，每次正確的小遊戲額外獲得銀幣 +1 |

聖城從 1 位村民開始。每招募一位額外村民，食物及活水產量各增加 15%；城牆等級決定人口上限。

## 人物解鎖與資源產量

完成指定書卷的章數可解鎖 17 位聖經人物：亞伯拉罕、摩西、大衛、以利亞、以賽亞、但以理、彼得、保羅、約翰、挪亞、約書亞、路得、所羅門、以斯帖、尼希米、約拿及馬利亞。每位人物首次解鎖時獲得木材 +10、石材 +10、銀幣 +5、金幣 +1，並使食物及活水產量各增加 5%。

未計加成前，線上停留的基礎產量為每小時食物 +20、活水 +10。村民、人物及設施會按上表加成。離線收成只計食物與活水，採線上產量的 50%，最多補算 8 小時。點擊頂部任一資源可查看每小時產量；木材、石材、銀幣及金幣沒有被動時薪，顯示 +0／小時，但仍可由讀經、小遊戲或人物解鎖取得。

## 聖經小遊戲

進度頁提供三種小遊戲：經文脈絡、地理尋蹤及人物猜謎。每個本地日最多有 10 次答對獎勵；達上限後仍可繼續遊玩，但不再領取當日小遊戲資源。基本答對獎勵為食物 +8、活水 +2、木材 +4、石材 +2；廣場、香柏木坊及金庫等級可按上表增加獎勵。連續在不同日期答對會累積連勝天數。

## 保存與跨版本

- 進度保存在目前網站來源的瀏覽器 `localStorage`，鍵名為 `mapbible-reading-progress`，包含資料版本及章節、資源、建築、村民、人物、成就、小遊戲和陪伴時間等資料。
- 一般部署新版或更新 Service Worker 不會清除 `localStorage`。清除網站資料、改用另一個瀏覽器／裝置或更換網站網域，則不會自動帶入該瀏覽器的本機資料。
- 設定 Firebase 後可使用 Google 登入，將進度同步至 Firestore；如本機與雲端資料不同，應用程式會讓使用者選擇並備份另一份。設定及衝突處理詳見[Google 登入與進度同步](firebase-setup.md)。

實作來源：[讀經進度與經濟規則](../src/reading-progress.js)、[小遊戲](../src/bible-minigames.js)、[進度介面](../index.html)。

---

# My Progress: Gameplay and Data Persistence

> Updated: 2026-12-03. This guide is the consolidated reference for Bible progress, Zion upgrades, resource production, mini-games, and local/cloud saves.

## Reading progress and summary

- The Bible has 1,189 chapters. Check off chapters in the reader; the progress page summarizes completion percentage, companion time, the latest completed book, and recent completed chapters.
- The first time a chapter is checked complete, it awards +5 wood, +3 stone, +1 silver, +5 food, and +1 living water. Every 10 chapters rewarded for the first time also grant +1 gold. Unchecking a chapter does not claw back rewards, and checking it again does not award them twice.
- Scripture-outline achievements unlock based on completed chapters. The extra chapter-by-chapter reading nudge appears only for achievement ranges spanning more than 10 chapters; ranges of 10 or fewer show the regular remark only.

## Sanctuary and city upgrades

Sanctuary upgrades require both a completed-chapter milestone and resources:

| Level | Building stage | Cumulative completed chapters |
| ---: | --- | ---: |
| 0 | Storm Shelter | Starting stage |
| 1 | Rock Foundation House | 60 |
| 2 | Stone Sanctuary | 298 |
| 3 | Zion Assembly Hall | 536 |
| 4 | Golden Temple | 833 |

The four upgrades cost 480 wood, 360 stone, 178 silver, 20 gold, and 430 food in total. The highest stage requires 833 chapters (about 70% of the Bible).

Six city landmarks each have three upgrade levels:

| Landmark | Effect per level |
| --- | --- |
| Living Water Garden & Stream | +20% living-water production |
| Olive Grove & Mill Terraces | +20% food production |
| Lebanon Cedar Workshop | +2 additional wood per correct mini-game reward |
| Rock Quarry & City Walls | +2 villager capacity, from a base of 8 to a maximum of 14 |
| Talent Market & Plaza | +25% mini-game resource rewards |
| Temple Treasury & Menorah Tower | +10% food and water production, plus +1 silver per correct mini-game reward |

The city starts with one villager. Each additional villager increases food and living-water production by 15%; wall upgrades determine the population cap.

## Figure unlocks and resource production

Completing the required number of chapters in specified books unlocks 17 biblical figures: Abraham, Moses, David, Elijah, Isaiah, Daniel, Peter, Paul, John, Noah, Joshua, Ruth, Solomon, Esther, Nehemiah, Jonah, and Mary. Each figure grants +10 wood, +10 stone, +5 silver, and +1 gold once, and increases food and living-water production by 5%.

Before bonuses, foreground production is +20 food and +10 living water per hour. Villagers, figures, and landmarks scale those rates. Offline catch-up produces only food and living water at 50% of foreground rates, capped at 8 hours. Click any resource chip at the top to see its hourly rate. Wood, stone, silver, and gold have no passive hourly production and display +0/hour, but can still be earned from reading, mini-games, or figure unlocks.

## Bible mini-games

The progress page has three modes: Scripture Context, Biblical Geography, and Biblical Figure Riddle. Up to 10 correct answers per local calendar day earn rewards; after the cap, play continues without further daily resource rewards. The base reward per correct answer is +8 food, +2 living water, +4 wood, and +2 stone. Plaza, Cedar Workshop, and Treasury levels add rewards as listed above. Correct answers on consecutive calendar days build the streak.

## Persistence and app updates

- Progress is stored in origin-scoped browser `localStorage` under `mapbible-reading-progress`, with a data version. It includes chapter check-ins, resources, buildings, villagers, figures, achievements, mini-game stats, and companion time.
- Normal app deployments and Service Worker updates do not clear `localStorage`. Clearing site data, switching browsers/devices, or changing the site origin does not automatically move that browser's local save.
- After Firebase is configured, Google sign-in can sync progress through Firestore. If local and cloud data differ, the app asks which copy to use and backs up the other. See [Google sign-in and progress sync](firebase-setup.md) for setup and conflict handling.

Implementation sources: [reading progress and economy](../src/reading-progress.js), [mini-games](../src/bible-minigames.js), and [progress UI](../index.html).
