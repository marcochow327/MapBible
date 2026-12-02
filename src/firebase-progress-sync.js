const CLOUD_PROGRESS_SCHEMA_VERSION = 1;
const READING_PROGRESS_VERSION = 4;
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

const signInButton = document.getElementById('progressGoogleSignIn');
const signOutButton = document.getElementById('progressGoogleSignOut');
const cloudStatus = document.getElementById('progressCloudStatus');
const signInDialog = document.getElementById('progressSignInDialog');
const entrySignInButton = document.getElementById('progressEntrySignIn');
const entryGuestButton = document.getElementById('progressEntryGuest');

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

function setCloudStatus(message, state = 'info') {
    if (!cloudStatus) return;
    cloudStatus.textContent = message;
    cloudStatus.dataset.state = state;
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
    if (!progress || ![3, READING_PROGRESS_VERSION].includes(progress.version) ||
        !Array.isArray(progress.completed) || !Array.isArray(progress.rewarded) ||
        !Array.isArray(progress.unlockedAchievements) ||
        (progress.version === READING_PROGRESS_VERSION &&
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

    return progress.houseLevel < 5 &&
        progress.villagers >= 1 && progress.villagers <= 8 &&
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
        ['tokens', 'seeds', 'wood', 'stone', 'silver', 'gold', 'activeSeconds'].some(
            field => progress[field] > 0
        ) ||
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

function showEntryDialog() {
    if (!signInDialog || signInDialog.open) {
        return;
    }
    try {
        if (localStorage.getItem(AUTH_CHOICE_STORAGE_KEY) === 'guest') return;
    } catch (error) {
        reportFirebaseError('無法讀取登入偏好：', error);
        return;
    }
    if (typeof signInDialog.showModal === 'function') signInDialog.showModal();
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

async function resolveProgressConflict(user, localProgress, cloudProgress) {
    clearPendingWrite();
    const useCloudProgress = window.confirm(
        '此裝置與 Google 帳戶各有不同進度。\n\n' +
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

    await resolveProgressConflict(user, localProgress, cloudProgress);
}

function updateAuthControls(user) {
    if (signInButton) signInButton.hidden = Boolean(user);
    if (signOutButton) signOutButton.hidden = !user;
}

async function beginGoogleSignIn() {
    try {
        setCloudStatus('正在開啟 Google 登入…');
        await firebaseAuthSdk.signInWithPopup(auth, new firebaseAuthSdk.GoogleAuthProvider());
        closeEntryDialog();
    } catch (error) {
        if (error?.code === 'auth/popup-closed-by-user') {
            setCloudStatus('登入視窗已關閉；進度仍保存在此裝置。');
            return;
        }
        reportFirebaseError('Google 登入失敗：', error);
    }
}

function continueAsGuest() {
    try {
        localStorage.setItem(AUTH_CHOICE_STORAGE_KEY, 'guest');
        closeEntryDialog();
        setCloudStatus('訪客模式：進度、資源與村莊只儲存在這部裝置中。');
    } catch (error) {
        reportFirebaseError('無法儲存訪客模式選擇：', error);
    }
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
        setCloudStatus('Google 雲端同步尚未設定。訪客模式：進度、資源與村莊只儲存在這部裝置中。請依 docs/firebase-setup.md 設定。');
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

        signInButton?.addEventListener('click', beginGoogleSignIn);
        entrySignInButton?.addEventListener('click', beginGoogleSignIn);
        signOutButton?.addEventListener('click', signOutOfGoogle);
        entryGuestButton?.addEventListener('click', continueAsGuest);
        window.addEventListener('mapbible:reading-progress-saved', event => {
            queueProgressWrite(event.detail);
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
                setCloudStatus('訪客模式：進度、資源與村莊只儲存在這部裝置中。');
                showEntryDialog();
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

document.addEventListener('DOMContentLoaded', initializeCloudSync);
