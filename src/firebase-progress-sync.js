const CLOUD_PROGRESS_SCHEMA_VERSION = 1;
const READING_PROGRESS_VERSION = 5;
const READING_PROGRESS_STORAGE_KEY = 'mapbible-reading-progress';
const AUTH_CHOICE_STORAGE_KEY = 'mapbible-auth-choice';
const LOCAL_CONFLICT_BACKUP_KEY = 'mapbible-reading-progress-local-backup';
const MIN_CLOUD_WRITE_INTERVAL_MS = 60_000;

const firebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() || '',
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || '',
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() || '',
    appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim() || ''
};
globalThis.__MAPBIBLE_FIREBASE_CONFIG__ = firebaseConfig;

const isLocalhost = typeof window !== 'undefined' &&
    (window.location?.hostname === 'localhost' || window.location?.hostname === '127.0.0.1');
if (isLocalhost) {
    globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
}

const DEFAULT_FIREBASE_AI_MODEL = 'gemini-3.5-flash-lite';
let firebaseAiModelPromise = null;
let appCheckInitialized = false;

async function ensureAppCheckInitialized(app) {
    if (appCheckInitialized) {
        return;
    }
    const recaptchaKey = import.meta.env.VITE_FIREBASE_APPCHECK_RECAPTCHA_KEY?.trim() || '';
    if (!isLocalhost && !recaptchaKey) {
        throw new Error('Firebase App Check requires VITE_FIREBASE_APPCHECK_RECAPTCHA_KEY outside localhost.');
    }
    const appCheckSdk = await import('firebase/app-check');
    appCheckSdk.initializeAppCheck(app, {
        provider: new appCheckSdk.ReCaptchaEnterpriseProvider(recaptchaKey || 'debug-placeholder'),
        isTokenAutoRefreshEnabled: true
    });
    appCheckInitialized = true;
}

async function getFirebaseAiModelForChat(systemInstruction) {
    if (!firebaseAiModelPromise) {
        firebaseAiModelPromise = (async () => {
            if (!Object.values(firebaseConfig).every(value => value.length > 0)) {
                throw new Error('Firebase AI Logic is not configured.');
            }
            const [appSdk, aiSdk] = await Promise.all([
                import('firebase/app'),
                import('firebase/ai')
            ]);
            const app = appSdk.getApps().find(existingApp => existingApp.name === 'mapbible-progress') ||
                appSdk.initializeApp(firebaseConfig, 'mapbible-progress');
            await ensureAppCheckInitialized(app);
            const ai = aiSdk.getAI(app, {
                backend: new aiSdk.GoogleAIBackend()
            });
            const modelName = import.meta.env.VITE_FIREBASE_AI_MODEL?.trim() || DEFAULT_FIREBASE_AI_MODEL;
            return {
                modelName,
                model: aiSdk.getGenerativeModel(ai, {
                    model: modelName,
                    systemInstruction,
                    generationConfig: {
                        temperature: 0.3,
                        maxOutputTokens: 1_600
                    }
                })
            };
        })().catch(error => {
            firebaseAiModelPromise = null;
            throw error;
        });
    }
    return firebaseAiModelPromise;
}

globalThis.__MAPBIBLE_FIREBASE_AI_GENERATE__ = async ({ userPrompt, history, systemInstruction }) => {
    const { model, modelName } = await getFirebaseAiModelForChat(systemInstruction);
    const chat = model.startChat({ history: Array.isArray(history) ? history : [] });
    const result = await chat.sendMessage(userPrompt);
    const answer = result.response.text();
    if (typeof answer !== 'string' || !answer.trim()) {
        throw new Error('Firebase AI Logic returned no answer.');
    }
    return {
        answer: answer.trim().slice(0, 8_000),
        model: modelName
    };
};

const signInButton = document.getElementById('progressGoogleSignIn');
const signOutButton = document.getElementById('progressGoogleSignOut');
const cloudStatus = document.getElementById('progressCloudStatus');
const signInDialog = document.getElementById('progressSignInDialog');
const entrySignInButton = document.getElementById('progressEntrySignIn');
const entryGuestButton = document.getElementById('progressEntryGuest');
const entryStatus = document.getElementById('progressEntryStatus');

let auth;
let database;
let firebaseApp;
let firebaseAppSdk;
let firebaseAuthSdk;
let firebaseFirestoreSdk;
let firestoreSdkPromise;
let signedInUser = null;
let pendingProgress = null;
let pendingWriteTimer = null;
let lastCloudWriteAt = 0;
let writeInProgress = false;
let syncReady = false;

