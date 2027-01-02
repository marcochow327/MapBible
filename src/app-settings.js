const APP_SETTINGS_STORAGE_KEY = 'mapbible-app-settings';

const DEFAULT_SETTINGS = {
    landingMode: 'default',
    language: 'zh-TW',
    sfxEnabled: true,
    sfxVolume: 0.5,
    bgmEnabled: false,
    bgmVolume: 0.5,
    graphicsQuality: 'auto',
    graphicsFps: 30
};

const VALID_GRAPHICS_QUALITIES = new Set(['auto', 'high', 'medium', 'low']);
const VALID_GRAPHICS_FPS = new Set([30, 60]);

const VALID_LANDING_MODES = new Set([
    'auto', 'progress', 'default', 'bible', 'journey', 'geo', 'family', 'bio'
]);

const I18N_DICTIONARY = {
    'zh-TW': {
        'menu.title': '📖 聖經地理導航',
        'menu.zion': '聖城 3D',
        'menu.map': '全地圖模式',
        'menu.journey': '旅程模式',
        'menu.geo': '勢力模式',
        'menu.family': '族譜模式',
        'menu.bio': '生平模式',
        'menu.bible': '聖經研讀',
        'menu.settings': '系統設定',
        'feedback.title': '改善建議',
        'feedback.privacy': '文字與照片會透過 Netlify 傳給網站管理員。',
        'feedback.privacyWarning': '請勿附上密碼、個人資料或他人的照片。',
        'feedback.category': '分類（選填）',
        'feedback.categoryPlaceholder': '請選擇分類',
        'feedback.message': '建議或遇到的問題（必填）',
        'feedback.photo': '照片或截圖（選填）',
        'feedback.photoHint': '限一張 JPG、PNG 或 WebP，最多 5 MiB。',
        'feedback.close': '關閉',
        'feedback.send': '送出建議',
        'menu.acknowledgements': '致謝',
        'menu.offline': '離線存取',
        'hud.continueReading': '📖 繼續讀經',
        'hud.resetCamera': '↺ 重置視角',
        'hud.hint': '拖曳旋轉 · 滾輪縮放 · 點擊建築或人物查看升級',
        'dock.build': '建造',
        'dock.minigames': '故事模式',
        'dock.objectives': '任務目標',
        'dock.quiz': '聖經問答',
        'dock.figures': '人物',
        'dock.achievements': '成就',
        'dock.map': '地圖',
        'dock.ai': 'AI',
        'dock.settings': '設定',
        'settings.title': '⚙️ 系統',
        'settings.generalTab': '設定',
        'settings.pageTour': '重看本頁導覽',
        'settings.resetProgressTitle': '重設進度與成就',
        'settings.resetProgressDescription': '將清除本機讀經進度、資源、建築、角色解鎖、遊戲統計與成就；已登入 Google 時也會同步重設，但不會登出 Google。',
        'settings.resetProgressStart': '重設進度與成就',
        'settings.resetProgressWarning': '此操作無法復原。若已登入 Google，請保持網路連線讓重設同步完成；不會登出 Google。',
        'settings.resetProgressConfirm': '永久清除',
        'settings.resetProgressCancel': '取消',
        'settings.resetProgressSuccess': '本機讀經進度、資源、建築、角色解鎖、遊戲統計與成就已重設；若已登入 Google，雲端會同步更新，不會登出 Google。',
        'settings.resetProgressError': '重設失敗，請檢查瀏覽器儲存空間後再試。',
        'settings.interfaceTab': '介面與畫質',
        'settings.acknowledgementsTab': '鳴謝',
        'settings.cloudTitle': 'Google 雲端同步',
        'settings.signIn': '使用 Google 登入',
        'settings.signOut': '登出 Google',
        'settings.audioTitle': '音效與背景音樂',
        'settings.sfxToggle': '互動音效',
        'settings.sfxVolume': '音效音量',
        'settings.sfxTest': '試聽音效',
        'settings.bgmToggle': '背景音樂',
        'settings.bgmVolume': '音樂音量',
        'settings.interfaceTitle': '介面與畫質',
        'settings.language': '預設語言',
        'settings.landing': '開啟應用程式時的預設頁面',
        'settings.graphicsQuality': '3D 聖城畫質設定',
        'settings.graphicsFps': '3D 聖城 FPS 上限',
        'settings.close': '完成',
        'settings.closeLabel': '關閉系統設定',
        'search.placeholder': '搜尋地點...',
        'sidebar.history': '📜 歷史背景',
        'sidebar.openBible': '→ 點擊開啟聖經',
        'sidebar.ethnicNotice': '此處指族群，非地點本身',
        'family.title': '聖經家族譜系',
        'bio.title': '人物生平',
        'bible.oldTestament': '舊約',
        'bible.newTestament': '新約',
        'bible.returnToStory': '↩ 返回故事模式',
        'bible.scriptureMode': '經文',
        'bible.infoMode': '資料',
        'bible.bookInfoTab': '全書',
        'bible.chapterInfoTab': '本章',
        'bible.strongLexiconTitle': '原文字典'
    },
    en: {
        'menu.title': '📖 MapBible Navigation',
        'menu.zion': 'Holy City 3D',
        'menu.map': 'Full Map',
        'menu.journey': 'Journeys',
        'menu.geo': 'Empires & Eras',
        'menu.family': 'Genealogy',
        'menu.bio': 'Biographies',
        'menu.bible': 'Bible Reader',
        'menu.settings': 'Settings',
        'feedback.title': 'Send feedback',
        'feedback.privacy': 'Netlify sends your text and photo to the site administrator.',
        'feedback.privacyWarning': 'Do not include passwords, personal information, or photos of other people.',
        'feedback.category': 'Category (optional)',
        'feedback.categoryPlaceholder': 'Select a category',
        'feedback.message': 'Your suggestion or issue (required)',
        'feedback.photo': 'Photo or screenshot (optional)',
        'feedback.photoHint': 'One JPG, PNG, or WebP, up to 5 MiB.',
        'feedback.close': 'Close',
        'feedback.send': 'Submit feedback',
        'menu.acknowledgements': 'Acknowledgements',
        'menu.offline': 'Offline Access',
        'hud.continueReading': '📖 Continue Reading',
        'hud.resetCamera': '↺ Reset View',
        'hud.hint': 'Drag to orbit · Scroll to zoom · Tap figures to interact',
        'dock.build': 'Build',
        'dock.minigames': 'Story Mode',
        'dock.objectives': 'Objectives',
        'dock.quiz': 'Bible Quiz',
        'dock.figures': 'Figures',
        'dock.achievements': 'Progress',
        'dock.map': 'Map',
        'dock.ai': 'AI',
        'dock.settings': 'Settings',
        'settings.title': '⚙️ System',
        'settings.generalTab': 'Settings',
        'settings.pageTour': 'Replay this page’s tour',
        'settings.resetProgressTitle': 'Reset Progress & Achievements',
        'settings.resetProgressDescription': 'Clears reading progress, resources, buildings, unlocked figures, game stats, and achievements on this device. If signed in, the reset also syncs to Google. You will stay signed in.',
        'settings.resetProgressStart': 'Reset Progress & Achievements',
        'settings.resetProgressWarning': 'This cannot be undone. If signed in to Google, stay online until the reset syncs. You will stay signed in.',
        'settings.resetProgressConfirm': 'Reset permanently',
        'settings.resetProgressCancel': 'Cancel',
        'settings.resetProgressSuccess': 'Reading progress, resources, buildings, unlocked figures, game stats, and achievements were reset on this device. Google will sync the reset if signed in; you will stay signed in.',
        'settings.resetProgressError': 'Reset failed. Check browser storage and try again.',
        'settings.interfaceTab': 'Interface & Graphics',
        'settings.acknowledgementsTab': 'Acknowledgements',
        'settings.cloudTitle': 'Google Cloud Sync',
        'settings.signIn': 'Sign in with Google',
        'settings.signOut': 'Sign out',
        'settings.audioTitle': 'Sound Effects & Music',
        'settings.sfxToggle': 'Sound Effects',
        'settings.sfxVolume': 'SFX Volume',
        'settings.sfxTest': 'Test Sound',
        'settings.bgmToggle': 'Background Music',
        'settings.bgmVolume': 'Music Volume',
        'settings.interfaceTitle': 'Interface & Graphics',
        'settings.language': 'Default Language',
        'settings.landing': 'Default Landing Page',
        'settings.graphicsQuality': '3D Zion Graphics Quality',
        'settings.graphicsFps': '3D Zion FPS Limit',
        'settings.close': 'Done',
        'settings.closeLabel': 'Close settings',
        'search.placeholder': 'Search places...',
        'sidebar.history': '📜 Historical Background',
        'sidebar.openBible': '→ Open in Bible',
        'sidebar.ethnicNotice': 'Refers to the people group, not the place itself',
        'family.title': 'Biblical Genealogy',
        'bio.title': 'Biographies',
        'bible.oldTestament': 'OT',
        'bible.newTestament': 'NT',
        'bible.returnToStory': '↩ Back to Story',
        'bible.scriptureMode': 'Scripture',
        'bible.infoMode': 'Info',
        'bible.bookInfoTab': 'Book',
        'bible.chapterInfoTab': 'Chapter',
        'bible.strongLexiconTitle': 'Original Lexicon'
    }
};

