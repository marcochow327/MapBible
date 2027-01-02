// --- 設定區域 ---
const githubUsername = 'marcochow327';
const repoName = 'MapBible';
const branch = 'main';
let isFirstTimeBible = true; // 新增這行
const bibleCache = Object.create(null);
const bibleBookCache = Object.create(null);
const bibleBookPromises = Object.create(null);
const bibleStrongDataCache = Object.create(null);
const bibleStrongDataPromises = Object.create(null);
let bibleHighlightMode = null; // 'people' | 'locations' | null

// 核心配置：改為 'local' 以避免 GitHub 404 エラー
const CONFIG = {
    biblemode: 'local', // 設為 'local' 使用線上資料，避免 GitHub original URL 404 エラー
    githubBase: `https://raw.githubusercontent.com/${githubUsername}/${repoName}/${branch}/`,
    localBase: './json/' // 或者是 'bible/'，視乎你的資料夾命名
};

const BIBLE_VERSION_CACHE_NAME = 'mapbible-bible-versions-v1';
const fileMap = {
    'bbe': 'bbe.json',
    'cuv': 'cuv.json',
    'kjv': 'kjv.json',
    'web': 'web.json',
    'wlc': 'wlc.json',
    'ognt': 'ognt.json'
};
const BIBLE_STRONG_MAP_FILES = {
    wlc: 'wlc-strongs-map.json',
    ognt: 'ognt-strongs-map.json'
};
const BIBLE_STRONG_LEXICON_FILE = 'strongs-lexicon.json';
const BIBLE_STRONG_TRANSLATION_FILE = 'translation.json';
const BIBLE_VERSION_OPTIONS = [
    { id: 'cuv', label: '和合本', testament: 'both', script: 'chinese' },
    { id: 'kjv', label: 'KJV', testament: 'both', script: 'latin' },
    { id: 'bbe', label: 'BBE', testament: 'both', script: 'latin' },
    { id: 'web', label: 'WEB', testament: 'both', script: 'latin' },
    { id: 'wlc', label: 'WLC 希伯來文', testament: 'OT', script: 'hebrew' },
    { id: 'ognt', label: 'OpenGNT 希臘文', testament: 'NT', script: 'greek' }
];
const MAX_BIBLE_VERSION_TABS = 4;
const MAX_MOBILE_BIBLE_VERSION_TABS = 2;
const MOBILE_BIBLE_VERSION_QUERY = '(max-width: 767px)';
const bibleVersionTabs = ['cuv', 'kjv'];
let draggedBibleVersionTab = null;

/**
 * 統一的路徑獲取函數
<<<<<<< Updated upstream
 * @param {string} version - 'cuv', 'kjv', 'bbe', 'web' 等
=======
 * @param {string} version - 'cuv', 'kjv' 等
>>>>>>> Stashed changes
 * @returns {string} 完整的 URL 或相對路徑
 */
function getJsonUrl(version) {
    const fileName = fileMap[version];
    if (!fileName) throw new Error(`Unknown Bible version: ${version}`);
    return getJsonAssetUrl(fileName);
}

function getBookJsonUrl(version, bookId) {
    if (!fileMap[version]) throw new Error(`Unknown Bible version: ${version}`);
    const normalizedBookId = String(bookId || '').toLowerCase();
    return getJsonAssetUrl(`books/${version}/${normalizedBookId}.json`);
}

function getJsonAssetUrl(fileName) {
    // 優先檢查 CONFIG 裡的模式
    if (CONFIG.biblemode === 'local') {
        return `${CONFIG.localBase}${fileName}`;
    }
    return `${CONFIG.githubBase}${fileName}`;
}

// 統一管理聖經狀態
let bibleState = {
    level: 3, // 1:選書, 2:選章, 3:看經文
    currentBook: "gn",
	CNname: "創世記",
    currentChapter: 1,
    currentVerse: 1,
    activeVersions: ['cuv', 'kjv']
};
let activeBibleTestament = 'OT';
let bibleViewMode = 'scripture';
let bibleInformationTab = 'book';
let bibleInformationRows = null;
let bibleInformationLoadPromise = null;
let activeVerseCopyRow = null;
let verseCopyToastTimer = null;

const BIBLE_BOOK_GROUPS = [
    {
        title: "摩西五經",
        color: "bg-amber-100 border-amber-300 text-amber-800",
        books: ["創", "出", "利", "民", "申"]
    },
    {
        title: "歷史書",
        color: "bg-blue-100 border-blue-300 text-blue-800",
        books: ["書", "士", "得", "撒上", "撒下", "王上", "王下", "代上", "代下", "拉", "尼", "斯"]
    },
    {
        title: "智慧文學與詩歌",
        color: "bg-emerald-100 border-emerald-300 text-emerald-800",
        books: ["伯", "詩", "箴", "傳", "歌"]
    },
    {
        title: "大先知書",
        color: "bg-purple-100 border-purple-300 text-purple-800",
        books: ["賽", "耶", "哀", "結", "但"]
    },
    {
        title: "小先知書",
        color: "bg-rose-100 border-rose-300 text-rose-800",
        books: ["何", "珥", "摩", "俄", "拿", "彌", "鴻", "哈", "番", "該", "亞", "瑪"]
    },
    {
        title: "福音書",
        color: "bg-orange-100 border-orange-300 text-orange-800",
        books: ["太", "可", "路", "約"]
    },
    {
        title: "歷史與使徒行傳",
        color: "bg-sky-100 border-sky-300 text-sky-800",
        books: ["徒"]
    },
    {
        title: "保羅書信",
        color: "bg-indigo-100 border-indigo-300 text-indigo-800",
        books: ["羅", "林前", "林後", "加", "弗", "腓", "西", "帖前", "帖後", "提前", "提後", "多", "門"]
    },
    {
        title: "一般書信",
        color: "bg-violet-100 border-violet-300 text-violet-800",
        books: ["來", "雅", "彼前", "彼後", "約一", "約二", "約三", "猶"]
    },
    {
        title: "啟示錄",
        color: "bg-red-100 border-red-300 text-red-800",
        books: ["啟"]
    }
];

const BIBLE_ID_MAP = {
    "創世記": "gn", "出埃及記": "ex", "利未記": "lv", "民數記": "nm", "申命記": "dt",
    "約書亞記": "js", "士師記": "jud", "路得記": "rt", "撒母耳記上": "1sm", "撒母耳記下": "2sm",
    "列王紀上": "1kgs", "列王紀下": "2kgs", "歷代志上": "1ch", "歷代志下": "2ch",
    "以斯拉記": "ezr", "尼希米記": "ne", "以斯帖記": "et", "約伯記": "job", "詩篇": "ps",
    "箴言": "prv", "傳道書": "ec", "雅歌": "so", "以賽亞書": "is", "耶利米書": "jr",
    "耶利米哀歌": "lm", "以西結書": "ez", "但以理書": "dn", "何西阿書": "ho", "約珥書": "jl",
    "阿摩司書": "am", "俄巴底亞書": "ob", "約拿書": "jn", "彌迦書": "mi", "那鴻書": "na",
    "哈巴谷書": "hk", "西番雅書": "zp", "哈該書": "hg", "撒迦利亞書": "zc", "瑪拉基書": "ml",
    "馬太福音": "mt", "馬可福音": "mk", "路加福音": "lk", "約翰福音": "jo", "使徒行傳": "act",
    "羅馬書": "rm", "哥林多前書": "1co", "哥林多後書": "2co", "加拉太書": "gl", "以弗所書": "eph",
    "腓立比書": "ph", "歌羅西書": "cl", "帖撒羅尼迦前書": "1ts", "帖撒羅尼迦後書": "2ts", "提摩太前書": "1tm",
    "提摩太後書": "2tm", "提多書": "tt", "腓利門書": "phm", "希伯來書": "hb", "雅各書": "jm",
    "彼得前書": "1pe", "彼得後書": "2pe", "約翰一書": "1jo", "約翰二書": "2jo", "約翰三書": "3jo",
    "猶大書": "jd", "啟示錄": "re"
};

const CCBIBLE_STUDY_BOOK_PATHS = {
    "創世記": "Old%20Testament/01Gen/01CT",
    "出埃及記": "Old%20Testament/02Exo/02CT",
    "利未記": "Old%20Testament/03Lev/03CT",
    "民數記": "Old%20Testament/04Num/04CT",
    "申命記": "Old%20Testament/05Deut/05CT",
    "約書亞記": "Old%20Testament/06Josh/06CT",
    "士師記": "Old%20Testament/07Judg/07CT",
    "路得記": "Old%20Testament/08Ruth/08CT",
    "撒母耳記上": "Old%20Testament/09%201Sam/09CT",
    "撒母耳記下": "Old%20Testament/10%202Sam/10CT",
    "列王紀上": "Old%20Testament/11%201King/11CT",
    "列王紀下": "Old%20Testament/12%202King/12CT",
    "歷代志上": "Old%20Testament/13%201Chro/13CT",
    "歷代志下": "Old%20Testament/14%202Chro/14CT",
    "以斯拉記": "Old%20Testament/15Ezra/15CT",
    "尼希米記": "Old%20Testament/16Neh/16CT",
    "以斯帖記": "Old%20Testament/17Esth/17CT",
    "約伯記": "Old%20Testament/18Job/18CT",
    "詩篇": "Old%20Testament/19Psa/19CT",
    "箴言": "Old%20Testament/20Prov/20CT",
    "傳道書": "Old%20Testament/21Eccl/21CT",
    "雅歌": "Old%20Testament/22Song/22CT",
    "以賽亞書": "Old%20Testament/23Isa/23CT",
    "耶利米書": "Old%20Testament/24Jer/24CT",
    "耶利米哀歌": "Old%20Testament/25Lam/25CT",
    "以西結書": "Old%20Testament/26Ezek/26CT",
    "但以理書": "Old%20Testament/27Dan/27CT",
    "何西阿書": "Old%20Testament/28Hosea/28CT",
    "約珥書": "Old%20Testament/29Joel/29CT",
    "阿摩司書": "Old%20Testament/30Amos/30CT",
    "俄巴底亞書": "Old%20Testament/31Obad/31CT",
    "約拿書": "Old%20Testament/32Jonah/32CT",
    "彌迦書": "Old%20Testament/33Mic/33CT",
    "那鴻書": "Old%20Testament/34Nah/34CT",
    "哈巴谷書": "Old%20Testament/35Habak/35CT",
    "西番雅書": "Old%20Testament/36Zeph/36CT",
    "哈該書": "Old%20Testament/37Hagg/37CT",
    "撒迦利亞書": "Old%20Testament/38Zech/38CT",
    "瑪拉基書": "Old%20Testament/39Mal/39CT",
    "馬太福音": "New%20Testament/40Matt/40CT",
    "馬可福音": "New%20Testament/41Mark/41CT",
    "路加福音": "New%20Testament/42Luke/42CT",
    "約翰福音": "New%20Testament/43John/43CT",
    "使徒行傳": "New%20Testament/44Acts/44CT",
    "羅馬書": "New%20Testament/45Rom/45CT",
    "哥林多前書": "New%20Testament/46%201Cor/46CT",
    "哥林多後書": "New%20Testament/47%202Cor/47CT",
    "加拉太書": "New%20Testament/48Gal/48CT",
    "以弗所書": "New%20Testament/49Eph/49CT",
    "腓立比書": "New%20Testament/50Phil/50CT",
    "歌羅西書": "New%20Testament/51Col/51CT",
    "帖撒羅尼迦前書": "New%20Testament/52%201Thes/52CT",
    "帖撒羅尼迦後書": "New%20Testament/53%202Thes/53CT",
    "提摩太前書": "New%20Testament/54%201Tim/54CT",
    "提摩太後書": "New%20Testament/55%202Tim/55CT",
    "提多書": "New%20Testament/56Titus/56CT",
    "腓利門書": "New%20Testament/57Philem/57CT",
    "希伯來書": "New%20Testament/58Heb/58CT",
    "雅各書": "New%20Testament/59James/59CT",
    "彼得前書": "New%20Testament/60%201Pet/60CT",
    "彼得後書": "New%20Testament/61%202Pet/61CT",
    "約翰一書": "New%20Testament/62%201John/62CT",
    "約翰二書": "New%20Testament/63%202John/63CT",
    "約翰三書": "New%20Testament/64%203John/64CT",
    "猶大書": "New%20Testament/65Jude/65CT",
    "啟示錄": "New%20Testament/66Rev/66CT"
};

// --- 聖經章節數據表 (判斷邊界用) ---
const BIBLE_BOOKS = [
    { name: "創世記", chapters: 50 }, { name: "出埃及記", chapters: 40 }, { name: "利未記", chapters: 27 },
    { name: "民數記", chapters: 36 }, { name: "申命記", chapters: 34 }, { name: "約書亞記", chapters: 24 },
    { name: "士師記", chapters: 21 }, { name: "路得記", chapters: 4 }, { name: "撒母耳記上", chapters: 31 },
    { name: "撒母耳記下", chapters: 24 }, { name: "列王紀上", chapters: 22 }, { name: "列王紀下", chapters: 25 },
    { name: "歷代志上", chapters: 29 }, { name: "歷代志下", chapters: 36 }, { name: "以斯拉記", chapters: 10 },
    { name: "尼希米記", chapters: 13 }, { name: "以斯帖記", chapters: 10 }, { name: "約伯記", chapters: 42 },
    { name: "詩篇", chapters: 150 }, { name: "箴言", chapters: 31 }, { name: "傳道書", chapters: 12 },
    { name: "雅歌", chapters: 8 }, { name: "以賽亞書", chapters: 66 }, { name: "耶利米書", chapters: 52 },
    { name: "耶利米哀歌", chapters: 5 }, { name: "以西結書", chapters: 48 }, { name: "但以理書", chapters: 12 },
    { name: "何西阿書", chapters: 14 }, { name: "約珥書", chapters: 3 }, { name: "阿摩司書", chapters: 9 },
    { name: "俄巴底亞書", chapters: 1 }, { name: "約拿書", chapters: 4 }, { name: "彌迦書", chapters: 7 },
    { name: "那鴻書", chapters: 3 }, { name: "哈巴谷書", chapters: 3 }, { name: "西番雅書", chapters: 3 },
    { name: "哈該書", chapters: 2 }, { name: "撒迦利亞書", chapters: 14 }, { name: "瑪拉基書", chapters: 4 },
    { name: "馬太福音", chapters: 28 }, { name: "馬可福音", chapters: 16 }, { name: "路加福音", chapters: 24 },
    { name: "約翰福音", chapters: 21 }, { name: "使徒行傳", chapters: 28 }, { name: "羅馬書", chapters: 16 },
    { name: "哥林多前書", chapters: 16 }, { name: "哥林多後書", chapters: 13 }, { name: "加拉太書", chapters: 6 },
    { name: "以弗所書", chapters: 6 }, { name: "腓立比書", chapters: 4 }, { name: "歌羅西書", chapters: 4 },
    { name: "帖撒羅尼迦前書", chapters: 5 }, { name: "帖撒羅尼迦後書", chapters: 3 }, { name: "提摩太前書", chapters: 6 },
    { name: "提摩太後書", chapters: 4 }, { name: "提多書", chapters: 3 }, { name: "腓利門書", chapters: 1 },
    { name: "希伯來書", chapters: 13 }, { name: "雅各書", chapters: 5 }, { name: "彼得前書", chapters: 5 },
    { name: "彼得後書", chapters: 3 }, { name: "約翰一書", chapters: 5 }, { name: "約翰二書", chapters: 1 },
    { name: "約翰三書", chapters: 1 }, { name: "猶大書", chapters: 1 }, { name: "啟示錄", chapters: 22 }
];

window.getBibleBookChapterCounts = function() {
    return BIBLE_BOOKS.map(book => ({ name: book.name, chapters: book.chapters }));
};

window.findFirstUnreadBibleReference = function(completedChapters) {
    const completed = new Set(completedChapters);
    for (const book of BIBLE_BOOKS) {
        for (let chapter = 1; chapter <= book.chapters; chapter += 1) {
            if (!completed.has(`${book.name}:${chapter}`)) return { book: book.name, chapter };
        }
    }
    return null;
};

function getBookId(input) {
    if (!input) return "gn"; // 預設創世記

    const trimmed = input.trim();

    // 如果已經是 id（短字串，通常 1~3 個字母），直接返回
    if (trimmed.length <= 3 && /^[a-z0-9]+$/.test(trimmed.toLowerCase())) {
        return trimmed.toLowerCase();
    }

    // 如果是中文書名，從 BIBLE_ID_MAP 查 id
    if (BIBLE_ID_MAP[trimmed]) {
        const id = BIBLE_ID_MAP[trimmed];
        return id;
    }

    // 如果都找不到，當作 id 處理或返回預設
    return trimmed.toLowerCase();
}

/**
 * 取得正確的 URL
 * @param {string} version - 傳入 'bbe', 'cuv', 'kjv' 或 'web'
 */
async function loadBibleVersionData(version) {
    if (bibleCache[version]) return bibleCache[version];

    const fileName = fileMap[version];
    if (!fileName) throw new Error(`Unknown Bible version: ${version}`);

    const cachedResponse = await getCachedBibleVersionResponse(version);
    if (cachedResponse) {
        const cachedData = await cachedResponse.json();
        if (!isValidBibleVersionData(cachedData)) {
            throw new Error(`Invalid cached Bible data for ${version}`);
        }
        bibleCache[version] = cachedData;
        refreshOfflineVersionIndicators();
        return cachedData;
    }

    const urls = CONFIG.biblemode === 'local'
        ? [getJsonUrl(version)]
        : [getJsonUrl(version), `${CONFIG.localBase}${fileName}`];
    let lastError;

    for (const url of urls) {
        try {
            let response;
            if (url.startsWith(CONFIG.githubBase)) {
                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 6000);
                try {
                    response = await fetch(url, { signal: controller.signal });
                } finally {
                    clearTimeout(timeoutId);
                }
            } else {
                response = await fetch(url);
            }
            if (!response.ok) throw new Error(`Failed to load ${version} from ${url}`);
            const data = await response.json();
            if (!isValidBibleVersionData(data)) throw new Error(`Invalid Bible data for ${version}`);
            bibleCache[version] = data;
            refreshOfflineVersionIndicators();
            return data;
        } catch (error) {
            lastError = error;
        }
    }

    throw lastError;
}

function isValidBibleVersionData(data) {
    return Array.isArray(data) && data.every(book =>
        typeof book?.id === 'string' &&
        Array.isArray(book.chapters) &&
        book.chapters.every(chapter =>
            Array.isArray(chapter) && chapter.every(verse => typeof verse === 'string')
        )
    );
}

function isValidBibleBookData(book) {
    return Boolean(
        book &&
        typeof book.id === 'string' &&
        Array.isArray(book.chapters) &&
        book.chapters.every(chapter =>
            Array.isArray(chapter) && chapter.every(verse => typeof verse === 'string')
        )
    );
}

async function loadBibleBookData(version, bookId) {
    const normalizedBookId = String(bookId || '').toLowerCase();
    if (!normalizedBookId || !fileMap[version]) {
        throw new Error(`Unknown Bible version or book: ${version}/${bookId}`);
    }

    if (bibleCache[version]) {
        const existing = bibleCache[version].find(item => item.id.toLowerCase() === normalizedBookId);
        if (existing) return existing;
    }

    if (bibleBookCache[version]?.[normalizedBookId]) {
        return bibleBookCache[version][normalizedBookId];
    }

    const requestKey = `${version}:${normalizedBookId}`;
    if (bibleBookPromises[requestKey]) {
        return bibleBookPromises[requestKey];
    }

    const task = (async () => {
        const cachedFull = await getCachedBibleVersionResponse(version);
        if (cachedFull) {
            const fullData = await loadBibleVersionData(version);
            const found = fullData.find(item => item.id.toLowerCase() === normalizedBookId);
            if (found) return found;
        }

        const bookUrl = getBookJsonUrl(version, normalizedBookId);
        try {
            const response = await fetch(bookUrl);
            if (response.ok) {
                const bookData = await response.json();
                if (isValidBibleBookData(bookData)) {
                    if (!bibleBookCache[version]) bibleBookCache[version] = Object.create(null);
                    bibleBookCache[version][normalizedBookId] = bookData;
                    return bookData;
                }
            }
        } catch {
            // Fall back to full-version JSON (e.g. offline full cache or legacy test mock)
        }

        const fullData = await loadBibleVersionData(version);
        return fullData.find(item => item.id.toLowerCase() === normalizedBookId) || null;
    })();

    bibleBookPromises[requestKey] = task;
    try {
        return await task;
    } finally {
        if (bibleBookPromises[requestKey] === task) {
            delete bibleBookPromises[requestKey];
        }
    }
}

async function getCachedBibleVersionResponse(version) {
    if (!('caches' in window)) return null;
    const url = new URL(getJsonUrl(version), document.baseURI);
    return window.caches.match(url.href, { ignoreVary: true });
}

function getBibleVersionAssetNames(version) {
    const assets = [fileMap[version]];
    const strongMapFile = BIBLE_STRONG_MAP_FILES[version];
    if (strongMapFile) assets.push(strongMapFile, BIBLE_STRONG_LEXICON_FILE, BIBLE_STRONG_TRANSLATION_FILE);
    return assets;
}

async function getCachedBibleAssetResponse(fileName) {
    if (!('caches' in window)) return null;
    const url = new URL(getJsonAssetUrl(fileName), document.baseURI);
    return window.caches.match(url.href, { ignoreVary: true });
}

async function loadBibleJsonAsset(fileName) {
    const cachedResponse = await getCachedBibleAssetResponse(fileName);
    if (cachedResponse) return cachedResponse.json();

    const urls = CONFIG.biblemode === 'local'
        ? [getJsonAssetUrl(fileName)]
        : [`${CONFIG.githubBase}${fileName}`, `${CONFIG.localBase}${fileName}`];
    let lastError;

    for (const url of urls) {
        try {
            const response = await fetch(url);
            if (!response.ok) throw new Error(`Failed to load ${fileName} from ${url}`);
            return await response.json();
        } catch (error) {
            lastError = error;
        }
    }

    throw lastError;
}

function isValidBibleStrongWordMap(data) {
    return data?.formatVersion === 1 &&
        data.books &&
        typeof data.books === 'object' &&
        !Array.isArray(data.books);
}

function isValidBibleStrongLexicon(data) {
    return data?.formatVersion === 1 &&
        data.entries &&
        typeof data.entries === 'object' &&
        !Array.isArray(data.entries);
}

function isValidBibleStrongTranslationData(data) {
    if (window.BibleStrongTranslation?.isValid) {
        return window.BibleStrongTranslation.isValid(data);
    }
    throw new Error('Strong translation runtime is not loaded');
}

async function loadBibleStrongData(version) {
    if (bibleStrongDataCache[version]) return bibleStrongDataCache[version];
    if (!BIBLE_STRONG_MAP_FILES[version]) {
        throw new Error(`No Strong word map is available for ${version}`);
    }
    if (!bibleStrongDataPromises[version]) {
        bibleStrongDataPromises[version] = Promise.all([
            loadBibleJsonAsset(BIBLE_STRONG_MAP_FILES[version]),
            loadBibleJsonAsset(BIBLE_STRONG_LEXICON_FILE),
            loadBibleJsonAsset(BIBLE_STRONG_TRANSLATION_FILE)
        ]).then(([wordMap, lexicon, translations]) => {
            if (!isValidBibleStrongWordMap(wordMap)) {
                throw new Error(`Invalid Strong word map for ${version}`);
            }
            if (!isValidBibleStrongLexicon(lexicon)) {
                throw new Error('Invalid Strong lexicon data');
            }
            if (!isValidBibleStrongTranslationData(translations)) {
                throw new Error('Invalid Strong translation data');
            }
            const data = { wordMap, lexicon, translations };
            bibleStrongDataCache[version] = data;
            return data;
        }).catch(error => {
            delete bibleStrongDataPromises[version];
            throw error;
        });
    }
    return bibleStrongDataPromises[version];
}

