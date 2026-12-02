const CHAT_TOPIC_GUIDES = [
    {
        keywords: ['創造', '天地', '受造', 'creation', 'created the world', 'who created'],
        answer: '創世記開篇描述神創造天地、光與生命。想讀完整敘事，可從創世記第 1 章開始。',
        reference: { book: '創世記', chapter: 1, verse: 1 }
    },
    {
        keywords: ['禱告', '祈禱', '主禱文', 'prayer', 'pray'],
        answer: '耶穌在登山寶訓教導門徒禱告，主禱文是很好的起點。',
        reference: { book: '馬太福音', chapter: 6, verse: 9 }
    },
    {
        keywords: ['擔心', '憂慮', '焦慮', 'worry', 'anxious', 'anxiety'],
        answer: '耶穌談到憂慮時，提醒聽眾留意天父的看顧；腓立比書也談到以禱告面對憂慮。',
        reference: { book: '馬太福音', chapter: 6, verse: 25 }
    },
    {
        keywords: ['愛', 'love', 'loving'],
        answer: '哥林多前書第 13 章以忍耐、恩慈和不求自己的益處，說明愛如何實踐。',
        reference: { book: '哥林多前書', chapter: 13, verse: 4 }
    },
    {
        keywords: ['饒恕', '赦免', '原諒', 'forgive', 'forgiveness'],
        answer: '耶穌教導門徒彼此饒恕；馬太福音第 18 章也記載了關於饒恕的比喻。',
        reference: { book: '馬太福音', chapter: 6, verse: 14 }
    },
    {
        keywords: ['救恩', '得救', 'salvation', 'saved'],
        answer: '約翰福音第 3 章談到神的愛與永生；羅馬書則說明信仰告白與得救。',
        reference: { book: '約翰福音', chapter: 3, verse: 16 }
    },
    {
        keywords: ['信心', '相信', 'faith', 'believe'],
        answer: '希伯來書第 11 章回顧信心人物，並說明信心如何影響他們的生活。',
        reference: { book: '希伯來書', chapter: 11, verse: 1 }
    },
    {
        keywords: ['盼望', '希望', 'hope'],
        answer: '羅馬書第 15 章把盼望與信靠、喜樂和平安連在一起。',
        reference: { book: '羅馬書', chapter: 15, verse: 13 }
    },
    {
        keywords: ['智慧', 'wisdom'],
        answer: '雅各書鼓勵缺少智慧的人向神祈求；箴言也提供許多生活智慧。',
        reference: { book: '雅各書', chapter: 1, verse: 5 }
    },
    {
        keywords: ['苦難', '受苦', '痛苦', 'suffering', 'grief'],
        answer: '詩篇常以禱告表達人在困苦中的感受，也描寫神靠近傷心的人。',
        reference: { book: '詩篇', chapter: 34, verse: 18 }
    },
    {
        keywords: ['平安', 'peace'],
        answer: '約翰福音第 14 章記載耶穌對門徒談平安，也可參考腓立比書第 4 章。',
        reference: { book: '約翰福音', chapter: 14, verse: 27 }
    },
    {
        keywords: ['聖經是什麼', '聖經內容', 'what is the bible', 'about the bible'],
        answer: '聖經由舊約與新約組成，包含信仰、歷史、詩歌、智慧文學與耶穌的生平教導。',
        reference: { book: '路加福音', chapter: 24, verse: 27 }
    }
];

const CHAT_MODE_COMMANDS = [
    { mode: 'progress', journey: false, names: ['我的進度', '讀經進度', '閱讀進度', 'progress', 'reading progress'] },
    { mode: 'bible', journey: false, names: ['聖經研讀', '讀經', '經文', 'bible', 'bible study', 'scripture'] },
    { mode: 'default', journey: false, names: ['全地圖模式', '全地圖', '地圖', 'map', 'map mode'] },
    { mode: 'journey', journey: true, names: ['旅程模式', '旅程', 'journey', 'journey mode'] },
    { mode: 'family', journey: false, names: ['族譜模式', '族譜', '家譜', 'family tree', 'genealogy', 'family'] },
    { mode: 'geo', journey: false, names: ['勢力模式', '勢力', '疆域', 'territory', 'sphere mode'] },
    { mode: 'bio', journey: false, names: ['生平模式', '人物生平', '生平', 'biography', 'bio'] }
];