function clampVolume(value, fallback) {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(1, Math.max(0, Math.round(num * 100) / 100));
}

function normalizeSettings(raw) {
    if (!raw || typeof raw !== 'object') return { ...DEFAULT_SETTINGS };
    return {
        landingMode: VALID_LANDING_MODES.has(raw.landingMode) ? raw.landingMode : DEFAULT_SETTINGS.landingMode,
        language: raw.language === 'en' ? 'en' : 'zh-TW',
        sfxEnabled: typeof raw.sfxEnabled === 'boolean' ? raw.sfxEnabled : DEFAULT_SETTINGS.sfxEnabled,
        sfxVolume: clampVolume(raw.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
        bgmEnabled: typeof raw.bgmEnabled === 'boolean' ? raw.bgmEnabled : DEFAULT_SETTINGS.bgmEnabled,
        bgmVolume: clampVolume(raw.bgmVolume, DEFAULT_SETTINGS.bgmVolume),
        graphicsQuality: VALID_GRAPHICS_QUALITIES.has(raw.graphicsQuality)
            ? raw.graphicsQuality
            : DEFAULT_SETTINGS.graphicsQuality,
        graphicsFps: VALID_GRAPHICS_FPS.has(Number(raw.graphicsFps))
            ? Number(raw.graphicsFps)
            : DEFAULT_SETTINGS.graphicsFps
    };
}

function isMobileEnvironment() {
    if (typeof navigator === 'undefined') return false;
    const ua = String(navigator.userAgent || '');
    if (/Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile/i.test(ua)) return true;
    return typeof window !== 'undefined'
        && typeof window.matchMedia === 'function'
        && Boolean(window.matchMedia('(pointer: coarse)').matches);
}

function detectDeviceTier() {
    if (typeof navigator === 'undefined') return 'standard';
    const isMobile = isMobileEnvironment();
    const rawCores = Number(navigator.hardwareConcurrency);
    const cores = Number.isFinite(rawCores) && rawCores > 0 ? rawCores : null;
    const rawMem = Number(navigator.deviceMemory);
    const mem = Number.isFinite(rawMem) && rawMem > 0 ? rawMem : null;
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const saveData = Boolean(conn?.saveData);
    const effectiveType = String(conn?.effectiveType || '').toLowerCase();

    if (saveData || effectiveType === 'slow-2g' || effectiveType === '2g') {
        return 'constrained';
    }
    if (isMobile) {
        if ((mem !== null && mem <= 3) || (cores !== null && cores <= 4)) {
            return 'constrained';
        }
        if (effectiveType === '3g' || mem === null || mem < 8 || cores === null || cores < 8) {
            return 'standard';
        }
        return 'high';
    }
    if ((mem !== null && mem <= 2) || (cores !== null && cores <= 2)) {
        return 'constrained';
    }
    if (effectiveType === '3g' || (mem !== null && mem <= 4) || (cores !== null && cores <= 4)) {
        return 'standard';
    }
    if (cores !== null && cores >= 6 && (mem === null || mem >= 6)) {
        return 'high';
    }
    return 'standard';
}

function getRecommendedLandingMode() {
    return 'default';
}

function getRecommendedOfflineAccess() {
    if (typeof navigator === 'undefined') return true;
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (conn?.saveData) return false;
    const effectiveType = String(conn?.effectiveType || '').toLowerCase();
    if (effectiveType === 'slow-2g' || effectiveType === '2g' || effectiveType === '3g') {
        return false;
    }
    if (isMobileEnvironment() || detectDeviceTier() === 'constrained') {
        return false;
    }
    return true;
}

function detectAutoGraphicsQuality() {
    const tier = detectDeviceTier();
    if (tier === 'constrained') return 'low';
    if (tier === 'standard') return isMobileEnvironment() ? 'low' : 'medium';
    return 'high';
}

function getEffectiveGraphicsQuality() {
    return currentSettings.graphicsQuality === 'auto'
        ? detectAutoGraphicsQuality()
        : currentSettings.graphicsQuality;
}

function getInitialLandingMode() {
    return currentSettings.landingMode === 'auto'
        ? getRecommendedLandingMode()
        : currentSettings.landingMode;
}

function loadSettings() {
    try {
        const saved = localStorage.getItem(APP_SETTINGS_STORAGE_KEY);
        if (!saved) return { ...DEFAULT_SETTINGS };
        return normalizeSettings(JSON.parse(saved));
    } catch {
        return { ...DEFAULT_SETTINGS };
    }
}

let currentSettings = loadSettings();

function saveSettings() {
    try {
        localStorage.setItem(APP_SETTINGS_STORAGE_KEY, JSON.stringify(currentSettings));
    } catch (error) {
        console.warn('無法儲存設定：', error);
    }
}

// ==================== Game Audio ====================
let audioContext = null;
let bgmTrack = null;
let bgmGainNode = null;
const SAMPLED_EFFECTS = new Set(['page-turn', 'upgrade', 'quiz-next']);
const soundBuffers = new Map();

function ensureAudioContext() {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioContext) {
        audioContext = new AudioCtx();
    }
    if (audioContext.state === 'suspended') {
        void audioContext.resume().catch(error => {
            if (error.name !== 'NotAllowedError') console.warn('Could not resume game audio.', error);
        });
    }
    return audioContext;
}

