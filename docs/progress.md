# 我的進度：遊戲經濟與平衡評估

> 評估日期：2026-12-03。本文記錄目前程式規則及建議；建議部分尚未實作。

## 目前規則

- 聖經共有 1,189 章；每章首次標記完成時，獎勵只領取一次：木材（香柏木）+5、石材 +3、銀幣（他連得）+1、食物（嗎哪）+5、活水 +1；每累積 10 個已領獎章節，另得金幣 +1。
- 房屋共有五個階段，即從初始棚屋到金色聖殿需要四次升級。四次升級的總成本為木材 330、石材 245、銀幣 115、金幣 13、食物 300。
- 村莊初始有 1 位村民，上限 8 位。增加村民目前只改變村民數量和畫面；不會提高任何線上或離線產量。從 1 位招募至 8 位，總成本為木材 210、食物 140、活水 21。
- 當應用程式頁面在前景且可見時，不論村民數量，每分鐘增加食物 +1、每三分鐘增加活水 +1（每小時各 +60、+20）。頁面切到背景或關閉後不累積離線資源；目前沒有離線補領機制。

目前升級成本及獎勵公式見 [`src/reading-progress.js`](../src/reading-progress.js)；進度頁上的資源顯示見 [`index.html`](../index.html)。

## 讀經時間估算

讀完整本所需時間取決於個人閱讀速度及每日章數。以下按平均每日讀完指定章數估算；實際章節長短不一，這是進度規劃參考，不是固定閱讀時間。

| 每日完成章數 | 完讀 1,189 章 | 達到 70%（至少 833 章） |
|---:|---:|---:|
| 3 章 | 約 396 日（13 個月） | 約 278 日（9 個月） |
| 4 章 | 約 297 日（10 個月） | 約 208 日（7 個月） |
| 5 章 | 約 238 日（8 個月） | 約 167 日（5.5 個月） |

按一年讀完的計畫，平均每日約 3.26 章；70% 約需 256 日（8.4 個月）。

## 資源平衡：目前第五階段會太早完成

完成 70% 等於至少完成 833 章。只計首次章節獎勵、不計前景時間獎勵，預計資源如下：

| 資源 | 833 章獎勵 | 升滿房屋及招滿 8 位村民的總成本 | 扣除總成本後 |
|---|---:|---:|---:|
| 木材 | 4,165 | 540 | 3,625 |
| 石材 | 2,499 | 245 | 2,254 |
| 銀幣 | 833 | 115 | 718 |
| 金幣 | 83 | 13 | 70 |
| 食物 | 4,165 | 440 | 3,725 |
| 活水 | 833 | 21 | 812 |

由於每 10 個已領獎章節給 1 金幣，而升滿房屋共需 13 金幣，金幣是目前的主要門檻。理論上，約完成 **130 章（全本的 10.9%）**便可升滿房屋；同一批章節獎勵也足以招滿村民，前提是沒有把資源用在其他用途。這遠早於希望的 70%。

完成 130 章可得木材 650、石材 390、銀幣 130、金幣 13、食物 650、活水 130；升滿房屋及招滿村民合計需要木材 540、石材 245、銀幣 115、金幣 13、食物 440、活水 21。因此金幣恰好成為約 130 章時的限制資源。

在 70% 時，升滿房屋只消耗約 8% 的木材、10% 的石材、14% 的銀幣、16% 的金幣及 7% 的食物；若同時招滿村民，總消耗仍只佔各資源獎勵的一小部分。前景累積的食物和活水尚未計入，實際剩餘會更多。即使完成全本，資源盈餘也會進一步擴大。

完成全本 1,189 章會得到以下章節獎勵；扣除升滿房屋及招滿 8 位村民後，仍有大量剩餘。此計算同樣未計入前景累積。

| 資源 | 全本章節獎勵 | 扣除房屋及村民成本後 |
|---|---:|---:|
| 木材 | 5,945 | 5,405 |
| 石材 | 3,567 | 3,322 |
| 銀幣 | 1,189 | 1,074 |
| 金幣 | 118 | 105 |
| 食物 | 5,945 | 5,505 |
| 活水 | 1,189 | 1,168 |

## 村民產量建議

若希望村民成為有功能的閒置遊戲元素，建議：

1. **村民只提高食物及活水的少量產量**；木材、石材、銀幣和金幣繼續由讀經獲得，避免被動生產取代讀經進度。
2. **離線產量低於前景產量並設上限**（例如只累積最近 8–12 小時），以免離線囤積令升級失去目標感。
3. 目前頁面可見時每小時已產生 60 食物及 20 活水，遠高於每章的 5 食物及 1 活水。加入村民加成前，宜先降低或限制前景基礎產量，避免兩種產量疊加過快。

以上是平衡建議，不是目前功能；目前村民不會提高前景或離線產量。

## 建議的第五階段目標

若目標是讓第五階段大約在 70% 讀經進度完成，最穩定的做法是將四次升級與讀經里程碑掛鈎，同時保留資源成本。例如升級門檻可逐步設定為 5%、25%、45%、70%。這樣不必把所有材料成本大幅提高，也能確保金色聖殿不會在約 11% 時提前完成。