const ENGLISH_BIBLE_BOOKS = [
    ['1 john', '約翰一書'], ['2 john', '約翰二書'], ['3 john', '約翰三書'],
    ['1 corinthians', '哥林多前書'], ['2 corinthians', '哥林多後書'],
    ['1 peter', '彼得前書'], ['2 peter', '彼得後書'],
    ['1 thessalonians', '帖撒羅尼迦前書'], ['2 thessalonians', '帖撒羅尼迦後書'],
    ['1 timothy', '提摩太前書'], ['2 timothy', '提摩太後書'],
    ['1 samuel', '撒母耳記上'], ['2 samuel', '撒母耳記下'],
    ['1 kings', '列王紀上'], ['2 kings', '列王紀下'],
    ['1 chronicles', '歷代志上'], ['2 chronicles', '歷代志下'],
    ['genesis', '創世記'], ['exodus', '出埃及記'], ['leviticus', '利未記'],
    ['numbers', '民數記'], ['deuteronomy', '申命記'], ['joshua', '約書亞記'],
    ['judges', '士師記'], ['ruth', '路得記'], ['ezra', '以斯拉記'],
    ['nehemiah', '尼希米記'], ['esther', '以斯帖記'], ['job', '約伯記'],
    ['psalms', '詩篇'], ['psalm', '詩篇'], ['proverbs', '箴言'],
    ['ecclesiastes', '傳道書'], ['isaiah', '以賽亞書'], ['jeremiah', '耶利米書'],
    ['lamentations', '耶利米哀歌'], ['ezekiel', '以西結書'], ['daniel', '但以理書'],
    ['hosea', '何西阿書'], ['joel', '約珥書'], ['amos', '阿摩司書'],
    ['obadiah', '俄巴底亞書'], ['jonah', '約拿書'], ['micah', '彌迦書'],
    ['nahum', '那鴻書'], ['habakkuk', '哈巴谷書'], ['zephaniah', '西番雅書'],
    ['haggai', '哈該書'], ['zechariah', '撒迦利亞書'], ['malachi', '瑪拉基書'],
    ['matthew', '馬太福音'], ['mark', '馬可福音'], ['luke', '路加福音'],
    ['john', '約翰福音'], ['acts', '使徒行傳'], ['romans', '羅馬書'],
    ['galatians', '加拉太書'], ['ephesians', '以弗所書'], ['philippians', '腓立比書'],
    ['colossians', '歌羅西書'], ['titus', '提多書'], ['philemon', '腓利門書'],
    ['hebrews', '希伯來書'], ['james', '雅各書'], ['jude', '猶大書'],
    ['revelation', '啟示錄']
];

