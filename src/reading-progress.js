const READING_PROGRESS_STORAGE_KEY = 'mapbible-reading-progress';
const READING_PROGRESS_VERSION = 4;
const TOTAL_BIBLE_CHAPTERS = 1189;
const MAX_VILLAGERS = 8;

const HOUSE_STAGES = [
    { name: '風雨棚屋', description: '一處簡陋的遮蔽所，正等待你用讀經成果打下穩固根基。' },
    { name: '磐石木屋', description: '木屋已立在磐石上；每一章都讓家園更堅固。' },
    { name: '石造家宅', description: '石牆環抱村莊，更多村民開始在此安居。' },
    { name: '村莊會堂', description: '會堂成為村民聚集、分享故事與盼望的中心。' },
    { name: '金色聖殿', description: '村莊的終極建築：以金色屋頂映照一路累積的閱讀旅程。' }
];

const HOUSE_UPGRADE_COSTS = [
    { wood: 20, stone: 10, silver: 5, gold: 0, tokens: 20 },
    { wood: 50, stone: 35, silver: 15, gold: 1, tokens: 40 },
    { wood: 100, stone: 80, silver: 35, gold: 4, tokens: 80 },
    { wood: 160, stone: 120, silver: 60, gold: 8, tokens: 160 }
];

const RESOURCE_LABELS = {
    wood: '木材（香柏木）',
    stone: '石材',
    silver: '銀幣（他連得）',
    gold: '金幣',
    tokens: '食物（嗎哪）',
    seeds: '活水'
};

const RESOURCE_SHORT_LABELS = {
    wood: '木材',
    stone: '石材',
    silver: '銀幣',
    gold: '金幣',
    tokens: '食物',
    seeds: '活水'
};

const LEGACY_ACHIEVEMENT_CHAPTERS = [
    ['創世記', 1], ['創世記', 12], ['出埃及記', 14], ['出埃及記', 20],
    ['約書亞記', 6], ['撒母耳記上', 17], ['詩篇', 23], ['箴言', 3],
    ['馬太福音', 5], ['路加福音', 2], ['約翰福音', 20], ['使徒行傳', 2],
    ['啟示錄', 21]
];
const ACHIEVEMENT_ICONS = ['📜', '🌱', '🪨', '🕊️', '⭐', '🏕️', '🛡️', '🔥', '🌾', '👑'];

function createDefaultReadingProgress() {
    return {
        version: READING_PROGRESS_VERSION,
        completed: [],
        rewarded: [],
        unlockedAchievements: [],
        rewardedAchievements: [],
        tokens: 0,
        seeds: 0,
        wood: 0,
        stone: 0,
        silver: 0,
        gold: 0,
        houseLevel: 0,
        villagers: 1,
        activeSeconds: 0,
        tokenSeconds: 0,
        seedSeconds: 0
    };
}

let readingProgress = createDefaultReadingProgress();
let readingProgressStorageError = '';
let BIBLE_ACHIEVEMENTS = [];
let achievementOutlinePromise = null;
let achievementDefinitionsLoaded = false;
let pendingAchievementRewardKeys = new Set();
let achievementToastTimer = null;
let achievementToastTransitionTimer = null;
let achievementToastQueue = [];
let achievementToastVisible = false;
let progressChecklistDraft = null;
let progressChecklistActiveBook = '';

function getCompletedLegacyAchievementCount(completed) {
    const completedSet = new Set(completed);
    return LEGACY_ACHIEVEMENT_CHAPTERS
        .filter(([book, chapter]) => completedSet.has(`${book}:${chapter}`))
        .length;
}

function loadReadingProgress() {
    try {
        const saved = localStorage.getItem(READING_PROGRESS_STORAGE_KEY);
        if (!saved) return;

        const parsed = JSON.parse(saved);
        if (!parsed || ![1, 2, 3, READING_PROGRESS_VERSION].includes(parsed.version) ||
            !Array.isArray(parsed.completed) || !Array.isArray(parsed.rewarded)) {
            throw new Error('Unsupported or invalid reading progress data.');
        }

        const nonNegativeInteger = value => Number.isSafeInteger(value) && value >= 0;
        const baseNumericFields = ['tokens', 'seeds', 'activeSeconds', 'tokenSeconds', 'seedSeconds'];
        if (baseNumericFields.some(field => !nonNegativeInteger(parsed[field]))) {
            throw new Error('Reading progress contains invalid resource values.');
        }

        const completed = [...new Set(parsed.completed.filter(key => typeof key === 'string'))];
        const rewarded = [...new Set(parsed.rewarded.filter(key => typeof key === 'string'))];
        const unlockedAchievements = new Set(
            Array.isArray(parsed.unlockedAchievements)
                ? parsed.unlockedAchievements.filter(id => typeof id === 'string')
                : []
        );
        const rewardedAchievements = new Set(
            Array.isArray(parsed.rewardedAchievements)
                ? parsed.rewardedAchievements.filter(id => typeof id === 'string')
                : unlockedAchievements
        );

        let materials;
        if (parsed.version === 1) {
            materials = {
                wood: rewarded.length * 5,
                stone: rewarded.length * 3,
                silver: rewarded.length,
                gold: Math.floor(rewarded.length / 10) + getCompletedLegacyAchievementCount(completed),
                houseLevel: 0,
                villagers: 1
            };
        } else {
            const resourceFields = ['wood', 'stone', 'silver', 'gold', 'houseLevel', 'villagers'];
            if (resourceFields.some(field => !nonNegativeInteger(parsed[field])) ||
                parsed.houseLevel >= HOUSE_STAGES.length ||
                parsed.villagers < 1 ||
                parsed.villagers > MAX_VILLAGERS ||
                !Array.isArray(parsed.unlockedAchievements) ||
                (parsed.version === READING_PROGRESS_VERSION &&
                    !Array.isArray(parsed.rewardedAchievements))) {
                throw new Error('Reading progress contains invalid building data.');
            }
            materials = Object.fromEntries(resourceFields.map(field => [field, parsed[field]]));
        }

        readingProgress = {
            version: READING_PROGRESS_VERSION,
            completed,
            rewarded,
            unlockedAchievements: [...unlockedAchievements],
            rewardedAchievements: [...rewardedAchievements],
            tokens: parsed.tokens,
            seeds: parsed.seeds,
            ...materials,
            activeSeconds: parsed.activeSeconds,
            tokenSeconds: parsed.tokenSeconds % 60,
            seedSeconds: parsed.seedSeconds % 180
        };
    } catch (error) {
        readingProgressStorageError = '無法讀取已儲存的進度；目前不會覆寫原有資料。';
        console.error('無法載入讀經進度：', error);
    }
}

