# 後續實作清單 / Follow-up Implementation

本清單僅保留尚待確認或未完成的外部部署、授權與長期架構評估事項；程式庫內已完成項目已移出本清單，並整理於 [`README.md`](./README.md) 與 [`docs/0. Optimization.md`](docs/0.%20Optimization.md)。

## 尚待完成或確認

### 正式部署與更新

- [ ] 在 Netlify 確認網站已連結正確 GitHub 儲存庫及部署分支。
- [ ] 推送變更並確認 Netlify 自動建置、發布成功；檢查正式網站的頁面、譯本、參照資料與 Service Worker。
- [ ] 在正式網站驗證 Service Worker 安裝、重新連線更新及舊版快取保留。程式庫測試已模擬失敗更新，但不能代替正式環境驗證。
- [ ] 重新檢查目前公開網站的首頁、`/service-worker.js`、各份參照資料快照及 Service Worker 更新；先前的 HTTP 狀態可能已過時。
- [ ] 決定 Google Sheets 更新是否需要觸發 Netlify 建置。現況可由執行中的網站線上同步；`npm run sync:data` 則需另行執行後重新發布。

### 內容來源與授權（2026-12-30 盤點清單）

| 檔案 | 內容 | 授權風險初步判斷 | 建議後續確認 |
| --- | --- | --- | --- |
| `json/kjv.json` | King James Version (1769) | 🟢 公有領域（美國／多數地區） | 確認來源儲存庫無額外附加條款 |
| `json/bbe.json` | Bible in Basic English (1949/1965) | 🟢 公有領域 | 補上來源出處標示 |
| `json/web.json` | World English Bible | 🟢 公有領域 | 補上官方出處（ebible.org） |
| `json/cuv.json` | 和合本（1919） | 🟢 1919 傳統版屬公有領域 | 確認未混入 1988 新標點和合本受保護標點或註釋 |
<<<<<<< Updated upstream
=======
| `json/ncv.json` | **新譯本（NCV）** | 🟢 **已移除**（2027-01-02） | 已自儲存庫與執行期資產移除 |
>>>>>>> Stashed changes
| `json/wlc.json` / `wlc-strongs-map.json` | Westminster Leningrad Codex + Strong's | 🟡 依資料集版本（多為 CC BY 4.0 / 公有領域） | 確認來源專案與必要署名文字 |
| `json/ognt.json` / `ognt-strongs-map.json` | OpenGNT + Strong's | 🟡 多為 CC BY-SA 4.0 | 確認版本並在「鳴謝」加上對應 CC BY-SA 署名 |
| `json/strongs-lexicon.json` / `translation.json` | Strong's 字典與繁中詞彙 | 🟡 依來源專案授權 | 確認來源與再散布條款 |

<<<<<<< Updated upstream
- [x] 已自公開儲存庫、建置腳本與前端譯本清單移除受版權保護之 `json/ncv.json`（新譯本），並於根目錄補上原始碼 MIT [`LICENSE`](./LICENSE)（附第三方資料／資產授權聲明）。
- [ ] 確認 Google Sheets 地點、旅程、族譜、地理勢力及聖經書卷信息資料的來源與使用授權，以及 `wlc`／`ognt`／`strongs` 資料集之最終署名文字。
- [ ] 確認地圖圖磚服務的使用條款。
=======
- [x] 已於 2027-01-02 自公開儲存庫與執行期資產移除受版權保護之 `json/ncv.json`（新譯本）；其餘譯本（CUV / KJV / BBE / WEB）仍待補齊來源出處標示。
- [ ] 確認 Google Sheets 地點、旅程、族譜、地理勢力及聖經書卷信息資料的來源與使用授權。
- [ ] 確認地圖圖磚服務的使用條款，並於釐清所有資料權利後為專案加入根目錄 `LICENSE`。目前不應在未確認來源及權利前宣稱資料或專案採用特定授權。
>>>>>>> Stashed changes

### 架構與效能改善