const CHAT_SUMMARY_STOP_PHRASES = [
    '我想知道', '我想了解', '告訴我', '請問', '聖經中', '聖經裡', '聖經', '經文',
    '關於', '為什麼', '為何', '如何', '怎麼', '什麼', '哪些', '可以', '是否',
    '有沒有', '主題', '故事', '內容', '提到', '說到', '講述', '後來', '他的', '對待'
];
const CHAT_SUMMARY_STOP_WORDS = new Set([
    'the', 'and', 'for', 'with', 'from', 'what', 'when', 'where', 'which', 'who',
    'why', 'how', 'does', 'did', 'do', 'is', 'are', 'was', 'were', 'about', 'tell',
    'me', 'please', 'bible', 'say', 'says', 'in', 'of', 'to', 'a', 'an', 'his',
    'her', 'their', 'he', 'she', 'they', 'them', 'later', 'then'
]);
const CHAT_SUMMARY_TERM_ALIASES = {
    abraham: ['亞伯拉罕'],
    creation: ['創造', '受造'],
    covenant: ['立約', '盟約'],
    david: ['大衛'],
    egypt: ['埃及'],
    faith: ['信心', '信靠'],
    forgiveness: ['饒恕', '赦免'],
    forgive: ['饒恕', '赦免'],
    hope: ['盼望'],
    israel: ['以色列'],
    jesus: ['耶穌'],
    joseph: ['約瑟'],
    love: ['愛', '慈愛'],
    moses: ['摩西'],
    peace: ['平安'],
    prayer: ['禱告', '祈禱'],
    pray: ['禱告', '祈禱'],
    resurrection: ['復活'],
    salvation: ['救恩', '得救'],
    sin: ['罪'],
    suffering: ['苦難', '受苦'],
    wisdom: ['智慧']
};
let bibleChatSummaryIndexPromise = null;
let bibleChatConversation = [];
let bibleChatRequestPending = false;

function addChatSummaryTerm(terms, term, weight) {
    if (term.length < 2) return;
    terms.set(term, Math.max(terms.get(term) || 0, weight));
}

function addChatChineseTerms(terms, text) {
    for (let size = 2; size <= Math.min(4, text.length); size++) {
        for (let index = 0; index <= text.length - size; index++) {
            addChatSummaryTerm(terms, text.slice(index, index + size), size);
        }
    }
}

function getChatSummarySearchTerms(input) {
    let query = input.toLowerCase();
    for (const phrase of CHAT_SUMMARY_STOP_PHRASES) {
        query = query.replaceAll(phrase, ' ');
    }

    const terms = new Map();
    const groups = [];
    const tokens = query.match(/[\u3400-\u9fff]+|[a-z0-9]+/g) || [];
    for (const token of tokens) {
        const group = new Map();
        if (/^[\u3400-\u9fff]+$/.test(token)) {
            addChatChineseTerms(group, token);
        } else {
            if (CHAT_SUMMARY_STOP_WORDS.has(token)) continue;

            addChatSummaryTerm(group, token, Math.min(token.length, 4));
            for (const alias of CHAT_SUMMARY_TERM_ALIASES[token] || []) {
                addChatSummaryTerm(group, alias, 5);
                addChatChineseTerms(group, alias);
            }
        }
        if (group.size === 0) continue;

        groups.push(group);
        for (const [term, weight] of group) {
            addChatSummaryTerm(terms, term, weight);
        }
    }
    terms.groups = groups;
    return terms;
}

function buildBibleChatSummaryIndex(rows) {
    const documents = [];
    for (const row of rows) {
        const book = row.CNname?.trim();
        if (!book) continue;

        const bookSummary = row.BookSummary?.trim() || '';
        const keyThemes = row.KeyThemes?.trim() || '';
        const bookSearchText = [
            book,
            bookSummary,
            row.Background?.trim(),
            row.Outline?.trim(),
            keyThemes
        ].filter(Boolean).join('\n').toLowerCase();

        if (bookSummary || keyThemes) {
            documents.push({
                book,
                chapter: 1,
                kind: 'book',
                searchText: bookSearchText,
                summary: bookSummary,
                keyThemes
            });
        }

        for (const [field, value] of Object.entries(row)) {
            const chapterMatch = field.match(/^Chapter\s*(\d+)$/i);
            const summary = value?.trim();
            if (!chapterMatch || !summary) continue;

            documents.push({
                book,
                chapter: Number(chapterMatch[1]),
                kind: 'chapter',
                searchText: `${book}\n${summary}`.toLowerCase(),
                summary
            });
        }
    }
    return documents;
}