function saveReadingProgress({ syncToCloud = true } = {}) {
    if (readingProgressStorageError) return;
    try {
        localStorage.setItem(READING_PROGRESS_STORAGE_KEY, JSON.stringify(readingProgress));
        if (syncToCloud && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
            window.dispatchEvent(new CustomEvent('mapbible:reading-progress-saved', {
                detail: JSON.parse(JSON.stringify(readingProgress))
            }));
        }
    } catch (error) {
        readingProgressStorageError = '瀏覽器無法儲存進度，請檢查此網站的儲存空間設定。';
        console.error('無法儲存讀經進度：', error);
        renderReadingProgress();
    }
}

function getCurrentChapterKey() {
    if (typeof bibleState === 'undefined' || !bibleState.CNname) return '';
    const chapter = Number(bibleState.currentChapter);
    if (!Number.isInteger(chapter) || chapter < 1) return '';
    return `${bibleState.CNname}:${chapter}`;
}

function getNextUnreadBibleReference() {
    if (readingProgressStorageError) {
        throw new Error(readingProgressStorageError);
    }
    if (typeof window.findFirstUnreadBibleReference !== 'function') {
        throw new Error('Bible reading progress lookup is unavailable.');
    }
    return window.findFirstUnreadBibleReference(readingProgress.completed);
}

function updateBibleChapterProgress() {
    const checkbox = document.getElementById('bibleChapterReadCheckbox');
    if (!checkbox) return;
    const key = getCurrentChapterKey();
    checkbox.checked = Boolean(key && readingProgress.completed.includes(key));
    checkbox.disabled = !key || Boolean(readingProgressStorageError);
    checkbox.nextElementSibling.textContent = checkbox.checked ? '本章已讀' : '標記本章已讀';
}

function grantChapterRewards(key) {
    if (readingProgress.rewarded.includes(key)) return false;

    const rewardedBefore = readingProgress.rewarded.length;
    readingProgress.rewarded.push(key);
    readingProgress.tokens += 5;
    readingProgress.seeds += 1;
    readingProgress.wood += 5;
    readingProgress.stone += 3;
    readingProgress.silver += 1;
    if (Math.floor(readingProgress.rewarded.length / 10) > Math.floor(rewardedBefore / 10)) {
        readingProgress.gold += 1;
    }
    return true;
}

function updateChapterCompletion(key, isRead, deferAchievementUpdates = false) {
    const alreadyCompleted = readingProgress.completed.includes(key);
    if (isRead && !alreadyCompleted) {
        readingProgress.completed.push(key);
    } else if (!isRead && alreadyCompleted) {
        readingProgress.completed = readingProgress.completed.filter(item => item !== key);
    }

    const rewardGranted = isRead ? grantChapterRewards(key) : false;
    let unlockedAchievements = [];
    if (!deferAchievementUpdates && isRead && !alreadyCompleted) {
        if (achievementDefinitionsLoaded) {
            unlockedAchievements = unlockCompletedAchievements([key]);
        } else {
            pendingAchievementRewardKeys.add(key);
        }
    } else if (!deferAchievementUpdates && !isRead && alreadyCompleted && achievementDefinitionsLoaded) {
        removeIncompleteAchievements();
    }

    return {
        completionChanged: alreadyCompleted !== isRead,
        rewardGranted,
        unlockedAchievements
    };
}

function setBibleChapterRead(isRead) {
    if (readingProgressStorageError) {
        updateBibleChapterProgress();
        return;
    }

    const key = getCurrentChapterKey();
    if (!key) {
        updateBibleChapterProgress();
        return;
    }

    const result = updateChapterCompletion(key, isRead);
    result.unlockedAchievements.forEach(showAchievementToast);

    saveReadingProgress();
    updateBibleChapterProgress();
    renderReadingProgress();
}

function setBibleReadingProgress(completedChapterKeys) {
    if (readingProgressStorageError) {
        throw new Error(readingProgressStorageError);
    }
    if (typeof window.getBibleBookChapterCounts !== 'function') {
        throw new Error('Bible book chapter data is unavailable.');
    }
    if (!Array.isArray(completedChapterKeys)) {
        throw new TypeError('Completed chapter keys must be an array.');
    }

    const books = window.getBibleBookChapterCounts();
    if (!Array.isArray(books) || books.length === 0) {
        throw new Error('Bible book chapter data is invalid.');
    }

    const validKeys = new Set();
    books.forEach(book => {
        if (!book || typeof book.name !== 'string' ||
            !Number.isSafeInteger(book.chapters) || book.chapters < 1) {
            throw new Error('Bible book chapter data is invalid.');
        }
        for (let chapter = 1; chapter <= book.chapters; chapter += 1) {
            validKeys.add(`${book.name}:${chapter}`);
        }
    });

    const currentKeys = new Set(readingProgress.completed);
    const requestedKeys = new Set();
    completedChapterKeys.forEach(key => {
        if (typeof key !== 'string' || (!validKeys.has(key) && !currentKeys.has(key))) {
            throw new Error(`Unknown Bible chapter progress key: ${key}`);
        }
        if (validKeys.has(key)) requestedKeys.add(key);
    });

    const preservedUnknownKeys = readingProgress.completed.filter(key => !validKeys.has(key));
    const nextCompleted = new Set([...preservedUnknownKeys, ...requestedKeys]);
    let changedChapters = 0;
    let rewardedChapters = 0;
    const newlyUnlockedAchievements = [];
    const newlyCompletedKeys = [];

    validKeys.forEach(key => {
        const wasCompleted = currentKeys.has(key);
        const shouldBeCompleted = nextCompleted.has(key);
        if (wasCompleted !== shouldBeCompleted) changedChapters += 1;

        const result = updateChapterCompletion(key, shouldBeCompleted, true);
        if (result.rewardGranted) rewardedChapters += 1;
        if (!wasCompleted && shouldBeCompleted) newlyCompletedKeys.push(key);
    });

    if (achievementDefinitionsLoaded) {
        newlyUnlockedAchievements.push(...unlockCompletedAchievements(newlyCompletedKeys));
    } else {
        newlyCompletedKeys.forEach(key => pendingAchievementRewardKeys.add(key));
    }

    newlyUnlockedAchievements.forEach(showAchievementToast);
    saveReadingProgress();
    updateBibleChapterProgress();
    renderReadingProgress();

    return {
        changedChapters,
        rewardedChapters,
        unlockedAchievements: newlyUnlockedAchievements.length
    };
}

function formatActiveTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    return hours > 0 ? `${hours} 小時 ${minutes % 60} 分鐘` : `${minutes} 分鐘`;
}

function formatCost(cost) {
    return Object.entries(cost)
        .filter(([, amount]) => amount > 0)
        .map(([resource, amount]) => `${RESOURCE_LABELS[resource]} ${amount}`)
        .join(' · ');
}

function canAfford(cost) {
    return Object.entries(cost).every(([resource, amount]) => readingProgress[resource] >= amount);
}

function renderResourceRequirements(container, cost) {
    if (!container) return;
    const indicators = Object.entries(cost)
        .filter(([, amount]) => amount > 0)
        .map(([resource, amount]) => {
            const indicator = document.createElement('span');
            const isAffordable = readingProgress[resource] >= amount;
            const currentAmount = readingProgress[resource];
            indicator.className = `progress-resource-cost ${isAffordable ? 'is-affordable' : 'is-insufficient'}`;
            indicator.textContent = `${currentAmount}/${amount} ${RESOURCE_SHORT_LABELS[resource]}`;
            indicator.title = `${currentAmount}/${amount} ${RESOURCE_LABELS[resource]}`;
            indicator.setAttribute('role', 'img');
            indicator.setAttribute('aria-label', indicator.title);
            return indicator;
        });
    container.replaceChildren(...indicators);
}

function spendResources(cost) {
    if (!canAfford(cost)) return false;
    Object.entries(cost).forEach(([resource, amount]) => {
        readingProgress[resource] -= amount;
    });
    return true;
}

function getNextVillagerCost() {
    const currentCount = readingProgress.villagers;
    return {
        wood: 10 + currentCount * 5,
        tokens: currentCount * 5,
        seeds: 2 + Math.floor(currentCount / 3)
    };
}

function renderHouse() {
    const stage = HOUSE_STAGES[readingProgress.houseLevel];
    const scene = document.getElementById('progressVillageScene');
    const name = document.getElementById('progressHouseName');
    const nameOverlay = document.getElementById('progressHouseNameOverlay');
    const description = document.getElementById('progressHouseDescription');
    const upgradeButton = document.getElementById('progressUpgradeHouse');
    const upgradeLabel = document.getElementById('progressUpgradeLabel');
    const upgradeRequirements = document.getElementById('progressUpgradeRequirements');
    const villagerButton = document.getElementById('progressRecruitVillager');
    const villagerLabel = document.getElementById('progressRecruitLabel');
    const villagerRequirements = document.getElementById('progressRecruitRequirements');
    const villagerCount = document.getElementById('progressVillagerCount');
    const walkers = document.getElementById('progressVillagerWalkers');

    if (scene) {
        scene.dataset.houseLevel = String(readingProgress.houseLevel);
        scene.setAttribute(
            'aria-label',
            `磐石村莊：${stage.name}，${readingProgress.villagers} 位村民`
        );
    }
    if (name) name.textContent = stage.name;
    if (nameOverlay) nameOverlay.textContent = stage.name;
    if (description) description.textContent = stage.description;

    const upgradeCost = HOUSE_UPGRADE_COSTS[readingProgress.houseLevel];
    if (upgradeButton) {
        if (upgradeCost) {
            if (upgradeLabel) {
                upgradeLabel.textContent = `🏠 升級至${HOUSE_STAGES[readingProgress.houseLevel + 1].name}`;
            }
            upgradeButton.disabled = Boolean(readingProgressStorageError) || !canAfford(upgradeCost);
        } else {
            if (upgradeLabel) upgradeLabel.textContent = '✨ 已建成金色聖殿';
            upgradeButton.disabled = true;
        }
    }
    renderResourceRequirements(upgradeRequirements, upgradeCost || {});

    const nextVillagerCost = getNextVillagerCost();
    const villagerLimitReached = readingProgress.villagers >= MAX_VILLAGERS;
    if (villagerButton) {
        villagerButton.disabled = Boolean(readingProgressStorageError) ||
            villagerLimitReached ||
            !canAfford(nextVillagerCost);
    }
    if (villagerLabel) {
        villagerLabel.textContent = villagerLimitReached ? '🏡 村莊人口已滿' : '🧑‍🌾 招募村民';
    }
    renderResourceRequirements(villagerRequirements, villagerLimitReached ? {} : nextVillagerCost);
    if (villagerCount) villagerCount.textContent = `村民 ${readingProgress.villagers} / ${MAX_VILLAGERS}`;

    if (walkers) {
        walkers.replaceChildren();
        const visibleVillagers = Math.min(readingProgress.villagers, 5);
        const villagerSprites = ['🧑‍🌾', '👩‍🌾', '🧑🏻‍🌾', '👩🏻‍🌾', '🧑🏽‍🌾'];
        for (let index = 0; index < visibleVillagers; index += 1) {
            const villager = document.createElement('span');
            villager.className = 'village-walker';
            villager.textContent = villagerSprites[index];
            walkers.appendChild(villager);
        }
        if (readingProgress.villagers > visibleVillagers) {
            const extra = document.createElement('span');
            extra.className = 'village-extra-residents';
            extra.textContent = `+${readingProgress.villagers - visibleVillagers}`;
            walkers.appendChild(extra);
        }
    }
}