async function downloadBibleVersion(version) {
    const fileName = fileMap[version];
    if (!fileName) throw new Error(`Unknown Bible version: ${version}`);
    if (!('caches' in window)) {
        throw new Error('此瀏覽器不支援譯本離線儲存。');
    }

    const assets = await Promise.all(getBibleVersionAssetNames(version).map(async assetName => {
        const url = new URL(getJsonAssetUrl(assetName), document.baseURI);
        const response = await fetch(url.href, { cache: 'reload' });
        if (!response.ok) {
            throw new Error(`Failed to download ${assetName} (${response.status})`);
        }
        const data = await response.clone().json();
        if (assetName === fileName && !isValidBibleVersionData(data)) {
            throw new Error(`Invalid Bible data for ${version}`);
        }
        if (assetName === BIBLE_STRONG_MAP_FILES[version] && !isValidBibleStrongWordMap(data)) {
            throw new Error(`Invalid Strong word map for ${version}`);
        }
        if (assetName === BIBLE_STRONG_LEXICON_FILE && !isValidBibleStrongLexicon(data)) {
            throw new Error('Invalid Strong lexicon data');
        }
        if (assetName === BIBLE_STRONG_TRANSLATION_FILE && !isValidBibleStrongTranslationData(data)) {
            throw new Error('Invalid Strong translation data');
        }
        return { assetName, url, response, data };
    }));
    const cache = await window.caches.open(BIBLE_VERSION_CACHE_NAME);
    await Promise.all(assets.map(({ url, response }) => cache.put(url.href, response.clone())));
    bibleCache[version] = assets.find(asset => asset.assetName === fileName).data;
    if (BIBLE_STRONG_MAP_FILES[version]) {
        bibleStrongDataCache[version] = {
            wordMap: assets.find(asset => asset.assetName === BIBLE_STRONG_MAP_FILES[version]).data,
            lexicon: assets.find(asset => asset.assetName === BIBLE_STRONG_LEXICON_FILE).data,
            translations: assets.find(asset => asset.assetName === BIBLE_STRONG_TRANSLATION_FILE).data
        };
        bibleStrongDataPromises[version] = Promise.resolve(bibleStrongDataCache[version]);
    }
    await refreshOfflineVersionIndicators();
    return bibleCache[version];
}

async function refreshOfflineVersionIndicators() {
    try {
        const buttons = Array.from(document.querySelectorAll('[data-download-bible-version]'));
        await Promise.all(buttons.map(async button => {
            const version = button.dataset.downloadBibleVersion;
            if (!('caches' in window)) {
                button.textContent = '不支援下載';
                button.disabled = true;
                button.dataset.offlineAvailable = 'false';
                return;
            }

            const assetResponses = await Promise.all(
                getBibleVersionAssetNames(version).map(getCachedBibleAssetResponse)
            );
            const cached = assetResponses.every(Boolean);
            button.textContent = cached ? '已下載' : '下載';
            button.disabled = cached;
            button.dataset.offlineAvailable = String(cached);
            button.title = cached
                ? `${BIBLE_VERSION_OPTIONS.find(option => option.id === version)?.label || version} 已保存供離線閱讀`
                : `下載並保存${BIBLE_VERSION_OPTIONS.find(option => option.id === version)?.label || version}`;
            button.setAttribute('aria-label', `${cached ? '已下載' : '下載'}${BIBLE_VERSION_OPTIONS.find(option => option.id === version)?.label || version}`);
        }));
    } catch (error) {
        console.error('無法檢查譯本離線狀態', error);
    }
}

async function downloadSelectedBibleVersion(version, button) {
    if (!version || !button) return;
    button.disabled = true;
    button.textContent = '下載中…';
    button.removeAttribute('title');
    try {
        await downloadBibleVersion(version);
        await loadBibleContent();
    } catch (error) {
        console.error(`無法下載聖經譯本 ${version}`, error);
        button.textContent = '重試下載';
        button.title = String(error?.message || error);
        button.setAttribute('aria-label', `重試下載${BIBLE_VERSION_OPTIONS.find(option => option.id === version)?.label || version}`);
        button.disabled = false;
    }
}

function getBibleVersionOptionsForTestament() {
    return BIBLE_VERSION_OPTIONS.filter(option =>
        option.testament === 'both' || option.testament === activeBibleTestament
    );
}

function isMobileBibleVersionLayout() {
    return window.matchMedia(MOBILE_BIBLE_VERSION_QUERY).matches;
}

function ensureMobileBibleVersionSlots() {
    const availableVersions = getBibleVersionOptionsForTestament();
    const availableIds = new Set(availableVersions.map(option => option.id));
    const preferredIds = ['cuv', 'kjv', ...availableVersions.map(option => option.id)];

    for (let slot = 0; slot < MAX_MOBILE_BIBLE_VERSION_TABS; slot++) {
        const currentVersion = bibleVersionTabs[slot];
        const otherVersion = bibleVersionTabs[slot === 0 ? 1 : 0];
        if (availableIds.has(currentVersion) && currentVersion !== otherVersion) continue;

        const replacement = preferredIds.find(version =>
            availableIds.has(version) &&
            !bibleVersionTabs.some((openVersion, index) => index !== slot && openVersion === version)
        );
        if (!replacement) throw new Error('Unable to find a distinct Bible version for mobile');
        if (slot < bibleVersionTabs.length) {
            bibleVersionTabs[slot] = replacement;
        } else {
            bibleVersionTabs.push(replacement);
        }
    }
}

function renderMobileBibleVersionSelectors(selectors) {
    const versionOptions = getBibleVersionOptionsForTestament();
    selectors.forEach((selector, slot) => {
        selector.replaceChildren();
        versionOptions.forEach(info => {
            const option = document.createElement('option');
            option.value = info.id;
            option.textContent = info.label;
            option.disabled = bibleVersionTabs.some((version, index) =>
                index !== slot && index < MAX_MOBILE_BIBLE_VERSION_TABS && version === info.id
            );
            selector.appendChild(option);
        });
        selector.value = bibleVersionTabs[slot];
    });
}

function selectMobileBibleVersion(slot, version) {
    const info = BIBLE_VERSION_OPTIONS.find(option => option.id === version);
    if (!info) throw new Error(`Unknown Bible version: ${version}`);
    if (info.testament !== 'both' && info.testament !== activeBibleTestament) {
        throw new Error(`${info.label} is unavailable for ${activeBibleTestament}`);
    }
    if (bibleVersionTabs[1 - slot] === version) {
        throw new Error(`${info.label} is already selected in the other mobile selector`);
    }

    const existingIndex = bibleVersionTabs.indexOf(version);
    if (existingIndex >= MAX_MOBILE_BIBLE_VERSION_TABS) {
        bibleVersionTabs[existingIndex] = bibleVersionTabs[slot];
    }
    bibleVersionTabs[slot] = version;
    renderBibleVersionTabs();
    loadBibleContent();
}

function getDisplayedBibleVersionTabs() {
    return isMobileBibleVersionLayout()
        ? bibleVersionTabs.slice(0, MAX_MOBILE_BIBLE_VERSION_TABS)
        : [...bibleVersionTabs];
}

function reorderBibleVersionTabs(sourceVersion, targetVersion) {
    if (sourceVersion === targetVersion || isMobileBibleVersionLayout()) return;

    const sourceIndex = bibleVersionTabs.indexOf(sourceVersion);
    const targetIndex = bibleVersionTabs.indexOf(targetVersion);
    if (sourceIndex < 0 || targetIndex < 0) return;

    bibleVersionTabs.splice(sourceIndex, 1);
    bibleVersionTabs.splice(targetIndex > sourceIndex ? targetIndex - 1 : targetIndex, 0, sourceVersion);
    renderBibleVersionTabs();
    loadBibleContent();
}

function clearBibleVersionTabDragState() {
    draggedBibleVersionTab = null;
    document.querySelectorAll('.bible-version-tab.is-dragging, .bible-version-tab.is-drop-target')
        .forEach(tab => tab.classList.remove('is-dragging', 'is-drop-target'));
}

function renderBibleVersionTabs() {
    const tabs = document.getElementById('bibleVersionTabs');
    const mobileSelectors = [
        document.getElementById('bibleVersionMobilePrimary'),
        document.getElementById('bibleVersionMobileCompare')
    ];
    const addButton = document.getElementById('addBibleVersionTab');
    const addMenu = document.getElementById('bibleVersionAddMenu');
    if (!tabs || mobileSelectors.some(selector => !selector) || !addButton || !addMenu) return;

    const isMobile = isMobileBibleVersionLayout();
    if (isMobile) ensureMobileBibleVersionSlots();
    renderMobileBibleVersionSelectors(mobileSelectors);
    addButton.setAttribute('aria-label', isMobile ? '下載譯本' : '新增或下載譯本');
    addMenu.setAttribute('aria-label', isMobile ? '下載譯本' : '新增或下載譯本');

    tabs.replaceChildren();
    bibleVersionTabs.forEach(version => {
        const info = BIBLE_VERSION_OPTIONS.find(option => option.id === version);
        if (!info) throw new Error(`Unknown Bible version tab: ${version}`);

        const tab = document.createElement('div');
        tab.className = 'bible-version-tab';
        tab.dataset.version = version;
        tab.draggable = !isMobile;
        tab.title = isMobile ? '' : '拖曳以重新排列譯本';
        tab.addEventListener('dragstart', event => {
            if (isMobile || event.target.closest('.bible-version-tab-close')) {
                event.preventDefault();
                return;
            }
            draggedBibleVersionTab = version;
            tab.classList.add('is-dragging');
            if (event.dataTransfer) {
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData('text/plain', version);
            }
        });
        tab.addEventListener('dragover', event => {
            if (isMobile || !draggedBibleVersionTab || draggedBibleVersionTab === version) return;
            event.preventDefault();
            if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
            tab.classList.add('is-drop-target');
        });
        tab.addEventListener('dragleave', () => tab.classList.remove('is-drop-target'));
        tab.addEventListener('drop', event => {
            if (isMobile) return;
            event.preventDefault();
            const sourceVersion = draggedBibleVersionTab || event.dataTransfer?.getData('text/plain');
            clearBibleVersionTabDragState();
            if (sourceVersion) reorderBibleVersionTabs(sourceVersion, version);
        });
        tab.addEventListener('dragend', clearBibleVersionTabDragState);

        const focusButton = document.createElement('button');
        focusButton.type = 'button';
        focusButton.className = 'bible-version-tab-label';
        focusButton.textContent = info.label;
        focusButton.setAttribute('aria-label', `前往${info.label}`);
        focusButton.addEventListener('click', () => {
            document.getElementById(`col-${version}`)?.scrollIntoView({
                behavior: 'smooth',
                block: 'nearest',
                inline: 'nearest'
            });
        });

        const closeButton = document.createElement('button');
        closeButton.type = 'button';
        closeButton.className = 'bible-version-tab-close';
        closeButton.textContent = '×';
        closeButton.setAttribute('aria-label', `關閉${info.label}分頁`);
        closeButton.addEventListener('click', () => removeBibleVersionTab(version));

        tab.append(focusButton, closeButton);
        tabs.appendChild(tab);
    });

    const versionOptions = getBibleVersionOptionsForTestament();
    addButton.hidden = versionOptions.length === 0;
    addMenu.replaceChildren();
    addMenu.hidden = true;
    addMenu.classList.toggle('is-mobile', isMobile);
    addButton.setAttribute('aria-expanded', 'false');
    versionOptions.forEach(info => {
        const row = document.createElement('div');
        row.className = 'bible-version-menu-item';

        const isOpen = bibleVersionTabs.includes(info.id);
        const versionName = document.createElement('span');
        versionName.className = 'bible-version-name';
        versionName.textContent = info.label;

        const addOption = document.createElement('button');
        addOption.type = 'button';
        addOption.className = 'bible-version-add-option';
        addOption.textContent = info.label;
        addOption.hidden = isMobile;
        addOption.disabled = isOpen || bibleVersionTabs.length >= MAX_BIBLE_VERSION_TABS;
        addOption.title = isOpen
            ? `${info.label}已開啟`
            : addOption.disabled
                ? `最多同時開啟 ${MAX_BIBLE_VERSION_TABS} 個譯本`
                : `新增${info.label}分頁`;
        addOption.addEventListener('click', () => addBibleVersionTab(info.id));

        const downloadButton = document.createElement('button');
        downloadButton.type = 'button';
        downloadButton.className = 'bible-version-download';
        downloadButton.dataset.downloadBibleVersion = info.id;
        downloadButton.setAttribute('aria-label', `下載${info.label}`);
        downloadButton.textContent = '下載';

        row.append(versionName, addOption, downloadButton);
        addMenu.appendChild(row);
    });
    refreshOfflineVersionIndicators();
}

function toggleBibleVersionAddMenu() {
    const menu = document.getElementById('bibleVersionAddMenu');
    const button = document.getElementById('addBibleVersionTab');
    if (!menu || !button || button.hidden) return;
    menu.hidden = !menu.hidden;
    button.setAttribute('aria-expanded', String(!menu.hidden));
}

function closeBibleVersionAddMenu() {
    const menu = document.getElementById('bibleVersionAddMenu');
    const button = document.getElementById('addBibleVersionTab');
    if (!menu || !button) return;
    menu.hidden = true;
    button.setAttribute('aria-expanded', 'false');
}

function addBibleVersionTab(version) {
    const info = BIBLE_VERSION_OPTIONS.find(option => option.id === version);
    if (!info) throw new Error(`Unknown Bible version: ${version}`);
    if (info.testament !== 'both' && info.testament !== activeBibleTestament) {
        throw new Error(`${info.label} is unavailable for ${activeBibleTestament}`);
    }
    if (bibleVersionTabs.includes(version)) {
        throw new Error(`${info.label} is already open`);
    }
    if (bibleVersionTabs.length >= MAX_BIBLE_VERSION_TABS) {
        throw new Error(`A maximum of ${MAX_BIBLE_VERSION_TABS} Bible versions can be open`);
    }

    bibleVersionTabs.push(version);
    renderBibleVersionTabs();
    loadBibleContent();
}

function removeBibleVersionTab(version) {
    const index = bibleVersionTabs.indexOf(version);
    if (index < 0) throw new Error(`Bible version tab is not open: ${version}`);
    bibleVersionTabs.splice(index, 1);
    bibleState.activeVersions = [...bibleVersionTabs];
    renderBibleVersionTabs();
    loadBibleContent();
}

// 初始化：綁定按鈕事件
document.addEventListener('DOMContentLoaded', () => {
    const btnBook = document.getElementById('btnSelectBook');
    const btnChapter = document.getElementById('btnSelectChapter');

    if (btnBook) btnBook.onclick = () => toggleDropdown(1);
    if (btnChapter) btnChapter.onclick = () => toggleDropdown(2);
    const strongLexiconDialog = document.getElementById('bibleStrongLexiconDialog');
    strongLexiconDialog?.addEventListener('click', event => {
        if (event.target === strongLexiconDialog) strongLexiconDialog.close();
    });
    document.getElementById('btnSelectOldTestament')?.addEventListener('click', () => selectBibleTestament('OT'));
    document.getElementById('btnSelectNewTestament')?.addEventListener('click', () => selectBibleTestament('NT'));
    document.getElementById('btnBibleScriptureMode')?.addEventListener('click', () => setBibleViewMode('scripture'));
    document.getElementById('btnBibleInformationMode')?.addEventListener('click', () => setBibleViewMode('information'));
    document.getElementById('btnBibleBookInformationTab')?.addEventListener('click', () => setBibleInformationTab('book'));
    document.getElementById('btnBibleChapterInformationTab')?.addEventListener('click', () => setBibleInformationTab('chapter'));
    document.getElementById('bibleVersionMobilePrimary')?.addEventListener('change', event => {
        selectMobileBibleVersion(0, event.target.value);
    });
    document.getElementById('bibleVersionMobileCompare')?.addEventListener('change', event => {
        selectMobileBibleVersion(1, event.target.value);
    });
    document.getElementById('addBibleVersionTab')?.addEventListener('click', toggleBibleVersionAddMenu);
    document.getElementById('bibleVersionAddMenu')?.addEventListener('click', event => {
        const button = event.target.closest('[data-download-bible-version]');
        if (button) {
            closeBibleVersionAddMenu();
            downloadSelectedBibleVersion(button.dataset.downloadBibleVersion, button);
        }
    });
    document.addEventListener('pointerdown', event => {
        const menu = document.getElementById('bibleVersionAddMenu');
        const button = document.getElementById('addBibleVersionTab');
        if (!menu || menu.hidden || menu.contains(event.target) || button?.contains(event.target)) return;
        closeBibleVersionAddMenu();
    });
    updateBibleTestamentButtons();
    updateBibleViewModeButtons();
    updateBibleInformationTabButtons();
    refreshOfflineVersionIndicators();
    window.matchMedia(MOBILE_BIBLE_VERSION_QUERY).addEventListener('change', () => {
        renderBibleVersionTabs();
        if (bibleViewMode === 'scripture') loadBibleContent();
    });
});

window.addEventListener('online', refreshOfflineVersionIndicators);
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', refreshOfflineVersionIndicators);
}

function toggleDropdown(level) {
    const overlay = document.getElementById('bibleDropdownOverlay');
    const menuBook = document.getElementById('menuBookSelection');
    const menuChapter = document.getElementById('menuChapterSelection');
    const menuVerse = document.getElementById('menuVerseSelection'); // 確保這行有定義

    // 如果點擊的是同一個層級且選單已開啟，則關閉
    if (bibleState.level === level && !overlay.classList.contains('hidden')) {
        overlay.classList.add('hidden');
        return;
    }

    bibleState.level = level;
    overlay.classList.remove('hidden');

    // 先隱藏所有面板
    menuBook.classList.add('hidden');
    menuChapter.classList.add('hidden');
    if (menuVerse) menuVerse.classList.add('hidden');

    // 根據 level 顯示對應面板
    if (level === 1) {
        menuBook.classList.remove('hidden');
        renderBookList();
    } else if (level === 2) {
        menuChapter.classList.remove('hidden');
        renderChapterList();
    }
}

function renderBookList() {
    const container = document.getElementById('menuBookSelection');

    const groups = BIBLE_BOOK_GROUPS.map(group => ({
        ...group,
        books: group.books.filter(shortName =>
            getBookTestament(getFullBookName(shortName)) === activeBibleTestament
        )
    })).filter(group => group.books.length > 0);

    const renderGroup = group => {
        // 從 group.color 中取出主色，自動生成淺色版本給按鈕
        const mainColorClass = group.color;                    // 分類標題顏色
        const lightColorClass = group.color.replace('100', '50').replace('800', '700'); // 按鈕淺色
        return `
            <section class="bible-book-category mb-7" data-book-group="${group.title}">
                <!-- 分類標題 -->
                <div class="flex items-center gap-3 mb-4">
                    <div class="h-px flex-1 bg-gradient-to-r from-transparent via-stone-300 to-transparent"></div>
                    <h4 class="font-bold px-5 py-1.5 rounded-2xl text-sm tracking-wider ${mainColorClass} whitespace-nowrap shadow-sm">
                        ${group.title}
                    </h4>
                    <div class="h-px flex-1 bg-gradient-to-r from-transparent via-stone-300 to-transparent"></div>
                </div>
                
                <!-- 經卷按鈕 -->
                <div class="bible-book-grid grid grid-cols-6 gap-2.5">
                    ${group.books.map(shortName => {
                        const fullName = getFullBookName(shortName);
                        return `
                            <button onclick="selectBook('${fullName}')" 
                                    class="h-11 border border-stone-200 rounded-2xl flex items-center justify-center bg-white hover:bg-amber-50 active:bg-amber-100 transition-all ${lightColorClass}">
                                <span class="bible-book-name-full">${fullName}</span>
                                <span class="bible-book-name-short">${shortName}</span>
                            </button>
                        `;
                    }).join('')}
                </div>
            </section>
        `;
    };

    container.classList.add('has-testament-book-columns');
    const html = `
        <div class="bible-book-category-grid">
            <div class="bible-book-category-column">${groups.slice(0, -2).map(renderGroup).join('')}</div>
            <div class="bible-book-category-column">${groups.slice(-2).map(renderGroup).join('')}</div>
        </div>`;

    container.innerHTML = html;
}

function getBookTestament(bookName) {
    const bookIndex = Object.keys(BIBLE_ID_MAP).indexOf(bookName);
    return bookIndex >= 39 ? 'NT' : 'OT';
}

function updateBibleTestamentButtons() {
    const buttons = [
        ['OT', document.getElementById('btnSelectOldTestament')],
        ['NT', document.getElementById('btnSelectNewTestament')]
    ];
    buttons.forEach(([testament, button]) => {
        if (!button) return;
        const selected = testament === activeBibleTestament;
        button.setAttribute('aria-pressed', String(selected));
        button.classList.toggle('active', selected);
    });
    renderBibleVersionTabs();
}

function syncBibleTestamentForBook(bookName) {
    const testament = getBookTestament(bookName);
    if (activeBibleTestament === testament) return;
    activeBibleTestament = testament;
    updateBibleTestamentButtons();
}

window.syncBibleTestamentForBook = syncBibleTestamentForBook;

function selectBibleTestament(testament) {
    if (testament !== 'OT' && testament !== 'NT') {
        throw new Error(`Unknown Bible testament: ${testament}`);
    }

    const overlay = document.getElementById('bibleDropdownOverlay');
    const bookPickerOpen = bibleState.level === 1 && overlay && !overlay.classList.contains('hidden');
    if (testament === activeBibleTestament && bookPickerOpen) {
        toggleDropdown(1);
        return;
    }

    activeBibleTestament = testament;
    updateBibleTestamentButtons();

    if (bookPickerOpen) {
        renderBookList();
    } else {
        toggleDropdown(1);
    }
}

function updateBibleViewModeButtons() {
    const buttons = [
        ['scripture', document.getElementById('btnBibleScriptureMode')],
        ['information', document.getElementById('btnBibleInformationMode')]
    ];
    buttons.forEach(([viewMode, button]) => {
        if (!button) return;
        const selected = viewMode === bibleViewMode;
        button.setAttribute('aria-pressed', String(selected));
        button.classList.toggle('active', selected);
    });
}

function updateBibleInformationTabButtons() {
    const buttons = [
        ['book', document.getElementById('btnBibleBookInformationTab')],
        ['chapter', document.getElementById('btnBibleChapterInformationTab')]
    ];
    buttons.forEach(([tab, button]) => {
        if (!button) return;
        button.setAttribute('aria-selected', String(tab === bibleInformationTab));
    });
}

function setBibleInformationTab(tab) {
    if (tab !== 'book' && tab !== 'chapter') {
        throw new Error(`Unknown Bible information tab: ${tab}`);
    }

    bibleInformationTab = tab;
    updateBibleInformationTabButtons();
    if (bibleViewMode === 'information') {
        renderBibleInformation().catch(error => {
            console.error('無法顯示聖經資料', error);
        });
    }
}

function closeBibleSearchResults() {
    const panel = document.getElementById('bibleSearchFullResults');
    if (!panel || panel.hidden) return;
    panel.hidden = true;
    panel.replaceChildren();
}

function setBibleViewMode(viewMode, { reloadScripture = true } = {}) {
    if (viewMode !== 'scripture' && viewMode !== 'information') {
        throw new Error(`Unknown Bible view mode: ${viewMode}`);
    }

    closeBibleSearchResults();
    const previousMode = bibleViewMode;
    bibleViewMode = viewMode;
    document.body.classList.toggle('bible-information-active', viewMode === 'information');

    const reader = document.getElementById('bibleReaderContainer');
    reader?.classList.toggle('information-mode', viewMode === 'information');
    updateBibleViewModeButtons();

    const overlay = document.getElementById('bibleDropdownOverlay');
    overlay?.classList.add('hidden');

    if (viewMode === 'information') {
        updateBibleInformationTabButtons();
        renderBibleInformation().catch(error => {
            console.error('無法顯示聖經資料', error);
        });
    } else if (reloadScripture && previousMode !== 'scripture') {
        loadBibleContent();
    }
}

function notifyBibleChapterOpened() {
    window.dispatchEvent(new CustomEvent('mapbible:bible-chapter-opened', {
        detail: { book: bibleState.currentBook, chapter: bibleState.currentChapter, view: bibleViewMode }
    }));
}