async function loadBibleChatSummaryIndex() {
    if (!bibleChatSummaryIndexPromise) {
        bibleChatSummaryIndexPromise = (async () => {
            if (typeof loadBibleInformationRows !== 'function') {
                throw new Error('Bible summary data loader is unavailable.');
            }
            const rows = await loadBibleInformationRows();
            const documents = buildBibleChatSummaryIndex(rows);
            if (documents.length === 0) {
                throw new Error('Bible summary data contains no searchable content.');
            }
            return documents;
        })().catch(error => {
            bibleChatSummaryIndexPromise = null;
            throw error;
        });
    }
    return bibleChatSummaryIndexPromise;
}

function getBibleChatSummaryExcerpt(document, terms) {
    if (document.kind === 'book') {
        return [
            document.summary,
            document.keyThemes ? `主要主題：${document.keyThemes}` : ''
        ].filter(Boolean).join('\n');
    }

    const lines = document.summary.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const overviewLine = lines.find(line => line.startsWith('概述：')) || lines[0] || '';
    const overview = overviewLine.replace(/^概述：\s*/, '');
    const matchingDetails = lines
        .filter(line => line.includes('｜') && Array.from(terms.keys()).some(term => line.toLowerCase().includes(term)))
        .slice(0, 2);
    return [overview, ...matchingDetails].filter(Boolean).join('\n');
}

async function searchBibleSummaries(input) {
    const terms = getChatSummarySearchTerms(input);
    if (terms.size === 0) return [];

    const documents = await loadBibleChatSummaryIndex();
    const minimumScore = terms.size === 1 ? 1 : 2;
    const minimumGroupCount = Math.min(2, terms.groups.length);
    const ranked = documents.map(document => {
        const matchedTerms = Array.from(terms.keys()).filter(term => document.searchText.includes(term));
        const score = matchedTerms.reduce((total, term) => total + terms.get(term), 0);
        const matchedGroupCount = terms.groups.filter(group =>
            Array.from(group.keys()).some(term => document.searchText.includes(term))
        ).length;
        return { ...document, score, matchedGroupCount };
    }).filter(document =>
        document.score >= minimumScore && document.matchedGroupCount >= minimumGroupCount
    )
        .sort((left, right) =>
            right.score - left.score
            || left.chapter - right.chapter
            || left.book.localeCompare(right.book)
        );

    const matches = [];
    const matchesPerBook = new Map();
    for (const document of ranked) {
        const count = matchesPerBook.get(document.book) || 0;
        if (count >= 2) continue;
        matchesPerBook.set(document.book, count + 1);
        matches.push({
            book: document.book,
            chapter: document.chapter,
            title: document.kind === 'book'
                ? `${document.book} 全書概要`
                : `${document.book} 第 ${document.chapter} 章`,
            excerpt: getBibleChatSummaryExcerpt(document, terms)
        });
        if (matches.length === 3) break;
    }
    return matches;
}

function appendChatMessage(role, text, referenceAction = null) {
    const messages = document.getElementById('bibleChatMessages');
    const message = document.createElement('div');
    message.className = `bible-chat-message ${role}`;
    const textNode = document.createElement('p');
    textNode.textContent = text;
    message.appendChild(textNode);

    if (referenceAction) {
        const action = document.createElement('button');
        action.type = 'button';
        action.className = 'bible-chat-reference';
        action.textContent = referenceAction.verse
            ? `📖 閱讀 ${referenceAction.book} ${referenceAction.chapter}:${referenceAction.verse}`
            : `📖 閱讀 ${referenceAction.book} 第 ${referenceAction.chapter} 章`;
        action.addEventListener('click', () => {
            if (typeof window.jumpToBible === 'function') {
                window.jumpToBible(referenceAction.book, referenceAction.chapter, referenceAction.verse || 1);
            } else {
                appendChatMessage('assistant', '目前無法開啟讀經畫面，請重新整理後再試。');
            }
        });
        message.appendChild(action);
    }

    messages.appendChild(message);
    messages.scrollTop = messages.scrollHeight;
}