若只靠資源成本控制進度，升級金幣總需求需由 13 提高至約 83（833 章可得的金幣數）；但其他資源仍會大量剩餘，因此最好同時檢視各階段成本，並在調整後透過實際遊玩測試。

# My Progress: Economy and Balance Review

> Review date: 2026-12-03. This document distinguishes current implementation from recommendations; recommendations have not been implemented.

## Current rules

- The Bible has 1,189 chapters. The first check-in for each chapter grants rewards once: +5 cedar wood, +3 stone, +1 silver talent, +5 manna (food), and +1 living water. Every 10 rewarded chapter check-ins also grant +1 gold.
- The house has five stages, so upgrading from the initial shelter to the Golden Temple takes four upgrades. The total cost for all four upgrades is 330 wood, 245 stone, 115 silver, 13 gold, and 300 food.
- The village starts with 1 villager and is capped at 8. Adding villagers currently changes only the displayed population; it does not increase online or offline production. Recruiting from 1 to 8 costs 210 wood, 140 food, and 21 living water in total.
- While the app page is visible in the foreground, it grants +1 food per minute and +1 living water every three minutes, regardless of villager count (60 food and 20 water per hour). No resources accrue while the page is hidden or closed; there is no offline catch-up.

The current reward and upgrade logic is in [`src/reading-progress.js`](../src/reading-progress.js); resource labels on the progress page are in [`index.html`](../index.html).

## Estimated Bible reading time

Completion time depends on reading speed and daily chapter targets. These estimates use average chapters completed per day; chapter lengths vary, so they are planning estimates rather than fixed reading-time promises.

| Chapters per day | All 1,189 chapters | 70% (at least 833 chapters) |
|---:|---:|---:|
| 3 | About 396 days (13 months) | About 278 days (9 months) |
| 4 | About 297 days (10 months) | About 208 days (7 months) |
| 5 | About 238 days (8 months) | About 167 days (5.5 months) |

A one-year reading plan averages about 3.26 chapters per day; reaching 70% would take about 256 days (8.4 months).

## Economy balance: Stage 5 currently arrives too early

70% completion requires at least 833 chapters. Counting chapter rewards only, and excluding foreground-time rewards, that yields:

| Resource | Rewards from 833 chapters | Total cost for the max house and 8 villagers | Remaining |
|---|---:|---:|---:|
| Wood | 4,165 | 540 | 3,625 |
| Stone | 2,499 | 245 | 2,254 |
| Silver | 833 | 115 | 718 |
| Gold | 83 | 13 | 70 |
| Food | 4,165 | 440 | 3,725 |
| Living water | 833 | 21 | 812 |

Gold is the main current gate: one gold is awarded for every 10 rewarded chapters, and the full house requires 13 gold. In theory, the Golden Temple can therefore be reached after about **130 chapters (10.9% of the Bible)**. The rewards from those chapters are also enough to recruit all villagers, assuming resources are not spent elsewhere. This is far earlier than the desired 70%.

130 chapter check-ins yield 650 wood, 390 stone, 130 silver, 13 gold, 650 food, and 130 living water. Upgrading the house fully and recruiting all villagers costs 540 wood, 245 stone, 115 silver, 13 gold, 440 food, and 21 living water in total. Gold is therefore exactly the limiting resource at around 130 chapters.

At 70%, house upgrades alone consume only about 8% of wood, 10% of stone, 14% of silver, 16% of gold, and 7% of food earned. Even after recruiting all villagers, only a small fraction of each resource has been spent. Foreground-time rewards for food and water are not included, so actual surpluses would be higher. Completing the entire Bible would increase the surplus further.

Completing all 1,189 chapters yields the following chapter rewards. Even after fully upgrading the house and recruiting all 8 villagers, substantial resources remain. Foreground-time rewards are excluded.

| Resource | Chapter rewards for all chapters | Remaining after house and villagers |
|---|---:|---:|
| Wood | 5,945 | 5,405 |
| Stone | 3,567 | 3,322 |
| Silver | 1,189 | 1,074 |
| Gold | 118 | 105 |
| Food | 5,945 | 5,505 |
| Living water | 1,189 | 1,168 |

## Suggested villager production

If villagers are meant to be functional idle-game characters:

1. Let villagers modestly increase **food and living water only**. Keep wood, stone, silver, and gold tied to Bible reading so passive production does not replace reading progress.
2. Make offline production slower than foreground production and cap it (for example, to the most recent 8–12 hours) to preserve upgrade goals.
3. The current visible-page rate already grants 60 food and 20 water per hour, far more than the 5 food and 1 water awarded per chapter. Reduce or cap the foreground base rates before stacking villager bonuses.

These are balance recommendations, not current features. Villagers currently provide no foreground or offline production bonus.

## Recommended Stage 5 target

To make Stage 5 arrive around 70% reading progress, the most reliable approach is to tie the four upgrades to reading milestones while retaining resource costs. For example, unlock upgrades at 5%, 25%, 45%, and 70%. This avoids dramatically inflating every material cost and prevents the Golden Temple from arriving at around 11%.

If progression is controlled only through resources, total upgrade gold should rise from 13 to about 83 (the gold earned from 833 chapters). Other resources would still be substantially overproduced, so review the costs at each stage as well and test the revised economy through actual play.
