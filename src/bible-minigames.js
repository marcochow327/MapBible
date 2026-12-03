const FALLBACK_SCRIPTURE_BANK = [
    { book: '創世記', chapter: 1, summary: '上帝以話語使天地逐步成形，安排光暗、天體、動植物，最後創造男女並託付管理大地。' },
    { book: '創世記', chapter: 12, summary: '上帝呼召亞伯蘭離開本地本族前往應許之地，並應許使他成為大國，萬族都要因他得福。' },
    { book: '出埃及記', chapter: 14, summary: '以色列人在紅海前走投無路，摩西向海伸杖，海水分開讓百姓走乾地過去，追兵卻被淹沒。' },
    { book: '約書亞記', chapter: 6, summary: '以色列人照上帝指示繞城七日並吹角呼喊，堅固的耶利哥城牆隨即倒塌。' },
    { book: '撒母耳記上', chapter: 17, summary: '牧羊少年大衛憑著對萬軍之耶和華的信心，只用機弦與石子擊敗非利士巨人歌利亞。' },
    { book: '列王紀上', chapter: 18, summary: '先知以利亞在迦密山上築壇獻祭，求真神降火顯明祂是耶和華，使眾民俯伏認罪。' },
    { book: '詩篇', chapter: 23, summary: '詩人宣告耶和華是他的牧者，領他在青草地與可安歇的水邊，使他的靈魂甦醒並走義路。' },
    { book: '以賽亞書', chapter: 40, summary: '先知安慰被擄的百姓，宣告那等候耶和華的必從新得力，如鷹展翅上騰。' },
    { book: '但以理書', chapter: 6, summary: '忠心的宰相因每日三次向神禱告被投入獅子坑，神卻差遣使者封住獅子的口救他脫險。' },
    { book: '路加福音', chapter: 15, summary: '主耶穌講述失羊、失錢與浪子回頭的比喻，顯明父親接納悔改兒子的恩典與歡喜。' },
    { book: '使徒行傳', chapter: 2, summary: '五旬節聖靈如火焰降臨門徒身上，眾人說起別國的話，彼得講道後三千人受洗歸主。' },
    { book: '啟示錄', chapter: 21, summary: '使徒看見新天新地與聖城新耶路撒冷由神那裡從天而降，神要親自擦去人一切的眼淚。' }
];

const FALLBACK_GEO_BANK = [
    { name: '耶路撒冷', clue: '大衛定都於此，所羅門在此建造聖殿，主耶穌亦在此城外受死並復活。' },
    { name: '伯利恆', clue: '位於猶大山地的古城，是大衛的故鄉，也是耶穌降生並被牧羊人朝見的地方。' },
    { name: '拿撒勒', clue: '加利利的小城，主耶穌在這裡長大成人並在會堂宣讀以賽亞書。' },
    { name: '迦百農', clue: '加利利海西北岸的漁村，主耶穌在加利利傳道時以此為事工中心，行了許多神蹟。' },
    { name: '希伯崙', clue: '亞伯拉罕曾在這裡的幔利橡樹旁居住築壇，大衛初期也在此作猶大王七年。' },
    { name: '西乃山', clue: '摩西在曠野領受十誡與律法石版、神在火與煙雲中向以色列會眾顯現之山。' },
    { name: '迦密山', clue: '俯瞰地中海的山脈，先知以利亞在此與巴力先知對決並求神降下天火。' },
    { name: '巴比倫', clue: '兩河流域的大帝國首都，猶大百姓被擄七十年期間，但以理在此為神作見證。' },
    { name: '安提阿', clue: '敘利亞境內的重要城市，門徒在這裡首次被稱為「基督徒」，並差派保羅宣教。' },
    { name: '拔摩海島', clue: '愛琴海上的小島，年老的使徒約翰被放逐至此時領受主日異象並寫下啟示錄。' },
    { name: '耶利哥', clue: '約旦河谷最古老的城市之一，以色列人繞城七日後城牆倒塌，也是撒該爬上桑樹之地。' },
    { name: '大馬士革', clue: '掃羅在前往這座城市的路上被大光光照並聽見主呼召，生命徹底翻轉。' }
];