function notifyCloudSyncState() {
    if (typeof window.dispatchEvent !== 'function' || typeof CustomEvent !== 'function') return;
    window.dispatchEvent(new CustomEvent('mapbible:cloud-sync-state', {
        detail: getCloudSyncState()
    }));
}

function getCloudSyncState() {
    return {
        signedIn: Boolean(signedInUser),
        email: signedInUser?.email || '',
        statusText: cloudStatus?.textContent || '',
        configured: Object.values(firebaseConfig).every(value => value.length > 0)
    };
}

function setCloudStatus(message, state = 'info') {
    if (cloudStatus) {
        cloudStatus.textContent = message;
        cloudStatus.dataset.state = state;
    }
    const syncControls = document.getElementById('progressSyncControls');
    if (syncControls) syncControls.hidden = !message;
    if (signInButton) {
        if (signedInUser && state === 'success') {
            signInButton.hidden = true;
            signInButton.style.display = 'none';
        } else if (!signedInUser) {
            signInButton.hidden = false;
            signInButton.style.display = '';
        }
    }
    notifyCloudSyncState();
}

function formatFirebaseError(error) {
    const code = typeof error?.code === 'string' ? error.code : '';
    if (code === 'auth/configuration-not-found') {
        return 'Firebase Authentication 尚未在目前設定的專案中完成啟用，或 Firebase 網頁設定值並非來自同一專案。請在 Firebase Console 啟用 Authentication，並確認 Google 登入提供者已啟用；同時核對 Netlify 的 API key、Auth domain、Project ID 和 App ID 都來自該 Firebase 專案。';
    }
    if (code === 'unavailable') {
        return 'Firestore 目前無法連線。請確認 Firebase 專案已建立 Cloud Firestore 的 (default) 資料庫，並檢查網路或瀏覽器擴充功能是否封鎖 firestore.googleapis.com；完成設定或網路恢復後，重新載入頁面。讀經進度仍保存在此裝置。';
    }
    const message = typeof error?.message === 'string'
        ? error.message
        : '請檢查網路、Firebase 設定及 Firestore 規則。';
    return `Google 雲端同步失敗${code ? `（${code}）` : ''}：${message}`;
}

function reportFirebaseError(context, error) {
    console.error(context, error);
    setCloudStatus(formatFirebaseError(error), 'error');
}

function isValidProgressSnapshot(progress) {
    if (!progress || ![3, 4, READING_PROGRESS_VERSION].includes(progress.version) ||
        !Array.isArray(progress.completed) || !Array.isArray(progress.rewarded) ||
        !Array.isArray(progress.unlockedAchievements) ||
        ((progress.version === 4 || progress.version === READING_PROGRESS_VERSION) &&
            !Array.isArray(progress.rewardedAchievements))) {
        return false;
    }
    const rewardedAchievements = progress.rewardedAchievements || progress.unlockedAchievements;

    const integerFields = [
        'tokens', 'seeds', 'wood', 'stone', 'silver', 'gold',
        'houseLevel', 'villagers', 'activeSeconds', 'tokenSeconds', 'seedSeconds'
    ];
    if (integerFields.some(field => !Number.isSafeInteger(progress[field]) || progress[field] < 0)) {
        return false;
    }

    if (progress.upgrades !== undefined) {
        if (!progress.upgrades || typeof progress.upgrades !== 'object') return false;
        for (const key of ['garden', 'grove', 'lumberyard', 'walls', 'plaza', 'treasury']) {
            const val = progress.upgrades[key];
            if (val !== undefined && (!Number.isSafeInteger(val) || val < 0 || val > 3)) {
                return false;
            }
        }
    }
    if (progress.unlockedFigures !== undefined &&
        (!Array.isArray(progress.unlockedFigures) ||
            !progress.unlockedFigures.every(id => typeof id === 'string'))) {
        return false;
    }
    if (progress.rewardedFigures !== undefined &&
        (!Array.isArray(progress.rewardedFigures) ||
            !progress.rewardedFigures.every(id => typeof id === 'string'))) {
        return false;
    }
    if (progress.lastActiveTimestamp !== undefined &&
        (!Number.isSafeInteger(progress.lastActiveTimestamp) || progress.lastActiveTimestamp < 0)) {
        return false;
    }

    return progress.houseLevel < 5 &&
        progress.villagers >= 1 && progress.villagers <= 14 &&
        progress.completed.every(key => typeof key === 'string') &&
        progress.rewarded.every(key => typeof key === 'string') &&
        progress.unlockedAchievements.every(id => typeof id === 'string') &&
        rewardedAchievements.every(id => typeof id === 'string');
}

