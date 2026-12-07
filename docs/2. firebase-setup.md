# Google Sign-In and Progress Sync

## 中文設定步驟

讀經與聖城遊戲進度會即時儲存在本機瀏覽器，包括已讀章節、資源、建築、村民、人物、成就及小遊戲紀錄。設定 Firebase 後，玩家可使用 Google 登入，將進度同步至 Firestore；首次登入且帳戶沒有雲端進度時會把本機進度上傳。若本機與雲端資料不同，程式會先備份未採用的一份，再請玩家選擇，不會默默覆寫。

### 你需要在 Firebase 完成的設定

1. 在 [Firebase Console](https://console.firebase.google.com/) 建立專案，並新增 Web app。
2. 複製 Web app 設定中的 API key、Auth domain、Project ID、App ID，填入專案根目錄的 `.env.local`。可先複製 `.env.example` 作為格式範本：

   ```dotenv
   VITE_FIREBASE_API_KEY=你的Firebase_Web_API_Key
   VITE_FIREBASE_AUTH_DOMAIN=你的專案.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=你的專案ID
   VITE_FIREBASE_APP_ID=你的Firebase_Web_App_ID
   # 正式網站使用 reCAPTCHA Enterprise；本機開發會使用 App Check debug token
   VITE_FIREBASE_APPCHECK_RECAPTCHA_KEY=你的reCAPTCHA_Enterprise_site_key
   ```

3. Firebase Console → **Authentication** → **Sign-in method**，啟用 **Google**，並設定支援電子郵件。
4. Authentication → **Settings** → **Authorized domains**，加入正式網站網域；本機測試需允許 `localhost` 和 `127.0.0.1`。
5. Firebase Console → **Firestore Database** → 建立資料庫，然後在 **Rules** 頁面發布本專案的 [`firestore.rules`](../firestore.rules)。規則只允許登入者讀寫自己 UID 下的進度文件與備份。
6. `.env.local` 已排除於 Git 追蹤。部署至 Netlify 時，請在網站的 **Environment variables** 設定同一組 `VITE_FIREBASE_*` 變數，再重新部署。Firebase 的 Authorized domains 亦須加入 Netlify 正式網域與自訂網域。
7. 重新啟動本機開發伺服器，再以 Google 登入測試。可用 `npm run dev:5500` 開啟本機網站；尚未設定 Firebase 時，訪客模式和本機進度仍可正常使用。

第一次設定 Firebase 時，應檢查 Google 登入同意畫面及專案支援電子郵件。此應用程式只使用 Google 帳戶登入識別，不會要求 Gmail 信箱內容權限。

手機瀏覽器會先嘗試彈出式登入；若瀏覽器封鎖或不支援彈出視窗，程式會改用 Firebase 頁面跳轉。這種備援登入會在 Google 驗證後重新載入網站一次，Firebase 會接續處理登入結果，讀經資料仍保存在本機。

### Firebase 登入錯誤排查

若登入顯示 `auth/configuration-not-found` 或 `CONFIGURATION_NOT_FOUND`，表示 Firebase Authentication 找不到目前網頁設定所對應的登入設定。請先確認 Firebase Console 選取了正確專案，並完成 Authentication 初始化；接著在 **Authentication → Sign-in method** 啟用 **Google**、選擇支援電子郵件並儲存。再次核對 Netlify 中的 API key、Auth domain、Project ID、App ID 全部取自該專案的同一個 Web app。修改 Netlify 變數後，需觸發新的 production deploy，因為這些 `VITE_*` 值會在建置時嵌入前端。

若錯誤碼是 `auth/unauthorized-domain`，則另外到 **Authentication → Settings → Authorized domains** 加入 `mapbible.netlify.app`（以及實際使用的自訂網域）。

### Firebase AI App Check 401 排查

在 `localhost` 或 `127.0.0.1` 執行 Vite 時，App Check 會在第一次送出 AI 問題時啟用 debug provider。開啟瀏覽器開發者工具的 **Console**，找到 SDK 印出的 `AppCheck debug token: "..."`，將目前顯示的 token 註冊至 Firebase Console：**Security → App Check → Apps → 選擇 `VITE_FIREBASE_APP_ID` 對應的 Web app → ⋮ → Manage debug tokens**。註冊後重新載入網站再試。

Debug token 只適用於 `localhost` / `127.0.0.1`。在手機以 LAN IP、Vite tunnel 或正式網域開啟網站時，即使已在 Firebase Console 登記 token，也不會使用 debug provider；若看到「requires `VITE_FIREBASE_APPCHECK_RECAPTCHA_KEY` outside localhost」，請改用本機網址測試，或為該 Web app 設定 reCAPTCHA Enterprise site key。

若回應 `401` 或 `Firebase App Check token is invalid`，請確認註冊的是目前 Console 印出的完整 token，且註冊在相同 Firebase 專案及 Web app。debug token 會保存在目前瀏覽器設定檔中；換瀏覽器或設定檔時，SDK 會產生新的 token，需再註冊一次。請勿把 debug token 貼到原始碼、公開 issue 或 production 環境。

正式網站不使用 debug token。請在 Netlify **Environment variables** 設定 `VITE_FIREBASE_APPCHECK_RECAPTCHA_KEY` 為 Firebase App Check 中該 Web app 的 reCAPTCHA Enterprise site key，並重新部署。未設定此 key 時，聊天介面顯示「系統線路暫時繁忙」；詳細錯誤記錄在瀏覽器 Console。

若 Google 登入成功，但讀取進度出現 `unavailable` 或「client is offline」，請到 **Databases and storage → Firestore Database** 確認已建立 **(default)** Cloud Firestore 資料庫。建立後在 **Rules** 頁面發布 [`firestore.rules`](../firestore.rules)，再重新載入網站。若資料庫已存在，請確認目前網路或瀏覽器擴充功能沒有封鎖 `firestore.googleapis.com`；同步恢復前，讀經進度仍會保存在本機。

Google Authentication 和 Firestore 有免付費方案／用量額度；是否免費取決於實際用量及 Firebase 當時的方案限制。上線前請在 Firebase Console 確認最新額度與計費規則。

### 同步與衝突處理

- 沒有登入時，資料照常保存在 `localStorage`；Firebase 未設定時也不會阻擋使用。
- 首次登入且帳戶沒有雲端文件時，上傳此裝置的進度；新裝置若沒有本機進度，則載入雲端資料。
- 兩端章節、資源、建築或人物等進度不同時，使用者可選擇採用哪一份。採用雲端時，本機舊進度會存於 `mapbible-reading-progress-local-backup`；採用本機時，舊雲端副本會存於 Firestore 的 `progressBackups` 子集合。
- 閱讀計時不會每十秒寫入雲端；同步採節流方式。Firestore 寫入失敗會顯示錯誤，進度仍留在本機並於後續同步機會重試。

## English setup

Reading and city-game data continue to save locally, including completed chapters, resources, buildings, villagers, figures, achievements, and mini-game records. Once Firebase is configured, players can sign in with Google to sync progress through Firestore. The first sign-in uploads local progress if the account has no cloud copy. If local and cloud data differ, the app asks which copy to keep and backs up the other one first.

1. Create a project in the [Firebase Console](https://console.firebase.google.com/) and add a Web app.
2. Copy the Web app's API key, Auth domain, Project ID, and App ID into a root-level `.env.local` file. Use [`.env.example`](../.env.example) as the template.
3. In **Authentication → Sign-in method**, enable **Google** and configure the support email.
4. In **Authentication → Settings → Authorized domains**, add the production domain. Allow `localhost` and `127.0.0.1` for local testing.
5. Create a Firestore database and publish [`firestore.rules`](../firestore.rules) from the Firestore **Rules** page. The rules restrict each account to its own progress and backup documents.
6. Add the same `VITE_FIREBASE_*` values to Netlify's **Environment variables** and redeploy. Add the Netlify and custom domains to Firebase's authorized domains.
7. Restart the dev server and test with `npm run dev:5500`. Without Firebase configuration, guest mode and local progress continue to work.

Google sign-in uses account identity only; the app does not request access to Gmail messages. Google Authentication and Firestore have no-cost usage tiers, but actual charges depend on usage and Firebase's current limits. Verify current pricing in the Firebase Console before launch.

Mobile browsers try popup sign-in first. If a browser blocks or does not support popups, the app falls back to Firebase redirect sign-in. That fallback necessarily reloads the site once after Google authentication; Firebase then completes the sign-in and local reading data remains saved.

### Firebase sign-in troubleshooting

For `auth/configuration-not-found` or `CONFIGURATION_NOT_FOUND`, Firebase Authentication cannot find a sign-in configuration for the project used by the web app. In Firebase Console, select the matching project, initialize Authentication, then enable **Google** under **Authentication → Sign-in method**, choose a support email, and save. Verify that Netlify's API key, Auth domain, Project ID, and App ID all belong to the same Firebase project's Web app. Trigger a new production deploy after changing Netlify variables because `VITE_*` values are embedded at build time.

For `auth/unauthorized-domain`, add `mapbible.netlify.app` (and the actual custom domain, if used) under **Authentication → Settings → Authorized domains**.

### Firebase AI App Check 401 troubleshooting

When Vite runs on `localhost` or `127.0.0.1`, App Check enables its debug provider when the first AI question is sent. Open the browser developer tools **Console**, copy the current SDK message `AppCheck debug token: "..."`, then register it in Firebase Console: **Security → App Check → Apps → select the Web app matching `VITE_FIREBASE_APP_ID` → ⋮ → Manage debug tokens**. Reload the site after registration.

Debug tokens work only on `localhost` / `127.0.0.1`. Opening the site on a phone via a LAN IP, through a Vite tunnel, or on a production domain will not use the debug provider, even if the token is registered. For “requires `VITE_FIREBASE_APPCHECK_RECAPTCHA_KEY` outside localhost,” use the local URL or configure a reCAPTCHA Enterprise site key for that Web app.

For `401` or `Firebase App Check token is invalid`, verify that the complete current token is registered under the same Firebase project and Web app. The debug token is stored in the current browser profile; a different browser or profile generates a new token that must also be registered. Never put debug tokens in source control, public issues, or production builds.

Production does not use debug tokens. Set `VITE_FIREBASE_APPCHECK_RECAPTCHA_KEY` in Netlify **Environment variables** to the reCAPTCHA Enterprise site key registered for that Web app, then redeploy. Without this key, chat displays the generic notice “系統線路暫時繁忙”; the detailed error is logged in the browser Console.

If Google sign-in succeeds but loading progress returns `unavailable` or says the client is offline, open **Databases and storage → Firestore Database** and confirm that the **(default)** Cloud Firestore database has been created. Publish [`firestore.rules`](../firestore.rules) in its **Rules** tab, then reload the site. If the database already exists, check whether the network or a browser extension is blocking `firestore.googleapis.com`. Reading progress remains saved locally while sync is unavailable.

Local progress remains in the origin-scoped `localStorage` key `mapbible-reading-progress`, so normal site deployments and Service Worker updates do not erase it. Clearing site data or changing the site origin can still make the local copy unavailable. Firebase is an additional account-based copy for cross-device sync and backup.