const FALLBACK_FIGURE_BANK = [
    { name: '亞伯拉罕', clue: '神呼召他離開吾珥與哈蘭前往迦南，應許他的後裔如天上的星那樣多，被稱為信心之父。' },
    { name: '摩西', clue: '嬰孩時被放在蒲草箱中漂流尼羅河，長大後領以色列人出埃及、過紅海並在山領受律法。' },
    { name: '大衛', clue: '伯利恆的牧羊少年，用機弦擊倒歌利亞，後來成為統一以色列的君王並創作許多詩篇。' },
    { name: '以利亞', clue: '提斯比人，曾禱告求天三年半不下雨，在迦密山求神降火，最後乘旋風升天。' },
    { name: '以賽亞', clue: '在烏西雅王崩的那年看見主坐在高高寶座上，預言「必有童女懷孕生子」與受苦僕人。' },
    { name: '但以理', clue: '猶大王室青年被擄到巴比倫，憑神所賜智慧為王解夢，雖被投進獅子坑仍蒙神保守。' },
    { name: '彼得', clue: '加利利漁夫西門，曾宣告「你是基督，是永生神的兒子」，在五旬節講道領三千人歸主。' },
    { name: '保羅', clue: '原名掃羅，曾逼迫教會，在大馬士革路上蒙召後展開三次宣教旅程並寫下多封書信。' },
    { name: '約翰', clue: '西庇太的兒子、主所愛的門徒，寫下福音書、三封書信，並在拔摩海島記錄啟示錄異象。' },
    { name: '約書亞', clue: '摩西的幫手與繼承人，帶領以色列人過約旦河進入應許之地並攻取耶利哥。' }
];

let activeMode = 'scripture';
let currentQuestion = null;
let answered = false;
let scripturePoolCache = null;