function hasMeaningfulProgress(progress) {
    return progress.completed.length > 0 ||
        progress.rewarded.length > 0 ||
        progress.unlockedAchievements.length > 0 ||
        (progress.rewardedAchievements?.length || 0) > 0 ||
        (progress.unlockedFigures?.length || 0) > 0 ||
        ['tokens', 'seeds', 'wood', 'stone', 'silver', 'gold', 'activeSeconds'].some(
            field => progress[field] > 0
        ) ||
        Object.values(progress.upgrades || {}).some(level => level > 0) ||
        progress.houseLevel > 0 ||
        progress.villagers > 1;
}

function stableProgressSignature(progress) {
    return JSON.stringify({
        completed: [...progress.completed].sort(),
        rewarded: [...progress.rewarded].sort(),
        unlockedAchievements: [...progress.unlockedAchievements].sort(),
        rewardedAchievements: [
            ...(progress.rewardedAchievements || progress.unlockedAchievements)
        ].sort(),
        unlockedFigures: [...(progress.unlockedFigures || [])].sort(),
        upgrades: {
            garden: progress.upgrades?.garden || 0,
            grove: progress.upgrades?.grove || 0,
            lumberyard: progress.upgrades?.lumberyard || 0,
            walls: progress.upgrades?.walls || 0,
            plaza: progress.upgrades?.plaza || 0,
            treasury: progress.upgrades?.treasury || 0
        },
        wood: progress.wood,
        stone: progress.stone,
        silver: progress.silver,
        gold: progress.gold,
        houseLevel: progress.houseLevel,
        villagers: progress.villagers
    });
}

function mergeActivityProgress(localProgress, cloudProgress) {
    const rewardedAchievements = new Set([
        ...(localProgress.rewardedAchievements || localProgress.unlockedAchievements),
        ...(cloudProgress.rewardedAchievements || cloudProgress.unlockedAchievements)
    ]);
    return {
        ...cloudProgress,
        version: READING_PROGRESS_VERSION,
        unlockedAchievements: [...localProgress.unlockedAchievements],
        rewardedAchievements: [...rewardedAchievements],
        tokens: Math.max(localProgress.tokens, cloudProgress.tokens),
        seeds: Math.max(localProgress.seeds, cloudProgress.seeds),
        activeSeconds: Math.max(localProgress.activeSeconds, cloudProgress.activeSeconds),
        tokenSeconds: Math.max(localProgress.tokenSeconds, cloudProgress.tokenSeconds),
        seedSeconds: Math.max(localProgress.seedSeconds, cloudProgress.seedSeconds)
    };
}

function snapshotsEqual(first, second) {
    return JSON.stringify(first) === JSON.stringify(second);
}

function currentProgressReference(userId) {
    return firebaseFirestoreSdk.doc(database, 'users', userId, 'progress', 'current');
}

async function writeProgress(user, progress) {
    await firebaseFirestoreSdk.setDoc(currentProgressReference(user.uid), {
        schemaVersion: CLOUD_PROGRESS_SCHEMA_VERSION,
        progress,
        updatedAt: firebaseFirestoreSdk.serverTimestamp()
    });
    lastCloudWriteAt = Date.now();
}

function schedulePendingWrite() {
    if (pendingWriteTimer !== null) {
        window.clearTimeout(pendingWriteTimer);
        pendingWriteTimer = null;
    }
    if (!signedInUser || !syncReady || !pendingProgress || !firebaseFirestoreSdk || writeInProgress) return;

    const wait = Math.max(1000, MIN_CLOUD_WRITE_INTERVAL_MS - (Date.now() - lastCloudWriteAt));
    pendingWriteTimer = window.setTimeout(() => {
        pendingWriteTimer = null;
        void flushPendingWrite();
    }, wait);
}

async function flushPendingWrite() {
    if (!signedInUser || !syncReady || !pendingProgress || !firebaseFirestoreSdk || writeInProgress) return;
    const user = signedInUser;
    const snapshot = pendingProgress;
    pendingProgress = null;
    writeInProgress = true;
    let writeSucceeded = false;

    try {
        await writeProgress(user, snapshot);
        writeSucceeded = true;
        setCloudStatus(`已同步至 Google 帳戶 ${user.email || ''}。`, 'success');
    } catch (error) {
        pendingProgress = pendingProgress || snapshot;
        reportFirebaseError('無法同步讀經進度：', error);
    } finally {
        writeInProgress = false;
        if (pendingProgress && writeSucceeded) schedulePendingWrite();
    }
}