const ACHIEVEMENT_CHAT_RULES = [
    {
        pattern: /創造|天地|伊甸|洪水|挪亞|受造/,
        lines: [
            '開場已經大製作喎，慢慢睇，唔好飛住睇結局啦。',
            '呢段畫面感幾強，睇清楚先，唔好淨係顧住趕進度。',
            '世界觀幾大喎，唔好兩眼掃完就扮晒熟。'
        ]
    },
    {
        pattern: /律法|誡命|條例|規定|立約|盟約|法令|典章/,
        lines: [
            '規矩同承諾都喺度，睇完先好扮自己一早知啦。',
            '呢段細節唔少喎，睇清楚上下文，唔好即刻跳走。',
            '先搞明白點解有呢啲安排，唔好淨係記住幾個名詞呀。'
        ]
    },
    {
        pattern: /家族|後裔|家譜|族譜|子孫|兄弟|家庭/,
        lines: [
            '呢家人支線幾多喎，記清楚邊個同邊個有關，唔好睇到打晒結。',
            '人物關係有啲密，慢慢跟啦，唔好一轉頭就認錯人。',
            '呢段家族故事幾有戲，唔好淨係記住邊個又出場呀。'
        ]
    },
    {
        pattern: /重建|修造|城牆|歸回|復興/,
        lines: [
            '重建要一步一步嚟，地基未穩就唔好急住封頂喎。',
            '返到嚟仲有好多手尾，慢慢睇，唔好未開工就話收工。',
            '呢段係耐力賽嚟，跟住進度讀，唔好中途失蹤呀。'
        ]
    },
    {
        pattern: /戰|仇敵|敵軍|爭戰|攻取|征服|叛亂|暴力|衝突/,
        lines: [
            '場面有啲緊張喎，睇清楚前因後果，唔好急住企隊。',
            '唔好淨係睇邊個贏，人物點樣揀先係重點呀。',
            '劇情幾火爆，冷靜啲睇，唔好一見打仗就跳到結尾。'
        ]
    },
    {
        pattern: /離開|前往|遷居|旅程|曠野|返回|行程|路上/,
        lines: [
            '呢趟路唔短喎，跟實路線，唔好未到站就走人。',
            '轉場轉得幾快，記住跟住行，唔好自己抄捷徑呀。',
            '旅程仲未完㗎，慢慢追，唔好行到半路就話攰。'
        ]
    },
    {
        pattern: /智慧|詩|歌|箴言|哀歌|讚美|詩人/,
        lines: [
            '呢段要慢慢咀嚼先有味，唔使同人鬥快睇完啦。',
            '字裏行間有啲意思喎，停一停諗下，唔好急住滑走。',
            '呢段唔係比手速，讀入腦先算贏呀。'
        ]
    },
    {
        pattern: /先知|預言|異象|宣告|預示/,
        lines: [
            '訊息幾密喎，睇清楚先評論，唔好淨係靠估。',
            '有啲畫面要諗一諗，唔好未睇完就急住落結論。',
            '呢段幾考理解力，慢慢嚟，唔好扮睇一眼就通晒。'
        ]
    },
    {
        pattern: /耶穌|基督|門徒|福音|使徒|復活|神蹟/,
        lines: [
            '對話同轉折都幾多，睇埋上下文，唔好一眼睇完就判案。',
            '呢段人物反應幾有意思，留心啲啦，唔好淨係追下一幕。',
            '先聽清楚佢哋講乜，唔好未睇完就急住答嘴喎。'
        ]
    },
    {
        pattern: /祭司|聖殿|敬拜|祭壇|獻祭/,
        lines: [
            '呢段儀式同細節幾多，耐心啲睇，唔好嫌長就跳章。',
            '睇清楚呢啲安排點樣連埋一齊，唔好走去偷睇下一段。',
            '呢度要留神細節喎，唔好一路睇一路發呆呀。'
        ]
    },
    {
        pattern: /審判|罪|災|刑罰|悔改/,
        lines: [
            '提醒幾直接喎，聽清楚先，唔好扮收唔到風。',
            '先睇埋點解會有呢個結果，唔好只睇熱鬧呀。',
            '呢段幾認真，慢慢讀，唔好即刻扮冇睇到。'
        ]
    }
];

function getAchievementChitChat(book, description, sectionIndex, chapterCount) {
    if (book === '利未記' && description === '獻祭規例與祭司承職') {
        return '五祭唔好撈亂：燔祭焚獻祭牲；素祭常用細麵、油和乳香；平安祭有部分祭物由祭司與獻者共享；贖罪祭關乎罪與潔淨；贖愆祭涉及補償，財物虧欠有時要另加五分之一。後面仲有亞倫一家承職，慢慢睇喎。';
    }

    const source = `${book} ${description}`;
    const rule = ACHIEVEMENT_CHAT_RULES.find(candidate => candidate.pattern.test(source));
    const lines = rule?.lines || [
        '呢段有啲料喎，睇埋前因後果，唔好淨係撳完成交功課。',
        '先睇完整段再評論啦，唔好睇兩句就扮專家喎。',
        '留心人物同轉折位，唔好急住滑去下一張卡呀。'
    ];
    const remark = lines[(sectionIndex + book.length) % lines.length];
    const readingNudge = chapterCount > 1
        ? `呢段跨 ${chapterCount} 章，逐章跟住讀，唔好跳讀呃自己。`
        : '一章都要睇入腦先好撳完成呀。';
    return `${remark} ${readingNudge}`;
}