function playTone(ctx, freq, startOffset, duration, gainPeak, type = 'triangle') {
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainPeak), now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.03);
}

function playSfx(kind = 'click') {
    if (!currentSettings.sfxEnabled || currentSettings.sfxVolume <= 0 || document.hidden) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;
    if (kind === 'card-reveal') {
        playSynthesizedSfx(ctx, 'click');
        return;
    }
    if (!SAMPLED_EFFECTS.has(kind)) {
        playSynthesizedSfx(ctx, kind);
        return;
    }

    if (!soundBuffers.has(kind)) {
        const pending = fetch(`/asset/audio/${kind}.wav`).then(async response => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return ctx.decodeAudioData(await response.arrayBuffer());
        }).catch(error => {
            soundBuffers.delete(kind);
            console.warn(`Could not load the ${kind} sample; using the synthesized cue only.`, error);
            return null;
        });
        soundBuffers.set(kind, pending);
    }

    void soundBuffers.get(kind).then(buffer => {
        if (!currentSettings.sfxEnabled || currentSettings.sfxVolume <= 0 || document.hidden) return;
        if (!buffer) {
            playSynthesizedSfx(ctx, kind === 'card-reveal' ? 'achievement' : kind);
            return;
        }
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        source.buffer = buffer;
        gain.gain.value = currentSettings.sfxVolume * 0.42;
        source.connect(gain);
        gain.connect(ctx.destination);
        source.start();
    });
}