function getChatCommand(input) {
    const trimmed = input.trim();
    const actionPrefix = /^(?:請|幫我|我想)?(?:打開|開啟|切換到|前往|進入|回到|show me|please open|open|go to|switch to|navigate to)\s*/i;
    const hasActionPrefix = actionPrefix.test(trimmed);
    const target = trimmed.replace(actionPrefix, '').trim().toLowerCase();
    const normalized = target.replace(/[\s，。！!？?]/g, '');

    for (const command of CHAT_MODE_COMMANDS) {
        const exactMatch = command.names.some(name =>
            name.replace(/\s/g, '').toLowerCase() === normalized
        );
        const containedMatch = hasActionPrefix && command.names.some(name =>
            target.includes(name.toLowerCase())
        );
        if (exactMatch || containedMatch) return command;
    }
    return null;
}

function findChatBibleReference(input) {
    const candidates = getChatBibleBookCandidates();

    for (const [candidate, canonicalBook] of candidates) {
        const escaped = candidate.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const match = input.match(new RegExp(`${escaped}\\s*(\\d{1,3})(?:\\s*[:：]\\s*(\\d{1,3}))?`, 'i'));
        if (match) {
            return {
                book: canonicalBook,
                chapter: Number(match[1]),
                verse: match[2] ? Number(match[2]) : null,
                raw: match[0]
            };
        }
    }
    return null;
}

function getChatBibleBookCandidates() {
    const books = typeof BIBLE_BOOKS === 'undefined'
        ? []
        : BIBLE_BOOKS.map(book => book.name).sort((a, b) => b.length - a.length);
    return [
        ...books.map(book => [book, book]),
        ...ENGLISH_BIBLE_BOOKS
    ].sort((a, b) => b[0].length - a[0].length);
}

function findFirstChatVerseReference(text) {
    let firstMatch = null;
    for (const [candidate, canonicalBook] of getChatBibleBookCandidates()) {
        const escaped = candidate.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const match = new RegExp(
            `${escaped}\\s*(\\d{1,3})\\s*[:：]\\s*(\\d{1,3})(?:\\s*[-–—]\\s*\\d{1,3})?`,
            'i'
        ).exec(text);
        if (match && (!firstMatch || match.index < firstMatch.index)) {
            firstMatch = {
                book: canonicalBook,
                chapter: Number(match[1]),
                verse: Number(match[2]),
                raw: match[0],
                index: match.index,
                end: match.index + match[0].length
            };
        }
    }
    return firstMatch;
}

function isDirectChatBibleReference(input, reference) {
    const target = input.trim().replace(
        /^(?:(?:請|幫我|我想)?(?:打開|開啟|閱讀|讀取|前往|進入)|(?:please\s+)?(?:open|read|go to|show|navigate to))\s*/i,
        ''
    );
    const normalizedTarget = target.replace(/[\s，。！!？?]/g, '').toLowerCase();
    const normalizedReference = reference.raw.replace(/\s/g, '').toLowerCase();
    return normalizedTarget === normalizedReference;
}

async function openChatBibleReference(reference, announce = true) {
    try {
        if (typeof window.loadBibleVersionData !== 'function' ||
            typeof window.getBookId !== 'function' ||
            typeof window.jumpToBible !== 'function') {
            throw new Error('Bible reader functions are unavailable.');
        }

        const bookId = window.getBookId(reference.book);
        const books = await window.loadBibleVersionData('cuv');
        const book = books.find(item => item.id.toLowerCase() === bookId.toLowerCase());
        const chapter = book?.chapters[reference.chapter - 1];
        if (!chapter || (reference.verse && !chapter[reference.verse - 1])) {
            appendChatMessage('assistant', '找不到這個書卷、章或節，請檢查經文格式再試。');
            return;
        }

        window.jumpToBible(reference.book, reference.chapter, reference.verse || 1);
        if (announce) {
            const verseLabel = reference.verse ? `第 ${reference.verse} 節` : '';
            appendChatMessage('assistant', `已開啟 ${reference.book} 第 ${reference.chapter} 章${verseLabel}。`);
        }
    } catch (error) {
        console.error('聊天小幫手無法開啟經文：', error);
        appendChatMessage('assistant', '目前無法載入經文資料，請確認資料已載入後再試。');
    }
}