function parseBibleOutline(book, outline) {
    if (!book) throw new Error('Bible outline is missing its book name.');
    const entries = String(outline || '')
        .split(/[；;\r\n]+/)
        .map(entry => entry.trim())
        .filter(Boolean);
    if (entries.length === 0) {
        throw new Error(`Bible outline is empty for ${book}.`);
    }

    return entries.map((entry, index) => {
        const match = entry.match(/^(\d{1,3}):(\d{1,3})\s*[–—-]\s*(\d{1,3}):(\d{1,3})\s*(.+)$/);
        if (!match) {
            throw new Error(`Invalid outline entry ${index + 1} for ${book}: ${entry}`);
        }

        const [, startChapterText, startVerseText, endChapterText, endVerseText, titleText] = match;
        const startChapter = Number(startChapterText);
        const startVerse = Number(startVerseText);
        const endChapter = Number(endChapterText);
        const endVerse = Number(endVerseText);
        if (startChapter < 1 || startVerse < 1 || endChapter < startChapter || endVerse < 1) {
            throw new Error(`Invalid outline range for ${book}: ${entry}`);
        }

        const range = `${startChapter}:${startVerse}–${endChapter}:${endVerse}`;
        const title = titleText.trim();
        const requiredChapters = [];
        for (let chapter = startChapter; chapter <= endChapter; chapter += 1) {
            requiredChapters.push(`${book}:${chapter}`);
        }
        return {
            id: `${book}:${startChapter}:${startVerse}-${endChapter}:${endVerse}`,
            book,
            range,
            title,
            description: getAchievementChitChat(
                book,
                title,
                index,
                endChapter - startChapter + 1
            ),
            isDetailedDescription: book === '利未記' && title === '獻祭規例與祭司承職',
            requiredChapters,
            icon: ACHIEVEMENT_ICONS[index % ACHIEVEMENT_ICONS.length]
        };
    });
}

function buildBibleAchievements(rows) {
    if (!Array.isArray(rows) || rows.length === 0) {
        throw new Error('Bible outline data contains no book records.');
    }
    return rows.flatMap(row => parseBibleOutline(row.CNname?.trim(), row.Outline));
}

function removeIncompleteAchievements() {
    const completed = new Set(readingProgress.completed);
    const achievementsById = new Map(
        BIBLE_ACHIEVEMENTS.map(achievement => [achievement.id, achievement])
    );
    readingProgress.unlockedAchievements = readingProgress.unlockedAchievements.filter(id => {
        const achievement = achievementsById.get(id);
        return !achievement || achievement.requiredChapters.every(key => completed.has(key));
    });
}

function unlockCompletedAchievements(newlyCompletedKeys = []) {
    removeIncompleteAchievements();
    const completed = new Set(readingProgress.completed);
    const newlyCompleted = new Set(newlyCompletedKeys);
    const unlocked = [];

    BIBLE_ACHIEVEMENTS.forEach(achievement => {
        if (readingProgress.unlockedAchievements.includes(achievement.id) ||
            !achievement.requiredChapters.every(key => completed.has(key))) {
            return;
        }

        readingProgress.unlockedAchievements.push(achievement.id);
        if (achievement.requiredChapters.some(key => newlyCompleted.has(key))) {
            if (!readingProgress.rewardedAchievements.includes(achievement.id)) {
                readingProgress.gold += 1;
                readingProgress.rewardedAchievements.push(achievement.id);
            }
            unlocked.push(achievement);
        }
    });
    return unlocked;
}

function renderAchievements() {
    const grid = document.getElementById('progressAchievementGrid');
    const count = document.getElementById('progressAchievementCount');
    if (!grid) return;

    const unlocked = new Set(readingProgress.unlockedAchievements);
    const unlockedCount = BIBLE_ACHIEVEMENTS.filter(item => unlocked.has(item.id)).length;
    if (count) {
        count.textContent = achievementDefinitionsLoaded
            ? `${unlockedCount} / ${BIBLE_ACHIEVEMENTS.length} 已解鎖`
            : '載入中…';
    }

    grid.replaceChildren();
    BIBLE_ACHIEVEMENTS.forEach(achievement => {
        const isUnlocked = unlocked.has(achievement.id);
        const card = document.createElement('article');
        card.className = `progress-achievement-card ${isUnlocked ? 'is-unlocked' : 'is-locked'}`;
        card.setAttribute(
            'aria-label',
            `${achievement.book} ${achievement.range}：${achievement.title}，${isUnlocked ? '已解鎖' : '未解鎖'}`
        );

        const seal = document.createElement('span');
        seal.className = 'progress-achievement-seal';
        seal.textContent = isUnlocked ? achievement.icon : '🔒';

        const reference = document.createElement('span');
        reference.className = 'progress-achievement-reference';
        reference.textContent = `${achievement.book} ${achievement.range}`;

        const title = document.createElement('h3');
        title.textContent = achievement.title;

        const outline = document.createElement('p');
        outline.className = 'progress-achievement-outline';
        outline.textContent = achievement.description;
        if (achievement.isDetailedDescription) outline.classList.add('is-detailed');

        const status = document.createElement('span');
        status.className = 'progress-achievement-lock';
        status.textContent = isUnlocked ? '已解鎖' : '完成涵蓋章節解鎖';

        card.append(seal, reference, title, outline, status);
        grid.appendChild(card);
    });
}

function loadAchievementOutlines() {
    if (achievementOutlinePromise) return achievementOutlinePromise;
    achievementOutlinePromise = (async () => {
        const status = document.getElementById('progressAchievementStatus');
        if (status) status.textContent = '正在載入章節大綱…';
        try {
            if (typeof window.loadBibleInformationRows !== 'function') {
                throw new Error('Bible chapter outline loader is unavailable.');
            }
            const rows = await window.loadBibleInformationRows();
            BIBLE_ACHIEVEMENTS = buildBibleAchievements(rows);
            achievementDefinitionsLoaded = true;

            const pendingKeys = [...pendingAchievementRewardKeys];
            pendingAchievementRewardKeys.clear();
            unlockCompletedAchievements(pendingKeys).forEach(showAchievementToast);
            saveReadingProgress();
            if (status) {
                status.textContent =
                    `${BIBLE_ACHIEVEMENTS.length} 個大綱成就已載入；完成該段涵蓋的所有章節即可解鎖。`;
            }
        } catch (error) {
            if (status) status.textContent = '經文大綱載入失敗，請檢查資料後重新整理。';
            console.error('無法載入經文大綱成就：', error);
        }
        renderAchievements();
    })();
    return achievementOutlinePromise;
}