- [x] 清理未接線之 22 個 TypeScript 重寫死碼骨架（`src/modes/`、`src/stores/`、`src/components/*.ts` 等），保留實際執行期模組（`src/exodus/`、`ShareModal.tsx`、`GlbSpriteBaker.ts`）。
- [x] 將 `reports/`（24 MB 截圖與審計報表）移出 Git 版控並納入 `.gitignore`，並移除建置產物 `dist/` 中未使用的 26.86 MB ONNX WASM（執行期改由 jsDelivr CDN 按需載入）。
- [x] 於建置／同步階段將 6 份聖經譯本按書卷拆分為 `public/json/books/<version>/<bookId>.json`，讀經與 CUV↔KJV 錨點比對改為按單一書卷按需載入（約 60 KB／卷），同時保留完整譯本供全經搜尋、題庫與離線下載回退。
- [ ] 地圖目前已有簡化 Natural Earth 50m/10m 離線國界底圖，但詳細道路與地名圖磚仍依賴外部 OpenStreetMap 服務。若日後需要完整街道級離線圖磚，需另行評估儲存空間、資料更新與允許離線快取的圖磚來源條款。

## 最新驗證結果

- 2026-12-30：`npm run typecheck`、`npm run lint`（`.ts` + `.tsx`）、`npm run format:check`、`npm test`、`npm run build` 全數通過；PR #6 與 PR #7 皆已通過 GitHub Actions CI（Node 24）與 Netlify Deploy Preview。
- `npm run test:e2e`、`npm run typecheck`、`npm run lint`、`npm run format:check`：部署或執行程式碼變更後再跑完整檢查。
- `netlify.toml` 已設定建置指令、安全標頭與 Service Worker `no-cache`；正式網站的部署狀態可由 Netlify 主控台確認。

---

## English

This checklist tracks only the remaining external deployment, licensing, and long-term architectural evaluation items; completed repository work has been removed from this list and documented in [`README.md`](./README.md) and [`docs/0. Optimization.md`](docs/0.%20Optimization.md).

### Remaining or Unverified

#### Production Deployment and Updates

- [ ] Confirm in Netlify that the site is linked to the correct GitHub repository and deployment branch.
- [ ] Push the changes and verify that Netlify automatically builds and publishes them. Check the live page, translations, reference data, and Service Worker.
- [ ] Verify Service Worker installation, reconnect updates, and cache preservation on the live site. The repository test simulates a failed update but cannot replace production verification.
- [ ] Recheck the current public homepage, `/service-worker.js`, reference-data snapshots, and Service Worker updates; earlier HTTP status results may be stale.
- [ ] Decide whether Google Sheets changes should trigger a Netlify build. The current site can synchronize online at runtime; `npm run sync:data` must be run separately and followed by a deployment to publish updated snapshots.

#### Content Sources and Licensing

- [x] Removed copyrighted `json/ncv.json` (NCV) from the repository, build sync, and reader options, and added an MIT [`LICENSE`](./LICENSE) for project source code (with a third-party data/asset notice).
- [ ] Confirm the actual sources and redistribution terms for the remaining public-domain / CC-BY translation and Strong's JSON files (see Chinese audit table above).
- [ ] Confirm the source and usage terms for the Google Sheets location, journey, family, geo-timeline, and Bible-information datasets.
- [ ] Confirm map-tile redistribution/offline caching terms (source code is MIT licensed under [`LICENSE`](./LICENSE); third-party datasets remain under their own licenses).

#### Architecture and Performance

- [ ] Decide whether to migrate the active JavaScript browser entry point to TypeScript incrementally. Existing TypeScript code passes type-checking but has not been integrated as a replacement runtime; migration should preserve map, journey, sphere, family, and Bible-reading behavior through regression tests.
- [x] Split Bible text JSON files per book during build/sync (`public/json/books/<version>/<bookId>.json`) and load single books on demand in `src/bible.js` (`loadBibleBookData`) with full-version fallback for offline caches and whole-Bible search.
- [ ] Simplified Natural Earth 50m/10m offline country-boundary basemaps are already bundled, while detailed road and place-label tiles still depend on the external OpenStreetMap service. Full street-level offline tiles remain an optional future evaluation covering storage, data updates, and a tile provider whose terms permit offline caching.

### Latest Validation

- 2026-12-07: `npm run build` succeeded (`dist/`); `npm run typecheck` passed; `npm test` passed all 112 of 112 cases (`0` failures).
- Run `npm run test:e2e`, `npm run typecheck`, `npm run lint`, and `npm run format:check` after runtime-code changes.
- `netlify.toml` sets the Netlify publish directory to `dist/`; the current production deployment still needs verification.