function executeChatCommand(command) {
    try {
        if (command.journey) {
            if (typeof window.startRandomBibleJourney !== 'function') {
                throw new Error('Random journey selection is unavailable.');
            }
            const journeyTitle = window.startRandomBibleJourney();
            appendChatMessage(
                'assistant',
                journeyTitle ? `已為你隨機開啟「${journeyTitle}」旅程。` : '目前沒有可啟動的旅程，請稍後再試。'
            );
            return;
        }
        if (typeof window.changeMode !== 'function') throw new Error('Mode navigation is unavailable.');
        window.changeMode(command.mode);
        const modeNames = {
            default: '全地圖模式',
            bible: '聖經研讀',
            progress: '我的進度',
            family: '族譜模式',
            geo: '勢力模式',
            bio: '生平模式'
        };
        appendChatMessage('assistant', `已切換到${modeNames[command.mode]}。`);
    } catch (error) {
        console.error('聊天小幫手無法切換介面：', error);
        appendChatMessage('assistant', '目前無法切換介面，請稍後再試。');
    }
}

function continueBibleReading() {
    if (typeof window.getNextUnreadBibleReference !== 'function') {
        appendChatMessage('assistant', '目前無法讀取你的讀經進度，請重新整理後再試。');
        return;
    }

    let next;
    try {
        next = window.getNextUnreadBibleReference();
    } catch (error) {
        console.error('無法讀取讀經進度：', error);
        appendChatMessage('assistant', '目前無法讀取你的讀經進度，請查看「我的進度」頁面的儲存狀態後再試。');
        return;
    }
    if (!next) {
        appendChatMessage('assistant', '所有章節都已標記完成，恭喜完成讀經旅程！');
        return;
    }
    if (typeof window.jumpToBible !== 'function') throw new Error('Bible reader navigation is unavailable.');
    window.jumpToBible(next.book, next.chapter, 1);
    appendChatMessage('assistant', `已接續到 ${next.book} 第 ${next.chapter} 章。`);
}

function openRandomBibleLocationFromChat() {
    if (typeof window.openRandomBibleLocation !== 'function') {
        throw new Error('Random location navigation is unavailable.');
    }
    const locationName = window.openRandomBibleLocation();
    appendChatMessage(
        'assistant',
        locationName
            ? `已隨機選擇「${locationName}」，正在地圖上聚焦並開啟地點資訊。`
            : '目前沒有可顯示的地點，請確認地點資料已載入後再試。'
    );
}

function appendBibleSummaryResults(results) {
    appendChatMessage('assistant', '根據本機聖經摘要，以下內容可能與問題相關（依關鍵詞相關度排序）：');
    for (const result of results) {
        appendChatMessage(
            'assistant',
            `${result.title}\n${result.excerpt}`,
            { book: result.book, chapter: result.chapter }
        );
    }
    appendChatMessage('assistant', '這是摘要檢索結果，並非完整經文或自動生成的釋經回答。');
}

function appendChatTypingIndicator() {
    const messages = document.getElementById('bibleChatMessages');
    const indicator = document.createElement('div');
    indicator.className = 'bible-chat-message assistant bible-chat-typing';
    indicator.setAttribute('role', 'status');
    indicator.setAttribute('aria-label', '助手正在撰寫回覆');

    const label = document.createElement('span');
    label.className = 'bible-chat-typing-label';
    label.textContent = '正在輸入';

    const dots = document.createElement('span');
    dots.className = 'bible-chat-typing-dots';
    dots.setAttribute('aria-hidden', 'true');
    for (let index = 0; index < 3; index++) {
        const dot = document.createElement('span');
        dot.className = 'bible-chat-typing-dot';
        dots.appendChild(dot);
    }

    indicator.appendChild(label);
    indicator.appendChild(dots);
    messages.appendChild(indicator);
    messages.scrollTop = messages.scrollHeight;
    return () => indicator.remove();
}