function refreshBibleReaderContent() {
    document.body.classList.toggle('bible-information-active', bibleViewMode === 'information');
    if (bibleViewMode === 'information') {
        return renderBibleInformation().catch(error => {
            console.error('無法顯示聖經信息', error);
        });
    }
    return loadBibleContent();
}

async function loadBibleInformationRows() {
    if (bibleInformationRows) return bibleInformationRows;
    if (bibleInformationLoadPromise) return bibleInformationLoadPromise;

    const feed = window.MAPBIBLE_REFERENCE_FEEDS?.bible;
    if (!feed?.url || typeof loadReferenceCsvText !== 'function') {
        throw new Error('Bible information feed is not configured.');
    }

    const finishLoading = window.beginReferenceDataLoading?.('Bible') || (() => {});
    bibleInformationLoadPromise = (async () => {
        const csvText = await loadReferenceCsvText(feed.url);
        const parsed = await window.parseChatCsv(csvText, { trimHeaders: true });
        if (parsed.errors.length > 0) {
            throw new Error(`Invalid Bible information CSV: ${parsed.errors[0].message}`);
        }

        const headers = parsed.meta.fields || [];
        const missingHeaders = ['books', 'CNname'].filter(header => !headers.includes(header));
        if (missingHeaders.length > 0) {
            throw new Error(`Bible information CSV is missing headers: ${missingHeaders.join(', ')}`);
        }

        const rows = parsed.data.filter(row => row.books?.trim() || row.CNname?.trim());
        if (rows.length === 0) {
            throw new Error('Bible information CSV contains no book records.');
        }

        const seenBooks = new Set();
        rows.forEach(row => {
            const bookName = row.CNname?.trim();
            if (!row.books?.trim() || !bookName || !BIBLE_ID_MAP[bookName]) {
                throw new Error(`Invalid Bible book mapping: ${row.books || '(empty)'} / ${bookName || '(empty)'}`);
            }
            if (seenBooks.has(bookName)) {
                throw new Error(`Duplicate Bible book name: ${bookName}`);
            }
            seenBooks.add(bookName);
        });

        bibleInformationRows = rows;
        console.log('✅ Bible 同步成功！');
        return rows;
    })().catch(error => {
        bibleInformationLoadPromise = null;
        throw error;
    }).finally(finishLoading);

    return bibleInformationLoadPromise;
}

function appendBibleInformationText(container, value) {
    const text = String(value || '');
    const bookNames = Object.keys(BIBLE_ID_MAP)
        .sort((left, right) => right.length - left.length)
        .map(escapeRegex)
        .join('|');
    const referencePattern = new RegExp(
        `(${bookNames})\\s*(\\d{1,3}):(\\d{1,3})(?:\\s*[-–—]\\s*\\d{1,3})?`,
        'g'
    );
    const urlPattern = /https?:\/\/[^\s<>"'，。；,]+/g;
    let cursor = 0;
    let referenceMatch;
    let urlMatch;

    while (true) {
        referencePattern.lastIndex = cursor;
        urlPattern.lastIndex = cursor;
        referenceMatch = referencePattern.exec(text);
        urlMatch = urlPattern.exec(text);
        if (!referenceMatch && !urlMatch) break;

        const isUrl = urlMatch && (!referenceMatch || urlMatch.index < referenceMatch.index);
        const match = isUrl ? urlMatch : referenceMatch;
        container.appendChild(document.createTextNode(text.slice(cursor, match.index)));
        const link = document.createElement('a');
        link.className = 'bible-information-reference';
        link.href = '#';
        if (isUrl) {
            link.href = match[0];
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.textContent = '開啟來源';
            link.setAttribute('aria-label', `開啟外部來源：${match[0]}`);
        } else {
            const [, bookName, chapter, verse] = match;
            link.textContent = match[0];
            link.addEventListener('click', event => {
                event.preventDefault();
                openBibleInformationReference(bookName, Number(chapter), Number(verse));
            });
        }
        container.appendChild(link);
        cursor = match.index + match[0].length;
    }

    container.appendChild(document.createTextNode(text.slice(cursor)));
}

function appendCcbibleStudyLink(container, bookName, chapter = null) {
    const bookPath = CCBIBLE_STUDY_BOOK_PATHS[bookName];
    if (!bookPath) {
        throw new Error(`Missing CCBibleStudy link for ${bookName}.`);
    }

    const paragraph = document.createElement('p');
    paragraph.className = 'bible-information-text bible-information-source-link';
    paragraph.appendChild(document.createTextNode('延伸查經資料：'));

    const link = document.createElement('a');
    link.className = 'bible-information-reference';
    const pageDigits = bookName === "詩篇" ? 3 : 2;
    const pageNumber = chapter === null
        ? '0'.repeat(pageDigits)
        : String(chapter).padStart(pageDigits, '0');
    link.href = `https://www.ccbiblestudy.org/${bookPath}${pageNumber}.htm`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = chapter === null
        ? `CCBibleStudy《${bookName}》全書提要`
        : `CCBibleStudy《${bookName}》第 ${chapter} 章註解`;
    paragraph.appendChild(link);
    container.appendChild(paragraph);
}

function appendBibleOutlineText(container, value, bookName) {
    const text = String(value || '').replace(/；(?!\r?\n)/g, '；\n');
    const referencePattern = /(\d{1,3}):(\d{1,3})/g;
    let cursor = 0;
    let match;

    while ((match = referencePattern.exec(text)) !== null) {
        container.appendChild(document.createTextNode(text.slice(cursor, match.index)));
        const chapter = Number(match[1]);
        const verse = Number(match[2]);

        const link = document.createElement('a');
        link.className = 'bible-information-reference';
        link.href = '#';
        link.textContent = match[0];
        link.addEventListener('click', event => {
            event.preventDefault();
            openBibleInformationReference(bookName, chapter, verse);
        });
        container.appendChild(link);
        cursor = referencePattern.lastIndex;
    }

    container.appendChild(document.createTextNode(text.slice(cursor)));
}

function createBibleInformationCard(title, value, emptyMessage, bookName, chapter) {
    const card = document.createElement('article');
    card.className = 'bible-information-card';

    const heading = document.createElement('h3');
    heading.className = 'bible-information-title';
    heading.textContent = title;
    card.appendChild(heading);

    const body = document.createElement('p');
    body.className = value ? 'bible-information-text' : 'bible-information-text bible-information-empty';
    if (value) {
        appendBibleInformationText(body, value);
    } else {
        body.textContent = emptyMessage;
    }
    card.appendChild(body);
    appendCcbibleStudyLink(card, bookName, chapter);
    return card;
}

function createBibleInformationSection(title, fields, emptyMessage, outlineBookName = '') {
    const section = document.createElement('section');
    section.className = 'bible-information-section';

    const heading = document.createElement('h3');
    heading.className = 'bible-information-section-title';
    heading.textContent = title;
    section.appendChild(heading);

    const availableFields = fields.filter(([, value]) => value);
    if (availableFields.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'bible-information-text bible-information-empty';
        empty.textContent = emptyMessage;
        section.appendChild(empty);
        return section;
    }

    availableFields.forEach(([fieldTitle, value, fieldType]) => {
        const field = document.createElement('div');
        field.className = 'bible-information-field';

        if (fieldTitle) {
            const fieldHeading = document.createElement('h4');
            fieldHeading.className = 'bible-information-field-title';
            fieldHeading.textContent = fieldTitle;
            field.appendChild(fieldHeading);
        }

        const body = document.createElement('p');
        body.className = 'bible-information-text';
        if (fieldType === 'outline') {
            appendBibleOutlineText(body, value, outlineBookName);
        } else {
            appendBibleInformationText(body, value);
        }
        field.appendChild(body);
        section.appendChild(field);
    });

    return section;
}

async function renderBibleInformation() {
    const panel = document.getElementById('bibleInformationArea');
    if (!panel) return;

    panel.replaceChildren();
    const loading = document.createElement('p');
    loading.className = 'bible-information-empty';
    loading.textContent = '正在載入書卷資料…';
    panel.appendChild(loading);

    try {
        const rows = await loadBibleInformationRows();
        const row = rows.find(item => item.CNname?.trim() === bibleState.CNname);
        if (!row) {
            throw new Error(`No Bible information row found for ${bibleState.CNname}.`);
        }

        const content = document.createElement('div');
        content.className = 'bible-information-content';
        const title = document.createElement('h2');
        title.className = 'mb-4 text-2xl font-bold text-amber-950';
        title.textContent = row.CNname.trim();
        content.appendChild(title);

        if (bibleInformationTab === 'book') {
            content.appendChild(createBibleInformationSection(
                '全書概要與主題',
                [
                    ['全書概要', row.BookSummary?.trim()],
                    ['背景與脈絡', row.Background?.trim()],
                    ['主要主題', row.KeyThemes?.trim()],
                    ['全書大綱', row.Outline?.trim(), 'outline']
                ],
                '本卷全書概要資料尚未填寫。',
                row.CNname.trim()
            ));
            content.appendChild(createBibleInformationSection(
                '作者與成書背景',
                [
                    ['成書時期', row.DateWritten?.trim()],
                    ['作者', row.Author?.trim()],
                    ['原始讀者', row.Audience?.trim()]
                ],
                '本卷作者、成書時期及讀者資料尚未填寫。'
            ));
            const sourceSection = createBibleInformationSection(
                '資料來源',
                [['', row.Source?.trim()]],
                '本卷資料來源尚未填寫。'
            );
            appendCcbibleStudyLink(sourceSection, row.CNname.trim());
            content.appendChild(sourceSection);
        } else {
            const chapterKey = `Chapter ${bibleState.currentChapter}`;
            const chapterSummary = row[chapterKey]?.trim() || row[`Chapter${bibleState.currentChapter}`]?.trim();
            content.appendChild(createBibleInformationCard(
                `${row.CNname.trim()} 第 ${bibleState.currentChapter} 章`,
                chapterSummary,
                `本章摘要尚未填寫；請在 Bible 工作表的「${chapterKey}」欄補上摘要、重點及經文參照。`,
                row.CNname.trim(),
                bibleState.currentChapter
            ));
        }

        panel.replaceChildren(content);
        if (bibleViewMode === 'information') notifyBibleChapterOpened();
    } catch (error) {
        panel.replaceChildren();
        const message = document.createElement('p');
        message.className = 'bible-information-empty';
        message.setAttribute('role', 'alert');
        message.textContent = `聖經資料載入失敗：${error.message}`;
        panel.appendChild(message);
        throw error;
    }
}

function openBibleInformationReference(bookName, chapter, verse) {
    bibleState.CNname = bookName;
    bibleState.currentBook = getBookId(bookName);
    bibleState.currentChapter = chapter;
    bibleState.currentVerse = verse;
    bibleState.level = 3;
    syncBibleTestamentForBook(bookName);

    document.getElementById('btnSelectBook').innerText = `${bookName} ▼`;
    document.getElementById('btnSelectChapter').innerText = `第 ${chapter} 章 ▼`;
    document.getElementById('bibleDropdownOverlay').classList.add('hidden');
    setBibleViewMode('scripture', { reloadScripture: false });
    loadBibleContent(verse);
}

function toggleVerseHighlight(element) {
    const verseRow = element.closest('.verse-row');
    if (!verseRow) return;

    // 取出這一節的節數
    const match = verseRow.className.match(/verse-line-(\d+)/);
    if (!match) return;
    const verseNum = parseInt(match[1]);

    // 鎖定 bibleState
    bibleState.currentVerse = verseNum;

    // 移除其他所有持久高亮
    document.querySelectorAll('.verse-row').forEach(row => {
        row.classList.remove('highlight-locked');
    });

    // 為當前這一節加上持久高亮（黃色）
    verseRow.classList.add('highlight-locked');

    console.log(`✅ 已鎖定經文：${bibleState.CNname} ${bibleState.currentChapter}:${verseNum}`);
}

function selectBook(bookName) {
    bibleState.CNname = bookName;                    // 更新中文書名
    bibleState.currentBook = getBookId(bookName);    // ← 關鍵：同步內部 ID
    syncBibleTestamentForBook(bookName);
    if (bibleViewMode === 'information') {
        bibleState.currentChapter = 1;
        bibleState.currentVerse = 1;
        const btnChapter = document.getElementById('btnSelectChapter');
        if (btnChapter) btnChapter.innerText = '第 1 章 ▼';
    }

    // 更新頂部按鈕顯示
    const btnBook = document.getElementById('btnSelectBook');
    if (btnBook) {
        btnBook.innerText = `${bookName} ▼`;
    }

    toggleDropdown(2);   // 跳到選擇章節
}

async function renderChapterList() {
    const container = document.getElementById('menuChapterSelection');
    const bookName = bibleState.CNname;
    
    let chapterCount = 50; 
    try {
        const data = await loadBibleVersionData('cuv');
        const bookData = data.find(b => b.id === BIBLE_ID_MAP[bookName]);
        chapterCount = bookData ? bookData.chapters.length : 50;
    } catch (e) { }

    container.innerHTML = `
        <h3 class="text-lg font-bold mb-4 text-stone-700 border-b border-stone-300 pb-2">${bookName} - 選擇章節</h3>
        <div class="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 gap-2">
            ${Array.from({length: chapterCount}, (_, i) => `
                <button onclick="selectChapter(${i + 1})" 
                        class="h-12 border border-stone-300 rounded flex items-center justify-center bg-white hover:bg-amber-100 transition-colors">
                    ${i + 1}
                </button>
            `).join('')}
        </div>
    `;
}

function selectChapter(chapter) {
    bibleState.currentChapter = chapter;

    // 更新頂部 UI
    const btnChapter = document.getElementById('btnSelectChapter');
    if (btnChapter) btnChapter.innerText = `第 ${chapter} 章 ▼`;

    // === 重要：確保書名狀態是最新的 ===
    const btnBook = document.getElementById('btnSelectBook');
    if (btnBook) {
        bibleState.CNname = btnBook.innerText.replace(' ▼', '').trim();   // 從按鈕取最新書名
    }
    syncBibleTestamentForBook(bibleState.CNname);

    if (bibleViewMode === 'information') {
        bibleState.currentVerse = 1;
        document.getElementById('bibleDropdownOverlay').classList.add('hidden');
        document.getElementById('menuChapterSelection').classList.add('hidden');
        document.getElementById('menuVerseSelection').classList.add('hidden');
        renderBibleInformation().catch(error => {
            console.error('無法顯示聖經資料', error);
        });
        return;
    }

    // 切換面板：隱藏章節，顯示節數
    document.getElementById('menuChapterSelection').classList.add('hidden');
    document.getElementById('menuVerseSelection').classList.remove('hidden');

    renderVerseList();
}

// 2. 生成節數按鈕
async function renderVerseList() {
    const container = document.getElementById('menuVerseSelection');
    const bookName = bibleState.CNname;
    const chapterIdx = bibleState.currentChapter - 1;

    let verseCount = 0;
    try {
        const bookId = BIBLE_ID_MAP[bookName];
        const bookData = await loadBibleBookData('cuv', bookId);
        
        if (bookData && bookData.chapters[chapterIdx]) {
            verseCount = bookData.chapters[chapterIdx].length;
        }
    } catch (e) { 
        verseCount = 50; // fallback
    }

    container.innerHTML = `
        <h3 class="text-lg font-bold mb-4 text-stone-700 border-b border-stone-300 pb-2">
            ${bookName} 第 ${bibleState.currentChapter} 章 - 選擇節數
        </h3>
        <div class="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 gap-2">
            ${Array.from({length: verseCount}, (_, i) => `
                <button onclick="selectVerse(${i + 1})" 
                        class="h-12 border border-stone-300 rounded flex items-center justify-center bg-white hover:bg-amber-100 transition-colors">
                    ${i + 1}
                </button>
            `).join('')}
        </div>
    `;
}

// 3. 選擇節數 -> 隱藏選單並執行讀取
function selectVerse(verse) {
    bibleState.level = 3; 
    document.getElementById('bibleDropdownOverlay').classList.add('hidden');
    loadBibleContent(verse); // 先載入經文   
    setTimeout(() => {
        temporaryHighlightVerse(verse);
    }, 800);   // 延遲一點再高亮，避免載入動畫干擾800ms比較穩定
}

/**
 * 載入聖經內容
 * @param {number|null} targetVerse - 若有傳入值則跳轉該節，若為 null 則沿用快取或初始值
 */
let bibleContentLoadRevision = 0;
let bibleReturnContext = null;

function clearBibleReturnContext() {
    bibleReturnContext = null;
    const btn = document.getElementById('btnReturnToStory');
    if (btn) {
        btn.hidden = true;
        btn.classList.add('hidden');
        btn.onclick = null;
    }
}

function setBibleReturnContext(context) {
    if (!context || typeof context.onReturn !== 'function') {
        clearBibleReturnContext();
        return;
    }
    bibleReturnContext = context;
    const btn = document.getElementById('btnReturnToStory');
    if (btn) {
        btn.textContent = context.label || '↩ 返回故事模式';
        btn.hidden = false;
        btn.classList.remove('hidden');
        btn.onclick = (event) => {
            event.preventDefault();
            const handler = bibleReturnContext?.onReturn;
            clearBibleReturnContext();
            handler?.();
        };
    }
}

if (typeof window !== 'undefined') {
    window.setBibleReturnContext = setBibleReturnContext;
    window.clearBibleReturnContext = clearBibleReturnContext;
}

async function loadBibleContent(targetVerse = null, options = {}) {
    const loadRevision = ++bibleContentLoadRevision;
    closeBibleSearchResults();
    // --- 核心記憶邏輯 ---
    if (targetVerse !== null) {
        // 1. 如果有明確傳入目標（例如點擊搜尋結果或地圖），更新目前的紀錄
        bibleState.currentVerse = targetVerse;
        isFirstTimeBible = false; 
    } else if (isFirstTimeBible) {
        // 2. 如果是「第一次」進入聖經且沒有指定目標，預設為 1
        bibleState.currentVerse = 1;
        isFirstTimeBible = false;
    }
    // 3. 其他情況（從預設模式返回），不改動 bibleState.currentVerse，直接沿用舊值

    // 取得最終要滾動到的節數
    const finalScrollVerse = bibleState.currentVerse;

    const area = document.getElementById('bibleReadingArea');
    if (!area) return;
    closeVerseCopyMenu();

    bibleState.activeVersions = getDisplayedBibleVersionTabs();
    if (!bibleState.activeVersions.length) {
        area.innerHTML = '<div class="bible-empty-tabs">請選擇要閱讀的譯本。</div>';
        return;
    }

    area.innerHTML = bibleState.activeVersions.map((v, index) => {
        const version = BIBLE_VERSION_OPTIONS.find(option => option.id === v);
        const displayName = version?.label || v.toUpperCase();
        const completionMessages = getBibleChapterCompletionMessages(v);
        const progressVersionIndex = isMobileBibleVersionLayout()
            ? 0
            : bibleState.activeVersions.length - 1;
        const progressCheck = index === progressVersionIndex ? `
                    <label class="bible-progress-check" for="bibleChapterReadCheckbox">
                        <input id="bibleChapterReadCheckbox" type="checkbox" onchange="setBibleChapterRead(this.checked)">
                        <span>${completionMessages.markRead}</span>
                    </label>` : '';
        return `
            <div class="bible-column" data-script="${version?.script || 'latin'}">
                <div class="bible-header bible-header-with-progress font-bold sticky top-0 z-20">
                    <div class="bible-column-title"><span>${displayName}</span></div>
                    ${progressCheck}
                </div>
                <div id="col-${v}" class="p-5 space-y-5 flex-1 overflow-y-auto" dir="${version?.script === 'hebrew' ? 'rtl' : 'ltr'}">讀取中...</div>
                <div id="bibleChapterPull-${v}" class="bible-chapter-pull-indicator" aria-hidden="true">
                    <span class="bible-chapter-pull-label">${completionMessages.initial}</span>
                </div>
            </div>`;
    }).join('');
    refreshOfflineVersionIndicators();
    if (typeof window.updateBibleChapterProgress === 'function') window.updateBibleChapterProgress();

    try {
        const bookId = bibleState.currentBook;
        const chapterIdx = Math.max(0, (bibleState.currentChapter || 1) - 1);

        const responses = await Promise.all(
            bibleState.activeVersions.map(async version => {
                const versionInfo = BIBLE_VERSION_OPTIONS.find(option => option.id === version);
                if (versionInfo?.testament !== 'both' && versionInfo?.testament !== activeBibleTestament) {
                    return { version, bookData: null, unavailable: true };
                }
                return { version, bookData: await loadBibleBookData(version, bookId), unavailable: false };
            })
        );
        if (loadRevision !== bibleContentLoadRevision) return;

        let renderedChapter = false;
        for (const { version, bookData, unavailable } of responses) {
            const col = document.getElementById(`col-${version}`);
            if (!col) continue;
            if (!bookData) {
                const label = BIBLE_VERSION_OPTIONS.find(option => option.id === version)?.label || version;
                col.textContent = unavailable
                    ? `${label}只適用${BIBLE_VERSION_OPTIONS.find(option => option.id === version)?.testament === 'OT' ? '舊約' : '新約'}。`
                    : `${label}載入失敗。`;
                col.classList.add('bible-version-not-downloaded');
                continue;
            }

            let strongData = null;
            let strongDataError = null;
            if (BIBLE_STRONG_MAP_FILES[version]) {
                try {
                    strongData = await loadBibleStrongData(version);
                    if (loadRevision !== bibleContentLoadRevision) return;
                } catch (error) {
                    strongDataError = error;
                    console.error(`無法載入 ${version} Strong 詞典資料`, error);
                }
            }

            if (bookData && bookData.chapters[chapterIdx]) {
                const verses = bookData.chapters[chapterIdx];
                const fragment = document.createDocumentFragment();
                if (strongDataError) {
                    const notice = document.createElement('p');
                    notice.className = 'bible-strong-data-error';
                    notice.setAttribute('role', 'status');
                    notice.textContent = '原文字典資料未能載入；經文仍可閱讀，請重新載入或下載此譯本重試。';
                    fragment.appendChild(notice);
                }
                verses.forEach((text, verseIndex) => {
                    const row = document.createElement('div');
                    row.className = `verse-row verse-line-${verseIndex + 1} p-1`;
                    setupVerseCopyInteractions(row);

                    const number = document.createElement('span');
                    number.className = 'text-amber-700 font-bold mr-2';
                    number.textContent = verseIndex + 1;

                    const verseText = document.createElement('span');
                    verseText.className = 'verse-text text-stone-800';
                    if (text) {
                        const displayText = version === 'wlc' ? text.replace(/\?/gu, '־') : text;
                        const wordIds = strongData?.wordMap.books[bookId]?.[chapterIdx]?.[verseIndex];
                        if (wordIds) {
                            appendBibleOriginalWords(
                                verseText,
                                displayText,
                                wordIds,
                                version,
                                verseIndex
                            );
                        } else {
                            verseText.textContent = displayText;
                        }
                    } else {
                        verseText.textContent = '〔此底本未收錄此節〕';
                        row.classList.add('bible-verse-unattested');
                    }
                    setupVerseTextSelection(verseText);

                    row.append(number, verseText);
                    row.addEventListener('click', (event) => {
                        if (row.dataset.longPressTriggered === 'true') {
                            event.preventDefault();
                            event.stopImmediatePropagation();
                            delete row.dataset.longPressTriggered;
                            return;
                        }
                        if (hasSelectedVerseText(row)) return;
                        toggleVerseHighlight(row);
                    });
                    fragment.appendChild(row);
                });
                col.replaceChildren(fragment);
                setupChapterCompletionPull(col);
                renderedChapter = true;
            }
        }

        // UI 同步
        const linksReady = processBibleLinks().catch(error => {
            console.error('Failed to process Bible links', error);
        });
        if (document.getElementById('btnSelectBook')) document.getElementById('btnSelectBook').innerText = `${bibleState.CNname} ▼`;
        if (document.getElementById('btnSelectChapter')) document.getElementById('btnSelectChapter').innerText = `第 ${bibleState.currentChapter} 章 ▼`;
        if (typeof window.updateBibleChapterProgress === 'function') window.updateBibleChapterProgress();
        // --- 滾動到記憶的位置 ---
        const scheduleScroll = typeof requestAnimationFrame === 'function'
            ? (cb) => requestAnimationFrame(() => requestAnimationFrame(cb))
            : (cb) => setTimeout(cb, 0);
        scheduleScroll(async () => {
            if (loadRevision !== bibleContentLoadRevision) return;
            scrollToVerse(finalScrollVerse);
            if (options?.highlight && finalScrollVerse > 0) {
                temporaryHighlightVerse(finalScrollVerse);
            }
            enableSyncScroll();
            enableVerseHoverSync();
            await linksReady;
            if (loadRevision !== bibleContentLoadRevision) return;
            if (renderedChapter && bibleViewMode === 'scripture'
                && bookId === bibleState.currentBook && chapterIdx + 1 === bibleState.currentChapter) {
                notifyBibleChapterOpened();
            }
        });

    } catch (err) {
        area.innerHTML = `<div class="p-10 text-red-600">載入失敗</div>`;
    }
}

function appendBibleOriginalWords(container, verseText, wordIds, version, verseIndex) {
    const fragment = document.createDocumentFragment();
    const normalizedVerseText = version === 'wlc'
        ? String(verseText).replace(/\?/gu, '־')
        : String(verseText);
    const textSegments = normalizedVerseText.match(/\s+|[^\s]+/gu) || [];
    let wordIndex = 0;
    let displayWordIndex = 0;

    textSegments.forEach(segment => {
        if (/^\s+$/u.test(segment)) {
            fragment.appendChild(document.createTextNode(segment));
            return;
        }

        const sourceStrongIds = Array.isArray(wordIds[wordIndex]) ? wordIds[wordIndex] : [];
        const maqafParts = version === 'wlc' ? segment.split('־') : [segment];
        const hasAlignedMaqafParts = maqafParts.length > 1 &&
            sourceStrongIds.length === maqafParts.length;
        const visibleWords = hasAlignedMaqafParts ? maqafParts : [segment];
        visibleWords.forEach((word, partIndex) => {
            const strongIds = hasAlignedMaqafParts
                ? [sourceStrongIds[partIndex]]
                : sourceStrongIds;
            if (!strongIds.length) {
                fragment.appendChild(document.createTextNode(word));
            } else {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'bible-original-word';
                button.dataset.strongIds = strongIds.join(',');
                button.textContent = word;
                button.setAttribute('aria-label', `${word}，Strong ${strongIds.join(', ')}`);
                const currentWordIndex = displayWordIndex;
                button.addEventListener('click', event => {
                    event.preventDefault();
                    event.stopPropagation();
                    openBibleStrongDictionary(word, version, verseIndex, currentWordIndex);
                });
                fragment.appendChild(button);
            }
            displayWordIndex++;
            if (hasAlignedMaqafParts && partIndex < visibleWords.length - 1) {
                fragment.appendChild(document.createTextNode('־'));
            }
        });
        wordIndex++;
    });

    container.replaceChildren(fragment);
}

function getBibleStrongVerseWords(verseText, wordIds, version) {
    const sourceWords = String(verseText).match(/\S+/gu) || [];
    const displayWords = [];

    sourceWords.forEach((sourceWord, sourceWordIndex) => {
        const sourceIds = Array.isArray(wordIds[sourceWordIndex]) ? wordIds[sourceWordIndex] : [];
        const maqafParts = version === 'wlc' ? sourceWord.split(/[־?]/u) : [sourceWord];
        const hasAlignedMaqafParts = maqafParts.length > 1 &&
            sourceIds.length === maqafParts.length;
        const visibleWords = hasAlignedMaqafParts ? maqafParts : [sourceWord];

        visibleWords.forEach((word, partIndex) => {
            displayWords.push({
                text: word,
                strongIds: hasAlignedMaqafParts ? [sourceIds[partIndex]] : sourceIds,
                separatorAfter: hasAlignedMaqafParts && partIndex < visibleWords.length - 1 ? '־' : ''
            });
        });
    });

    return displayWords;
}

function openBibleStrongDictionary(originalWord, version, verseIndex, clickedWordIndex) {
    const dialog = document.getElementById('bibleStrongLexiconDialog');
    const reference = document.getElementById('bibleStrongLexiconReference');
    const entriesContainer = document.getElementById('bibleStrongLexiconEntries');
    if (!dialog || !reference || !entriesContainer) {
        throw new Error('Strong lexicon dialog elements are missing');
    }

    const versionLabel = BIBLE_VERSION_OPTIONS.find(option => option.id === version)?.label || version;
    const bookId = bibleState.currentBook;
    const chapterIndex = bibleState.currentChapter - 1;
    const verseReference = `${bibleState.CNname} ${bibleState.currentChapter}:${verseIndex + 1}`;
    const originalVerse = document.querySelector(
        `#col-${version} .verse-line-${verseIndex + 1} .verse-text`
    )?.textContent?.trim() || originalWord;
    reference.textContent = `${verseReference} · ${versionLabel}`;
    entriesContainer.replaceChildren();

    const lexicon = bibleStrongDataCache[version]?.lexicon?.entries || {};
    const wordIds = bibleStrongDataCache[version]?.wordMap?.books?.[bookId]?.[chapterIndex]?.[verseIndex] || [];
    const section = document.createElement('section');
    section.className = 'bible-strong-verse';
    const cuvReference = document.createElement('div');
    cuvReference.className = 'bible-strong-cuv-reference';
    const cuvHeading = document.createElement('h3');
    cuvHeading.textContent = '和合本對照';
    const cuvVerseText = document.createElement('p');
    cuvVerseText.className = 'bible-strong-cuv-verse';
    cuvVerseText.textContent = '載入中…';
    cuvReference.append(cuvHeading, cuvVerseText);

    const originalVerseText = document.createElement('p');
    originalVerseText.className = 'bible-strong-verse-original';
    originalVerseText.dir = version === 'wlc' ? 'rtl' : 'ltr';
    const displayWords = getBibleStrongVerseWords(originalVerse, wordIds, version);
    displayWords.forEach((displayWord, wordIndex) => {
        const word = document.createElement('button');
        word.type = 'button';
        word.className = 'bible-strong-verse-original-word';
        word.dataset.wordIndex = String(wordIndex);
        word.setAttribute('aria-label', `${displayWord.text}，選取原文詞語 ${wordIndex + 1}`);
        word.textContent = displayWord.text;
        word.addEventListener('click', () => selectBibleStrongVerseWord(section, wordIndex));
        originalVerseText.appendChild(word);
        if (displayWord.separatorAfter) {
            originalVerseText.appendChild(document.createTextNode(displayWord.separatorAfter));
        } else if (wordIndex < displayWords.length - 1) {
            originalVerseText.appendChild(document.createTextNode(' '));
        }
    });
    const heading = document.createElement('h3');
    heading.textContent = '全節 Strong 詞義';
    const wordGrid = document.createElement('div');
    wordGrid.className = 'bible-strong-verse-grid';
    wordGrid.dir = version === 'wlc' ? 'rtl' : 'ltr';
    wordGrid.setAttribute('aria-label', '本節逐詞 Strong 詞義');

    displayWords.forEach((displayWord, wordIndex) => {
        const ids = displayWord.strongIds;
        const article = document.createElement('article');
        article.className = 'bible-strong-verse-word';
        article.dir = version === 'wlc' ? 'rtl' : 'ltr';
        article.dataset.wordIndex = String(wordIndex);
        article.setAttribute('role', 'button');
        article.setAttribute('tabindex', '0');
        article.setAttribute('aria-pressed', 'false');
        article.addEventListener('click', () => selectBibleStrongVerseWord(section, wordIndex));
        article.addEventListener('keydown', event => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            selectBibleStrongVerseWord(section, wordIndex);
        });

        const word = document.createElement('h4');
        word.className = 'bible-strong-verse-word-text';
        word.textContent = displayWord.text;
        article.appendChild(word);

        if (ids.length) {
            ids.forEach(id => {
                const entry = lexicon[id];
                if (!entry) return;
                const strongId = document.createElement('p');
                strongId.className = 'bible-strong-lexicon-id';
                strongId.textContent = `Strong ${entry.strongId}`;
                const gloss = document.createElement('p');
                gloss.className = 'bible-strong-verse-word-gloss';
                gloss.textContent = `詞義：${window.BibleStrongTranslation.getGloss(
                    bibleStrongDataCache[version]?.translations,
                    id,
                    entry.gloss
                )}`;
                article.append(strongId, gloss);
            });
        }
        if (!ids.length || article.children.length === 1) {
            const missingGloss = document.createElement('p');
            missingGloss.className = 'bible-strong-verse-word-missing';
            missingGloss.textContent = '沒有 Strong 詞條';
            article.appendChild(missingGloss);
        }
        wordGrid.appendChild(article);
    });

    section.append(cuvReference, originalVerseText, heading, wordGrid);
    entriesContainer.appendChild(section);

    if (!dialog.open) dialog.showModal();

    const dictionaryReference = `${bookId}:${chapterIndex}:${verseIndex}`;
    dialog.dataset.dictionaryReference = dictionaryReference;
    loadBibleVersionData('cuv').then(cuvBooks => {
        if (dialog.dataset.dictionaryReference !== dictionaryReference) return;
        const cuvBook = cuvBooks.find(book => book.id.toLowerCase() === bookId.toLowerCase());
        const cuvVerse = cuvBook?.chapters?.[chapterIndex]?.[verseIndex];
        cuvVerseText.textContent = typeof cuvVerse === 'string' && cuvVerse.trim()
            ? cuvVerse
            : '〔和合本未收錄此節〕';
    }).catch(error => {
        console.error(`Unable to load CUV cross-reference for ${verseReference}`, error);
        if (dialog.dataset.dictionaryReference === dictionaryReference) {
            cuvVerseText.textContent = '和合本對照載入失敗。';
            cuvVerseText.classList.add('is-error');
        }
    });
    selectBibleStrongVerseWord(section, clickedWordIndex);
}

