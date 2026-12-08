# 網站改善建議（Feedback）

主選單的「改善建議」由 Netlify Forms 的 `site-feedback` 表單接收。完成下方設定後，每筆經 Netlify 驗證的新提交會自動新增至 Google 試算表的 `Feedback` 分頁。Netlify 仍保留原始提交，原有的電郵通知不受影響。

## Google Sheets `Feedback` 工作表

| 欄位 | 用途 |
| --- | --- |
| `created_at` | 提交時間，建議保留時區。 |
| `message` | 用家輸入的建議或問題，以純文字保存。 |
| `photo_url` | Netlify 上傳照片的連結；沒有附圖時留空。 |
| `category` | Netlify 表單提交的模式分類；未選擇時留空。 |
| `submission_id` | Netlify 提交 ID；用於避免重複寫入，請勿修改。 |

請限制試算表的存取權限，不要發布 `Feedback` 為 CSV，也不要將內容同步到網站的離線快照。若主試算表已公開分享，請用獨立的私人試算表；新增分頁不會隔離整份試算表的分享權限。

### 透過 Apps Script 更新主試算表

1. 在私人試算表建立名為 `Feedback` 的分頁。第一次收到回饋時，腳本會在空白分頁自動建立上述五個欄位標題；如果已有標題，必須依序與表格完全一致。
2. 建立**獨立**的 Google Apps Script 專案，貼上 [`feedback-sheet.gs`](../scripts/feedback-sheet.gs)，不要覆蓋既有的 FAQ 或主試算表腳本。不需要新增進階服務；程式使用 Apps Script 內建的 `SpreadsheetApp`。
3. 在 Apps Script 的「專案設定 → 指令碼屬性」設定 `FEEDBACK_SPREADSHEET_ID`（試算表網址中 `/d/` 和下一個 `/` 之間的 ID），以及 `MAPBIBLE_FEEDBACK_TOKEN`（獨立的高強度隨機密鑰，至少 32 字元）。使用有權編輯試算表的帳戶，將腳本部署為網頁應用程式：**執行身分：我**、**存取權：所有人**。這讓 Netlify 能呼叫腳本；腳本只接受帶有正確密鑰的寫入請求，試算表本身不必也不應公開。複製部署後的 `/exec` 網址。
4. 在 Netlify 的正式環境新增兩個 **Functions** 環境變數：`MAPBIBLE_FEEDBACK_SCRIPT_URL`（上述 `/exec` 網址）和 `MAPBIBLE_FEEDBACK_TOKEN`（與指令碼屬性相同）。不要加 `VITE_` 前綴，也不要把密鑰提交至 Git。確認 **Forms → Form detection** 已啟用，然後重新部署網站。[`submission-created.mjs`](../netlify/functions/submission-created.mjs) 會自動接收 Netlify 事件，不必另設 webhook。
5. 到正式網站提交一筆不含私人資料的測試回饋。確認 **Forms → site-feedback** 收到回饋，且試算表新增一列；有附圖時再確認照片連結可開啟。

如果 Netlify 有收到但試算表沒有新增資料，請確認最新網站部署包含 `submission-created.mjs`、Netlify 的兩個 `MAPBIBLE_FEEDBACK_*` Functions 環境變數已設定且重新部署，並查看 `submission-created` 函式日誌和 Apps Script 的「執行作業」。同步不會補匯舊提交；失敗的提交仍可在 Netlify 查閱，必要時手動補入。這與網站的 `npm run sync:data` 無關。