function playSynthesizedSfx(ctx, kind) {
    const vol = currentSettings.sfxVolume * 0.16;

    if (kind === 'sanctuary-upgrade') {
        playTone(ctx, 261.63, 0, 0.4, vol * 0.65);
        playTone(ctx, 392.0, 0.1, 0.4, vol * 0.55);
        playTone(ctx, 523.25, 0.2, 0.48, vol * 0.45, 'sine');
    } else if (kind === 'villager-recruit') {
        playTone(ctx, 440.0, 0, 0.16, vol * 0.65, 'sine');
        playTone(ctx, 523.25, 0.11, 0.24, vol * 0.7);
    } else if (kind === 'quiz-hint') {
        playTone(ctx, 659.25, 0, 0.17, vol * 0.52, 'sine');
        playTone(ctx, 523.25, 0.09, 0.24, vol * 0.45, 'sine');
    } else if (kind === 'chapter') {
        playTone(ctx, 523.25, 0, 0.22, vol);
        playTone(ctx, 659.25, 0.08, 0.28, vol);
    } else if (kind === 'upgrade') {
        playTone(ctx, 392.0, 0, 0.2, vol);
        playTone(ctx, 523.25, 0.07, 0.22, vol);
        playTone(ctx, 659.25, 0.14, 0.35, vol);
    } else if (kind === 'achievement') {
        playTone(ctx, 523.25, 0, 0.2, vol);
        playTone(ctx, 659.25, 0.08, 0.22, vol);
        playTone(ctx, 783.99, 0.16, 0.28, vol);
        playTone(ctx, 1046.5, 0.24, 0.45, vol * 1.1);
        playTone(ctx, 1318.51, 0.43, 0.3, vol * 0.22, 'sine');
        playTone(ctx, 1567.98, 0.52, 0.28, vol * 0.14, 'sine');
    } else if (kind === 'correct') {
        playTone(ctx, 587.33, 0, 0.18, vol);
        playTone(ctx, 880.0, 0.08, 0.3, vol);
    } else if (kind === 'wrong') {
        playTone(ctx, 246.94, 0, 0.22, vol * 0.85, 'sine');
        playTone(ctx, 220.0, 0.1, 0.26, vol * 0.75, 'sine');
    } else {
        playTone(ctx, 587.33, 0, 0.09, vol * 0.65, 'sine');
    }
}