function selectBibleStrongVerseWord(section, selectedWordIndex) {
    section.querySelectorAll('[data-word-index]').forEach(word => {
        const selected = Number(word.dataset.wordIndex) === selectedWordIndex;
        word.classList.toggle('is-selected', selected);
        word.setAttribute('aria-pressed', String(selected));
    });
}

function hasSelectedVerseText(row) {
    const selection = window.getSelection();
    const verseText = row.querySelector('.verse-text');
    if (!selection || selection.isCollapsed || selection.rangeCount === 0 || !verseText) return false;
    return selection.getRangeAt(0).intersectsNode(verseText);
}

function getBibleCaretPosition(x, y) {
    const position = document.caretPositionFromPoint?.(x, y);
    if (position) return { node: position.offsetNode, offset: position.offset };

    const range = document.caretRangeFromPoint?.(x, y);
    return range ? { node: range.startContainer, offset: range.startOffset } : null;
}

function isBibleVerseCaretPosition(position) {
    if (!position?.node) return false;
    const nodeElement = position.node.nodeType === 1 ? position.node : position.node.parentElement;
    const verseText = nodeElement?.closest?.('.verse-text');
    const readingArea = document.getElementById('bibleReadingArea');
    return Boolean(verseText && readingArea?.contains(verseText));
}

function setBibleTextSelection(anchor, focus) {
    const selection = window.getSelection();
    if (!selection) return;

    if (typeof selection.setBaseAndExtent === 'function') {
        selection.setBaseAndExtent(anchor.node, anchor.offset, focus.node, focus.offset);
        return;
    }

    selection.removeAllRanges();
    selection.collapse(anchor.node, anchor.offset);
    selection.extend(focus.node, focus.offset);
}

function setupVerseTextSelection(verseText) {
    let anchor = null;
    let startX = 0;
    let startY = 0;
    let selectionStarted = false;
    let lastTap = null;

    verseText.addEventListener('pointerdown', (event) => {
        if (event.pointerType !== 'touch' || event.button !== 0) return;

        const position = getBibleCaretPosition(event.clientX, event.clientY);
        if (!isBibleVerseCaretPosition(position) || !verseText.contains(position.node)) {
            lastTap = null;
            return;
        }

        const now = Date.now();
        const isDoubleTap = lastTap &&
            now - lastTap.time <= 450 &&
            Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) <= 24;
        if (!isDoubleTap) {
            lastTap = { x: event.clientX, y: event.clientY, time: now, position };
            return;
        }

        anchor = lastTap.position;
        lastTap = null;
        startX = event.clientX;
        startY = event.clientY;
        selectionStarted = false;
    });

    verseText.addEventListener('pointermove', (event) => {
        if (!anchor && lastTap && Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) >= 8) {
            lastTap = null;
            return;
        }
        if (!anchor || Math.hypot(event.clientX - startX, event.clientY - startY) < 5) return;

        const focus = getBibleCaretPosition(event.clientX, event.clientY);
        if (!isBibleVerseCaretPosition(focus)) return;

        selectionStarted = true;
        event.preventDefault();
        setBibleTextSelection(anchor, focus);
    });

    const finishSelection = (event) => {
        if (!anchor) {
            if (event.type === 'pointercancel') lastTap = null;
            return;
        }

        if (selectionStarted) {
            const focus = getBibleCaretPosition(event.clientX, event.clientY);
            if (isBibleVerseCaretPosition(focus)) setBibleTextSelection(anchor, focus);
            event.preventDefault();
        }

        anchor = null;
        selectionStarted = false;
    };

    verseText.addEventListener('pointerup', finishSelection);
    verseText.addEventListener('pointercancel', finishSelection);
}

function getBibleChapterCompletionMessages(versionTag) {
    if (['kjv', 'bbe'].includes(String(versionTag).toLowerCase())) {
        return {
            markRead: 'Mark chapter as read',
            initial: '⬆ Swipe up / drag up to complete chapter',
            pulling: 'Keep pulling up to complete',
            release: '✨ Release to mark chapter as read ✨',
            scrolling: 'Keep scrolling down to complete',
            pause: '✨ Pause scrolling to mark chapter as read ✨',
            completed: 'Chapter completed!'
        };
    }

    return {
        markRead: '標記本章已讀',
        initial: '⬆ 向上拉／拖曳完成本章',
        pulling: '繼續向上拉完成本章',
        release: '✨ 放開標記本章已讀 ✨',
        scrolling: '繼續向下捲動完成本章',
        pause: '✨ 停止捲動以標記本章已讀 ✨',
        completed: '本章已完成！'
    };
}

function setupChapterCompletionPull(scrollContainer) {
    const indicatorId = `bibleChapterPull-${scrollContainer.id.replace(/^col-/, '')}`;
    const indicator = document.getElementById(indicatorId);
    if (!indicator) return;

    let startX = 0;
    let startY = 0;
    let canPull = false;
    let pullDistance = 0;
    let endHintActive = false;
    let mousePointerId = null;
    let wheelReleaseTimer = null;
    const completionThreshold = 58;
    const maximumPull = 88;
    const messages = getBibleChapterCompletionMessages(scrollContainer.id.replace(/^col-/, ''));
    const chapterKeyAtSetup = `${bibleState.CNname}:${bibleState.currentChapter}`;
    const label = indicator.querySelector('.bible-chapter-pull-label');

    const resetPull = () => {
        pullDistance = 0;
        indicator.style.height = endHintActive ? '' : '0px';
        indicator.classList.remove('is-pulling', 'is-ready', 'is-celebrating');
        if (label) label.textContent = endHintActive ? messages.scrolling : messages.initial;
    };

    const atChapterEnd = () =>
        scrollContainer.scrollHeight - scrollContainer.scrollTop - scrollContainer.clientHeight <= 3;

    const canCompleteChapter = () => {
        const checkbox = document.getElementById('bibleChapterReadCheckbox');
        return Boolean(checkbox && !checkbox.disabled && !checkbox.checked);
    };

    const updateEndHint = () => {
        const canComplete = canCompleteChapter();
        const distanceFromEnd = scrollContainer.scrollHeight - scrollContainer.scrollTop - scrollContainer.clientHeight;
        if (!canComplete) {
            endHintActive = false;
        } else if (distanceFromEnd <= 3) {
            endHintActive = true;
        } else if (distanceFromEnd > 48) {
            endHintActive = false;
        }

        const showEndHint = endHintActive && canComplete;
        indicator.classList.toggle('is-at-end', showEndHint);
        if (label && !indicator.classList.contains('is-pulling') && !indicator.classList.contains('is-celebrating')) {
            label.textContent = showEndHint ? messages.scrolling : messages.initial;
        }
    };

    const updatePullDistance = distance => {
        if (distance < 10) {
            if (pullDistance > 0) resetPull();
            return false;
        }

        pullDistance = Math.min(maximumPull, distance * 0.58);
        indicator.style.height = `${pullDistance}px`;
        indicator.classList.add('is-pulling');
        const ready = pullDistance >= completionThreshold;
        indicator.classList.toggle('is-ready', ready);
        if (label) label.textContent = ready ? messages.release : messages.pulling;
        return true;
    };

    const addWheelPullDistance = deltaY => {
        pullDistance = Math.min(maximumPull, pullDistance + deltaY * 0.58);
        indicator.style.height = `${pullDistance}px`;
        indicator.classList.add('is-pulling');
        const ready = pullDistance >= completionThreshold;
        indicator.classList.toggle('is-ready', ready);
        if (label) {
            label.textContent = ready
                ? messages.pause
                : messages.scrolling;
        }
    };

    scrollContainer.addEventListener('scroll', updateEndHint, { passive: true });
    document.getElementById('bibleChapterReadCheckbox')?.addEventListener('change', updateEndHint);
    updateEndHint();

    scrollContainer.addEventListener('touchstart', event => {
        if (event.touches.length !== 1) {
            canPull = false;
            return;
        }
        const touch = event.touches[0];
        startX = touch.clientX;
        startY = touch.clientY;
        const checkbox = document.getElementById('bibleChapterReadCheckbox');
        canPull = atChapterEnd() && Boolean(checkbox && !checkbox.disabled && !checkbox.checked);
        pullDistance = 0;
    }, { passive: true });

    scrollContainer.addEventListener('touchmove', event => {
        if (!canPull || event.touches.length !== 1) return;
        const touch = event.touches[0];
        const deltaX = touch.clientX - startX;
        const deltaY = touch.clientY - startY;
        if (deltaY >= -Math.abs(deltaX)) {
            if (pullDistance > 0) resetPull();
            return;
        }

        event.preventDefault();
        updatePullDistance(-deltaY);
    }, { passive: false });

    indicator.addEventListener('pointerdown', event => {
        if (event.pointerType !== 'mouse' || event.button !== 0 || !atChapterEnd() || !canCompleteChapter()) return;
        mousePointerId = event.pointerId;
        startX = event.clientX;
        startY = event.clientY;
        canPull = true;
        pullDistance = 0;
        event.preventDefault();
        indicator.setPointerCapture(event.pointerId);
    });

    indicator.addEventListener('pointermove', event => {
        if (event.pointerType !== 'mouse' || event.pointerId !== mousePointerId || !canPull) return;
        const deltaX = event.clientX - startX;
        const deltaY = event.clientY - startY;
        if (deltaY >= -Math.abs(deltaX)) {
            if (pullDistance > 0) resetPull();
            return;
        }
        if (updatePullDistance(-deltaY)) event.preventDefault();
    });

    const finishPull = cancelled => {
        canPull = false;
        const shouldComplete = !cancelled && pullDistance >= completionThreshold;
        if (!shouldComplete) {
            resetPull();
            return;
        }

        const checkbox = document.getElementById('bibleChapterReadCheckbox');
        const currentChapterKey = `${bibleState.CNname}:${bibleState.currentChapter}`;
        if (currentChapterKey !== chapterKeyAtSetup || !checkbox || checkbox.disabled || checkbox.checked) {
            resetPull();
            return;
        }
        if (typeof window.setBibleChapterRead !== 'function') {
            console.error('無法標記本章已讀：讀經進度功能尚未載入。');
            resetPull();
            return;
        }

        try {
            window.setBibleChapterRead(true);
            if (checkbox.checked) {
                document.querySelectorAll?.('.bible-chapter-pull-indicator.is-at-end')
                    .forEach(element => element.classList.remove('is-at-end'));
                showChapterCompletionStars(indicator, messages.completed);
            }
            else resetPull();
        } catch (error) {
            console.error('標記本章已讀失敗:', error);
            resetPull();
        }
    };

    scrollContainer.addEventListener('wheel', event => {
        if (event.deltaY <= 0 || !atChapterEnd() || !canCompleteChapter()) {
            if (wheelReleaseTimer !== null) {
                window.clearTimeout(wheelReleaseTimer);
                wheelReleaseTimer = null;
            }
            if (pullDistance > 0) resetPull();
            canPull = false;
            return;
        }

        event.preventDefault();
        canPull = true;
        addWheelPullDistance(Math.min(event.deltaY, 120));
        if (wheelReleaseTimer !== null) window.clearTimeout(wheelReleaseTimer);
        wheelReleaseTimer = window.setTimeout(() => {
            wheelReleaseTimer = null;
            finishPull(false);
        }, 260);
    }, { passive: false });

    scrollContainer.addEventListener('touchend', () => finishPull(false), { passive: true });
    scrollContainer.addEventListener('touchcancel', () => finishPull(true), { passive: true });
    indicator.addEventListener('pointerup', event => {
        if (event.pointerType !== 'mouse' || event.pointerId !== mousePointerId) return;
        mousePointerId = null;
        finishPull(false);
    });
    indicator.addEventListener('pointercancel', event => {
        if (event.pointerType !== 'mouse' || event.pointerId !== mousePointerId) return;
        mousePointerId = null;
        finishPull(true);
    });
}

function showChapterCompletionStars(indicator, completedMessage) {
    const label = indicator.querySelector('.bible-chapter-pull-label');
    if (label) label.textContent = completedMessage;
    indicator.classList.remove('is-pulling', 'is-ready');
    indicator.classList.add('is-celebrating');

    const indicatorBounds = indicator.getBoundingClientRect();
    const sparkLayer = document.createElement('div');
    sparkLayer.className = 'bible-chapter-completion-spark-layer';
    sparkLayer.setAttribute('aria-hidden', 'true');
    document.body.appendChild(sparkLayer);

    const sparkCount = 40;
    const randomBetween = (minimum, maximum) => minimum + Math.random() * (maximum - minimum);
    for (let index = 0; index < sparkCount; index += 1) {
        const spark = document.createElement('span');
        spark.className = 'bible-chapter-completion-spark';
        spark.textContent = '✦';
        spark.style.left = `${(indicatorBounds.left + indicatorBounds.width * randomBetween(0.08, 0.92)).toFixed(2)}px`;
        spark.style.top = `${indicatorBounds.bottom}px`;
        spark.style.setProperty('--spark-angle', `${randomBetween(-48, 48).toFixed(2)}deg`);
        spark.style.setProperty('--spark-distance', `${randomBetween(18, 40).toFixed(2)}vh`);
        spark.style.setProperty('--spark-delay', `${randomBetween(0, 280).toFixed(2)}ms`);
        spark.style.setProperty('--spark-scale', randomBetween(0.75, 1.35).toFixed(2));
        sparkLayer.appendChild(spark);
    }

    window.setTimeout(() => {
        sparkLayer.remove();
        indicator.classList.remove('is-celebrating');
        indicator.style.height = '0px';
    }, 1600);
}