async function requestBibleChatAnswer(question, summaryResults) {
    const removeTypingIndicator = appendChatTypingIndicator();
    try {
        const response = await fetch('/.netlify/functions/bible-chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                question,
                context: summaryResults.map(result => ({
                    book: result.book,
                    chapter: result.chapter,
                    excerpt: result.excerpt
                })),
                history: bibleChatConversation.slice(-6).map(message => ({
                    role: message.role,
                    content: message.content.slice(0, 1_000)
                }))
            })
        });
        const result = await response.json().catch(() => null);
        if (!response.ok || typeof result?.answer !== 'string' || !result.answer.trim()) {
            throw new Error(result?.error || `AI request failed with status ${response.status}.`);
        }
        return result;
    } finally {
        removeTypingIndicator();
    }
}

function appendChatTextWithVerseLink(parent, text, segmentStart, reference) {
    if (!reference || reference.index < segmentStart || reference.end > segmentStart + text.length) {
        parent.appendChild(document.createTextNode(text));
        return;
    }

    const referenceStart = reference.index - segmentStart;
    const referenceEnd = reference.end - segmentStart;
    if (referenceStart > 0) {
        parent.appendChild(document.createTextNode(text.slice(0, referenceStart)));
    }

    const link = document.createElement('a');
    link.className = 'bible-chat-inline-reference';
    link.href = '#bible-reader';
    link.textContent = reference.raw;
    link.addEventListener('click', async event => {
        event.preventDefault();
        await openChatBibleReference(reference, false);
    });
    parent.appendChild(link);

    if (referenceEnd < text.length) {
        parent.appendChild(document.createTextNode(text.slice(referenceEnd)));
    }
}

function appendFormattedAiChatMessage(text) {
    const messages = document.getElementById('bibleChatMessages');
    const message = document.createElement('div');
    message.className = 'bible-chat-message assistant';
    const paragraph = document.createElement('p');
    const reference = findFirstChatVerseReference(text);
    const boldPattern = /\*\*([\s\S]+?)\*\*/g;
    let position = 0;
    let match;

    while ((match = boldPattern.exec(text))) {
        appendChatTextWithVerseLink(
            paragraph,
            text.slice(position, match.index),
            position,
            reference
        );
        const boldStart = match.index + 2;
        const bold = document.createElement('strong');
        appendChatTextWithVerseLink(bold, match[1], boldStart, reference);
        paragraph.appendChild(bold);
        position = match.index + match[0].length;
    }

    appendChatTextWithVerseLink(paragraph, text.slice(position), position, reference);
    message.appendChild(paragraph);
    messages.appendChild(message);
    messages.scrollTop = messages.scrollHeight;
}

function appendAiBibleChatAnswer(result, question) {
    appendFormattedAiChatMessage(result.answer);

    bibleChatConversation.push(
        { role: 'user', content: question },
        { role: 'assistant', content: result.answer }
    );
    bibleChatConversation = bibleChatConversation.slice(-6);
}