function queueProgressWrite(progress) {
    if (!isValidProgressSnapshot(progress)) {
        const error = new Error('本機讀經進度資料格式無效，已暫停雲端同步。');
        reportFirebaseError('讀經進度格式驗證失敗：', error);
        return;
    }
    if (!signedInUser) return;
    pendingProgress = progress;
    if (syncReady) schedulePendingWrite();
}

function clearPendingWrite() {
    pendingProgress = null;
    if (pendingWriteTimer !== null) {
        window.clearTimeout(pendingWriteTimer);
        pendingWriteTimer = null;
    }
}

function updateEntryDialog() {
    if (!signInDialog?.open) return;
    entrySignInButton.disabled = !auth;
    const { configured, statusText } = getCloudSyncState();
    entryStatus.textContent = !configured
        ? '此網站尚未設定雲端同步。你仍可將進度保存在此裝置。'
        : statusText || (!auth ? '正在準備 Google 登入…' : '');
}

function showEntryDialog() {
    if (!signInDialog || signInDialog.open || signedInUser) return;
    try {
        if (localStorage.getItem(AUTH_CHOICE_STORAGE_KEY)) return;
    } catch (error) {
        reportFirebaseError('無法讀取登入偏好：', error);
    }
    return new Promise(resolve => {
        signInDialog.addEventListener('close', resolve, { once: true });
        signInDialog.showModal();
        updateEntryDialog();
    });
}

function closeEntryDialog() {
    if (signInDialog?.open) signInDialog.close();
}

function saveLocalConflictBackup(progress) {
    localStorage.setItem(LOCAL_CONFLICT_BACKUP_KEY, JSON.stringify({
        savedAt: new Date().toISOString(),
        progress
    }));
}

function rememberAuthChoice(choice) {
    try {
        localStorage.setItem(AUTH_CHOICE_STORAGE_KEY, choice);
    } catch (error) {
        reportFirebaseError('無法儲存登入偏好：', error);
    }
}

async function ensureFirestoreSdk() {
    if (!firestoreSdkPromise) {
        firestoreSdkPromise = import('firebase/firestore')
            .then(sdk => {
                firebaseFirestoreSdk = sdk;
                database = sdk.getFirestore(firebaseApp);
                return sdk;
            })
            .catch(error => {
                firestoreSdkPromise = null;
                throw error;
            });
    }
    return firestoreSdkPromise;
}

async function archiveCloudProgress(user, progress) {
    const backupReference = firebaseFirestoreSdk.doc(
        firebaseFirestoreSdk.collection(database, 'users', user.uid, 'progressBackups')
    );
    await firebaseFirestoreSdk.setDoc(backupReference, {
        schemaVersion: CLOUD_PROGRESS_SCHEMA_VERSION,
        progress,
        updatedAt: firebaseFirestoreSdk.serverTimestamp()
    });
}

function formatConflictTimestamp(value) {
    if (!value) return '未知';
    try {
        const date = typeof value.toDate === 'function' ? value.toDate() : new Date(value);
        if (Number.isNaN(date.getTime())) return '未知';
        return date.toLocaleString('zh-HK', { hour12: false });
    } catch {
        return '未知';
    }
}

function formatProgressConflictSummary(label, progress, fallbackUpdatedAt = null) {
    const updatedText = formatConflictTimestamp(
        fallbackUpdatedAt || progress?.lastActiveTimestamp || progress?.updatedAt || progress?.savedAt
    );
    const completedCount = Array.isArray(progress?.completed) ? progress.completed.length : 0;
    const food = Number(progress?.tokens ?? 0);
    const water = Number(progress?.seeds ?? 0);
    const wood = Number(progress?.wood ?? 0);
    const stone = Number(progress?.stone ?? 0);
    const silver = Number(progress?.silver ?? 0);
    const gold = Number(progress?.gold ?? 0);
    const houseLevel = Number(progress?.houseLevel ?? 0) + 1;
    const villagers = Number(progress?.villagers ?? 1);
    const figuresCount = Array.isArray(progress?.unlockedFigures) ? progress.unlockedFigures.length : 0;
    return (
        `【${label}】\n` +
        `• 更新時間：${updatedText}\n` +
        `• 已讀章節：${completedCount} / 1,189 章｜聖殿階段 ${houseLevel}/5｜村民 ${villagers}｜人物 ${figuresCount}/9\n` +
        `• 資源：食物 ${food}｜活水 ${water}｜木材 ${wood}｜石材 ${stone}｜他連得 ${silver}｜金幣 ${gold}`
    );
}