function syncBgmPlayback() {
    if (!currentSettings.bgmEnabled || currentSettings.bgmVolume <= 0 || document.visibilityState !== 'visible') {
        bgmTrack?.pause();
        return;
    }
    const ctx = ensureAudioContext();
    if (!bgmTrack) {
        bgmTrack = new window.Audio();
        bgmTrack.preload = 'auto';
        bgmTrack.loop = true;
        bgmTrack.src = '/asset/audio/little-happiness.mp3';
        bgmTrack.load();
        if (ctx?.createMediaElementSource) {
            bgmGainNode = ctx.createGain();
            ctx.createMediaElementSource(bgmTrack).connect(bgmGainNode);
            bgmGainNode.connect(ctx.destination);
        }
    }
    if (bgmGainNode) bgmGainNode.gain.setTargetAtTime(currentSettings.bgmVolume, ctx.currentTime, 0.08);
    else bgmTrack.volume = currentSettings.bgmVolume;
    if (!bgmTrack.paused) return;
    void bgmTrack.play().catch(error => {
        if (error.name !== 'NotAllowedError' && error.name !== 'AbortError') {
            console.warn('Could not play background music.', error);
        }
    });
}

// ==================== Bilingual i18n ====================
function applyLanguage(lang = currentSettings.language) {
    const targetLang = lang === 'en' ? 'en' : 'zh-TW';
    const dict = I18N_DICTIONARY[targetLang] || I18N_DICTIONARY['zh-TW'];
    document.documentElement.lang = targetLang;
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        if (key && dict[key]) {
            el.textContent = dict[key];
        }
    });
    document.querySelectorAll('[data-i18n-aria-label]').forEach(el => {
        const key = el.getAttribute('data-i18n-aria-label');
        if (key && dict[key]) {
            el.setAttribute('aria-label', dict[key]);
        }
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
        const key = el.getAttribute('data-i18n-placeholder');
        if (key && dict[key]) {
            el.setAttribute('placeholder', dict[key]);
        }
    });
}

// ==================== Side-Dock Sub-Module Panels ====================
const ZION_PANELS = {
    build: 'zionPanelBuild',
    minigames: 'zionPanelMinigames',
    quiz: 'zionPanelBibleQuiz',
    figures: 'zionPanelFigures',
    achievements: 'zionPanelAchievements'
};

let activeZionPanel = null;

function closeZionPanels() {
    activeZionPanel = null;
    Object.values(ZION_PANELS).forEach(id => {
        const panel = document.getElementById(id);
        if (panel) {
            panel.hidden = true;
            panel.classList.remove('is-story-mode-active');
        }
    });
    const objectives = document.getElementById('zionMissionObjectives');
    if (objectives) objectives.hidden = true;
    const objectivesButton = document.getElementById('zionMissionObjectivesBtn');
    if (objectivesButton) {
        objectivesButton.classList.remove('is-active');
        objectivesButton.setAttribute('aria-expanded', 'false');
    }
    const backdrop = document.getElementById('zionPanelBackdrop');
    if (backdrop) backdrop.hidden = true;
    document.querySelectorAll('[data-zion-panel]').forEach(btn => {
        btn.classList.remove('is-active');
        btn.setAttribute('aria-expanded', 'false');
    });
    syncZionDockIndicator();
}
window.closeZionPanels = closeZionPanels;