async function respondToChatQuestion(input) {
    const quickAction = input.trim().toLowerCase();
    if (quickAction === '每日靈修' || quickAction === 'daily devotion') {
        const prompt = '請為我預備今天的個人靈修，只聚焦一個聖經章節和一個核心主題，不要綜覽其他章節或加入其他主題。請說明該章的脈絡，提出兩個連結個人生活的反思問題（不要假設我的處境），再給我一項今天可以實踐的具體行動，最後以簡短禱告結尾。內容要有深度但簡潔，並清楚標示所選章節。';
        const result = await requestBibleChatAnswer(prompt, []);
        appendAiBibleChatAnswer(result, input);
        return;
    }
    if (quickAction === '繼續讀經' || quickAction === 'continue reading') {
        continueBibleReading();
        return;
    }
    if (quickAction === '隨機地點' || quickAction === '隨機' || quickAction === 'random location') {
        openRandomBibleLocationFromChat();
        return;
    }

    const command = getChatCommand(input);
    if (command) {
        executeChatCommand(command);
        return;
    }

    const reference = findChatBibleReference(input);
    if (reference && isDirectChatBibleReference(input, reference)) {
        await openChatBibleReference(reference);
        return;
    }

    const summaryResults = await searchBibleSummaries(input);
    try {
        const aiResult = await requestBibleChatAnswer(input, summaryResults);
        appendAiBibleChatAnswer(aiResult, input);
        return;
    } catch (error) {
        console.error('OpenRouter 聖經問答失敗：', error);
        appendChatMessage('assistant', 'AI 暫時無法使用，以下改為本機摘要搜尋結果。');
    }

    if (summaryResults.length > 0) {
        appendBibleSummaryResults(summaryResults);
        return;
    }

    const normalized = input.toLowerCase();
    const guide = CHAT_TOPIC_GUIDES.find(topic =>
        topic.keywords.some(keyword => normalized.includes(keyword.toLowerCase()))
    );
    if (guide) {
        appendChatMessage('assistant', guide.answer, guide.reference);
        return;
    }

    appendChatMessage(
        'assistant',
        '我在本機聖經摘要中找不到明確匹配。試著提供人物、主題或書卷名稱；我可以列出相關章節摘要與經文參照，也能依介面指令切換頁面。'
    );
}

function setChatPanelOpen(isOpen) {
    const panel = document.getElementById('bibleChatPanel');
    const toggle = document.getElementById('bibleChatToggle');
    panel.hidden = !isOpen;
    panel.setAttribute('aria-hidden', String(!isOpen));
    toggle.setAttribute('aria-expanded', String(isOpen));
    toggle.setAttribute('aria-label', isOpen ? '關閉聖經小幫手' : '開啟聖經小幫手');
    if (isOpen) document.getElementById('bibleChatInput').focus();
}

function initializeBibleChatbot() {
    const form = document.getElementById('bibleChatForm');
    const input = document.getElementById('bibleChatInput');
    const panel = document.getElementById('bibleChatPanel');

    appendChatMessage(
        'assistant',
        '你好！我可以整理聖經摘要、回答問題並提供相關章節；問題會傳送至 OpenRouter。經文查找及介面指令則在本機處理。'
    );

    document.getElementById('bibleChatToggle').addEventListener('click', () => {
        setChatPanelOpen(panel.hidden);
    });
    document.getElementById('bibleChatClose').addEventListener('click', () => setChatPanelOpen(false));
    form.addEventListener('submit', event => {
        event.preventDefault();
        if (bibleChatRequestPending) return;
        const question = input.value.trim();
        if (!question) return;
        bibleChatRequestPending = true;
        const submitButtons = [...form.querySelectorAll('button[type="submit"]')];
        submitButtons.forEach(button => { button.disabled = true; });
        form.setAttribute('aria-busy', 'true');
        appendChatMessage('user', question);
        input.value = '';
        respondToChatQuestion(question).catch(error => {
            console.error('聖經小幫手處理問題失敗：', error);
            appendChatMessage('assistant', '目前無法載入本機聖經摘要，請稍後再試。');
        }).finally(() => {
            bibleChatRequestPending = false;
            submitButtons.forEach(button => { button.disabled = false; });
            form.removeAttribute('aria-busy');
        });
    });
    document.querySelector('.bible-chat-suggestions').addEventListener('click', event => {
        const suggestion = event.target.closest('[data-chat-suggestion]');
        if (!suggestion) return;
        input.value = suggestion.dataset.chatSuggestion;
        form.requestSubmit();
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !panel.hidden) setChatPanelOpen(false);
    });
}

document.addEventListener('DOMContentLoaded', initializeBibleChatbot);
