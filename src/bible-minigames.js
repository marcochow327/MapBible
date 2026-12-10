import Papa from 'papaparse';
import { buildBibleQuizBanks, QUIZ_SECTION_SIZE } from './bible-quiz-bank.js';

let activeMode = 'scripture';
let currentQuestion = null;
let answered = false;
let requestId = 0;
let bankPromise;
const decks = new Map();

function shuffle(items) {
    const arr = [...items];
    for (let i = arr.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

async function loadQuizRows(file) {
    const response = await fetch(`/data/${file}.csv`);
    if (!response.ok) throw new Error(`Unable to load quiz data: ${file} (${response.status})`);
    const result = Papa.parse(await response.text(), { header: true, skipEmptyLines: 'greedy' });
    if (result.errors.length) throw new Error(`Invalid quiz CSV (${file}): ${result.errors[0].message}`);
    return result.data;
}

function loadBanks() {
    if (!bankPromise) {
        bankPromise = Promise.all([
            window.loadBibleVersionData('cuv'),
            loadQuizRows('bible'),
            loadQuizRows('locations'),
            loadQuizRows('family')
        ]).then(([bible, books, locations, people]) => {
            const banks = buildBibleQuizBanks(bible, books, locations, people, window.getBookId);
            for (const [mode, questions] of Object.entries(banks)) {
                if (questions.length !== QUIZ_SECTION_SIZE) {
                    throw new Error(`Quiz section ${mode} has ${questions.length} questions; expected ${QUIZ_SECTION_SIZE}`);
                }
            }
            return banks;
        }).catch(error => {
            bankPromise = null;
            throw error;
        });
    }
    return bankPromise;
}

function drawQuestion(banks, mode) {
    let deck = decks.get(mode);
    if (!deck?.length) {
        deck = shuffle(banks[mode]);
        if (deck.at(-1)?.prompt === currentQuestion?.prompt) {
            deck.unshift(deck.pop());
        }
        decks.set(mode, deck);
    }
    const question = deck.pop();
    return {
        ...question,
        options: shuffle([
            { label: question.answer, isCorrect: true },
            ...shuffle(question.wrong).slice(0, 3).map(label => ({ label, isCorrect: false }))
        ])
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
    const hintBtn = document.getElementById('miniGameDeepLink');
    const { book, chapter, verse } = currentQuestion.reference;

    promptEl.textContent = currentQuestion.prompt;
    currentQuestion.options.forEach(option => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'progress-minigame-option';
        button.textContent = option.label;
        button.addEventListener('click', () => handleAnswer(option, button));
        optionsEl.appendChild(button);
    });
    hintBtn.textContent = '📖 提示';
    hintBtn.setAttribute('aria-label', '提示：前往相關經文');
    hintBtn.onclick = () => {
        window.mapBibleAudio?.playSfx?.('quiz-hint');
        window.closeZionPanels();
        window.jumpToBible(book, chapter, verse);
    };
    hintBtn.hidden = false;
}

function appendRelatedAction(feedback, question) {
    if (!question.entity || activeMode === 'scripture') return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'progress-minigame-deeplink progress-minigame-related';
    button.textContent = activeMode === 'geo' ? '🗺️ 在地圖上查看' : '📜 查看人物生平';
    const openRelated = activeMode === 'geo' ? window.focusLocationByName : window.openFigureBio;
    button.addEventListener('click', () => {
        window.closeZionPanels();
        openRelated(question.entity);
    });
    feedback.appendChild(button);
}

function handleAnswer(selectedOption, clickedButton) {
    if (answered || !currentQuestion) return;
    answered = true;

    const optionsEl = document.getElementById('miniGameOptions');
    const feedbackEl = document.getElementById('miniGameFeedback');
    const nextBtn = document.getElementById('miniGameNext');

    Array.from(optionsEl.children).forEach((btn, idx) => {
        btn.disabled = true;
        if (currentQuestion.options[idx].isCorrect) btn.classList.add('is-correct');
    });
    if (!selectedOption.isCorrect) clickedButton.classList.add('is-wrong');
    window.mapBibleAudio?.playSfx?.(selectedOption.isCorrect ? 'correct' : 'wrong');

    const rewardResult = window.mapBibleProgress?.recordMiniGameReward?.({
        correct: selectedOption.isCorrect,
        baseReward: { tokens: 8, seeds: 2, wood: 4, stone: 2 }
    });
    updateStatsBar();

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
    const { book, chapter, verse } = currentQuestion.reference;
    const citation = currentQuestion.kind === 'chapter' ? `${book} 第 ${chapter} 章` : `${book} ${chapter}:${verse}`;
    feedbackEl.textContent = `${selectedOption.isCorrect ? '✅ 答對了！' : '💡 再接再厲！'}${currentQuestion.explanation}（${citation}）${rewardText}`;
    feedbackEl.classList.add(selectedOption.isCorrect ? 'is-correct' : 'is-wrong');
    appendRelatedAction(feedbackEl, currentQuestion);
    feedbackEl.hidden = false;
    nextBtn.textContent = '下一題 →';
}

async function loadNextQuestion(mode = activeMode) {
    const id = ++requestId;
    activeMode = mode;
    answered = false;
    const prompt = document.getElementById('miniGamePrompt');
    const next = document.getElementById('miniGameNext');
    const feedback = document.getElementById('miniGameFeedback');
    const hint = document.getElementById('miniGameDeepLink');
    document.querySelectorAll('.progress-minigame-tab').forEach(tab => {
        const isCurrent = tab.dataset.gameMode === mode;
        tab.classList.toggle('is-active', isCurrent);
        tab.setAttribute('aria-selected', String(isCurrent));
    });
    document.getElementById('miniGameOptions').replaceChildren();
    feedback.hidden = true;
    feedback.textContent = '';
    feedback.className = 'progress-minigame-feedback';
    hint.hidden = true;
    hint.onclick = null;
    prompt.textContent = '載入題目中…';
    next.disabled = true;
    next.textContent = '換一題';
    updateStatsBar();

    try {
        const banks = await loadBanks();
        if (id !== requestId) return;
        currentQuestion = drawQuestion(banks, mode);
        renderQuestion();
    } catch (error) {
        if (id !== requestId) return;
        currentQuestion = null;
        console.error('Unable to load Bible quiz:', error);
        prompt.textContent = '暫時無法載入題庫，請確認經文與參考資料可用後再試。';
        next.textContent = '重試';
    } finally {
        if (id === requestId) next.disabled = false;
    }
}

function initializeBibleMiniGames() {
    const panel = document.getElementById('zionPanelBibleQuiz');
    if (!panel) return;
    panel.querySelectorAll('.progress-minigame-tab').forEach(tab => {
        tab.addEventListener('click', () => void loadNextQuestion(tab.dataset.gameMode));
    });
    document.getElementById('miniGameNext').addEventListener('click', () => {
        window.mapBibleAudio?.playSfx?.('quiz-next');
        void loadNextQuestion();
    });

    const loadOnOpen = () => {
        if (panel.hidden) return;
        observer.disconnect();
        void loadNextQuestion();
    };
    const observer = new MutationObserver(loadOnOpen);
    observer.observe(panel, { attributeFilter: ['hidden'] });
    loadOnOpen();
}

window.addEventListener('mapbible:reading-progress-rendered', updateStatsBar);
document.addEventListener('DOMContentLoaded', initializeBibleMiniGames);
