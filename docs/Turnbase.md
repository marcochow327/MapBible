# 回合制故事模式與戰役架構

故事模式把聖經事件轉成可遊玩的回合制戰役。第一關「過紅海」以出埃及記為背景；劇情與規則由 Script 工作表驅動，地圖格線與地形由 Map 工作表描述，地圖插畫則是部署在網站中的獨立靜態資產。

## 玩家載入流程

1. 玩家在聖城子介面選擇故事關卡；戰役程式碼只在首次啟動時由 [`turnbased-game-loader.js`](../src/turnbased-game-loader.js) 動態載入。
2. 讀取劇本與地圖資料期間，故事模式畫面保持顯示，啟動按鈕停用並顯示「加載戰場中」。資料準備完成後才切換至戰場；若載入失敗，顯示可重試錯誤，不以綠色空白頁取代故事畫面。
3. [`turnbased-game.js`](../src/turnbased-game.js) 呼叫 [`loadBattleScript`](../src/exodus/scriptLoader.ts)，依序取得已發布 CSV、部署於網站的 `public/data/` 快照，必要時再使用程式內建預設資料。
4. [`Campaign.tsx`](../src/exodus/Campaign.tsx) 管理回合、戰鬥狀態、事件和介面；[`GameCanvas.tsx`](../src/exodus/GameCanvas.tsx) 呈現戰場，[`HUD.tsx`](../src/exodus/HUD.tsx) 顯示回合、單位狀態與戰鬥操作。

載入入口與劇情切換由 [`src/turnbased-game-loader.js`](../src/turnbased-game-loader.js)、[`src/turnbased-game.js`](../src/turnbased-game.js) 負責；不要在首頁 HTML 靜態匯入戰役 bundle，否則會增加初始載入成本。

## 地圖：插畫與格線資料各司其職

目前過紅海地圖以 [`exodus_hand_map.jpg`](../public/assets/maps/exodus_hand_map.jpg) 作為主要視覺底圖。它是完整戰場的手繪插畫；[`map.csv`](../public/data/map.csv) 則定義 72 × 48 格的座標、地形、地標及地圖錨點。畫面依 Map 資料顯示格線、單位和標記；移動、地形消耗、不可通行格及事件位置仍由 CSV 決定。載入插畫時，不應再用不透明的程序化地形色塊遮住底圖；插畫不可用時才使用程式產生的地形視覺。

圖片由 [`GameCanvas.tsx`](../src/exodus/GameCanvas.tsx) 從 Map 的 `background_asset` 載入，並供縮圖地圖使用。新增關卡時，圖片檔需隨網站部署；試算表只儲存 URL，不上傳大型二進位檔。地圖欄位與資產規則見 [Map 工作表指南](1.%20Map.md)。

## 劇情、規則與三星目標

- [`script.csv`](../public/data/script.csv) 是 Script 工作表的部署快照，包含關卡設定、戰鬥規則、出場單位、對話、事件及目標。
- 關卡資料模型與欄位、觸發條件、支援效果及發布方式見 [Script 工作表指南](1.%20Script.md)。
- 每關可由 `objective` 列定義三項過關任務並計算星數，例如保護百姓、擊敗敵軍或限制回合數。任務公式與可用條件由引擎實作；新增公式或事件效果時，必須同步更新 parser、戰鬥程式及測試，不能只在 Sheet 填入新名稱。
- 目前遊戲入口只載入 `exodus_1`。新增關卡資料不會自動產生玩家可選的關卡卡片或解鎖流程，仍須實作關卡目錄與入口。

## 線上編輯、玩家讀取與驗證

Script 和 Map 試算表是線上編輯介面；玩家端只讀取已發布 CSV，沒有寫入試算表的權限。若線上資料不可用，使用 `public/data/script.csv`、`public/data/map.csv` 的部署快照。更新流程、CSV 發布與同步命令見 [Script 指南](1.%20Script.md)及 [Map 指南](1.%20Map.md)。

涉及關卡內容時，通常需同時更新 Script 與 Map，確認兩者的 `battle_id`、地圖尺寸、座標、角色和觸發條件一致。發佈後執行 `npm run sync:campaign-data` 更新快照，並驗證 parser、戰鬥流程與地圖顯示：

```bash
npm test
npm run typecheck
npm run lint
npm run format:check
npm run test:e2e
```

主要程式與回歸測試：[戰役載入器](../src/turnbased-game-loader.js)、[戰役入口](../src/turnbased-game.js)、[Script／Map parser](../src/exodus/scriptLoader.ts)、[戰鬥邏輯](../src/exodus/battle.ts)、[地圖格線資料](../src/exodus/mapData.ts)、[戰役單元測試](../tests/turnbased-game.test.js)、[故事模式與地圖端對端測試](../tests/e2e/map-flow.e2e.ts)。