function showNextAchievementToast() {
    const toast = document.getElementById('achievementToast');
    if (!toast || achievementToastVisible || achievementToastQueue.length === 0) return;
    const achievement = achievementToastQueue.shift();
    document.getElementById('achievementToastTitle').textContent = achievement.title;
    document.getElementById('achievementToastDescription').textContent =
        achievement.description.replace(/([。！？])\s*(?=\S)/g, '$1\n');
    toast.hidden = false;
    toast.classList.remove('is-visible');
    window.requestAnimationFrame(() => toast.classList.add('is-visible'));
    achievementToastVisible = true;
    achievementToastTimer = window.setTimeout(dismissAchievementToast, 5500);
}

function showAchievementToast(achievement) {
    if (!achievement || !document.getElementById('achievementToast')) return;
    achievementToastQueue.push(achievement);
    showNextAchievementToast();
}

function dismissAchievementToast() {
    const toast = document.getElementById('achievementToast');
    if (!toast || !achievementToastVisible) return;
    window.clearTimeout(achievementToastTimer);
    achievementToastTimer = null;
    toast.classList.remove('is-visible');
    window.clearTimeout(achievementToastTransitionTimer);
    achievementToastTransitionTimer = window.setTimeout(() => {
        toast.hidden = true;
        achievementToastVisible = false;
        achievementToastTransitionTimer = null;
        showNextAchievementToast();
    }, 250);
}

function upgradeHouse() {
    const cost = HOUSE_UPGRADE_COSTS[readingProgress.houseLevel];
    const status = document.getElementById('progressHouseStatus');
    if (!cost || readingProgressStorageError) return;
    if (!spendResources(cost)) {
        if (status) status.textContent = `材料不足：${formatCost(cost)}`;
        return;
    }

    readingProgress.houseLevel += 1;
    if (status) status.textContent = `建造完成：${HOUSE_STAGES[readingProgress.houseLevel].name}！`;
    saveReadingProgress();
    renderReadingProgress();
}

function recruitVillager() {
    const status = document.getElementById('progressHouseStatus');
    if (readingProgressStorageError) return;
    if (readingProgress.villagers >= MAX_VILLAGERS) {
        if (status) status.textContent = `村莊已達 ${MAX_VILLAGERS} 位村民上限。`;
        return;
    }

    const cost = getNextVillagerCost();
    if (!spendResources(cost)) {
        if (status) status.textContent = `活水或材料不足：${formatCost(cost)}`;
        return;
    }
    readingProgress.villagers += 1;
    if (status) status.textContent = `新村民加入了！目前有 ${readingProgress.villagers} 位村民。`;
    saveReadingProgress();
    renderReadingProgress();
}

function renderReadingProgress() {
    const completedCount = readingProgress.completed.length;
    const percent = Math.round((completedCount / TOTAL_BIBLE_CHAPTERS) * 1000) / 10;
    const progressBar = document.getElementById('progressBar');
    const progressTrack = document.querySelector('.progress-bar-track');
    const status = document.getElementById('progressStorageStatus');

    document.getElementById('progressPercent').textContent = `${percent}%`;
    document.getElementById('progressChapterCount').textContent =
        `已完成 ${completedCount.toLocaleString()} / ${TOTAL_BIBLE_CHAPTERS.toLocaleString()} 章`;
    document.getElementById('progressTokens').textContent = readingProgress.tokens.toLocaleString();
    document.getElementById('progressSeeds').textContent = readingProgress.seeds.toLocaleString();
    document.getElementById('progressActiveTime').textContent = formatActiveTime(readingProgress.activeSeconds);
    document.getElementById('progressWood').textContent = readingProgress.wood.toLocaleString();
    document.getElementById('progressStone').textContent = readingProgress.stone.toLocaleString();
    document.getElementById('progressSilver').textContent = readingProgress.silver.toLocaleString();
    document.getElementById('progressGold').textContent = readingProgress.gold.toLocaleString();
    if (progressBar) progressBar.style.width = `${Math.min(percent, 100)}%`;
    if (progressTrack) progressTrack.setAttribute('aria-valuenow', String(Math.min(percent, 100)));
    if (status) {
        status.textContent = readingProgressStorageError;
        status.hidden = !readingProgressStorageError;
        status.classList.toggle('has-error', Boolean(readingProgressStorageError));
    }

    renderHouse();
    renderAchievements();

    const recentList = document.getElementById('progressRecentList');
    if (recentList) {
        recentList.replaceChildren();
        const recent = readingProgress.completed.slice(-5).reverse();
        if (recent.length === 0) {
            const emptyItem = document.createElement('li');
            emptyItem.textContent = '完成第一章後，旅程記錄就會出現在這裡。';
            recentList.appendChild(emptyItem);
        } else {
            recent.forEach(key => {
                const item = document.createElement('li');
                item.textContent = `✓ ${key.replace(/:(\d+)$/, ' 第 $1 章')}`;
                recentList.appendChild(item);
            });
        }
    }
}

function getProgressChecklistBooks() {
    if (typeof window.getBibleBookChapterCounts !== 'function') {
        throw new Error('Bible book chapter data is unavailable.');
    }
    const books = window.getBibleBookChapterCounts();
    if (!Array.isArray(books) || books.length === 0) {
        throw new Error('Bible book chapter data is invalid.');
    }
    return books;
}

function getProgressBookCompletedCount(book) {
    const completed = new Set(progressChecklistDraft || readingProgress.completed);
    let completedCount = 0;
    for (let chapter = 1; chapter <= book.chapters; chapter += 1) {
        if (completed.has(`${book.name}:${chapter}`)) {
            completedCount += 1;
        }
    }
    return completedCount;
}

function updateProgressBookButton(button, book) {
    const completedCount = getProgressBookCompletedCount(book);
    const isComplete = completedCount === book.chapters;
    button.classList.toggle('is-complete', isComplete);
    button.classList.toggle('is-partial', completedCount > 0 && !isComplete);
    button.disabled = Boolean(readingProgressStorageError);
    button.setAttribute('aria-pressed', String(isComplete));
    button.setAttribute(
        'aria-label',
        `${book.name}，已讀 ${completedCount} / ${book.chapters} 章。點一下切換整卷已讀，長按或按 Shift+Enter 編輯章節。`
    );
    button.querySelector('.progress-book-count').textContent =
        `${completedCount} / ${book.chapters} 章`;
}