function setupVerseCopyInteractions(row) {
    let pressTimer = null;
    let resetLongPressTimer = null;
    let startX = 0;
    let startY = 0;

    row.addEventListener('pointerdown', (event) => {
        if (event.pointerType !== 'touch' || event.button !== 0) return;

        if (pressTimer !== null) clearTimeout(pressTimer);
        if (resetLongPressTimer !== null) clearTimeout(resetLongPressTimer);
        delete row.dataset.longPressTriggered;
        if (event.target?.closest?.('.verse-text')) return;
        startX = event.clientX;
        startY = event.clientY;

        const x = event.clientX;
        const y = event.clientY;
        pressTimer = window.setTimeout(() => {
            pressTimer = null;
            row.dataset.longPressTriggered = 'true';
            showVerseCopyMenu(row, x, y);
        }, 550);
    });

    row.addEventListener('pointermove', (event) => {
        if (pressTimer === null) return;
        if (Math.hypot(event.clientX - startX, event.clientY - startY) > 12) {
            clearTimeout(pressTimer);
            pressTimer = null;
        }
    });

    const finishPress = () => {
        if (pressTimer !== null) {
            clearTimeout(pressTimer);
            pressTimer = null;
        }
        if (row.dataset.longPressTriggered === 'true') {
            resetLongPressTimer = window.setTimeout(() => {
                delete row.dataset.longPressTriggered;
                resetLongPressTimer = null;
            }, 500);
        }
    };

    row.addEventListener('pointerup', finishPress);
    row.addEventListener('pointercancel', finishPress);
    row.addEventListener('contextmenu', (event) => {
        if (event.target?.closest?.('.verse-text')) return;
        event.preventDefault();
        if (row.dataset.longPressTriggered !== 'true') {
            showVerseCopyMenu(row, event.clientX, event.clientY);
        }
    });
}

function showVerseCopyMenu(row, x, y) {
    const menu = getVerseCopyMenu();
    activeVerseCopyRow = row;
    menu.hidden = false;
    menu.setAttribute('aria-hidden', 'false');
    menu.style.left = '0px';
    menu.style.top = '0px';

    const { width, height } = menu.getBoundingClientRect();
    let left = x + 12;
    let top = y + 12;
    if (left + width > window.innerWidth - 8) left = x - width - 12;
    if (top + height > window.innerHeight - 8) top = y - height - 12;

    menu.style.left = `${Math.max(8, Math.min(left, window.innerWidth - width - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(top, window.innerHeight - height - 8))}px`;
}

function getVerseCopyMenu() {
    let menu = document.getElementById('verseCopyMenu');
    if (menu) return menu;

    menu = document.createElement('div');
    menu.id = 'verseCopyMenu';
    menu.hidden = true;
    menu.setAttribute('role', 'group');
    menu.setAttribute('aria-label', '複製經文');
    menu.innerHTML = `
        <button type="button" data-copy-action="current">複製此譯本</button>
        <button type="button" data-copy-action="all">複製所有已開啟譯本</button>
    `;
    menu.addEventListener('click', async (event) => {
        const button = event.target instanceof Element
            ? event.target.closest('button[data-copy-action]')
            : null;
        if (!button || !activeVerseCopyRow) return;

        try {
            const copyAll = button.dataset.copyAction === 'all';
            await writeVerseToClipboard(buildVerseCopyText(activeVerseCopyRow, copyAll));
            closeVerseCopyMenu();
            announceVerseCopy(copyAll ? '已複製所有已開啟譯本' : '已複製經文');
        } catch (error) {
            console.error('複製經文失敗:', error);
            announceVerseCopy('複製失敗，請檢查剪貼簿權限後重試', true);
        }
    });

    document.addEventListener('pointerdown', (event) => {
        if (!menu.contains(event.target)) closeVerseCopyMenu();
    }, true);
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') closeVerseCopyMenu();
    });

    document.body.appendChild(menu);
    return menu;
}

function closeVerseCopyMenu() {
    const menu = document.getElementById('verseCopyMenu');
    if (menu) {
        menu.hidden = true;
        menu.setAttribute('aria-hidden', 'true');
    }
    activeVerseCopyRow = null;
}

function buildVerseCopyText(row, copyAll) {
    const verseNumber = getVerseNumber(row);
    if (verseNumber === null) throw new Error('無法識別經文節數');

    const reference = `${getFullBookName(bibleState.CNname)} ${bibleState.currentChapter}:${verseNumber}`;
    const verseRows = copyAll
        ? Array.from(document.querySelectorAll(`#bibleReadingArea .verse-line-${verseNumber}`))
        : [row];

    if (verseRows.length === 0) throw new Error('找不到要複製的經文');

    return verseRows.map(verseRow => {
        const column = verseRow.closest('.bible-column');
        const version = column?.querySelector('.bible-column-title > span')?.textContent.trim()
            || column?.id.replace(/^col-/, '').toUpperCase()
            || '譯本';
        const text = verseRow.querySelector('.verse-text')?.textContent.trim();
        if (!text) throw new Error(`找不到${version}的經文內容`);
        const versionLabel = copyAll ? `（${version}）` : '';
        return `${reference}${versionLabel}\n${text}`;
    }).join('\n\n');
}

async function writeVerseToClipboard(text) {
    let clipboardError = null;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try {
            await navigator.clipboard.writeText(text);
            return;
        } catch (error) {
            clipboardError = error;
        }
    }

    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();

    let copied = false;
    try {
        copied = document.execCommand('copy');
    } finally {
        textarea.remove();
    }

    if (!copied) {
        throw clipboardError || new Error('瀏覽器未能複製經文');
    }
}

function announceVerseCopy(message, isError = false) {
    let toast = document.getElementById('verseCopyToast');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'verseCopyToast';
        toast.setAttribute('role', 'status');
        toast.setAttribute('aria-live', 'polite');
        document.body.appendChild(toast);
    }

    toast.textContent = message;
    toast.dataset.error = String(isError);
    toast.classList.add('is-visible');
    if (verseCopyToastTimer !== null) clearTimeout(verseCopyToastTimer);
    verseCopyToastTimer = window.setTimeout(() => {
        toast.classList.remove('is-visible');
        verseCopyToastTimer = null;
    }, 2200);
}

// 輔助函式與其他功能維持不變...
function getFullBookName(short) {
    const dict = { "創": "創世記", "出": "出埃及記", "利": "利未記", "民": "民數記", "申": "申命記", "書": "約書亞記", "士": "士師記", "得": "路得記", "撒上": "撒母耳記上", "撒下": "撒母耳記下", "王上": "列王紀上", "王下": "列王紀下", "代上": "歷代志上", "代下": "歷代志下", "拉": "以斯拉記", "尼": "尼希米記", "斯": "以斯帖記", "伯": "約伯記", "詩": "詩篇", "箴": "箴言", "傳": "傳道書", "歌": "雅歌", "賽": "以賽亞書", "耶": "耶利米書", "哀": "耶利米哀歌", "結": "以西結書", "但": "但以理書", "何": "何西阿書", "珥": "約珥書", "摩": "阿摩司書", "俄": "俄巴底亞書", "拿": "約拿書", "彌": "彌迦書", "鴻": "那鴻書", "哈": "哈巴谷書", "番": "西番雅書", "該": "哈該書", "亞": "撒迦利亞書", "瑪": "瑪拉基書", "太": "馬太福音", "可": "馬可福音", "路": "路加福音", "約": "約翰福音", "徒": "使徒行傳", "羅": "羅馬書", "林前": "哥林多前書", "林後": "哥林多後書", "加": "加拉太書", "弗": "以弗所書", "腓": "腓立比書", "西": "歌羅西書", "帖前": "帖撒羅尼迦前書", "帖後": "帖撒羅尼迦後書", "提前": "提摩太前書", "提後": "提摩太後書", "多": "提多書", "門": "腓利門書", "來": "希伯來書", "雅": "雅各書", "彼前": "彼得前書", "彼後": "彼得後書", "約一": "約翰一書", "約二": "約翰二書", "約三": "約翰三書", "猶": "猶大書", "啟": "啟示錄" };
    return dict[short] || short;
}

function syncHighlight(vNum) {
    document.querySelectorAll('.verse-row').forEach(r => {
        if (!r.classList.contains('highlight-locked')) r.style.backgroundColor = "";
    });
    document.querySelectorAll(`.verse-line-${vNum}`).forEach(el => {
        if (!el.classList.contains('highlight-locked')) el.style.backgroundColor = "rgba(251, 191, 36, 0.3)";
    });
}

function scrollToVerse(vNum) {
    const containers = document.querySelectorAll('.bible-column [id^="col-"]');
    containers.forEach(container => {
        prepareVerseScrollPadding(container);
        centerVerseInContainer(container, vNum, 'smooth');
    });
    lastSyncedVerse = vNum;
}

function closeBibleMode() {
    const container = document.getElementById('bibleReaderContainer');
    if (container) container.classList.remove('active');
    clearBibleReturnContext();
}

// ====================== 同步譯本捲動 ======================
let syncAnimationFrame = 0;
let pendingSyncContainer = null;
let lastSyncedVerse = null;

function enableSyncScroll() {
    const containers = document.querySelectorAll('.bible-column [id^="col-"]');

    containers.forEach(container => {
        container.onscroll = null;
        prepareVerseScrollPadding(container);
        container.addEventListener('scroll', () => {
            pendingSyncContainer = container;
            if (syncAnimationFrame) return;
            syncAnimationFrame = requestAnimationFrame(() => {
                syncAnimationFrame = 0;
                const activeContainer = pendingSyncContainer;
                pendingSyncContainer = null;
                if (!activeContainer) return;
                syncToDominantColumn(activeContainer);
            });
        }, { passive: true });
    });
}

function syncToDominantColumn(activeContainer) {
    const currentVerse = getCurrentVisibleVerse(activeContainer);
    if (currentVerse === null || currentVerse === lastSyncedVerse) return;

    lastSyncedVerse = currentVerse;

    const allContainers = document.querySelectorAll('.bible-column [id^="col-"]');

    allContainers.forEach(container => {
        if (container !== activeContainer) {
            jumpToVerse(container, currentVerse);
        }
    });
}

function getCurrentVisibleVerse(container) {
    const verses = container.querySelectorAll('.verse-row');
    if (verses.length === 0) return null;

    const rect = container.getBoundingClientRect();
    const centerY = rect.top + rect.height / 2;

    let closest = null;
    let minDist = Infinity;

    verses.forEach(verse => {
        const vRect = verse.getBoundingClientRect();
        const dist = Math.abs(vRect.top + vRect.height/2 - centerY);
        if (dist < minDist) {
            minDist = dist;
            const match = verse.className.match(/verse-line-(\d+)/);
            if (match) closest = parseInt(match[1]);
        }
    });

    return closest;
}

function jumpToVerse(container, verseNum) {
    centerVerseInContainer(container, verseNum);
}

function prepareVerseScrollPadding(container) {
    const verses = container.querySelectorAll('.verse-row');
    if (verses.length === 0 || container.clientHeight === 0) return;

    const styles = getComputedStyle(container);
    const currentBottomPadding = Number.parseFloat(styles.paddingBottom) || 0;
    const lastHeight = verses[verses.length - 1].getBoundingClientRect().height;
    const bottomPadding = Math.max(currentBottomPadding, (container.clientHeight - lastHeight) / 2);
    container.style.removeProperty('padding-top');
    container.style.setProperty('padding-bottom', `${bottomPadding}px`, 'important');
}

function centerVerseInContainer(container, verseNum, behavior = 'instant') {
    const anchorAtChapterStart = verseNum <= 1;
    const target = container.querySelector(anchorAtChapterStart ? '.verse-line-1' : `.verse-line-${verseNum}`);
    if (!target) return;

    requestAnimationFrame(() => {
        prepareVerseScrollPadding(container);
        const containerRect = container.getBoundingClientRect();
        const targetRect = target.getBoundingClientRect();
        const viewportTop = containerRect.top + container.clientTop;
        const targetTop = anchorAtChapterStart
            ? Number.parseFloat(getComputedStyle(container).paddingTop) || 0
            : (container.clientHeight - targetRect.height) / 2;
        const offset = (targetRect.top - viewportTop) - targetTop;
        const scrollTop = anchorAtChapterStart
            ? 0
            : Math.max(
                0,
                Math.min(container.scrollHeight - container.clientHeight, container.scrollTop + offset)
            );

        if (behavior === 'smooth') {
            container.scrollTo({ top: scrollTop, behavior });
            return;
        }

        const previousScrollBehavior = container.style.scrollBehavior;
        container.style.scrollBehavior = 'auto';
        container.scrollTop = scrollTop;
        container.style.scrollBehavior = previousScrollBehavior;
    });
}

// ====================== 跨平台 Hover / Touch 高亮同步 ======================
function enableVerseHoverSync() {
    const allVerses = document.querySelectorAll('.verse-row');

    allVerses.forEach(verse => {
        // 清除舊事件
        verse.onmouseenter = null;
        verse.onmouseleave = null;
        verse.ontouchstart = null;
        verse.ontouchend = null;

        // === 桌面滑鼠 ===
        verse.addEventListener('mouseenter', () => {
            const verseNum = getVerseNumber(verse);
            if (verseNum) highlightVerseAcrossVersions(verseNum, true);
        });

        verse.addEventListener('mouseleave', () => {
            const verseNum = getVerseNumber(verse);
            if (verseNum) highlightVerseAcrossVersions(verseNum, false);
        });
    });
}

function getVerseNumber(verseElement) {
    const match = verseElement.className.match(/verse-line-(\d+)/);
    return match ? parseInt(match[1]) : null;
}

function highlightVerseAcrossVersions(verseNum, isHighlight) {
    const allVerses = document.querySelectorAll(`.verse-line-${verseNum}`);
    
    allVerses.forEach(v => {
        if (isHighlight) {
            v.classList.add('verse-hover-highlight');
        } else {
            v.classList.remove('verse-hover-highlight');
        }
    });
}

/**
 * 點擊經文區塊 → 跳轉到聖經模式並開啟對應經文
 */
function openBibleWithVerse(reference = '') {
    const refElement = document.getElementById('locVerseRef');
    const refText = (typeof reference === 'string' ? reference.trim() : '') ||
        (refElement ? refElement.innerText.trim() : '');

    if (!refText) {
        changeMode('bible');
        return;
    }
    const match = refText.match(/(.+?)\s*(\d+):(\d+)/);
    if (match) {
        const bookName = getFullBookName(match[1].trim());
        const chapter = parseInt(match[2]);
        const verse = parseInt(match[3]);

        bibleState.CNname = bookName;
        bibleState.currentBook = getBookId(bookName);
        bibleState.currentChapter = chapter;
        bibleState.currentVerse = verse;
        isFirstTimeBible = false;
        syncBibleTestamentForBook(bookName);
        if (typeof bibleViewMode !== 'undefined' && bibleViewMode !== 'scripture') {
            bibleViewMode = 'scripture';
            document.getElementById('btnBibleScriptureMode')?.classList.add('active');
            document.getElementById('btnBibleScriptureMode')?.setAttribute('aria-pressed', 'true');
            document.getElementById('btnBibleInformationMode')?.classList.remove('active');
            document.getElementById('btnBibleInformationMode')?.setAttribute('aria-pressed', 'false');
        }

        changeMode('bible', undefined, { skipBibleReload: true });
        loadBibleContent(verse, { highlight: true });

    } else {
        changeMode('bible', undefined, { skipBibleReload: true });
        loadBibleContent(1);
    }
}

/**
 * 正確處理手機觸控：只有在按鈕範圍內放手才跳轉
 */
function setupVerseBoxTouchHandler() {
    const verseBox = document.getElementById('verseBox');
    if (!verseBox) return;

    let isPressedInside = false;

    verseBox.addEventListener('pointerdown', () => {
        isPressedInside = true;
    });

    verseBox.addEventListener('pointerup', (e) => {
        if (isPressedInside && verseBox.contains(e.target)) {
            openBibleWithVerse();
        }
        isPressedInside = false;
    });

    verseBox.addEventListener('pointerleave', () => {
        isPressedInside = false;
    });

    // 防止長按選取文字
    verseBox.addEventListener('contextmenu', e => e.preventDefault());
}

// 安全的覆寫 showInfo（避免 "showInfo is not defined" 錯誤）
if (typeof showInfo === 'function') {
    const originalShowInfo = showInfo;
    showInfo = function(loc) {
        originalShowInfo.call(this, loc);   // 先執行原本的 showInfo

        // 短暫延遲讓 DOM 更新後再綁定觸控事件
        setTimeout(() => {
            setupVerseBoxTouchHandler();
        }, 100);
    };
} else {
    // 如果 showInfo 還沒定義，就直接在 window.onload 後執行
    window.addEventListener('load', () => {
        if (typeof showInfo === 'function') {
            const originalShowInfo = showInfo;
            showInfo = function(loc) {
                originalShowInfo.call(this, loc);
                setTimeout(() => {
                    setupVerseBoxTouchHandler();
                }, 100);
            };
        }
    });
}


/**
 * 跳轉後輕微高亮目標經文，1秒後自動消失
 */
function temporaryHighlightVerse(verseNum) {
    const highlights = document.querySelectorAll(`.verse-line-${verseNum}`);
    
    highlights.forEach(el => {
        el.classList.add('temporary-highlight');
    });

    // 1.5秒後移除高亮
    setTimeout(() => {
        highlights.forEach(el => {
            el.classList.remove('temporary-highlight');
        });
    }, 1000);
}

/**
 * 根據經文引用從 bibleCache 搜尋文字
 * @param {string} ref - 例如 "創世記 12:1" 或 "Gen 12:1"
 * @returns {string} 搜尋到的經文內容
 */
function getVerseTextFromCache(ref, requestedVersion = null) {
    if (!ref) return "";
    
    // 簡單解析：假設格式為 "書名 章:節"
    const match = ref.match(/(.+?)\s*(\d+):(\d+)/);
    if (!match) return "";

    const [, bookName, chapter, verse] = match;
    const bookId = getBookId(bookName.trim());
    const chapterIdx = Number.parseInt(chapter, 10) - 1;
    const verseIdx = Number.parseInt(verse, 10) - 1;

    const versions = requestedVersion
        ? [bibleCache[requestedVersion]]
        : Object.values(bibleCache);
    for (const books of versions) {
        if (!Array.isArray(books)) continue;
        const bookData = books.find(book => String(book.id).toLowerCase() === bookId);
        const verseText = bookData?.chapters?.[chapterIdx]?.[verseIdx];
        if (typeof verseText === 'string') return verseText;
    }
    return "";
}

async function loadCuvVerseText(ref) {
    const cachedText = getVerseTextFromCache(ref, 'cuv');
    if (cachedText) return cachedText;

    await loadBibleVersionData('cuv');
    const verseText = getVerseTextFromCache(ref, 'cuv');
    if (!verseText) throw new Error(`CUV does not contain verse: ${ref}`);
    return verseText;
}

// ====================== 【改進版】人物 / 地點 超連結（支援同時開啟） ======================
let bibleHighlightModes = new Set(['people', 'locations']);   // 改用 Set 支援同時多模式 new Set(); 空版

function syncBibleHighlightButtons() {
    const pBtn = document.getElementById('btnBiblePeople');
    const lBtn = document.getElementById('btnBibleLocations');
    if (pBtn) {
        const active = bibleHighlightModes.has('people');
        pBtn.classList.toggle('active-people', active);
        pBtn.setAttribute('aria-pressed', String(active));
    }
    if (lBtn) {
        const active = bibleHighlightModes.has('locations');
        lBtn.classList.toggle('active-locations', active);
        lBtn.setAttribute('aria-pressed', String(active));
    }
}

function toggleBibleHighlight(mode) {
    if (
        document.body.classList.contains('bio-active') &&
        typeof window.toggleBioLinkHighlight === 'function'
    ) {
        window.toggleBioLinkHighlight(mode);
        return;
    }

    if (bibleHighlightModes.has(mode)) {
        bibleHighlightModes.delete(mode);
    } else {
        bibleHighlightModes.add(mode);
    }

    syncBibleHighlightButtons();

    // === 關鍵修改：重新載入經文後，重新高亮目前這一節 ===
    const currentVerse = bibleState.currentVerse || 1;

    loadBibleContent(currentVerse).then(() => {
        // 等待 DOM 渲染完成後再做 temporary highlight
        setTimeout(() => {
            temporaryHighlightVerse(currentVerse);
        }, 800);   // 600ms 比原本的 800ms 更適合（因為已經在 load 過程中）
    });
}

// ====================== 【最終最強版】最長匹配優先 + 避免重疊替換 ======================
function getTestament() {
    return getBookTestament(bibleState.CNname);
}

function flattenTree(nodes) {
    let results = [];
    nodes.forEach(n => {
        results.push({
            personID: n.personID,
            name: (n.name || '').trim(),
            en: (n.en || '').trim(),
            desc: (n.desc || n.Desc || '').trim(),
            isPrimary: Boolean(n.isMain) ||
                String(n.Main || '').trim().toUpperCase() === 'Y' ||
                String(n.Main_Matthew || '').trim().toUpperCase() === 'Y',
            Name_also: n.Name_also || '',
            exclusions: n.exclusions || '',
            verse_refs: n.verse_ref || n.Verse_ref || '',
            verse_confirm: n.verse_confirm || n.Verse_confirm || '',
            verse_exclusion: n.verse_exclusion || n.Verse_exclusion || '',
            OT_NT: (n.OT_NT || '').toUpperCase()
        });

        if (n.children && n.children.length > 0) results = results.concat(flattenTree(n.children));
        if (n.olderSiblings && n.olderSiblings.length > 0) results = results.concat(flattenTree(n.olderSiblings));
        if (n.youngerSiblings && n.youngerSiblings.length > 0) results = results.concat(flattenTree(n.youngerSiblings));
    });
    return results;
}

let bibleLinkSearchIndex = null;
let bibleLinkProcessingRevision = 0;
const anchorBibleDataPromises = new Map();
const unalignedBibleChapterWarnings = new Set();
const COMMON_ENGLISH_NAME_ALIASES = new Set(['dust', 'put']);

function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function splitNameAliases(value) {
    return String(value || '')
        .split(/[,，、;；\r\n]+/)
        .map(alias => alias.trim())
        .filter(Boolean);
}

function getConfirmedVerseReferences(value, entityName, fieldName = 'verse_confirm') {
    const confirmedVerses = new Set();
    splitNameAliases(value).forEach(reference => {
        if (reference === '無') return;
        const match = reference.match(/^(.+?)\s*([1-9]\d*)\s*[:：]\s*([1-9]\d*)$/);
        const bookName = match?.[1]?.trim();
        if (!match || !BIBLE_ID_MAP[bookName]) {
            console.warn(`Invalid ${fieldName} for ${entityName}: ${reference}`);
            return;
        }
        confirmedVerses.add(`${bookName}${match[2]}:${match[3]}`);
    });
    return confirmedVerses;
}

function isSingleHanCharacter(value) {
    return Array.from(value).length === 1 && /^\p{Script=Han}$/u.test(value);
}

const COMMON_ENGLISH_LOCATION_BLOCKLIST = new Set([
    'nations',
    'nation',
    'sea',
    'river',
    'mountain',
    'valley',
    'city',
    'land',
    'east',
    'west',
    'north',
    'south'
]);

const ETHNIC_PERSON_FORMS = new Set([
    '以色列', '猶大', '利未', '以法蓮', '摩押', '亞捫', '便雅憫',
    '瑪拿西', '迦得', '西緬', '流便', '亞設', '拿弗他利',
    '以薩迦', '西布倫', '迦南', '以東', '約瑟', '但'
]);
const ETHNIC_PERSON_ENGLISH_FORMS = new Set([
    'israel', 'judah', 'levi', 'ephraim', 'moab', 'ammon', 'benjamin',
    'manasseh', 'gad', 'simeon', 'reuben', 'asher', 'naphtali',
    'issachar', 'zebulun', 'canaan', 'edom', 'joseph', 'dan'
]);
const DUAL_PERSON_ETHNIC_BOUNDARY_VERSES = new Map([
    ['Jacob001', new Set(['創世記49:7', '創世記49:16', '創世記49:28', '民數記26:5'])],
    ['Reuben001', new Set(['創世記49:3', '民數記26:5', '民數記26:7'])],
    ['Simeon001', new Set(['創世記49:5', '民數記26:12', '民數記26:14'])],
    ['Levi001', new Set(['創世記49:5', '民數記26:57', '民數記26:58', '民數記26:59'])],
    ['Judah001', new Set(['創世記49:8', '創世記49:9', '創世記49:10', '創世記49:11', '民數記26:19', '民數記26:20', '民數記26:22'])],
    ['Dan001', new Set(['創世記49:16', '創世記49:17', '民數記26:42'])],
    ['Naphtali001', new Set(['創世記49:21', '民數記26:48', '民數記26:50'])],
    ['Gad001', new Set(['創世記49:19', '民數記26:15', '民數記26:18'])],
    ['Asher001', new Set(['創世記49:20', '民數記26:44', '民數記26:46', '民數記26:47'])],
    ['Issachar001', new Set(['創世記49:14', '民數記26:23', '民數記26:25'])],
    ['Zebulun001', new Set(['創世記49:13', '民數記26:26', '民數記26:27'])],
    ['Joseph001', new Set(['創世記49:22', '創世記49:26', '民數記26:28', '民數記26:37'])],
    ['Benjamin001', new Set(['創世記49:27', '民數記26:38', '民數記26:41'])],
    ['Manasseh001', new Set(['民數記26:28', '民數記26:29', '民數記26:34'])],
    ['Ephraim001', new Set(['民數記26:28', '民數記26:35', '民數記26:37'])]
]);
const HAN_ETHNIC_SUFFIXES = /^(人|族|支派|家|國|地|王)/;