function syncZionDockIndicator() {
    const dock = document.querySelector('.zion-side-dock');
    if (!dock) return;
    let indicator = dock.querySelector('.zion-dock-indicator');
    if (!indicator) {
        indicator = document.createElement('span');
        indicator.className = 'zion-dock-indicator';
        indicator.setAttribute('aria-hidden', 'true');
        dock.prepend(indicator);
    }
    const activeBtn = dock.querySelector('.zion-dock-btn.is-active');
    if (!activeBtn || activeBtn.offsetWidth === 0) {
        indicator.classList.remove('is-visible');
        return;
    }
    dock.classList.add('has-sliding-indicator');
    indicator.style.width = `${activeBtn.offsetWidth}px`;
    indicator.style.height = `${activeBtn.offsetHeight}px`;
    indicator.style.transform = `translate3d(${activeBtn.offsetLeft}px, ${activeBtn.offsetTop}px, 0)`;
    indicator.classList.add('is-visible');
}

function openZionPanel(panelKey) {
    if (!ZION_PANELS[panelKey]) return;
    if (activeZionPanel === panelKey) {
        closeZionPanels();
        playSfx('click');
        return;
    }
    closeZionPanels();
    activeZionPanel = panelKey;
    const panel = document.getElementById(ZION_PANELS[panelKey]);
    const backdrop = document.getElementById('zionPanelBackdrop');
    if (panel) {
        panel.hidden = false;
        panel.classList.toggle('is-story-mode-active', panelKey === 'minigames');
    }
    if (backdrop) backdrop.hidden = panelKey === 'build' || panelKey === 'minigames';
    document.querySelectorAll(`[data-zion-panel="${panelKey}"]`).forEach(btn => {
        btn.classList.add('is-active');
        btn.setAttribute('aria-expanded', 'true');
    });
    syncZionDockIndicator();
    playSfx('click');
}

// ==================== Settings Modal ====================
function syncSettingsCloudUi() {
    const statusEl = document.getElementById('settingsCloudStatus');
    const signInBtn = document.getElementById('settingsGoogleSignIn');
    const signOutBtn = document.getElementById('settingsGoogleSignOut');
    const cloudState = window.mapBibleCloudSync?.getState?.();
    if (!cloudState) return;

    if (statusEl) {
        statusEl.textContent = cloudState.statusText || (cloudState.signedIn
            ? `已登入 ${cloudState.email}`
            : '訪客模式：目前僅儲存在此裝置');
    }
    if (signInBtn) {
        signInBtn.hidden = Boolean(cloudState.signedIn);
        signInBtn.disabled = cloudState.configured === false;
    }
    if (signOutBtn) {
        signOutBtn.hidden = !cloudState.signedIn;
    }
}

function syncSettingsControls() {
    const sfxCheck = document.getElementById('settingSfxEnabled');
    const sfxVol = document.getElementById('settingSfxVolume');
    const bgmCheck = document.getElementById('settingBgmEnabled');
    const bgmVol = document.getElementById('settingBgmVolume');
    const langSelect = document.getElementById('settingLanguage');
    const landingSelect = document.getElementById('settingLandingMode');
    const qualitySelect = document.getElementById('settingGraphicsQuality');
    const fpsSelect = document.getElementById('settingGraphicsFps');

    if (sfxCheck) sfxCheck.checked = currentSettings.sfxEnabled;
    if (sfxVol) sfxVol.value = String(Math.round(currentSettings.sfxVolume * 100));
    if (bgmCheck) bgmCheck.checked = currentSettings.bgmEnabled;
    if (bgmVol) bgmVol.value = String(Math.round(currentSettings.bgmVolume * 100));
    if (langSelect) langSelect.value = currentSettings.language;
    if (landingSelect) landingSelect.value = currentSettings.landingMode;
    if (qualitySelect) qualitySelect.value = currentSettings.graphicsQuality;
    if (fpsSelect) fpsSelect.value = String(currentSettings.graphicsFps);
    syncSettingsCloudUi();
}

function openSettingsModal() {
    const dialog = document.getElementById('appSettingsDialog');
    if (!dialog) return;
    syncSettingsControls();
    if (!dialog.open) dialog.showModal();
    playSfx('click');
}

function updateSettings(patch) {
    currentSettings = normalizeSettings({ ...currentSettings, ...patch });
    saveSettings();
    applyLanguage(currentSettings.language);
    syncBgmPlayback();
    syncSettingsControls();
    if (typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
        window.dispatchEvent(new CustomEvent('mapbible:settings-changed', {
            detail: { ...currentSettings, effectiveGraphicsQuality: getEffectiveGraphicsQuality() }
        }));
    }
}