function addProgressBookButton(book, container) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'progress-book-button';
    button.dataset.bookName = book.name;

    const name = document.createElement('span');
    name.className = 'progress-book-name';
    name.textContent = book.name;

    const count = document.createElement('span');
    count.className = 'progress-book-count';
    button.append(name, count);
    updateProgressBookButton(button, book);

    let longPressTimer = null;
    let longPressReady = false;
    let longPressHandled = false;
    const clearLongPressTimer = () => {
        if (longPressTimer !== null) {
            window.clearTimeout(longPressTimer);
            longPressTimer = null;
        }
    };

    button.addEventListener('pointerdown', event => {
        if (event.button !== 0 || readingProgressStorageError) return;
        clearLongPressTimer();
        longPressReady = false;
        longPressHandled = false;
        longPressTimer = window.setTimeout(() => {
            longPressTimer = null;
            longPressReady = true;
        }, 550);
    });
    button.addEventListener('pointerup', event => {
        clearLongPressTimer();
        if (!longPressReady) return;
        longPressReady = false;
        longPressHandled = true;
        event.preventDefault();
        window.setTimeout(() => openProgressChapterEditor(book.name), 0);
    });
    ['pointerleave', 'pointercancel'].forEach(eventName => {
        button.addEventListener(eventName, () => {
            clearLongPressTimer();
            longPressReady = false;
        });
    });
    button.addEventListener('contextmenu', event => event.preventDefault());
    button.addEventListener('keydown', event => {
        if (event.shiftKey && event.key === 'Enter' && !readingProgressStorageError) {
            event.preventDefault();
            openProgressChapterEditor(book.name);
        }
    });
    button.addEventListener('click', event => {
        if (longPressHandled) {
            longPressHandled = false;
            event.preventDefault();
            return;
        }
        toggleProgressBook(book, button);
    });
    container.appendChild(button);
}

function renderProgressBookList() {
    const container = document.getElementById('progressBookChecklist');
    const books = getProgressChecklistBooks();
    const groups = [
        { label: '舊約', books: books.slice(0, 39) },
        { label: '新約', books: books.slice(39) }
    ];

    container.replaceChildren();
    groups.forEach(group => {
        const section = document.createElement('section');
        section.className = 'progress-book-group';

        const heading = document.createElement('h3');
        heading.textContent = group.label;
        section.appendChild(heading);

        const grid = document.createElement('div');
        grid.className = 'progress-book-grid';
        group.books.forEach(book => addProgressBookButton(book, grid));
        section.appendChild(grid);
        container.appendChild(section);
    });
}

function toggleProgressBook(book, button) {
    const isComplete = getProgressBookCompletedCount(book) === book.chapters;
    const shouldComplete = !isComplete;
    const updatedChapters = new Set(progressChecklistDraft);

    for (let chapter = 1; chapter <= book.chapters; chapter += 1) {
        const key = `${book.name}:${chapter}`;
        if (shouldComplete) {
            updatedChapters.add(key);
        } else {
            updatedChapters.delete(key);
        }
    }

    progressChecklistDraft = updatedChapters;
    updateProgressBookButton(button, book);
    const feedback = shouldComplete
        ? `已選擇${book.name}全卷已讀；按「儲存進度」才會套用。`
        : `已取消${book.name}整卷已讀選擇；按「儲存進度」才會套用。`;
    setProgressChecklistFeedback(feedback);
}

function renderProgressChecklistBook(bookName) {
    const book = getProgressChecklistBooks().find(item => item.name === bookName);
    if (!book) throw new Error(`Unknown Bible book: ${bookName}`);

    const chapterList = document.getElementById('progressChapterChecklist');
    const isReadOnly = Boolean(readingProgressStorageError);
    chapterList.replaceChildren();

    for (let chapter = 1; chapter <= book.chapters; chapter += 1) {
        const label = document.createElement('label');
        label.className = 'progress-chapter-checkbox';

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.value = String(chapter);
        checkbox.checked = Boolean(progressChecklistDraft?.has(`${book.name}:${chapter}`));
        checkbox.disabled = isReadOnly;
        checkbox.addEventListener('change', () => {
            const key = `${book.name}:${chapter}`;
            if (checkbox.checked) {
                progressChecklistDraft.add(key);
            } else {
                progressChecklistDraft.delete(key);
            }
            updateProgressChecklistSummary(book);
        });

        const chapterNumber = document.createElement('span');
        chapterNumber.textContent = String(chapter);
        label.append(checkbox, chapterNumber);
        chapterList.appendChild(label);
    }

    updateProgressChecklistSummary(book);
}

function updateProgressChecklistSummary(book) {
    const completedCount = [...Array(book.chapters)].filter((_, index) =>
        progressChecklistDraft.has(`${book.name}:${index + 1}`)
    ).length;
    document.getElementById('progressChecklistSummary').textContent =
        `已讀 ${completedCount} / ${book.chapters} 章`;
}

function setProgressChecklistFeedback(message, isError = false) {
    const feedback = document.getElementById('progressChecklistFeedback');
    feedback.textContent = message;
    feedback.classList.toggle('is-error', isError);
}

function openProgressChecklist() {
    const dialog = document.getElementById('progressChecklistDialog');
    try {
        progressChecklistDraft = new Set(readingProgress.completed);
        progressChecklistActiveBook = '';
        document.getElementById('progressChecklistTitle').textContent = '修改進度';
        document.getElementById('progressBookListView').hidden = false;
        document.getElementById('progressChapterEditorView').hidden = true;
        document.getElementById('progressChecklistSave').disabled = Boolean(readingProgressStorageError);
        renderProgressBookList();
        setProgressChecklistFeedback(
            readingProgressStorageError ||
                '點一下書卷切換整卷進度；長按或按 Shift+Enter 可編輯個別章節。',
            Boolean(readingProgressStorageError)
        );
        if (!dialog.open) dialog.showModal();
    } catch (error) {
        console.error('無法開啟讀經進度清單：', error);
        setProgressChecklistFeedback('無法載入聖經書卷資料，請重新整理後再試。', true);
        if (!dialog.open) dialog.showModal();
    }
}