async function resolveProgressConflict(user, localProgress, cloudProgress, cloudUpdatedAt = null) {
    clearPendingWrite();
    const useCloudProgress = window.confirm(
        '此裝置與 Google 帳戶各有不同進度。\n\n' +
        `${formatProgressConflictSummary('Google 雲端進度', cloudProgress, cloudUpdatedAt)}\n\n` +
        `${formatProgressConflictSummary('此裝置本機進度', localProgress)}\n\n` +
        '按「確定」採用 Google 雲端進度，並先將此裝置的進度備份在本機。\n' +
        '按「取消」採用此裝置的進度，並先將原雲端進度備份到 Firebase。'
    );

    if (useCloudProgress) {
        saveLocalConflictBackup(localProgress);
        window.mapBibleProgress.applyCloudSnapshot(cloudProgress);
        setCloudStatus('已載入 Google 雲端進度；原本的本機進度已備份。', 'success');
        return;
    }

    await archiveCloudProgress(user, cloudProgress);
    await writeProgress(user, localProgress);
    setCloudStatus('已採用此裝置的進度；原雲端進度已備份至 Firebase。', 'success');
}

async function loadOrCreateCloudProgress(user) {
    await ensureFirestoreSdk();
    const bridge = window.mapBibleProgress;
    if (!bridge) throw new Error('讀經進度模組尚未就緒。');

    const progressDocument = await firebaseFirestoreSdk.getDoc(currentProgressReference(user.uid));
    const localProgress = bridge.getSnapshot();
    if (!localProgress) {
        throw new Error(bridge.getStorageError() || '本機進度無法讀取，為避免覆寫而暫停同步。');
    }
    if (!isValidProgressSnapshot(localProgress)) {
        throw new Error('本機讀經進度資料格式無效，已暫停雲端同步。');
    }

    if (!progressDocument.exists()) {
        await writeProgress(user, localProgress);
        setCloudStatus('已將此裝置的讀經進度備份至 Google。', 'success');
        return;
    }

    const cloudRecord = progressDocument.data();
    if (cloudRecord.schemaVersion !== CLOUD_PROGRESS_SCHEMA_VERSION ||
        !isValidProgressSnapshot(cloudRecord.progress)) {
        throw new Error('Google 雲端進度格式不受支援；本機資料未變更。');
    }

    const cloudProgress = cloudRecord.progress;
    if (!hasMeaningfulProgress(localProgress)) {
        bridge.applyCloudSnapshot(cloudProgress);
        setCloudStatus('已從 Google 帳戶載入讀經進度。', 'success');
        return;
    }

    if (stableProgressSignature(localProgress) === stableProgressSignature(cloudProgress)) {
        const mergedProgress = mergeActivityProgress(localProgress, cloudProgress);
        if (!snapshotsEqual(mergedProgress, cloudProgress)) {
            bridge.applyCloudSnapshot(mergedProgress);
            await writeProgress(user, mergedProgress);
        }
        setCloudStatus('Google 帳戶的讀經進度已同步。', 'success');
        return;
    }

    await resolveProgressConflict(user, localProgress, cloudProgress, cloudRecord.updatedAt);
}

function updateAuthControls(user) {
    if (signInButton) signInButton.hidden = Boolean(user);
    if (signOutButton) signOutButton.hidden = !user;
    notifyCloudSyncState();
}

async function beginGoogleSignIn() {
    if (!auth) {
        setCloudStatus('Google 登入尚未就緒；進度仍保存在此裝置。', 'error');
        return;
    }
    const provider = new firebaseAuthSdk.GoogleAuthProvider();
    try {
        setCloudStatus('正在開啟 Google 登入…');
        await firebaseAuthSdk.signInWithPopup(auth, provider);
        closeEntryDialog();
    } catch (error) {
        if (error?.code === 'auth/popup-closed-by-user') {
            setCloudStatus('登入視窗已關閉；進度仍保存在此裝置。');
            return;
        }
        if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment'].includes(error?.code)) {
            try {
                setCloudStatus('此瀏覽器無法使用登入彈出視窗，正在改用頁面跳轉…');
                await firebaseAuthSdk.signInWithRedirect(auth, provider);
                return;
            } catch (redirectError) {
                reportFirebaseError('Google 登入失敗：', redirectError);
                return;
            }
        }
        reportFirebaseError('Google 登入失敗：', error);
    }
}

