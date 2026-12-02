# Google Sign-In and Progress Sync

## 中文設定步驟

讀經進度仍會即時儲存在本機瀏覽器。設定 Firebase 後，玩家可使用 Google 登入，將進度同步至 Firestore；首次登入會把本機進度上傳。若本機與雲端已有不同進度，程式會先備份未採用的一份，再請玩家選擇，不會默默覆寫。

### 你需要在 Firebase 完成的設定

1. 在 [Firebase Console](https://console.firebase.google.com/) 建立專案，並新增 Web app。
2. 複製 Web app 設定中的 API key、Auth domain、Project ID、App ID，填入專案根目錄的 `.env.local`。可先複製 `.env.example` 作為格式範本：

   ```dotenv
   VITE_FIREBASE_API_KEY=你的Firebase_Web_API_Key
   VITE_FIREBASE_AUTH_DOMAIN=你的專案.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=你的專案ID
   VITE_FIREBASE_APP_ID=你的Firebase_Web_App_ID
   ```

3. Firebase Console → **Authentication** → **Sign-in method**，啟用 **Google**，並設定支援電子郵件。
4. Authentication → **Settings** → **Authorized domains**，加入正式網站網域；本機測試需允許 `localhost` 和 `127.0.0.1`。
5. Firebase Console → **Firestore Database** → 建立資料庫，然後在 **Rules** 頁面發布本專案的 [`firestore.rules`](../firestore.rules)。規則只允許登入者讀寫自己 UID 下的進度文件與備份。
6. `.env.local` 已排除於 Git 追蹤。部署至 Netlify 時，請在網站的 **Environment variables** 設定同一組 `VITE_FIREBASE_*` 變數，再重新部署。Firebase 的 Authorized domains 亦須加入 Netlify 正式網域與自訂網域。
7. 重新啟動本機開發伺服器，再以 Google 登入測試。可用 `npm run dev:5500` 開啟本機網站；尚未設定 Firebase 時，訪客模式和本機進度仍可正常使用。

第一次設定 Firebase 時，應檢查 Google 登入同意畫面及專案支援電子郵件。此應用程式只使用 Google 帳戶登入識別，不會要求 Gmail 信箱內容權限。

Google Authentication 和 Firestore 有免付費方案／用量額度；是否免費取決於實際用量及 Firebase 當時的方案限制。上線前請在 Firebase Console 確認最新額度與計費規則。

### 同步與衝突處理

- 沒有登入時，資料照常保存在 `localStorage`；Firebase 未設定時也不會阻擋使用。
- 首次登入且帳戶沒有雲端文件時，上傳此裝置的進度；新裝置若沒有本機進度，則載入雲端資料。
- 兩端章節、建築或村民進度不同時，使用者可選擇採用哪一份。採用雲端時，本機舊進度會存於 `mapbible-reading-progress-local-backup`；採用本機時，舊雲端副本會存於 Firestore 的 `progressBackups` 子集合。
- 閱讀計時不會每十秒寫入雲端；同步採節流方式。Firestore 寫入失敗會顯示錯誤，進度仍留在本機並於後續同步機會重試。

## English setup

Reading progress continues to save locally. Once Firebase is configured, players can sign in with Google to sync progress through Firestore. The first sign-in uploads existing local progress. If both local and cloud copies have divergent reading/building progress, the app asks which copy to keep and backs up the other one first.

1. Create a project in the [Firebase Console](https://console.firebase.google.com/) and add a Web app.
2. Copy the Web app's API key, Auth domain, Project ID, and App ID into a root-level `.env.local` file. Use [`.env.example`](../.env.example) as the template.
3. In **Authentication → Sign-in method**, enable **Google** and configure the support email.
4. In **Authentication → Settings → Authorized domains**, add the production domain. Allow `localhost` and `127.0.0.1` for local testing.
5. Create a Firestore database and publish [`firestore.rules`](../firestore.rules) from the Firestore **Rules** page. The rules restrict each account to its own progress and backup documents.
6. Add the same `VITE_FIREBASE_*` values to Netlify's **Environment variables** and redeploy. Add the Netlify and custom domains to Firebase's authorized domains.
7. Restart the dev server and test with `npm run dev:5500`. Without Firebase configuration, guest mode and local progress continue to work.

Google sign-in uses account identity only; the app does not request access to Gmail messages. Google Authentication and Firestore have no-cost usage tiers, but actual charges depend on usage and Firebase's current limits. Verify current pricing in the Firebase Console before launch.

Local progress remains in the origin-scoped `localStorage` key `mapbible-reading-progress`, so normal site deployments and Service Worker updates do not erase it. Firebase is an additional account-based copy for cross-device sync and backup.