function initializeAppSettings() {
    applyLanguage(currentSettings.language);

    document.querySelectorAll('[data-zion-panel]').forEach(btn => {
        btn.addEventListener('click', () => openZionPanel(btn.dataset.zionPanel));
    });
    document.querySelectorAll('.zion-panel-close').forEach(btn => {
        btn.addEventListener('click', () => {
            closeZionPanels();
            playSfx('click');
        });
    });
    document.getElementById('zionPanelBackdrop')?.addEventListener('click', () => {
        closeZionPanels();
        playSfx('click');
    });
    document.getElementById('zionHudSettingsBtn')?.addEventListener('click', openSettingsModal);
    document.getElementById('zionHudAiBtn')?.addEventListener('click', () => {
        document.getElementById('bibleChatToggle')?.click();
    });
    syncZionDockIndicator();
    let dockResizeRaf = 0;
    window.addEventListener('resize', () => {
        if (dockResizeRaf) cancelAnimationFrame(dockResizeRaf);
        dockResizeRaf = requestAnimationFrame(syncZionDockIndicator);
    });
    const closeSettingsDialog = () => {
        document.getElementById('appSettingsDialog')?.close();
        playSfx('click');
    };
    const settingsDialog = document.getElementById('appSettingsDialog');
    settingsDialog?.addEventListener('click', event => {
        if (event.target !== settingsDialog) return;
        const bounds = settingsDialog.getBoundingClientRect();
        const clickedOutside = event.clientX < bounds.left
            || event.clientX > bounds.right
            || event.clientY < bounds.top
            || event.clientY > bounds.bottom;
        if (clickedOutside) closeSettingsDialog();
    });
    document.getElementById('settingsHeaderCloseBtn')?.addEventListener('click', closeSettingsDialog);
    document.getElementById('settingsCloseBtn')?.addEventListener('click', closeSettingsDialog);

    document.querySelectorAll('[data-settings-tab]').forEach(tabBtn => {
        tabBtn.addEventListener('click', () => {
            const target = tabBtn.dataset.settingsTab;
            document.querySelectorAll('[data-settings-tab]').forEach(btn => {
                const active = btn.dataset.settingsTab === target;
                btn.classList.toggle('is-active', active);
                btn.setAttribute('aria-selected', String(active));
            });
            document.querySelectorAll('[data-settings-panel]').forEach(panel => {
                panel.hidden = panel.dataset.settingsPanel !== target;
            });
            playSfx('click');
        });
    });

    document.getElementById('settingSfxEnabled')?.addEventListener('change', e => {
        updateSettings({ sfxEnabled: Boolean(e.target.checked) });
        if (e.target.checked) playSfx('click');
    });
    document.getElementById('settingSfxVolume')?.addEventListener('input', e => {
        updateSettings({ sfxVolume: Number(e.target.value) / 100 });
    });
    document.getElementById('settingSfxTestBtn')?.addEventListener('click', () => {
        playSfx('achievement');
    });

    document.getElementById('settingBgmEnabled')?.addEventListener('change', e => {
        updateSettings({ bgmEnabled: Boolean(e.target.checked) });
    });
    document.getElementById('settingBgmVolume')?.addEventListener('input', e => {
        updateSettings({ bgmVolume: Number(e.target.value) / 100 });
    });

    document.getElementById('settingLanguage')?.addEventListener('change', e => {
        updateSettings({ language: e.target.value });
    });
    document.getElementById('settingLandingMode')?.addEventListener('change', e => {
        updateSettings({ landingMode: e.target.value });
    });
    document.getElementById('settingGraphicsQuality')?.addEventListener('change', e => {
        updateSettings({ graphicsQuality: e.target.value });
    });
    document.getElementById('settingGraphicsFps')?.addEventListener('change', e => {
        updateSettings({ graphicsFps: Number(e.target.value) });
    });

    const resetProgressStart = document.getElementById('settingsResetProgressStart');
    const resetProgressConfirmation = document.getElementById('settingsResetProgressConfirm');
    const resetProgressConfirmButton = document.getElementById('settingsResetProgressConfirmBtn');
    const resetProgressCancelButton = document.getElementById('settingsResetProgressCancelBtn');
    const resetProgressCloseButton = document.getElementById('settingsResetProgressCloseBtn');
    const resetProgressWarning = document.getElementById('settingsResetProgressWarning');
    const resetProgressStatus = document.getElementById('settingsResetProgressStatus');
    const resetProgressSuccess = document.getElementById('settingsResetProgressSuccess');
    resetProgressStart?.addEventListener('click', () => {
        if (resetProgressWarning) resetProgressWarning.hidden = false;
        if (resetProgressStatus) resetProgressStatus.hidden = true;
        if (resetProgressSuccess) resetProgressSuccess.hidden = true;
        if (resetProgressCancelButton) resetProgressCancelButton.hidden = false;
        if (resetProgressConfirmButton) {
            resetProgressConfirmButton.hidden = false;
            resetProgressConfirmButton.disabled = false;
        }
        if (resetProgressCloseButton) resetProgressCloseButton.hidden = true;
        resetProgressConfirmation?.setAttribute('aria-describedby', 'settingsResetProgressWarning');
        resetProgressConfirmation?.showModal();
        resetProgressConfirmButton?.focus();
    });
    resetProgressCancelButton?.addEventListener('click', () => {
        resetProgressConfirmation?.close();
        resetProgressStart?.focus();
    });
    resetProgressConfirmation?.addEventListener('close', () => {
        if (settingsDialog?.open) resetProgressStart?.focus();
    });
    resetProgressCloseButton?.addEventListener('click', () => {
        resetProgressConfirmation?.close();
    });
    resetProgressConfirmButton?.addEventListener('click', () => {
        resetProgressConfirmButton.disabled = true;
        try {
            if (typeof window.mapBibleProgress?.resetProgress !== 'function') {
                throw new Error('Reading progress reset is unavailable.');
            }
            window.mapBibleProgress.resetProgress();
            if (resetProgressWarning) resetProgressWarning.hidden = true;
            if (resetProgressStatus) resetProgressStatus.hidden = true;
            if (resetProgressSuccess) {
                const dictionary = I18N_DICTIONARY[currentSettings.language] || I18N_DICTIONARY['zh-TW'];
                resetProgressSuccess.textContent = dictionary['settings.resetProgressSuccess'];
                resetProgressSuccess.hidden = false;
            }
            if (resetProgressCancelButton) resetProgressCancelButton.hidden = true;
            resetProgressConfirmButton.hidden = true;
            if (resetProgressCloseButton) resetProgressCloseButton.hidden = false;
            resetProgressConfirmation?.setAttribute('aria-describedby', 'settingsResetProgressSuccess');
            resetProgressCloseButton?.focus();
        } catch (error) {
            console.error('無法重設讀經進度與成就：', error);
            if (resetProgressStatus) {
                const dictionary = I18N_DICTIONARY[currentSettings.language] || I18N_DICTIONARY['zh-TW'];
                resetProgressStatus.textContent = dictionary['settings.resetProgressError'];
                resetProgressStatus.hidden = false;
            }
            resetProgressConfirmation?.setAttribute('aria-describedby', 'settingsResetProgressStatus');
        } finally {
            resetProgressConfirmButton.disabled = false;
        }
    });

    document.getElementById('settingsGoogleSignIn')?.addEventListener('click', () => {
        window.mapBibleCloudSync?.signIn?.();
    });
    document.getElementById('settingsGoogleSignOut')?.addEventListener('click', () => {
        window.mapBibleCloudSync?.signOut?.();
    });

    window.addEventListener('keydown', event => {
        if (event.key === 'Escape' && activeZionPanel) {
            closeZionPanels();
        }
    });
    window.addEventListener('mapbible:cloud-sync-state', syncSettingsCloudUi);
    window.addEventListener('mapbible:progress-mode-closed', closeZionPanels);
    document.addEventListener('visibilitychange', syncBgmPlayback);

    // Unlock audio smoothly on first user interaction if BGM was enabled
    const unlockAudio = () => {
        if (currentSettings.bgmEnabled) syncBgmPlayback();
        window.removeEventListener('click', unlockAudio);
        window.removeEventListener('keydown', unlockAudio);
    };
    window.addEventListener('click', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });
    syncBgmPlayback();
}

window.mapBibleAudio = {
    playSfx
};

window.mapBibleSettings = {
    DEFAULT_SETTINGS,
    getSettings: () => ({ ...currentSettings }),
    detectDeviceTier,
    getRecommendedLandingMode,
    getRecommendedOfflineAccess,
    getEffectiveGraphicsQuality,
    getInitialLandingMode,
    updateSettings,
    openSettingsModal,
    applyLanguage,
    openZionPanel,
    closeZionPanels
};

document.addEventListener('DOMContentLoaded', initializeAppSettings);