function openProgressChapterEditor(bookName) {
    try {
        const book = getProgressChecklistBooks().find(item => item.name === bookName);
        if (!book) throw new Error(`Unknown Bible book: ${bookName}`);

        progressChecklistActiveBook = book.name;
        if (!progressChecklistDraft) {
            progressChecklistDraft = new Set(readingProgress.completed);
        }
        document.getElementById('progressChecklistTitle').textContent = `${book.name} 章節進度`;
        document.getElementById('progressBookListView').hidden = true;
        document.getElementById('progressChapterEditorView').hidden = false;
        document.getElementById('progressChecklistSave').disabled = Boolean(readingProgressStorageError);
        renderProgressChecklistBook(book.name);
        setProgressChecklistFeedback(
            readingProgressStorageError ||
                '勾選已讀章節後儲存；取消勾選不會扣回已領取的獎勵。',
            Boolean(readingProgressStorageError)
        );
    } catch (error) {
        console.error('無法開啟書卷章節清單：', error);
        setProgressChecklistFeedback('無法載入此書卷的章節清單。', true);
    }
}

function returnToProgressBookList() {
    progressChecklistActiveBook = '';
    document.getElementById('progressChecklistTitle').textContent = '修改進度';
    document.getElementById('progressBookListView').hidden = false;
    document.getElementById('progressChapterEditorView').hidden = true;
    renderProgressBookList();
    setProgressChecklistFeedback(
        readingProgressStorageError ||
            '章節清單已暫存；按「儲存進度」套用所有變更，或按「關閉」放棄。',
        Boolean(readingProgressStorageError)
    );
}

function saveProgressChecklist() {
    if (!progressChecklistDraft) {
        setProgressChecklistFeedback('讀經進度尚未載入，請關閉後重新開啟。', true);
        return;
    }

    if (progressChecklistActiveBook) {
        returnToProgressBookList();
        return;
    }

    try {
        setBibleReadingProgress([...progressChecklistDraft]);
        if (readingProgressStorageError) {
            document.getElementById('progressChecklistSave').disabled = true;
            setProgressChecklistFeedback(readingProgressStorageError, true);
            return;
        }

        progressChecklistDraft = null;
        progressChecklistActiveBook = '';
        document.getElementById('progressChecklistDialog').close();
    } catch (error) {
        console.error('無法儲存讀經進度清單：', error);
        setProgressChecklistFeedback(error.message || '無法儲存讀經進度，請稍後再試。', true);
    }
}

function initializeProgressChecklist() {
    document.getElementById('openProgressChecklist').addEventListener('click', openProgressChecklist);
    document.getElementById('progressChecklistSave').addEventListener('click', saveProgressChecklist);
    document.getElementById('progressChecklistCancel').addEventListener('click', () => {
        document.getElementById('progressChecklistDialog').close();
    });
    document.getElementById('progressChecklistDialog').addEventListener('close', () => {
        progressChecklistDraft = null;
        progressChecklistActiveBook = '';
    });
}

function collectActiveTime() {
    if (document.visibilityState !== 'visible' || readingProgressStorageError) return;
    readingProgress.activeSeconds += 1;
    readingProgress.tokenSeconds += 1;
    readingProgress.seedSeconds += 1;

    if (readingProgress.tokenSeconds >= 60) {
        readingProgress.tokens += Math.floor(readingProgress.tokenSeconds / 60);
        readingProgress.tokenSeconds %= 60;
    }
    if (readingProgress.seedSeconds >= 180) {
        readingProgress.seeds += Math.floor(readingProgress.seedSeconds / 180);
        readingProgress.seedSeconds %= 180;
    }

    if (readingProgress.activeSeconds % 10 === 0) {
        saveReadingProgress({ syncToCloud: readingProgress.activeSeconds % 300 === 0 });
    }
    if (readingProgress.activeSeconds % 5 === 0) renderReadingProgress();
}

window.mapBibleProgress = {
    getSnapshot() {
        if (readingProgressStorageError) return null;
        return JSON.parse(JSON.stringify(readingProgress));
    },
    getStorageError() {
        return readingProgressStorageError;
    },
    applyCloudSnapshot(snapshot) {
        const previous = localStorage.getItem(READING_PROGRESS_STORAGE_KEY);
        localStorage.setItem(READING_PROGRESS_STORAGE_KEY, JSON.stringify(snapshot));
        readingProgressStorageError = '';
        readingProgress = createDefaultReadingProgress();
        loadReadingProgress();
        if (readingProgressStorageError) {
            const error = new Error(readingProgressStorageError);
            if (previous === null) {
                localStorage.removeItem(READING_PROGRESS_STORAGE_KEY);
                readingProgressStorageError = '';
                readingProgress = createDefaultReadingProgress();
            } else {
                localStorage.setItem(READING_PROGRESS_STORAGE_KEY, previous);
                readingProgressStorageError = '';
                readingProgress = createDefaultReadingProgress();
                loadReadingProgress();
            }
            renderReadingProgress();
            throw error;
        }
        renderReadingProgress();
        return JSON.parse(JSON.stringify(readingProgress));
    }
};

window.updateBibleChapterProgress = updateBibleChapterProgress;
window.setBibleChapterRead = setBibleChapterRead;
window.setBibleReadingProgress = setBibleReadingProgress;
window.renderReadingProgress = renderReadingProgress;
window.getNextUnreadBibleReference = getNextUnreadBibleReference;

document.addEventListener('DOMContentLoaded', () => {
    loadReadingProgress();
    updateBibleChapterProgress();
    renderReadingProgress();
    loadAchievementOutlines();

    initializeProgressChecklist();
    document.getElementById('progressUpgradeHouse').addEventListener('click', upgradeHouse);
    document.getElementById('progressRecruitVillager').addEventListener('click', recruitVillager);
    document.getElementById('achievementToastClose').addEventListener('click', dismissAchievementToast);

    window.setInterval(collectActiveTime, 1000);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible') saveReadingProgress();
    });
    window.addEventListener('pagehide', saveReadingProgress);
});