function createNameAliasRegex(name, isEnglish) {
    if (isEnglish) {
        const pattern = `(?<![\\p{L}\\p{N}_])${escapeRegex(name)}(?![\\p{L}\\p{N}_])`;
        const flags = name.length <= 3 ? 'gu' : 'giu';
        return new RegExp(pattern, flags);
    }
    const chars = Array.from(name.replace(/[•·・\s]+/g, ''), escapeRegex);
    const pattern = chars.length ? chars.join('[•·・\\s]*') : escapeRegex(name);
    return new RegExp(pattern, 'giu');
}

const HAN_LOCATION_PREPOSITIONS = new Set(Array.from('到往向至在於于從自入出經抵靠'));
const HAN_LOCATION_DIRECTION_SUFFIXES = new Set(Array.from('到往去至入出旁邊'));

function isAliasMatchAtWordBoundary(text, start, end, alias) {
    if (alias?.isLocation) return true;
    const name = alias?.name;
    if (!name || /^[A-Za-z]/.test(name) || Array.from(name).length < 2) return true;

    const precedingCharacter = Array.from(text.slice(0, start)).pop() || '';
    const followingCharacter = Array.from(text.slice(end))[0] || '';
    if (!/^\p{Script=Han}$/u.test(precedingCharacter)) return true;
    if (!followingCharacter) return false;
    if (!/^\p{Script=Han}$/u.test(followingCharacter)) return true;

    return HAN_LOCATION_PREPOSITIONS.has(precedingCharacter) ||
        HAN_LOCATION_DIRECTION_SUFFIXES.has(followingCharacter);
}

function nameAliasMatches(text, alias) {
    if (!text || !alias?.regex) return false;
    const exclusions = alias.exclusions || alias.entries?.[0]?.exclusions;
    alias.regex.lastIndex = 0;
    let m;
    while ((m = alias.regex.exec(text)) !== null) {
        const boundaryOk = !alias.isLocation ||
            isAliasMatchAtWordBoundary(text, m.index, m.index + m[0].length, alias);
        if (boundaryOk && !isMatchExcluded(text, m.index, m.index + m[0].length, exclusions)) {
            return true;
        }
        if (m[0].length === 0) alias.regex.lastIndex++;
    }
    return false;
}

function areVerseCountsAligned(currentVerseCount, anchorVerses) {
    return Number.isInteger(currentVerseCount) &&
        Array.isArray(anchorVerses) &&
        currentVerseCount === anchorVerses.length;
}

function warnAboutUnalignedBibleChapter(bookId, chapter) {
    const chapterKey = `${bookId}:${chapter}`;
    if (unalignedBibleChapterWarnings.has(chapterKey)) return;

    console.warn(`Skipping ambiguous name matches because displayed and CUV/KJV verse counts differ in ${bookId} ${chapter}`);
    unalignedBibleChapterWarnings.add(chapterKey);
}

function isAliasConfirmed(alias, anchorText, verseCountsAligned) {
    if (!alias.requiresCrossVersionConfirmation) return true;
    if (!verseCountsAligned || typeof anchorText !== 'string') return false;
    return alias.counterpartAliases.some(counterpart => nameAliasMatches(anchorText, counterpart));
}

function isAliasConfirmedAcrossTranslations(alias, cuvText, kjvText, verseCountsAligned) {
    if (!alias.requiresCrossVersionConfirmation) return true;
    if (!verseCountsAligned || typeof cuvText !== 'string' || typeof kjvText !== 'string') return false;
    const chineseAliases = alias.hanAliases || alias.singleHanAliases;
    return chineseAliases.some(counterpart => nameAliasMatches(cuvText, counterpart)) &&
        alias.counterpartAliases.some(counterpart => nameAliasMatches(kjvText, counterpart));
}

function selectPersonEntryForVerse(personAlias, currentReference, testament, isEntryConfirmed) {
    const activeEntries = personAlias.entries.filter(entry =>
        !entry.excludedVerses?.has(currentReference)
    );
    if (activeEntries.length === 0) {
        return { entry: null, ambiguousEntries: [], isEthnic: false, isDualPersonEthnic: false };
    }

    const verseConfirmedEntries = activeEntries.filter(entry =>
        !entry.isExplicitlyUnlinked &&
        entry.confirmedVerses.has(currentReference) &&
        isEntryConfirmed(entry)
    );
    if (verseConfirmedEntries.length > 1) {
        return { entry: null, ambiguousEntries: verseConfirmedEntries, isEthnic: false, isDualPersonEthnic: false, verseConfirmed: true };
    }
    if (verseConfirmedEntries.length === 1) {
        const isEthnicAlias = personAlias.isEthnicForm ||
            (personAlias.isEnglish && ETHNIC_PERSON_ENGLISH_FORMS.has(personAlias.name.toLowerCase()));
        const isDualPersonEthnic = Boolean(
            isEthnicAlias &&
            DUAL_PERSON_ETHNIC_BOUNDARY_VERSES.get(verseConfirmedEntries[0].personID)?.has(currentReference)
        );
        return {
            entry: verseConfirmedEntries[0],
            ambiguousEntries: [],
            isEthnic: false,
            isDualPersonEthnic,
            verseConfirmed: true
        };
    }

    if (personAlias.entries.length === 1) {
        const onlyEntry = activeEntries[0];
        if (!onlyEntry || onlyEntry.isExplicitlyUnlinked) {
            return { entry: null, ambiguousEntries: [], isEthnic: false, isDualPersonEthnic: false };
        }
        if (personAlias.isEthnicForm && onlyEntry.hasVerseConfirmation) {
            if (isEntryConfirmed(onlyEntry)) {
                return { entry: onlyEntry, ambiguousEntries: [], isEthnic: true, isDualPersonEthnic: false };
            }
            return { entry: null, ambiguousEntries: [], isEthnic: false, isDualPersonEthnic: false };
        }
        if (onlyEntry.hasVerseConfirmation) {
            const canBypass = !isSingleHanCharacter(personAlias.name) &&
                !personAlias.isEthnicForm &&
                onlyEntry.hasSharedOtherAlias;
            if (canBypass && isEntryConfirmed(onlyEntry)) {
                return { entry: onlyEntry, ambiguousEntries: [], isEthnic: false, isDualPersonEthnic: false };
            }
            return { entry: null, ambiguousEntries: [], isEthnic: false, isDualPersonEthnic: false };
        }
    }

    const primaryEntries = activeEntries.filter(entry => entry.isPrimary && !entry.isExplicitlyUnlinked);
    const blankPrimaryEntries = primaryEntries.filter(entry => !entry.hasVerseConfirmation);
    const blankPrimaryEntry = blankPrimaryEntries.find(entry => entry.isDefault) ||
        blankPrimaryEntries[0] ||
        (primaryEntries.length ? null : activeEntries.find(entry =>
            entry.isDefault && !entry.hasVerseConfirmation && !entry.isExplicitlyUnlinked
        ));
    if (blankPrimaryEntry && isEntryConfirmed(blankPrimaryEntry)) {
        return { entry: blankPrimaryEntry, ambiguousEntries: [], isEthnic: false, isDualPersonEthnic: false };
    }

    const referenceEntries = activeEntries.filter(entry =>
        !entry.hasVerseConfirmation &&
        !entry.isExplicitlyUnlinked &&
        entry.refs.some(ref => ref.replace(/\s+/g, '') === currentReference)
    );
    const testamentEntries = activeEntries.filter(entry =>
        !entry.hasVerseConfirmation && !entry.isExplicitlyUnlinked && entry.otNtType === testament
    );
    const fallbackEntry = activeEntries.find(entry =>
        entry.isDefault && !entry.hasVerseConfirmation && !entry.isExplicitlyUnlinked
    ) || activeEntries.find(entry => !entry.hasVerseConfirmation && !entry.isExplicitlyUnlinked);
    let candidates = referenceEntries.length ? referenceEntries : testamentEntries;
    if (!candidates.length && fallbackEntry) candidates = [fallbackEntry];

    const confirmedEntries = candidates.filter(isEntryConfirmed);
    if (confirmedEntries.length > 1) {
        return { entry: null, ambiguousEntries: confirmedEntries, isEthnic: false, isDualPersonEthnic: false };
    }
    if (confirmedEntries[0]) {
        return { entry: confirmedEntries[0], ambiguousEntries: [], isEthnic: false, isDualPersonEthnic: false };
    }

    if (personAlias.isEthnicForm) {
        const eligibleEthnic = activeEntries.filter(entry =>
            !entry.isExplicitlyUnlinked && isEntryConfirmed(entry)
        );
        const ancestorEntry = eligibleEthnic.find(entry => entry.isPrimary && entry.otNtType === 'OT') ||
            eligibleEthnic.find(entry => entry.otNtType === 'OT') ||
            eligibleEthnic.find(entry => entry.isPrimary) ||
            eligibleEthnic[0] ||
            null;
        if (ancestorEntry) {
            return { entry: ancestorEntry, ambiguousEntries: [], isEthnic: true, isDualPersonEthnic: false };
        }
    }

    return { entry: null, ambiguousEntries: [], isEthnic: false, isDualPersonEthnic: false };
}

function buildBibleLinkSearchIndex(familyTree, locations) {
    const peopleByName = new Map();
    const treePeople = flattenTree(familyTree);
    const seenPersonIDs = new Set(treePeople.map(p => p.personID).filter(Boolean));
    const extraPeople = (typeof window !== 'undefined' && Array.isArray(window.familyDataRows))
        ? window.familyDataRows
            .filter(row => {
                const pid = String(row?.PersonID || '').trim();
                return pid && !seenPersonIDs.has(pid);
            })
            .map(row => ({
                personID: String(row.PersonID || '').trim(),
                name: String(row.Name || row.en || '').trim(),
                en: String(row.en || '').trim(),
                desc: String(row.Desc || row.desc || '').trim(),
                isPrimary: String(row.Main || '').trim().toUpperCase() === 'Y' ||
                    String(row.Main_Matthew || '').trim().toUpperCase() === 'Y',
                Name_also: row.Name_also || '',
                exclusions: row.exclusions || '',
                verse_refs: row.verse_ref || row.Verse_ref || '',
                verse_confirm: row.verse_confirm || row.Verse_confirm || '',
                verse_exclusion: row.verse_exclusion || row.Verse_exclusion || '',
                OT_NT: String(row.OT_NT || '').toUpperCase()
            }))
        : [];
    const rowsByPersonId = new Map();
    const verseExclusionByPersonId = new Map();
    if (typeof window !== 'undefined' && Array.isArray(window.familyDataRows)) {
        window.familyDataRows.forEach(row => {
            const pid = String(row?.PersonID || '').trim();
            if (pid && row?.exclusions) {
                rowsByPersonId.set(pid, String(row.exclusions).trim());
            }
            const ve = String(row?.verse_exclusion || row?.Verse_exclusion || '').trim();
            if (pid && ve) {
                verseExclusionByPersonId.set(pid, ve);
            }
        });
    }
    treePeople.concat(extraPeople).forEach(person => {
        const rawExclusions = person.exclusions || rowsByPersonId.get(person.personID) || '';
        const personExclusions = new Set(
            splitNameAliases(rawExclusions).map(s => s.toLowerCase()).filter(Boolean)
        );
        const names = new Set([
            person.name,
            person.en,
            ...splitNameAliases(person.Name_also)
        ].map(name => typeof name === 'string' ? name.trim() : '').filter(Boolean));
        const counterpartAliases = Array.from(names)
            .filter(name => /^[A-Za-z]/.test(name) && name.length >= 2 && !personExclusions.has(name.toLowerCase()))
            .map(name => ({
                name,
                regex: createNameAliasRegex(name, true),
                exclusions: personExclusions
            }));
        const hanAliases = Array.from(names)
            .filter(name => /\p{Script=Han}/u.test(name) && !personExclusions.has(name.toLowerCase()))
            .map(name => ({
                name,
                regex: createNameAliasRegex(name, false),
                exclusions: personExclusions
            }));
        const singleHanAliases = Array.from(names)
            .filter(name => isSingleHanCharacter(name) && !personExclusions.has(name.toLowerCase()))
            .map(name => ({
                name,
                regex: createNameAliasRegex(name, false),
                exclusions: personExclusions
            }));
        names.forEach(name => {
            if (!name) return;
            if (personExclusions.has(name.toLowerCase())) return;
            const isEnglish = /^[A-Za-z]/.test(name);
            if (isEnglish && name.length < 2) return;

            if (!peopleByName.has(name)) {
                peopleByName.set(name, {
                    name,
                    isEnglish,
                    isEthnicForm: ETHNIC_PERSON_FORMS.has(name),
                    regex: createNameAliasRegex(name, isEnglish),
                    entries: [],
                    requiresCrossVersionConfirmation: isSingleHanCharacter(name)
                });
            }

            const group = peopleByName.get(name);
            if (!group.entries.some(entry => entry.personID === person.personID)) {
                const rawVerseConfirm = String(person.verse_confirm || '').trim();
                const rawVerseExclusion = String(
                    person.verse_exclusion || verseExclusionByPersonId.get(person.personID) || ''
                ).trim();
                group.entries.push({
                    personID: person.personID,
                    displayName: person.name,
                    englishName: person.en,
                    description: person.desc || person.Desc || '',
                    isPrimary: Boolean(person.isPrimary) ||
                        String(person.Main || '').trim().toUpperCase() === 'Y' ||
                        String(person.Main_Matthew || '').trim().toUpperCase() === 'Y',
                    refs: (person.verse_refs || person.Verse_refs || '').split(/[,,，;；\s]+/).filter(Boolean),
                    hasVerseConfirmation: Boolean(rawVerseConfirm),
                    isExplicitlyUnlinked: rawVerseConfirm === '無',
                    isEthnicForm: ETHNIC_PERSON_FORMS.has(name),
                    hasSharedOtherAlias: false,
                    confirmedVerses: getConfirmedVerseReferences(
                        person.verse_confirm,
                        person.name || person.personID
                    ),
                    excludedVerses: getConfirmedVerseReferences(
                        rawVerseExclusion,
                        person.name || person.personID,
                        'verse_exclusion'
                    ),
                    otNtType: (person.OT_NT || '').trim().toUpperCase(),
                    isDefault: group.entries.length === 0,
                    exclusions: personExclusions,
                    counterpartAliases,
                    singleHanAliases,
                    hanAliases,
                    requiresCrossVersionConfirmation: isSingleHanCharacter(name) ||
                        (isEnglish && (singleHanAliases.length > 0 ||
                            COMMON_ENGLISH_NAME_ALIASES.has(name.toLowerCase())))
                });
                if (group.entries[group.entries.length - 1].requiresCrossVersionConfirmation) {
                    group.requiresCrossVersionConfirmation = true;
                }
            }
        });
    });

        const namesByPersonId = new Map();
        peopleByName.forEach((group, aliasName) => {
            group.entries.forEach(entry => {
                if (!namesByPersonId.has(entry.personID)) {
                    namesByPersonId.set(entry.personID, new Set());
                }
                namesByPersonId.get(entry.personID).add(aliasName);
            });
        });
        peopleByName.forEach((group, aliasName) => {
            group.entries.forEach(entry => {
                const allAliases = namesByPersonId.get(entry.personID);
                entry.hasSharedOtherAlias = Boolean(allAliases && Array.from(allAliases).some(otherName =>
                    otherName !== aliasName && (peopleByName.get(otherName)?.entries.length || 0) > 1
                ));
            });
        });

    const locationSearchList = [];
    locations.forEach(location => {
        const verseConfirm = String(location.verse_confirm ?? '').trim();
        const verseExclusion = String(location.verse_exclusion ?? '').trim();
        const hasVerseConfirmation = Boolean(verseConfirm);
        if (hasVerseConfirmation && verseExclusion) {
            console.warn(
                `Location ${location.id ?? location.name} (${location.name}) has both verse_confirm and verse_exclusion; verse_confirm takes precedence`
            );
        }
        const confirmedVerses = getConfirmedVerseReferences(verseConfirm, location.name);
        const excludedVerses = getConfirmedVerseReferences(
            verseExclusion,
            location.name,
            'verse_exclusion'
        );
        const locationExclusions = new Set(
            splitNameAliases(location.exclusions).map(term => term.toLowerCase())
        );
        const names = new Set([
            location.name,
            location.name?.replace(/\s*[（(][^）)]+[）)]$/u, ''),
            location.en,
            ...splitNameAliases(location.name_also)
        ].map(name => typeof name === 'string' ? name.trim() : '').filter(Boolean));
        const counterpartAliases = Array.from(names)
            .filter(name => /^[A-Za-z]/.test(name) && name.length >= 3 &&
                !COMMON_ENGLISH_LOCATION_BLOCKLIST.has(name.toLowerCase()))
            .map(name => ({
                name,
                regex: createNameAliasRegex(name, true),
                exclusions: locationExclusions,
                isLocation: true
            }));
        const hanAliases = Array.from(names)
            .filter(name => /\p{Script=Han}/u.test(name))
            .map(name => ({
                name,
                regex: createNameAliasRegex(name, false),
                exclusions: locationExclusions,
                isLocation: true
            }));
        const singleHanAliases = Array.from(names).filter(isSingleHanCharacter);

        names.forEach(name => {
            if (!name) return;
            const isEnglish = /^[A-Za-z]/.test(name);
            if (isEnglish && (name.length < 3 || COMMON_ENGLISH_LOCATION_BLOCKLIST.has(name.toLowerCase()))) return;

            locationSearchList.push({
                name,
                isEnglish,
                isLocation: true,
                regex: createNameAliasRegex(name, isEnglish),
                mainName: location.name,
                exclusions: locationExclusions,
                confirmedVerses: hasVerseConfirmation ? confirmedVerses : null,
                hasVerseConfirmation,
                excludedVerses,
                requiresCrossVersionConfirmation: isSingleHanCharacter(name) ||
                    (isEnglish && (singleHanAliases.length > 0 ||
                        COMMON_ENGLISH_NAME_ALIASES.has(name.toLowerCase()))),
                counterpartAliases,
                hanAliases,
                singleHanAliases
            });
        });
    });

    return {
        people: Array.from(peopleByName.values()).sort((a, b) => b.name.length - a.name.length),
        locations: locationSearchList.sort((a, b) => b.name.length - a.name.length)
    };
}

async function loadAnchorBibleData(version) {
    if (bibleCache[version]) return bibleCache[version];

    let request = anchorBibleDataPromises.get(version);
    if (!request) {
        request = loadBibleVersionData(version);
        anchorBibleDataPromises.set(version, request);
    }

    try {
        return await request;
    } finally {
        if (anchorBibleDataPromises.get(version) === request) {
            anchorBibleDataPromises.delete(version);
        }
    }
}

function getBibleLinkSearchIndex() {
    const familyDataRowsRef = (typeof window !== 'undefined' && Array.isArray(window.familyDataRows))
        ? window.familyDataRows
        : null;
    if (
        bibleLinkSearchIndex?.familyTree === bibleFamilyTree &&
        bibleLinkSearchIndex?.locationsSource === bibleLocations &&
        bibleLinkSearchIndex?.familyDataRows === familyDataRowsRef
    ) {
        return bibleLinkSearchIndex;
    }

    bibleLinkSearchIndex = {
        familyTree: bibleFamilyTree,
        locationsSource: bibleLocations,
        familyDataRows: familyDataRowsRef,
        ...buildBibleLinkSearchIndex(bibleFamilyTree, bibleLocations)
    };
    return bibleLinkSearchIndex;
}

async function findFirstPersonBibleReference(person) {
    if (!person?.personID) throw new Error('A person ID is required to search for a first Bible appearance');

    const explicitReference = String(person.first_appearance_ref || '').trim();
    if (explicitReference) {
        const referenceMatch = explicitReference.match(/^(.+?)\s*(\d+):(\d+)$/);
        const bookName = referenceMatch?.[1]?.trim();
        const chapter = Number(referenceMatch?.[2]);
        const verse = Number(referenceMatch?.[3]);
        const bookId = bookName ? BIBLE_ID_MAP[bookName] : null;
        if (!bookId || !Number.isInteger(chapter) || chapter < 1 || !Number.isInteger(verse) || verse < 1) {
            throw new Error(`Invalid first_appearance_ref for ${person.personID}: ${explicitReference}`);
        }

        const cuvBooks = await loadBibleVersionData('cuv');
        const book = cuvBooks.find(item => String(item.id).toLowerCase() === bookId.toLowerCase());
        if (typeof book?.chapters?.[chapter - 1]?.[verse - 1] !== 'string') {
            throw new Error(`first_appearance_ref does not exist in CUV for ${person.personID}: ${explicitReference}`);
        }

        return `${bookName} ${chapter}:${verse}`;
    }

    const personAliases = getBibleLinkSearchIndex().people
        .map(alias => ({
            alias,
            entry: alias.entries.find(candidate => candidate.personID === person.personID)
        }))
        .filter(candidate => candidate.entry);
    if (personAliases.length === 0) return null;

    const duplicateAlias = personAliases.find(({ alias }) =>
        alias.entries.some(entry => entry.personID !== person.personID)
    );
    if (duplicateAlias) {
        const error = new Error(
            `The name "${duplicateAlias.alias.name}" is shared by multiple people; set first_appearance_ref for ${person.personID}`
        );
        error.code = 'DUPLICATE_PERSON_NAME';
        throw error;
    }

    const cuvBooks = await loadBibleVersionData('cuv');
    let kjvBooks = null;
    if (personAliases.some(({ alias }) => alias.requiresCrossVersionConfirmation)) {
        kjvBooks = await loadBibleVersionData('kjv');
    }

    const indexBooks = books => new Map(
        books.map(book => [String(book.id).toLowerCase(), book])
    );

    const findInTranslation = (books, anchorBooksById) => {
        for (const book of books) {
            const bookId = String(book.id).toLowerCase();
            const bookName = Object.keys(BIBLE_ID_MAP).find(
                name => String(BIBLE_ID_MAP[name]).toLowerCase() === bookId
            );
            if (!bookName) throw new Error(`Unknown Bible book ID: ${book.id}`);

            const anchorChapters = anchorBooksById?.get(bookId)?.chapters;
            for (let chapterIndex = 0; chapterIndex < book.chapters.length; chapterIndex++) {
                const verses = book.chapters[chapterIndex];
                if (!Array.isArray(verses)) continue;

                const anchorVerses = anchorChapters?.[chapterIndex];
                const verseCountsAligned = areVerseCountsAligned(verses.length, anchorVerses);
                for (let verseIndex = 0; verseIndex < verses.length; verseIndex++) {
                    for (const { alias, entry } of personAliases) {
                        alias.regex.lastIndex = 0;
                        if (!alias.regex.test(verses[verseIndex])) continue;

                        if (alias.requiresCrossVersionConfirmation && !isAliasConfirmed(
                            {
                                requiresCrossVersionConfirmation: true,
                                counterpartAliases: entry.counterpartAliases
                            },
                            anchorVerses?.[verseIndex],
                            verseCountsAligned
                        )) {
                            continue;
                        }

                        return `${bookName} ${chapterIndex + 1}:${verseIndex + 1}`;
                    }
                }
            }
        }

        return null;
    };

    const cuvReference = findInTranslation(cuvBooks, indexBooks(kjvBooks || []));
    if (cuvReference) return cuvReference;

    kjvBooks = kjvBooks || await loadBibleVersionData('kjv');
    return findInTranslation(kjvBooks);
}