function continueAsGuest() {
    try {
        localStorage.setItem(AUTH_CHOICE_STORAGE_KEY, 'guest');
    } catch (error) {
        reportFirebaseError('無法儲存訪客模式選擇：', error);
        closeEntryDialog();
        return;
    }
    closeEntryDialog();
    if (auth) setCloudStatus('');
}

async function signOutOfGoogle() {
    try {
        rememberAuthChoice('guest');
        await firebaseAuthSdk.signOut(auth);
        setCloudStatus('已登出 Google；進度仍保留在此裝置。');
    } catch (error) {
        reportFirebaseError('Google 登出失敗：', error);
    }
}

async function initializeCloudSync() {
    const requiredConfig = Object.values(firebaseConfig);
    const configured = requiredConfig.every(value => value.length > 0);
    if (!configured) {
        if (signInButton) signInButton.disabled = true;
        setCloudStatus('Google 雲端同步尚未設定。請依 docs/2. firebase-setup.md 設定。');
        return;
    }

    try {
        [firebaseAppSdk, firebaseAuthSdk] = await Promise.all([
            import('firebase/app'),
            import('firebase/auth')
        ]);
        firebaseApp = firebaseAppSdk.getApps().find(existingApp => existingApp.name === 'mapbible-progress') ||
            firebaseAppSdk.initializeApp(firebaseConfig, 'mapbible-progress');
        auth = firebaseAuthSdk.getAuth(firebaseApp);
        notifyCloudSyncState();

        signInButton?.addEventListener('click', beginGoogleSignIn);
        signOutButton?.addEventListener('click', signOutOfGoogle);
        let redirectError = null;
        try {
            await firebaseAuthSdk.getRedirectResult(auth);
        } catch (error) {
            redirectError = error;
        }
        window.addEventListener('mapbible:reading-progress-saved', event => {
            queueProgressWrite(event.detail);
        });
        window.addEventListener('mapbible:reading-progress-reset', event => {
            queueProgressWrite(event.detail);
            if (!signedInUser || !syncReady || writeInProgress) return;
            if (pendingWriteTimer !== null) {
                window.clearTimeout(pendingWriteTimer);
                pendingWriteTimer = null;
            }
            void flushPendingWrite();
        });
        window.addEventListener('online', () => {
            if (pendingProgress) schedulePendingWrite();
        });
        window.addEventListener('pagehide', () => {
            if (pendingProgress) schedulePendingWrite();
        });

        firebaseAuthSdk.onAuthStateChanged(auth, async user => {
            if (signedInUser?.uid && signedInUser.uid !== user?.uid) {
                clearPendingWrite();
                lastCloudWriteAt = 0;
            }
            signedInUser = user;
            syncReady = false;
            updateAuthControls(user);
            if (!user) {
                clearPendingWrite();
                if (redirectError) {
                    reportFirebaseError('Google 登入失敗：', redirectError);
                } else {
                    setCloudStatus('');
                }
                return;
            }

            closeEntryDialog();
            rememberAuthChoice('google');
            setCloudStatus(`已登入 ${user.email || 'Google 帳戶'}，正在讀取雲端進度…`);
            try {
                await loadOrCreateCloudProgress(user);
                syncReady = true;
                if (pendingProgress) schedulePendingWrite();
            } catch (error) {
                reportFirebaseError('讀取或初始化 Google 讀經進度失敗：', error);
            }
        });
    } catch (error) {
        reportFirebaseError('無法載入 Firebase 雲端同步功能：', error);
    }
}

window.mapBibleCloudSync = {
    signIn: beginGoogleSignIn,
    signOut: signOutOfGoogle,
    getState: getCloudSyncState,
    showEntryDialog
};

document.addEventListener('DOMContentLoaded', () => {
    entrySignInButton?.addEventListener('click', beginGoogleSignIn);
    entryGuestButton?.addEventListener('click', continueAsGuest);
    signInDialog?.addEventListener('cancel', event => {
        event.preventDefault();
        continueAsGuest();
    });
    window.addEventListener('mapbible:cloud-sync-state', updateEntryDialog);
    initializeCloudSync();
});