function shuffle(items) {
    const arr = [...items];
    for (let i = arr.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

function maskAnswerText(text, target) {
    if (!text || !target) return text || '';
    const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return String(text).replace(new RegExp(escaped, 'g'), '【 ？ 】');
}

async function getScripturePool() {
    if (scripturePoolCache && scripturePoolCache.length > 0) return scripturePoolCache;
    if (typeof window.loadBibleInformationRows === 'function') {
        try {
            const rows = await window.loadBibleInformationRows();
            const extracted = [];
            rows.forEach(row => {
                const book = row?.CNname?.trim();
                if (!book) return;
                for (let ch = 1; ch <= 150; ch += 1) {
                    const cell = row[`Chapter ${ch}`];
                    if (!cell || typeof cell !== 'string') continue;
                    const match = cell.match(/概述：\s*([^\r\n]+)/);
                    if (match && match[1] && match[1].trim().length >= 16) {
                        extracted.push({ book, chapter: ch, summary: match[1].trim() });
                    }
                }
            });
            if (extracted.length >= 20) {
                scripturePoolCache = extracted;
                return scripturePoolCache;
            }
        } catch {
            // Fall back to curated bank
        }
    }
    scripturePoolCache = FALLBACK_SCRIPTURE_BANK;
    return scripturePoolCache;
}

function getGeoPool() {
    const liveLocations = Array.isArray(window.bibleLocations) ? window.bibleLocations : [];
    const usable = liveLocations
        .filter(loc => loc && loc.name && (loc.desc || loc.history) && String(loc.desc || loc.history).trim().length >= 14)
        .map(loc => ({
            name: String(loc.name).trim(),
            clue: String(loc.desc || loc.history).trim().slice(0, 140)
        }));
    return usable.length >= 8 ? usable : FALLBACK_GEO_BANK;
}

function getFigurePool() {
    const liveFamily = Array.isArray(window.familyDataRows) ? window.familyDataRows : [];
    const usable = liveFamily
        .filter(row => {
            const name = row?.['人物'] || row?.Name;
            const bio = row?.Biography || row?.['簡介'];
            return name && bio && String(bio).trim().length >= 24;
        })
        .map(row => ({
            name: String(row['人物'] || row.Name).trim(),
            clue: String(row.Biography || row['簡介']).trim().split(/[。\n]/)[0].trim()
        }))
        .filter(item => item.clue.length >= 16 && item.name.length >= 2 && item.name.length <= 6);
    return usable.length >= 8 ? usable : FALLBACK_FIGURE_BANK;
}

async function generateQuestion(mode) {
    if (mode === 'scripture') {
        const pool = await getScripturePool();
        const target = pool[Math.floor(Math.random() * pool.length)];
        const wrongBooks = shuffle(
            [...new Set(pool.map(item => item.book))].filter(book => book !== target.book)
        ).slice(0, 3);
        const options = shuffle([
            { label: `${target.book} 第 ${target.chapter} 章`, isCorrect: true },
            ...wrongBooks.map(book => ({
                label: `${book} 第 ${Math.max(1, Math.min(20, target.chapter))} 章`,
                isCorrect: false
            }))
        ]);
        return {
            mode: 'scripture',
            prompt: maskAnswerText(target.summary, target.book),
            explanation: `出自「${target.book} 第 ${target.chapter} 章」：${target.summary}`,
            options,
            actionLabel: `📖 前往閱讀 ${target.book} 第 ${target.chapter} 章`,
            onAction: () => {
                if (typeof window.jumpToBible === 'function') {
                    window.jumpToBible(target.book, target.chapter, 1);
                }
            }
        };
    }

    if (mode === 'geo') {
        const pool = getGeoPool();
        const target = pool[Math.floor(Math.random() * pool.length)];
        const wrongNames = shuffle(
            [...new Set(pool.map(item => item.name))].filter(name => name !== target.name)
        ).slice(0, 3);
        const options = shuffle([
            { label: target.name, isCorrect: true },
            ...wrongNames.map(name => ({ label: name, isCorrect: false }))
        ]);
        return {
            mode: 'geo',
            prompt: maskAnswerText(target.clue, target.name),
            explanation: `正確地點是「${target.name}」。${target.clue}`,
            options,
            actionLabel: `🗺️ 在地圖上查看「${target.name}」`,
            onAction: () => {
                if (typeof window.focusLocationByName === 'function') {
                    window.focusLocationByName(target.name);
                }
            }
        };
    }

    const pool = getFigurePool();
    const target = pool[Math.floor(Math.random() * pool.length)];
    const wrongNames = shuffle(
        [...new Set(pool.map(item => item.name))].filter(name => name !== target.name)
    ).slice(0, 3);
    const options = shuffle([
        { label: target.name, isCorrect: true },
        ...wrongNames.map(name => ({ label: name, isCorrect: false }))
    ]);
    return {
        mode: 'figure',
        prompt: maskAnswerText(target.clue, target.name),
        explanation: `這位聖經人物是「${target.name}」。${target.clue}`,
        options,
        actionLabel: `📜 查看「${target.name}」生平`,
        onAction: () => {
            if (typeof window.openFigureBio === 'function') {
                window.openFigureBio(target.name);
            }
        }
    };
}

function updateStatsBar() {
    const dailyEl = document.getElementById('miniGameDailyCount');
    const streakEl = document.getElementById('miniGameStreak');
    const snapshot = window.mapBibleProgress?.getSnapshot?.();
    if (!snapshot) return;

    const stats = snapshot.miniGameStats || {};
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const claimed = stats.dateKey === today ? (stats.dailyRewardsClaimed || 0) : 0;
    if (dailyEl) dailyEl.textContent = `今日獎勵：${claimed} / 10 題`;
    if (streakEl) streakEl.textContent = `🔥 ${stats.streak || 0} 天連勝`;
}

function renderQuestion() {
    const promptEl = document.getElementById('miniGamePrompt');
    const optionsEl = document.getElementById('miniGameOptions');
    const feedbackEl = document.getElementById('miniGameFeedback');
    const actionBtn = document.getElementById('miniGameDeepLink');
    const nextBtn = document.getElementById('miniGameNext');

    updateStatsBar();
    if (!promptEl || !optionsEl || !currentQuestion) return;

    promptEl.textContent = currentQuestion.prompt;
    optionsEl.replaceChildren();
    if (feedbackEl) {
        feedbackEl.hidden = true;
        feedbackEl.textContent = '';
        feedbackEl.className = 'progress-minigame-feedback';
    }
    if (actionBtn) actionBtn.hidden = true;
    if (nextBtn) nextBtn.textContent = '換一題';

    currentQuestion.options.forEach(option => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'progress-minigame-option';
        button.textContent = option.label;
        button.addEventListener('click', () => handleAnswer(option, button));
        optionsEl.appendChild(button);
    });
}

function handleAnswer(selectedOption, clickedButton) {
    if (answered || !currentQuestion) return;
    answered = true;

    const optionsEl = document.getElementById('miniGameOptions');
    const feedbackEl = document.getElementById('miniGameFeedback');
    const actionBtn = document.getElementById('miniGameDeepLink');
    const nextBtn = document.getElementById('miniGameNext');

    if (optionsEl) {
        Array.from(optionsEl.children).forEach((btn, idx) => {
            btn.disabled = true;
            const opt = currentQuestion.options[idx];
            if (opt?.isCorrect) btn.classList.add('is-correct');
        });
    }
    if (!selectedOption.isCorrect) {
        clickedButton.classList.add('is-wrong');
    }
    window.mapBibleAudio?.playSfx?.(selectedOption.isCorrect ? 'correct' : 'wrong');

    const rewardResult = window.mapBibleProgress?.recordMiniGameReward?.({
        correct: selectedOption.isCorrect,
        baseReward: { tokens: 8, seeds: 2, wood: 4, stone: 2 }
    });
    updateStatsBar();

    if (feedbackEl) {
        let rewardText = '';
        if (selectedOption.isCorrect) {
            const awarded = rewardResult?.awarded || {};
            const rewardParts = [
                awarded.tokens ? `食物 +${awarded.tokens}` : '',
                awarded.seeds ? `活水 +${awarded.seeds}` : '',
                awarded.wood ? `木材 +${awarded.wood}` : '',
                awarded.stone ? `石材 +${awarded.stone}` : ''
            ].filter(Boolean);
            rewardText = rewardParts.length > 0
                ? ` ｜ 獲得：${rewardParts.join(' · ')}`
                : ' ｜ 今日 10 題獎勵已領滿，繼續練習不扣分！';
        }
        feedbackEl.textContent = `${selectedOption.isCorrect ? '✅ 答對了！' : '💡 再接再厲！'}${currentQuestion.explanation}${rewardText}`;
        feedbackEl.classList.add(selectedOption.isCorrect ? 'is-correct' : 'is-wrong');
        feedbackEl.hidden = false;
    }

    if (actionBtn) {
        actionBtn.textContent = currentQuestion.actionLabel;
        actionBtn.onclick = currentQuestion.onAction;
        actionBtn.hidden = false;
    }
    if (nextBtn) nextBtn.textContent = '下一題 →';
}

async function loadNextQuestion(mode = activeMode) {
    activeMode = mode;
    answered = false;
    document.querySelectorAll('.progress-minigame-tab').forEach(tab => {
        const isCurrent = tab.dataset.gameMode === activeMode;
        tab.classList.toggle('is-active', isCurrent);
        tab.setAttribute('aria-selected', String(isCurrent));
    });
    currentQuestion = await generateQuestion(activeMode);
    renderQuestion();
}

function initializeBibleMiniGames() {
    const tabs = document.querySelectorAll('.progress-minigame-tab');
    const nextBtn = document.getElementById('miniGameNext');
    if (tabs.length === 0) return;

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            void loadNextQuestion(tab.dataset.gameMode || 'scripture');
        });
    });
    if (nextBtn) {
        nextBtn.addEventListener('click', () => {
            void loadNextQuestion(activeMode);
        });
    }

    void loadNextQuestion('scripture');
}

window.addEventListener('mapbible:reading-progress-rendered', updateStatsBar);
document.addEventListener('DOMContentLoaded', initializeBibleMiniGames);