/**
 * 處理聖經經文中的人物與地點連結
 * 邏輯優先級：
 * 1. 經文引用 (verse_ref) 匹配成功 -> 使用該 PersonID
 * 2. 符合當前新/舊約 (OT_NT) 設定 -> 使用該保底 PersonID
 * 3. 該名字的第一筆資料 -> 最終保底
 */
/**
 * 處理聖經經文中的人物與地點連結
 * 支援「雙重身份」(既是地點也是人物)的高亮與彈出選擇
 */
function isEthnicLocationMatch(verseText, start, end, matchedText, isEnglish, context = {}) {
    if (isEnglish) {
        if (/(?:ites?|ians?|ish|eans?|tes|philistines?)$/i.test(matchedText)) return true;
        const following = verseText.slice(end);
        return /^\s+(?:camp|army|host|people|men|soldiers)\b/i.test(following);
    }
    if (context.cleanRef === '撒母耳記上17:4' && context.mainName === '迦特') {
        return false;
    }
    if (/[人族民]$/u.test(matchedText)) return true;
    const following = verseText.slice(end);
    return /^(?:人|族|民|營|軍|兵|眾|防營)/u.test(following);
}

function computeVariantNoteRangesByRow(rowInfos) {
    const rangesByRow = new Map();
    const rowsByColumn = new Map();
    rowInfos.forEach(info => {
        const col = info.row?.parentElement || null;
        if (!rowsByColumn.has(col)) rowsByColumn.set(col, []);
        rowsByColumn.get(col).push(info);
    });

    rowsByColumn.forEach(colRows => {
        colRows.sort((a, b) => a.verseIndex - b.verseIndex);
        let inOpenVariantNote = false;
        let prevVerseIndex = -2;

        colRows.forEach(info => {
            const text = String(info.verseText || '');
            const excludedRanges = [];
            if (info.verseIndex !== prevVerseIndex + 1) {
                inOpenVariantNote = false;
            }
            prevVerseIndex = info.verseIndex;

            if (inOpenVariantNote) {
                const closeMatch = text.match(/^[^（(]*[）)]/u);
                if (closeMatch) {
                    excludedRanges.push([0, closeMatch[0].length]);
                    inOpenVariantNote = false;
                } else {
                    inOpenVariantNote = false;
                }
            }

            const closedRegex = /[（(][^）)]*有古卷[^）)]*[）)]/gu;
            let m;
            while ((m = closedRegex.exec(text)) !== null) {
                excludedRanges.push([m.index, m.index + m[0].length]);
            }

            const unclosedMatch = text.match(/[（(][^）)]*有古卷[^）)]*$/u);
            if (unclosedMatch && typeof unclosedMatch.index === 'number') {
                excludedRanges.push([unclosedMatch.index, text.length]);
                inOpenVariantNote = true;
            }

            if (excludedRanges.length > 0) {
                rangesByRow.set(info, excludedRanges);
            }
        });
    });

    return rangesByRow;
}

function isRangeOverlapping(start, end, ranges) {
    if (!ranges || ranges.length === 0) return false;
    return ranges.some(([rStart, rEnd]) => start < rEnd && end > rStart);
}

function applyOccurrenceDisambiguation(cleanRef, verseText, matches) {
    if (cleanRef !== '創世記14:2' && cleanRef !== '創世記14:8') {
        return matches;
    }
    return matches.filter(m => {
        if (m.text !== '比拉') return true;
        const isPrecededByKingOfSodom =
            verseText.slice(Math.max(0, m.start - 4), m.start) === '所多瑪王';
        if (isPrecededByKingOfSodom) {
            return m.type === 'person' || m.type === 'ambiguous-person';
        }
        return m.type === 'location' || m.type === 'ethnic';
    });
}

async function processBibleLinks() {
    const processingRevision = ++bibleLinkProcessingRevision;
    if (typeof bibleHighlightModes === 'undefined' || bibleHighlightModes.size === 0) return;

    const verseRows = document.querySelectorAll('.verse-row');
    if (verseRows.length === 0) return;

    const currentBookName = bibleState.CNname;
    const currentChapter = bibleState.currentChapter;
    const currentTestament = (typeof getTestament === 'function') ? getTestament() : 'OT';

    const searchIndex = getBibleLinkSearchIndex();
    const finalPeopleList = bibleHighlightModes.has('people') ? searchIndex.people : [];
    const locationSearchList = bibleHighlightModes.has('locations') ? searchIndex.locations : [];

    const currentBookId = BIBLE_ID_MAP[currentBookName] || bibleState.currentBook;
    const chapterIndex = Math.max(0, currentChapter - 1);
    const rowInfos = Array.from(verseRows).map(row => {
        const textSpan = row.querySelector('.text-stone-800');
        const verseMatch = row.className.match(/verse-line-(\d+)/);
        if (!textSpan || !verseMatch) return null;
        if (textSpan.querySelector('.bible-original-word')) return null;

        const versionContainer = row.parentElement;
        return {
            row,
            textSpan,
            verseIndex: Number.parseInt(verseMatch[1], 10) - 1,
            verseText: textSpan.textContent,
            currentVerseCount: versionContainer?.querySelectorAll('.verse-row').length || 0
        };
    }).filter(Boolean);

    const needsCrossVersionAnchor = rowInfos.some(({ verseText, verseIndex }) => {
        const reference = `${currentBookName}${currentChapter}:${verseIndex + 1}`;
        return finalPeopleList.some(alias => alias.requiresCrossVersionConfirmation && nameAliasMatches(verseText, alias)) ||
            locationSearchList.some(alias => alias.requiresCrossVersionConfirmation &&
                (alias.hasVerseConfirmation
                    ? alias.confirmedVerses.has(reference)
                    : !alias.excludedVerses.has(reference)) &&
                nameAliasMatches(verseText, alias));
    });
    let cuvAnchorVerses;
    let anchorVerses;
    if (needsCrossVersionAnchor) {
        try {
            const bookId = String(currentBookId).toLowerCase();
            const [cuvBook, kjvBook] = await Promise.all([
                loadBibleBookData('cuv', bookId),
                loadBibleBookData('kjv', bookId)
            ]);
            const cuvChapter = cuvBook?.chapters?.[chapterIndex];
            const kjvChapter = kjvBook?.chapters?.[chapterIndex];
            if (Array.isArray(cuvChapter) && Array.isArray(kjvChapter)) {
                cuvAnchorVerses = cuvChapter;
                anchorVerses = kjvChapter;
            } else {
                console.warn(`No CUV/KJV anchor chapter for ${currentBookId} ${currentChapter}; ambiguous name matches will be skipped`);
            }
        } catch (error) {
            console.warn('Unable to load CUV/KJV anchor data; ambiguous name matches will be skipped', error);
        }
    }

    if (processingRevision !== bibleLinkProcessingRevision) return;
    const isAliasConfirmedForRow = (alias, rowInfo) => {
        if (!alias.requiresCrossVersionConfirmation) return true;

        const verseCountsAligned =
            areVerseCountsAligned(rowInfo.currentVerseCount, cuvAnchorVerses) &&
            areVerseCountsAligned(rowInfo.currentVerseCount, anchorVerses);
        const confirmed = isAliasConfirmedAcrossTranslations(
            alias,
            cuvAnchorVerses?.[rowInfo.verseIndex],
            anchorVerses?.[rowInfo.verseIndex],
            verseCountsAligned
        );

        if (!confirmed && anchorVerses && cuvAnchorVerses && !verseCountsAligned) {
            warnAboutUnalignedBibleChapter(currentBookId, currentChapter);
        }

        return confirmed;
    };

    // --- 3. 執行匹配 ---
    const variantNoteRangesByRow = computeVariantNoteRangesByRow(rowInfos);
    rowInfos.forEach(rowInfo => {
        const { row, textSpan, verseIndex, verseText } = rowInfo;
        const vNum = verseIndex + 1;
        const cleanRef = `${currentBookName}${currentChapter}:${vNum}`.replace(/\s+/g, '');
        const variantExcludedRanges = variantNoteRangesByRow.get(rowInfo);
        
        let allMatches = []; // 統一存放所有匹配

        // A. 匹配人物
        if (bibleHighlightModes.has('people')) {
            finalPeopleList.forEach(p => {
                const regex = p.regex;
                regex.lastIndex = 0;
                let m;
                while ((m = regex.exec(verseText)) !== null) {
                    if (isRangeOverlapping(m.index, m.index + m[0].length, variantExcludedRanges)) continue;
                    const selection = selectPersonEntryForVerse(
                        p,
                        cleanRef,
                        currentTestament,
                        entry => isAliasConfirmedForRow(entry, rowInfo)
                    );
                    const selectedEntries = selection.ambiguousEntries.length
                        ? selection.ambiguousEntries
                        : (selection.entry ? [selection.entry] : []);
                    const eligibleEntries = selectedEntries.filter(entry =>
                        !isMatchExcluded(verseText, m.index, m.index + m[0].length, entry.exclusions) &&
                        isAliasConfirmedForRow(entry, rowInfo)
                    );
                    if (!eligibleEntries.length) continue;
                    if (eligibleEntries.length > 1) {
                        allMatches.push({
                            start: m.index,
                            end: m.index + m[0].length,
                            text: m[0],
                            personCandidates: eligibleEntries.map(entry => ({
                                personID: entry.personID,
                                displayName: entry.displayName,
                                englishName: entry.englishName,
                                description: entry.description
                            })),
                            type: 'ambiguous-person',
                            verseConfirmed: Boolean(selection.verseConfirmed)
                        });
                        continue;
                    }

                    const selectedEntry = eligibleEntries[0];
                    if (!selectedEntry) continue;

                    const isPersonEthnic = Boolean(selection.isEthnic) ||
                        (p.isEthnicForm && !selectedEntry.hasVerseConfirmation &&
                            HAN_ETHNIC_SUFFIXES.test(verseText.slice(m.index + m[0].length)));

                    allMatches.push({
                        start: m.index,
                        end: m.index + m[0].length,
                        text: m[0],
                        value: selectedEntry.personID,
                        type: selection.isDualPersonEthnic
                            ? 'person-dual-ethnic'
                            : (isPersonEthnic ? 'person-ethnic' : 'person'),
                        verseConfirmed: Boolean(selection.verseConfirmed)
                    });
                }
            });
        }

        // B. 匹配地點
        if (bibleHighlightModes.has('locations')) {
            locationSearchList.forEach(loc => {
                if (loc.hasVerseConfirmation) {
                    if (!loc.confirmedVerses.has(cleanRef)) return;
                } else if (loc.excludedVerses.has(cleanRef)) {
                    return;
                }
                const regex = loc.regex;
                regex.lastIndex = 0;
                let m;

                while ((m = regex.exec(verseText)) !== null) {
                    if (isRangeOverlapping(m.index, m.index + m[0].length, variantExcludedRanges)) continue;
                    if (isMatchExcluded(verseText, m.index, m.index + m[0].length, loc.exclusions)) continue;
                    if (!isAliasConfirmedForRow(loc, rowInfo)) continue;

                    const isEthnic = isEthnicLocationMatch(
                        verseText,
                        m.index,
                        m.index + m[0].length,
                        m[0],
                        loc.isEnglish,
                        { cleanRef, mainName: loc.mainName }
                    );
                    allMatches.push({
                        start: m.index,
                        end: m.index + m[0].length,
                        text: m[0],
                        value: loc.mainName,
                        type: isEthnic ? 'ethnic' : 'location',
                        isEthnic,
                        verseConfirmed: Boolean(loc.confirmedVerses)
                    });
                }
            });
        }

        allMatches = applyOccurrenceDisambiguation(cleanRef, verseText, allMatches);

        // --- 4. 偵測重疊與雙重身份 (Dual Matches) ---
        const exactGroups = {};
        allMatches.forEach(m => {
            const key = `${m.start}-${m.end}`;
            if (!exactGroups[key]) exactGroups[key] = [];
            exactGroups[key].push(m);
        });

        const deduplicatedMatches = [];
        for (const key in exactGroups) {
            const group = exactGroups[key];
            const confirmedLocation = group.find(m => m.verseConfirmed && (m.type === 'location' || m.type === 'ethnic'));
            const confirmedPerson = group.find(m => m.verseConfirmed && (m.type === 'person' || m.type === 'person-ethnic' || m.type === 'person-dual-ethnic' || m.type === 'ambiguous-person'));
            if (confirmedLocation && !confirmedPerson) {
                deduplicatedMatches.push(confirmedLocation);
                continue;
            }
            const personMatch = group.find(m => m.type === 'person' || m.type === 'person-ethnic' || m.type === 'person-dual-ethnic' || m.type === 'ambiguous-person');
            const locationMatch = group.find(m => m.type === 'location' || m.type === 'ethnic');

            // 如果同一個範圍既有地點又有人物，合併為雙重屬性
            if (personMatch && locationMatch) {
                deduplicatedMatches.push({
                    start: personMatch.start,
                    end: personMatch.end,
                    text: personMatch.text,
                    personValue: personMatch.value,
                    personCandidates: personMatch.personCandidates,
                    locationValue: locationMatch.value,
                    locationIsEthnic: Boolean(locationMatch.isEthnic),
                    isEthnic: personMatch.type === 'person-ethnic',
                    isDualPersonEthnic: personMatch.type === 'person-dual-ethnic',
                    verseConfirmed: Boolean(personMatch.verseConfirmed || locationMatch.verseConfirmed),
                    type: personMatch.type === 'ambiguous-person' ? 'ambiguous-dual' : 'dual'
                });
            } else {
                deduplicatedMatches.push(group[0]); // 否則保留原樣
            }
        }

        // 排序並過濾覆蓋 (最長匹配優先，再依起始位置由左至右重建 DOM 以免截斷)
        deduplicatedMatches.sort((a, b) =>
            ((b.end - b.start) - (a.end - a.start)) ||
            (Number(Boolean(b.verseConfirmed)) - Number(Boolean(a.verseConfirmed))) ||
            (a.start - b.start)
        );
        const finalMatches = [];
        for (const m of deduplicatedMatches) {
            if (!finalMatches.some(existing => m.start < existing.end && m.end > existing.start)) {
                finalMatches.push(m);
            }
        }
        finalMatches.sort((a, b) => a.start - b.start);

        const fragment = document.createDocumentFragment();
        let cursor = 0;
        finalMatches.forEach(match => {
            fragment.appendChild(document.createTextNode(verseText.slice(cursor, match.start)));

            const link = document.createElement('span');
            link.classList.add('bible-hyperlink', 'cursor-pointer');
            if (match.type === 'dual' || match.type === 'ambiguous-dual') {
                link.classList.add('dual-link', 'text-amber-700', 'bg-amber-100/70', 'border', 'border-amber-300', 'font-bold', 'px-1', 'rounded', 'mx-0.5');
                if (match.personValue) link.dataset.person = match.personValue;
                link.dataset.location = match.locationValue;
                if (match.locationIsEthnic) link.dataset.locationEthnic = 'true';
                if (match.isEthnic) link.dataset.ethnic = 'true';
                if (match.isDualPersonEthnic) link.dataset.dualEthnic = 'true';
                if (match.personCandidates) {
                    link.dataset.people = JSON.stringify(match.personCandidates);
                }
            } else if (match.type === 'person-dual-ethnic') {
                link.classList.add('people-link', 'dual-ethnic-link');
                link.dataset.value = match.value;
                link.dataset.dualEthnic = 'true';
            } else if (match.type === 'person-ethnic') {
                link.classList.add('people-link', 'ethnic-link');
                link.dataset.value = match.value;
                link.dataset.ethnic = 'true';
            } else if (match.type === 'person') {
                link.classList.add('people-link');
                link.dataset.value = match.value;
            } else if (match.type === 'ambiguous-person') {
                link.classList.add('people-link');
                link.dataset.people = JSON.stringify(match.personCandidates);
            } else if (match.type === 'ethnic') {
                link.classList.add('ethnic-link');
                link.dataset.linkType = 'ethnic';
                link.dataset.value = match.value;
            } else {
                link.classList.add('location-link');
                link.dataset.linkType = 'location';
                link.dataset.value = match.value;
            }
            link.textContent = match.text;
            fragment.appendChild(link);
            cursor = match.end;
        });
        fragment.appendChild(document.createTextNode(verseText.slice(cursor)));
        textSpan.replaceChildren(fragment);
    });

    bindBibleLinkEvents();
}


function findFamilyRowByPersonId(personId, familyRows) {
    const targetId = String(personId ?? '').trim();
    if (!targetId) return null;

    const rows = Array.isArray(familyRows)
        ? familyRows
        : ((typeof window !== 'undefined' && Array.isArray(window.familyDataRows)) ? window.familyDataRows : []);

    const matchedRow = rows.find(row => String(row?.PersonID ?? row?.personID ?? '').trim() === targetId);
    if (matchedRow) return matchedRow;

    if (typeof bibleFamilyTree !== 'undefined' && Array.isArray(bibleFamilyTree)) {
        const visited = new Set();
        const stack = [...bibleFamilyTree];
        while (stack.length > 0) {
            const node = stack.pop();
            if (!node || visited.has(node)) continue;
            visited.add(node);
            if (String(node.PersonID ?? node.personID ?? '').trim() === targetId) {
                return node;
            }
            if (Array.isArray(node.children)) stack.push(...node.children);
            if (Array.isArray(node.olderSiblings)) stack.push(...node.olderSiblings);
            if (Array.isArray(node.youngerSiblings)) stack.push(...node.youngerSiblings);
        }
    }

    return null;
}

function isPersonConnectedToFamilyTree(row, familyRows) {
    if (!row) return false;
    const rows = Array.isArray(familyRows)
        ? familyRows
        : ((typeof window !== 'undefined' && Array.isArray(window.familyDataRows)) ? window.familyDataRows : []);

    if (rows.length > 0) {
        const byId = new Map();
        rows.forEach(item => {
            const id = String(item?.PersonID ?? item?.personID ?? '').trim();
            if (id && !byId.has(id)) byId.set(id, item);
        });

        const visited = new Set();
        let current = row;
        while (current) {
            const currentId = String(current.PersonID ?? current.personID ?? '').trim();
            if (currentId) {
                if (visited.has(currentId)) break;
                visited.add(currentId);
            }
            const mainVal = String(current.Main ?? '').trim().toUpperCase();
            const matthewVal = String(current.Main_Matthew ?? '').trim().toUpperCase();
            if (mainVal === 'Y' || matthewVal === 'Y') {
                return true;
            }
            const parentId = String(current.ParentID ?? current.parentID ?? '').trim();
            if (!parentId) break;
            current = byId.get(parentId) || null;
        }
    }

    const targetId = String(row.PersonID ?? row.personID ?? '').trim();
    if (targetId && typeof bibleFamilyTree !== 'undefined' && Array.isArray(bibleFamilyTree)) {
        const visited = new Set();
        const stack = [...bibleFamilyTree];
        while (stack.length > 0) {
            const node = stack.pop();
            if (!node || visited.has(node)) continue;
            visited.add(node);
            if (String(node.PersonID ?? node.personID ?? '').trim() === targetId) {
                return true;
            }
            if (Array.isArray(node.children)) stack.push(...node.children);
            if (Array.isArray(node.olderSiblings)) stack.push(...node.olderSiblings);
            if (Array.isArray(node.youngerSiblings)) stack.push(...node.youngerSiblings);
        }
    }

    return false;
}

function resolveEntityActionAvailability(personId, locationValue, familyRows) {
    const row = findFamilyRowByPersonId(personId, familyRows);
    const mainVal = row ? String(row.Main ?? '').trim().toUpperCase() : '';
    const hasFamily = Boolean(
        row &&
        (mainVal === 'Y' || mainVal === 'N') &&
        isPersonConnectedToFamilyTree(row, familyRows)
    );
    const hasBio = Boolean(row && String(row.Biography ?? '').trim());
    const birthRaw = row ? String(row.Birth_Year ?? '').trim() : '';
    const deathRaw = row ? String(row.Death_Year ?? '').trim() : '';
    const hasTimeline = Boolean(
        row &&
        birthRaw &&
        deathRaw &&
        !Number.isNaN(Number.parseInt(birthRaw, 10)) &&
        !Number.isNaN(Number.parseInt(deathRaw, 10))
    );
    const hasLocation = Boolean(String(locationValue ?? '').trim());
    return { hasFamily, hasBio, hasTimeline, hasLocation };
}

if (typeof window !== 'undefined') {
    window.resolveEntityActionAvailability = resolveEntityActionAvailability;
}

/**
 * 綁定點擊跳轉事件 (包含雙重模式的浮動視窗)
 */
function bindBibleLinkEvents(root = document, beforeLinkAction) {
    // 1. 初始化共用的彈出小框框 (Dual Popup UI)
    let dualPopup = document.getElementById('dualMatchPopup');
    if (!dualPopup) {
        dualPopup = document.createElement('div');
        dualPopup.id = 'dualMatchPopup';
        // 使用 Tailwind 建立樣式，確保不佔滿橫向空間 (w-auto)
        dualPopup.className = 'fixed z-[9999] hidden shadow-xl rounded-lg flex flex-col overflow-hidden border border-stone-200 text-sm font-bold bg-white transition-opacity duration-200 w-auto';
        dualPopup.innerHTML = `
            <div id="dualEthnicNotice" class="hidden px-3 py-1.5 text-xs font-medium text-stone-600 bg-stone-100 border-b border-stone-200 whitespace-nowrap" style="display:none">此處指民族/支派，非本人</div>
            <div class="flex overflow-hidden">
                <button id="btnDualPerson" data-entity-action="family" class="px-5 py-2.5 bg-blue-50 text-blue-700 hover:bg-blue-100 border-r border-stone-200 border-b-4 border-blue-300 transition-colors flex items-center justify-center whitespace-nowrap">
                    🌳族譜
                </button>
                <button id="btnDualBio" data-entity-action="bio" class="px-5 py-2.5 bg-amber-50 text-amber-700 hover:bg-amber-100 border-r border-stone-200 border-b-4 border-amber-300 transition-colors flex items-center justify-center whitespace-nowrap">
                    📜生平
                </button>
                <button id="btnDualTimeline" data-entity-action="timeline" class="px-5 py-2.5 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border-r border-stone-200 border-b-4 border-indigo-300 transition-colors flex items-center justify-center whitespace-nowrap">
                    ⏳時間軸
                </button>
                <button id="btnDualLocation" data-entity-action="location" class="px-5 py-2.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border-b-4 border-emerald-300 transition-colors flex items-center justify-center whitespace-nowrap">
                    📍地點
                </button>
            </div>
            <div id="dualPersonChoiceList" class="hidden flex-col gap-1 p-2" style="display:none" aria-label="選擇經文人物"></div>
        `;
        document.body.appendChild(dualPopup);

        // 點擊空白處關閉視窗
        document.addEventListener('click', (e) => {
            if (!e.target.closest('#dualMatchPopup') && !e.target.closest('.dual-link') && !e.target.closest('.people-link')) {
                dualPopup.classList.add('hidden');
                dualPopup.style.display = 'none';
            }
        });
    }

    // 2. 綁定所有經文內超連結
    const queryRoot = (root && typeof root.querySelectorAll === 'function') ? root : document;
    queryRoot.querySelectorAll('.bible-hyperlink').forEach(el => {
        if (el.dataset.listenerAdded) return;
        el.dataset.listenerAdded = 'true';

        el.addEventListener('click', function(e) {
            e.preventDefault();
            e.stopPropagation();

            // Save the menu anchor before the chat panel hides the clicked link.
            const anchorRect = beforeLinkAction ? this.getBoundingClientRect() : null;
            beforeLinkAction?.();

            // === 【新增：記錄當前節數】 ===
            // 透過 closest 向上尋找所屬的經文列容器
            const verseRow = this.closest('.verse-row');
            if (verseRow) {
                const verseNum = getVerseNumber(verseRow);
                if (verseNum !== null) {
                    bibleState.currentVerse = verseNum;
                }
            }
            
            const showActionPopup = (targetEl, { personId, locationValue, isEthnic = false, isDualEthnic = false }) => {
                const btnP = document.getElementById('btnDualPerson');
                const btnB = document.getElementById('btnDualBio');
                const btnT = document.getElementById('btnDualTimeline');
                const btnL = document.getElementById('btnDualLocation');
                const ethnicNotice = document.getElementById('dualEthnicNotice');
                if (ethnicNotice) {
                    const showNotice = isDualEthnic || isEthnic;
                    if (isDualEthnic) {
                        ethnicNotice.textContent = '此處兼指個人（先祖）與民族／支派';
                    } else if (isEthnic) {
                        ethnicNotice.textContent = '此處指民族/支派，非本人';
                    }
                    ethnicNotice.style.display = showNotice ? 'block' : 'none';
                    ethnicNotice.classList.toggle('hidden', !showNotice);
                }
                const choiceList = document.getElementById('dualPersonChoiceList');
                if (choiceList) {
                    choiceList.style.display = 'none';
                    choiceList.replaceChildren();
                }

                const { hasFamily, hasBio, hasTimeline, hasLocation } = resolveEntityActionAvailability(personId, locationValue);

                const buttonStates = [
                    { btn: btnP, visible: hasFamily },
                    { btn: btnB, visible: hasBio },
                    { btn: btnT, visible: hasTimeline },
                    { btn: btnL, visible: hasLocation }
                ];

                const visibleButtons = buttonStates.filter(item => item.visible && item.btn);
                if (visibleButtons.length === 0) {
                    dualPopup.classList.add('hidden');
                    dualPopup.style.display = 'none';
                    return;
                }

                buttonStates.forEach(({ btn, visible }) => {
                    if (!btn) return;
                    btn.style.display = visible ? 'flex' : 'none';
                    btn.classList.remove('border-r', 'border-stone-200');
                });
                visibleButtons.slice(0, -1).forEach(({ btn }) => {
                    btn.classList.add('border-r', 'border-stone-200');
                });

                dualPopup.style.display = 'flex';
                dualPopup.classList.remove('hidden');
                positionDualPopup(targetEl);

                if (btnP) {
                    btnP.onclick = (event) => {
                        event.stopPropagation();
                        dualPopup.classList.add('hidden');
                        dualPopup.style.display = 'none';
                        executePersonLink(personId);
                    };
                }
                if (btnB) {
                    btnB.onclick = (event) => {
                        event.stopPropagation();
                        dualPopup.classList.add('hidden');
                        dualPopup.style.display = 'none';
                        executeBioLink(personId);
                    };
                }
                if (btnT) {
                    btnT.onclick = (event) => {
                        event.stopPropagation();
                        dualPopup.classList.add('hidden');
                        dualPopup.style.display = 'none';
                        executeTimelineLink(personId);
                    };
                }
                if (btnL) {
                    btnL.onclick = (event) => {
                        event.stopPropagation();
                        dualPopup.classList.add('hidden');
                        dualPopup.style.display = 'none';
                        if (locationValue) executeLocationLink(locationValue, locationContext);
                    };
                }
            };

            const positionDualPopup = targetEl => {
                const rect = anchorRect || targetEl.getBoundingClientRect();
                const popupWidth = dualPopup.offsetWidth;
                const popupHeight = dualPopup.offsetHeight;
                const screenMargin = 10;
                const targetLeft = Math.min(
                    Math.max(rect.left + (rect.width / 2) - (popupWidth / 2), screenMargin),
                    window.innerWidth - popupWidth - screenMargin
                );
                let targetTop = rect.bottom + 8;
                if (rect.bottom + popupHeight + 8 > window.innerHeight && rect.top - popupHeight - 8 > screenMargin) {
                    targetTop = rect.top - popupHeight - 8;
                }
                dualPopup.style.left = `${targetLeft}px`;
                dualPopup.style.top = `${targetTop}px`;
            };

            const showPersonChoicePopup = (targetEl, candidates, locationValue) => {
                const actionButtons = [
                    document.getElementById('btnDualPerson'),
                    document.getElementById('btnDualBio'),
                    document.getElementById('btnDualTimeline'),
                    document.getElementById('btnDualLocation')
                ];
                const choiceList = document.getElementById('dualPersonChoiceList');
                actionButtons.forEach(button => {
                    if (button) button.style.display = 'none';
                });
                if (!choiceList) return;

                choiceList.replaceChildren();
                candidates.forEach(candidate => {
                    const button = document.createElement('button');
                    button.type = 'button';
                    button.className = 'px-3 py-2 text-left text-sm text-stone-800 hover:bg-amber-100 rounded whitespace-nowrap';
                    const displayName = candidate.displayName || candidate.englishName || candidate.personID;
                    const englishName = candidate.englishName && candidate.englishName !== displayName
                        ? ` (${candidate.englishName})`
                        : '';
                    const description = String(candidate.description || '').trim();
                    const descriptionLabel = description ? ` — ${description.slice(0, 60)}` : '';
                    button.textContent = `${displayName}${englishName}${descriptionLabel}`;
                    button.setAttribute('aria-label', `選擇人物：${displayName}${englishName}${descriptionLabel}`);
                    button.title = `${displayName}${englishName}${description ? ` — ${description}` : ''}`;
                    button.addEventListener('click', event => {
                        event.stopPropagation();
                        showActionPopup(targetEl, {
                            personId: candidate.personID,
                            locationValue
                        });
                    });
                    choiceList.appendChild(button);
                });
                choiceList.style.display = 'flex';
                dualPopup.style.display = 'flex';
                dualPopup.classList.remove('hidden');
                positionDualPopup(targetEl);
            };

            const verseMatch = verseRow?.className?.match(/verse-line-(\d+)/);
            const clickedRef = verseMatch && typeof bibleState !== 'undefined' && bibleState.CNname && bibleState.currentChapter
                ? `${bibleState.CNname}${bibleState.currentChapter}:${verseMatch[1]}`
                : '';
            const clickedVerseText = verseRow?.querySelector('.verse-text')?.textContent?.trim() || '';
            const locationContext = {
                clickedRef,
                clickedVerseText,
                isEthnic: this.classList.contains('ethnic-link') || this.dataset.locationEthnic === 'true'
            };

            // === 雙重身份模式 ===
            if (this.classList.contains('dual-link')) {
                if (this.dataset.people) {
                    showPersonChoicePopup(this, JSON.parse(this.dataset.people), this.dataset.location || null);
                    return;
                }
                showActionPopup(this, {
                    personId: this.dataset.person,
                    locationValue: this.dataset.location,
                    isEthnic: this.dataset.ethnic === 'true',
                    isDualEthnic: this.dataset.dualEthnic === 'true'
                });
                return;
            }

            // === 單一身份模式 ===
            const value = this.dataset.value;
            if (this.classList.contains('people-link')) {
                if (this.dataset.people) {
                    showPersonChoicePopup(this, JSON.parse(this.dataset.people), null);
                    return;
                }
                showActionPopup(this, {
                    personId: value,
                    locationValue: null,
                    isEthnic: this.dataset.ethnic === 'true',
                    isDualEthnic: this.dataset.dualEthnic === 'true'
                });
                return;
            }

            dualPopup.classList.add('hidden');
            dualPopup.style.display = 'none';

            if (this.classList.contains('location-link') || this.classList.contains('ethnic-link')) {
                executeLocationLink(value, locationContext);
            }
        });
    });
}

function isMatchExcluded(text, matchStart, matchEnd, exclusions) {
    if (!exclusions || exclusions.size === 0 || !text) return false;
    const lowerText = text.toLowerCase();
    for (const term of exclusions) {
        if (!term) continue;
        let idx = lowerText.indexOf(term);
        while (idx !== -1) {
            const termEnd = idx + term.length;
            if (matchStart >= idx && matchEnd <= termEnd) return true;
            idx = lowerText.indexOf(term, idx + 1);
        }
    }
    return false;
}

function linkBibleEntitiesInElement(containerEl, beforeLinkAction) {
    if (!containerEl || typeof document === 'undefined' || typeof NodeFilter === 'undefined') return;
    if (typeof bibleFamilyTree === 'undefined' || typeof bibleLocations === 'undefined') return;
    const index = getBibleLinkSearchIndex();
    const peopleList = index?.peopleList || index?.people || [];
    const locationsList = index?.locationsList || index?.locations || [];
    if (!peopleList.length && !locationsList.length) return;

    const walker = document.createTreeWalker(containerEl, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
            const parent = node.parentElement;
            if (!parent) return NodeFilter.FILTER_REJECT;
            if (parent.closest('a, button, .bible-hyperlink, code, pre, script, style, h1, h2, h3, h4')) {
                return NodeFilter.FILTER_REJECT;
            }
            return node.nodeValue && node.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
        }
    });

    const textNodes = [];
    let current;
    while ((current = walker.nextNode())) {
        textNodes.push(current);
    }

    textNodes.forEach(textNode => {
        const text = textNode.nodeValue;
        const matches = [];

        peopleList.forEach(p => {
            if (!p.name || p.name.length < 2) return;
            if (p.isEnglish && p.name.length <= 2) return;
            const regex = new RegExp(p.isEnglish ? `\\b${escapeRegex(p.name)}\\b` : Array.from(p.name, escapeRegex).join('\\s*'), 'giu');
            let m;
            while ((m = regex.exec(text)) !== null) {
                const candidate = p.entries?.[0] || p.people?.[0] || p.candidates?.[0] || (p.personID ? p : null);
                if (isMatchExcluded(text, m.index, m.index + m[0].length, candidate?.exclusions)) continue;
                if (candidate?.personID) {
                    matches.push({ start: m.index, end: m.index + m[0].length, text: m[0], type: 'people', val: candidate.personID });
                }
            }
        });

        locationsList.forEach(l => {
            if (l.confirmedVerses || !l.name || l.name.length < 2) return;
            const regex = new RegExp(l.isEnglish ? `\\b${escapeRegex(l.name)}\\b` : Array.from(l.name, escapeRegex).join('\\s*'), 'giu');
            let m;
            while ((m = regex.exec(text)) !== null) {
                matches.push({ start: m.index, end: m.index + m[0].length, text: m[0], type: 'location', val: l.mainName || l.name });
            }
        });

        if (!matches.length) return;
        matches.sort((a, b) => ((b.end - b.start) - (a.end - a.start)) || (a.start - b.start));

        const finalMatches = [];
        matches.forEach(m => {
            const overlap = finalMatches.find(fm => m.start < fm.end && m.end > fm.start);
            if (overlap) {
                if (overlap.type !== m.type && overlap.start === m.start && overlap.end === m.end) {
                    overlap.isDual = true;
                    if (m.type === 'people') overlap.pVal = m.val;
                    else overlap.lVal = m.val;
                }
                return;
            }
            const item = { ...m, isDual: false };
            if (m.type === 'people') item.pVal = m.val;
            else item.lVal = m.val;
            finalMatches.push(item);
        });
        finalMatches.sort((a, b) => a.start - b.start);

        const frag = document.createDocumentFragment();
        let lastIdx = 0;
        finalMatches.forEach(m => {
            if (m.start > lastIdx) frag.appendChild(document.createTextNode(text.slice(lastIdx, m.start)));
            const link = document.createElement('span');
            link.textContent = m.text;
            link.classList.add('bible-hyperlink', 'cursor-pointer');
            if (m.isDual) {
                link.classList.add('dual-link');
                link.dataset.person = m.pVal;
                link.dataset.location = m.lVal;
            } else if (m.type === 'people') {
                link.classList.add('people-link');
                link.dataset.value = m.pVal;
            } else {
                link.classList.add('location-link');
                link.dataset.value = m.lVal;
            }
            frag.appendChild(link);
            lastIdx = m.end;
        });
        if (lastIdx < text.length) frag.appendChild(document.createTextNode(text.slice(lastIdx)));
        textNode.parentNode.replaceChild(frag, textNode);
    });

    bindBibleLinkEvents(containerEl, beforeLinkAction);
}

if (typeof window !== 'undefined') {
    window.linkBibleEntitiesInElement = linkBibleEntitiesInElement;
}

// === 以下兩個為新增的獨立跳轉函數，請貼在 bindBibleLinkEvents 下方 ===

function executePersonLink(value) {
    console.log(`[Link] 準備跳轉人物族譜: ${value}`);
    const row = findFamilyRowByPersonId(value);
    const genealogy = String(row?.SourceView || '').trim().toLowerCase() === 'matthew' ? 'matthew' : 'luke';
    if (typeof changeMode === 'function') {
        changeMode('family', undefined, { familyGenealogy: genealogy });
    }
    setTimeout(() => {
        if (typeof window.forceExpandToNode === 'function') {
            window.forceExpandToNode(value);
        } else if (typeof window.highlightFamilyNode === 'function') {
            window.highlightFamilyNode(value);
        }
    }, 500); 
}

function executeBioLink(personID) {
    if (typeof changeMode === 'function') changeMode('bio');
    setTimeout(() => {
        if (typeof window.selectBioPerson === 'function') {
            window.selectBioPerson(personID);
        }
    }, 500);
}

function executeTimelineLink(personID) {
    if (typeof changeMode === 'function') changeMode('family');
    setTimeout(() => {
        if (typeof window.focusTimelinePerson === 'function') {
            window.focusTimelinePerson(personID);
        } else if (typeof window.setFamilyGenealogy === 'function') {
            window.setFamilyGenealogy('lifespan');
        }
    }, 500);
}

function executeLocationLink(value, context = null) {
    const loc = (typeof bibleLocations !== 'undefined') ? bibleLocations.find(l => {
        if (l.name === value) return true;
        if (l.name_also) {
            const alsoList = l.name_also.split(/[,,，\s]+/).map(n => n.trim());
            return alsoList.includes(value);
        }
        return false;
    }) : null;

    if (loc) {
        if (typeof changeMode === 'function') changeMode('default');
        setTimeout(() => {
            if (typeof map !== 'undefined' && map.flyTo) map.flyTo(loc.pos, 13);
            setTimeout(() => typeof showInfo === 'function' && showInfo(loc, context), 800);
        }, 400);
    }
}

// --- 左右滑動切換章節功能 (已匹配 BIBLE_BOOKS 命名) ---
let touchstartX = 0;
let touchstartY = 0;
let touchendX = 0;
let touchendY = 0;

function handleGesture() {
    const swipeThreshold = 80;
    const swipeDistance = touchendX - touchstartX;
    const verticalDistance = touchendY - touchstartY;
    if (Math.abs(swipeDistance) <= Math.abs(verticalDistance)) return;

    if (swipeDistance > swipeThreshold) {
        changeChapterByOffset(-1);
    } else if (swipeDistance < -swipeThreshold) {
        changeChapterByOffset(1);
    }
}
/**
 * 根據偏移量切換章節 (支援跨卷切換)
 * @param {number} offset -1 為上一動作, 1 為下一動作
 */
function changeChapterByOffset(offset) {
    const bookNames = Object.keys(BIBLE_ID_MAP);
    
    // 1. 統一識別當前書名（處理縮寫變中文）
    let currentBookName = bibleState.currentBook;
    const currentId = getBookId(currentBookName);
    
    // 從 Map 裡反查回中文鍵名
    const chineseKey = bookNames.find(key => BIBLE_ID_MAP[key] === currentId);
    const bookIndex = bookNames.indexOf(chineseKey);

    if (bookIndex === -1) return;

    const bookData = BIBLE_BOOKS.find(b => b.name === chineseKey);
    if (!bookData) return;

    let newChapter = bibleState.currentChapter + offset;

    // 2. 判斷跨卷或同卷切換
    if (newChapter < 1) {
        if (bookIndex > 0) {
            const prevBookName = bookNames[bookIndex - 1];
            const prevBookData = BIBLE_BOOKS.find(b => b.name === prevBookName);
            bibleState.CNname = prevBookName;
            bibleState.currentBook = BIBLE_ID_MAP[prevBookName]; 
            bibleState.currentChapter = prevBookData.chapters;
            updateUIAndLoad();
        } 
    } else if (newChapter > bookData.chapters) {
        if (bookIndex < bookNames.length - 1) {
            const nextBookName = bookNames[bookIndex + 1];
            bibleState.CNname = nextBookName;
            bibleState.currentBook = BIBLE_ID_MAP[nextBookName];
            bibleState.currentChapter = 1;
            updateUIAndLoad();
        } 
    } else {
        bibleState.currentChapter = newChapter;
        updateUIAndLoad();
    }
}

function updateUIAndLoad() {
    syncBibleTestamentForBook(bibleState.CNname);
    window.mapBibleAudio?.playSfx?.('page-turn');
    const btnBook = document.getElementById('btnSelectBook');
    const btnChapter = document.getElementById('btnSelectChapter');
    
    // 更新頂部導航列的按鈕文字
    if (btnBook) btnBook.innerText = `${bibleState.CNname} ▼`;
    if (btnChapter) btnChapter.innerText = `第 ${bibleState.currentChapter} 章 ▼`;

    // 重新載入聖經內容，預設回到第 1 節
    loadBibleContent(1);
}

function hasSelectedBibleText(readerArea) {
    const selection = window.getSelection();
    return Boolean(
        selection &&
        !selection.isCollapsed &&
        selection.rangeCount > 0 &&
        readerArea.contains(selection.anchorNode) &&
        readerArea.contains(selection.focusNode)
    );
}

function changeBibleInformationByOffset(offset) {
    if (bibleViewMode !== 'information') return;

    const currentBookIndex = BIBLE_BOOKS.findIndex(book => book.name === bibleState.CNname);
    if (currentBookIndex === -1) return;

    let nextBookIndex = currentBookIndex;
    let nextChapter = bibleState.currentChapter;

    if (bibleInformationTab === 'book') {
        nextBookIndex += offset;
        if (nextBookIndex < 0 || nextBookIndex >= BIBLE_BOOKS.length) return;
        nextChapter = 1;
    } else {
        nextChapter += offset;
        if (nextChapter < 1) {
            nextBookIndex -= 1;
            if (nextBookIndex < 0) return;
            nextChapter = BIBLE_BOOKS[nextBookIndex].chapters;
        } else if (nextChapter > BIBLE_BOOKS[currentBookIndex].chapters) {
            nextBookIndex += 1;
            if (nextBookIndex >= BIBLE_BOOKS.length) return;
            nextChapter = 1;
        }
    }

    const nextBookName = BIBLE_BOOKS[nextBookIndex].name;
    bibleState.CNname = nextBookName;
    bibleState.currentBook = getBookId(nextBookName);
    bibleState.currentChapter = nextChapter;
    bibleState.currentVerse = 1;
    syncBibleTestamentForBook(nextBookName);

    const bookButton = document.getElementById('btnSelectBook');
    const chapterButton = document.getElementById('btnSelectChapter');
    if (bookButton) bookButton.innerText = `${nextBookName} ▼`;
    if (chapterButton) chapterButton.innerText = `第 ${nextChapter} 章 ▼`;

    const informationArea = document.getElementById('bibleInformationArea');
    if (informationArea) informationArea.scrollTop = 0;
    renderBibleInformation().catch(error => {
        console.error('無法顯示聖經資料', error);
    });
}


function initSwipeFeature() {
    const readerArea = document.getElementById('bibleReadingArea');
    if (readerArea) {
        readerArea.addEventListener('touchstart', e => {
            touchstartX = e.changedTouches[0].screenX;
            touchstartY = e.changedTouches[0].screenY;
        }, {passive: true});

        readerArea.addEventListener('touchend', e => {
            touchendX = e.changedTouches[0].screenX;
            touchendY = e.changedTouches[0].screenY;
            if (hasSelectedBibleText(readerArea)) return;
            handleGesture();
        }, {passive: true});
    }

    const informationArea = document.getElementById('bibleInformationArea');
    if (informationArea) {
        let informationTouchStartX = null;
        let informationTouchStartY = null;
        informationArea.addEventListener('touchstart', e => {
            informationTouchStartX = e.changedTouches[0].screenX;
            informationTouchStartY = e.changedTouches[0].screenY;
        }, {passive: true});

        informationArea.addEventListener('touchend', e => {
            if (informationTouchStartX === null) return;
            const swipeDistance = e.changedTouches[0].screenX - informationTouchStartX;
            const verticalDistance = e.changedTouches[0].screenY - informationTouchStartY;
            informationTouchStartX = null;
            informationTouchStartY = null;
            if (Math.abs(swipeDistance) <= 80 || Math.abs(swipeDistance) <= Math.abs(verticalDistance) || hasSelectedBibleText(informationArea)) return;
            changeBibleInformationByOffset(swipeDistance > 0 ? -1 : 1);
        }, {passive: true});
    }
}

// 啟動監聽
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSwipeFeature);
} else {
    initSwipeFeature();
}
/**
 * 強制展開通往目標 PersonID 的所有路徑並高亮
 */
window.forceExpandToNode = function(targetID) {
    if (!bibleFamilyTree || bibleFamilyTree.length === 0) return;

    let found = false;

    // 遞迴尋找函數
    function searchAndExpand(nodes) {
        let localFound = false;
        for (let node of nodes) {
            // 如果這就是目標
            if (node.personID === targetID) {
                localFound = true;
                found = true;
            }

            // 檢查所有可能隱藏的分支
            const childrenFound = node.children ? searchAndExpand(node.children) : false;
            const olderFound = node.olderSiblings ? searchAndExpand(node.olderSiblings) : false;
            const youngerFound = node.youngerSiblings ? searchAndExpand(node.youngerSiblings) : false;

            // 如果目標在我的子孫或兄弟分支裡，我就必須展開
            if (childrenFound || olderFound || youngerFound || node.personID === targetID) {
                node.isExpanded = true;
                localFound = true;
            }
        }
        return localFound;
    }

    // 1. 執行路徑追蹤與狀態更新
    searchAndExpand(bibleFamilyTree);

    if (found) {
        renderTree(); 
        window.highlightFamilyNode(targetID);
    }
};

// 監聽鍵盤左右鍵切換章節
document.addEventListener('keydown', (e) => {
    const container = document.getElementById('bibleReaderContainer');
    
    // 檢查聖經模式是否顯示
    if (!container || window.getComputedStyle(container).display === 'none') return;
    if (container.querySelector('#bibleSearchFullResults:not([hidden])')) return;

    // 避免在輸入框打字時觸發（如搜尋框）
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;

    // 取得閱讀區域（這通常是你有捲軸的那個 div）
    // 根據你的代碼，譯本欄位通常在 .bible-column 內的 div
    const scrollContainer = document.querySelector('.bible-column > div[id^="col-"]');

    if (e.key === 'ArrowLeft') {
        changeChapterByOffset(-1);
    } else if (e.key === 'ArrowRight') {
        changeChapterByOffset(1);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        // 如果找到了捲動容器，就接管上下鍵
        if (scrollContainer) {
            e.preventDefault(); // 阻止視窗整體捲動，只捲動經文
            const speed = 60;   // 捲動速度
            const direction = (e.key === 'ArrowUp') ? -speed : speed;
            
            scrollContainer.scrollBy({
                top: direction,
                behavior: 'auto' // 使用 auto 反應會比較即時，不會有黏滯感
            });
        }
    }
});

// 全域點擊監聽：點擊非彈出框區域時自動隱藏
document.addEventListener('click', (e) => {
    const popup = document.getElementById('dualMatchPopup');
    
    // 如果彈出框不存在，或已經是隱藏狀態，就不用處理
    if (!popup || popup.classList.contains('hidden')) return;

    // 檢查點擊的目標：
    // 1. 是否在彈出框內部 (popup.contains(e.target))
    // 2. 是否是觸發彈出框的那個經文連結 (e.target.classList.contains('bible-hyperlink'))
    const isClickInside = popup.contains(e.target);
    const isClickOnLink = e.target.classList.contains('bible-hyperlink');

    if (!isClickInside && !isClickOnLink) {
        popup.classList.add('hidden');
    }
}, true); // 使用 capture 模式確保優先捕獲點擊

window.selectBook = selectBook;
window.toggleBibleHighlight = toggleBibleHighlight;
window.syncBibleHighlightButtons = syncBibleHighlightButtons;
window.processBibleLinks = processBibleLinks;
window.findFirstPersonBibleReference = findFirstPersonBibleReference;
window.openBibleWithVerse = openBibleWithVerse;
window.loadBibleInformationRows = loadBibleInformationRows;