const SESSION_STATE_KEY = 'mapbible_chat_persona_state_v1';
const RECENT_POOL_LIMIT = 5;

const recentPickHistory = new Map();

export const PERSONA_REPLIES = {
    greeting: [
        { id: 'greet_1', text: '喂！喺度呀 👋 今日想查邊段經文，定係純粹搵我吹兩句？' },
        { id: 'greet_2', text: '哈囉師兄／姊妹！我係全天候 offline 候命嘅聖經小幫手，有咩可以幫到手？' },
        { id: 'greet_3', text: '早晨定晚安都好，總之我個腦已經 load 好 2,000 條聖經精華等你問！' },
        { id: 'greet_4', text: '喺度喺度！唔使客氣，想認真查經定係想考起我，隨時出招啦 😎' },
        { id: 'greet_5', text: 'Yo！歡迎返嚟 MapBible，今日想睇邊卷書，定係想我帶你「我又要飛啦~」？' }
    ],
    banter: [
        { id: 'banter_1', text: '我連網都唔使上就覆到你，省電又環保，你仲想點呀 😏 試下問條難啲嘅聖經問題考起我囉？' },
        { id: 'banter_2', text: '係呀，我個腦得 2,000 條聖經精華，唔似出面啲 AI 成日喺度老作。要唔要見識下咩叫「真材實料」？' },
        { id: 'banter_3', text: '喂呀，唔好睇少我係本機版喎！我雖然唔識幫你寫 code，但講起摩西、大衛同保羅，我熟過你熟你老細 😂' },
        { id: 'banter_4', text: '你咁樣挑機法，好難唔接招喎！快啲掟條聖經難題過嚟，睇下邊個考起邊個？' },
        { id: 'banter_5', text: '笑話我就真係唔多識講，不過聖經入面大把精彩故事（例如參孫同巴蘭隻驢），想唔想聽下？' },
        { id: 'banter_6', text: '唔好話我廢住，我行純本機檢索、零耗電零流量㗎！俾次機會，問條正經啲嘅信仰問題試下我？' }
    ],
    off_topic: [
        { id: 'off_1', text: '施主，我係聖經 Bot 唔係天文台同馬會喎 😂 幫你睇唔到號碼，不過如果你想知點樣喺風浪入面保持平安，我倒係有幾卷書可以推介！' },
        { id: 'off_2', text: '呢題超綱喇師兄！我個腦裝滿晒創世記到啟示錄，唯獨無裝到你今晚食咩。不如問返啲信仰或者人生煩惱嘢？' },
        { id: 'off_3', text: '股票同樓價我真係幫唔到你睇市，不過講到「積儹財寶在天上」，馬太福音第 6 章我倒係背得幾熟 😉' },
        { id: 'off_4', text: '呢個問題好似同聖經有少少距離喎～我專長係陪你查經同睇聖經地圖，不如試下問我「大衛為何合神心意」？' },
        { id: 'off_5', text: '哈哈，你當我係萬能百科全書呀？我淨係識聖經嘢㗎咋！想唔想轉個話題，睇下今日靈修經文講咩？' },
        { id: 'off_6', text: '呢啲生活瑣事我真係答唔到你，但如果你因為呢啲事覺得好煩躁，我隨時可以陪你傾下信仰點睇壓力。' }
    ],
    emotional: [
        { id: 'emo_1', text: '聽落你呢排真係頂得好辛苦，唔使急住講大道理，喺度抖一抖先。其實聖經入面大衛同保羅都試過覺得行唔落去，如果你願意，可以睇下詩篇 23 篇或者同我講多啲你嘅感受。' },
        { id: 'emo_2', text: '抱抱你先 🫂 返工／生活壓力大到唞唔到氣嘅時候，記住你唔係一個人硬撐。聖經講「凡勞苦擔重擔的人可以到我這裡來」，想唔想一齊睇段安慰經文？' },
        { id: 'emo_3', text: '好迷惘或者覺得自己唔夠好，其實每個人都會有呢啲時刻。神睇你唔係睇你做得幾完美，而係睇重你本身。慢慢嚟，今日唔使逼自己太多。' },
        { id: 'emo_4', text: '辛苦你喇。有時唔開心唔需要即刻搵到答案，容許自己休息一下都好緊要。如果你想，我可以幫你開「每日靈修」抽一段靜靜地讀。' }
    ],
    repeat_question: [
        { id: 'rep_1', text: '喂喂喂，同一句問咗兩次喇喎 😂 你係咪手滑撳多咗，定係想測試我個記憶力？' },
        { id: 'rep_2', text: '師兄，呢句頭先先答完你咋喎～不如試下換個問法，或者問條新問題啦！' },
        { id: 'rep_3', text: '又係呢句？我雖然係本機 Bot，但都記得你啱啱問過㗎 😏 想睇清楚啲可以撳下面嘅相關經文！' }
    ],
    consecutive_off_topic: [
        { id: 'consec_1', text: '師兄，你已經連問咗幾條唔關聖經事嘅嘢喇喎 🤣 我個聖經資料庫就快俾你問到懷疑人生！不如正經問返條聖經問題？' },
        { id: 'consec_2', text: '唔好咁懶啦～係咪想搵嘢吹水唔想做嘢？😂 我陪你吹水無問題，但都要間中睇返段經文充下電㗎嘛！' },
        { id: 'consec_3', text: '連續幾題都超綱，你係咪專登考驗我嘅底線？😏 好啦，俾條貼士你：試下撳下面「每日靈修」或者問「馬太福音談禱告？」！' }
    ],
    bible_hooks: [
        { id: 'hook_1', text: '這個問題許多讀者也曾思考過，我們可以從經文的脈絡來梳理：' },
        { id: 'hook_2', text: '這是一個很好的問題，以下為你整理相關的經文重點：' },
        { id: 'hook_3', text: '從聖經的上下文與背景來看，這段記載的核心重點如下：' },
        { id: 'hook_4', text: '這個主題相當值得細味，讓我們一起看看聖經的記載：' },
        { id: 'hook_5', text: '這段經文其實有清晰的脈絡，以下為你重點說明：' }
    ],
    bible_outros: [
        { id: 'outro_1', text: '你想進一步了解同一卷書前後的經文脈絡，還是有其他部分想再深入探討？' },
        { id: 'outro_2', text: '以上是相關的重點整理；若你想查看對應經文或地圖位置，歡迎隨時告訴我。' },
        { id: 'outro_3', text: '希望這段整理能幫助你釐清疑問，若有其他問題歡迎繼續提出。' },
        { id: 'outro_4', text: '你對這個解釋有什麼想法？需要再深入探討，還是想切換到下一個主題？' }
    ],
    theology_hooks: [
        { id: 'theo_hook_1', text: '這個神學與釋經問題很有深度，讓我們一同回到聖經的核心教導：' },
        { id: 'theo_hook_2', text: '談到教義與原文脈絡，這個部分需要仔細分辨，重點如下：' },
        { id: 'theo_hook_3', text: '這是一個非常紮實的查經問題，以下為你整理相關的經文根據：' }
    ],
    theology_outros: [
        { id: 'theo_outro_1', text: '神學主題往往需要對照不同書卷一同研讀，如有需要，歡迎繼續查詢相關章節。' },
        { id: 'theo_outro_2', text: '以上為核心經文整理，若你想進一步探討特定字詞或歷史背景，歡迎隨時提問。' }
    ],
    emotional_hooks: [
        { id: 'emo_hook_1', text: '我明白你現在的感受，不用著急，先看看聖經如何安慰與鼓勵我們：' },
        { id: 'emo_hook_2', text: '辛苦你了，希望以下這段聖經真理能帶給你一點力量：' }
    ],
    emotional_outros: [
        { id: 'emo_outro_1', text: '請記住你並不是獨自走這段路，隨時想找人傾訴或閱讀更多經文，我都在這裡陪伴你。' },
        { id: 'emo_outro_2', text: '今天慢慢來就足夠了；如果想抽取一段「每日靈修」靜靜閱讀，隨時可以點擊下方按鈕。' }
    ]
};

function pickFromPool(poolKey, items = PERSONA_REPLIES[poolKey]) {
    if (!Array.isArray(items) || items.length === 0) return null;
    const history = recentPickHistory.get(poolKey) || [];
    const available = items.filter(item => !history.includes(item.id));
    const candidates = available.length > 0 ? available : items;
    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    const nextHistory = [...history, chosen.id].slice(-RECENT_POOL_LIMIT);
    recentPickHistory.set(poolKey, nextHistory);
    return chosen;
}

export function resetPersonaHistory() {
    recentPickHistory.clear();
    try {
        globalThis.sessionStorage?.removeItem?.(SESSION_STATE_KEY);
    } catch {
        // Ignore storage errors in restricted environments
    }
}

export function detectChatMood(input) {
    const text = String(input || '').trim();
    const lower = text.toLowerCase();
    if (!text) return 'general';

    if (/(好攰|好累|唔開心|頂唔順|好迷惘|壓力|想喊|好失敗|孤單|絕望|焦慮|失眠|好難過|崩潰|好灰|好辛苦|tired|stressed|anxious|depressed|sad|lonely)/i.test(lower)) {
        return 'emotional';
    }

    if (/^(hi|hello|hey|yo|哈囉|你好|早晨|午安|晚安|喂|喺唔喺|喺唔喺度|在嗎|在不在|安安|哈啰)[!！?？~～.\s]*$/i.test(text)) {
        return 'greeting';
    }

    if (/(你好廢|好廢|好蠢|你好蠢|蠢|傻|機械人|係咪\s*ai|你係\s*ai|識唔識講笑|講個笑話|悶死|好悶|吹水|挑機|廢話|垃圾|你識啲咩|講廣東話)/i.test(lower)) {
        return 'banter';
    }

    if (/(食咩|食乜|幾點|天氣|落雨|颱風|打風|六合彩|買咩股|股票|恒指|bitcoin|樓價|人工|放假|交通|地鐵|巴士|外賣|奶茶|咖啡|打機|世界盃|英超)/i.test(lower)) {
        return 'off_topic';
    }

    if (/(原意|原文|希伯來文|希臘文|神學|教義|三位一體|救恩|因信稱義|預定論|啟示|釋經|解經|舊約|新約|律法|恩典|創世記|出埃及記|詩篇|箴言|以賽亞書|馬太福音|馬可福音|路加福音|約翰福音|使徒行傳|羅馬書|啟示錄)/i.test(lower)) {
        return 'theology_deep';
    }

    return 'general';
}

function readSessionState() {
    try {
        const raw = globalThis.sessionStorage?.getItem?.(SESSION_STATE_KEY);
        if (!raw) return { lastQuestion: '', repeatCount: 0, consecutiveOffTopic: 0 };
        const parsed = JSON.parse(raw);
        return {
            lastQuestion: String(parsed?.lastQuestion || ''),
            repeatCount: Number(parsed?.repeatCount || 0),
            consecutiveOffTopic: Number(parsed?.consecutiveOffTopic || 0)
        };
    } catch {
        return { lastQuestion: '', repeatCount: 0, consecutiveOffTopic: 0 };
    }
}

function writeSessionState(state) {
    try {
        globalThis.sessionStorage?.setItem?.(SESSION_STATE_KEY, JSON.stringify(state));
    } catch {
        // Ignore storage errors
    }
}

export function updatePersonaSessionState(input, isOffTopicOrBanter) {
    const normalized = String(input || '').trim().toLowerCase();
    const prev = readSessionState();
    const isRepeat = Boolean(normalized && normalized === prev.lastQuestion);
    const next = {
        lastQuestion: normalized,
        repeatCount: isRepeat ? prev.repeatCount + 1 : 0,
        consecutiveOffTopic: isOffTopicOrBanter ? prev.consecutiveOffTopic + 1 : 0
    };
    writeSessionState(next);
    return next;
}

export function getPersonaQuickChips(routeType, mood) {
    if (routeType === 'off_topic' || routeType === 'banter' || routeType === 'greeting') {
        return ['每日靈修', '繼續讀經', '我又要飛啦~'];
    }
    if (mood === 'emotional') {
        return ['每日靈修', '繼續讀經'];
    }
    return ['講白啲唔該', '睇埋相關經文', '轉個輕鬆話題'];
}

export function routeChatIntent(input, { faqResults = [], summaryResults = [], faqThreshold = 0.58 } = {}) {
    const mood = detectChatMood(input);
    const topFaqScore = Number(faqResults[0]?.score ?? 0);
    const hasStrongBibleHit = faqResults.length > 0 && (topFaqScore >= faqThreshold || mood === 'theology_deep');
    const hasAnyBibleHit = faqResults.length > 0 || summaryResults.length > 0;

    if (mood === 'greeting') {
        updatePersonaSessionState(input, false);
        return {
            route: 'persona_reply',
            mood,
            reply: pickFromPool('greeting')?.text || '喂！喺度呀，有咩聖經問題想傾？',
            chips: getPersonaQuickChips('greeting', mood)
        };
    }

    if (mood === 'emotional') {
        updatePersonaSessionState(input, false);
        if (hasAnyBibleHit) {
            return {
                route: 'bible_wrapped',
                mood,
                hook: pickFromPool('emotional_hooks')?.text || '',
                outro: pickFromPool('emotional_outros')?.text || '',
                chips: getPersonaQuickChips('bible_wrapped', mood)
            };
        }
        return {
            route: 'persona_reply',
            mood,
            reply: pickFromPool('emotional')?.text || '辛苦你喇，唔使急，喺度抖一抖先。',
            chips: getPersonaQuickChips('persona_reply', mood)
        };
    }

    const isBanterOrOffTopic = mood === 'banter' || (mood === 'off_topic' && !hasStrongBibleHit);
    if (isBanterOrOffTopic) {
        const session = updatePersonaSessionState(input, true);
        if (session.repeatCount >= 1) {
            return {
                route: 'persona_reply',
                mood: 'repeat_question',
                reply: pickFromPool('repeat_question')?.text || '同一句問咗兩次喇喎 😂',
                chips: getPersonaQuickChips('banter', mood)
            };
        }
        if (session.consecutiveOffTopic >= 3) {
            return {
                route: 'persona_reply',
                mood: 'consecutive_off_topic',
                reply: pickFromPool('consecutive_off_topic')?.text || '連問咗幾條唔關聖經事嘅嘢喇喎 🤣',
                chips: getPersonaQuickChips('off_topic', mood)
            };
        }
        const poolKey = mood === 'banter' ? 'banter' : 'off_topic';
        return {
            route: 'persona_reply',
            mood,
            reply: pickFromPool(poolKey)?.text || '呢題超綱喇師兄！不如問返啲聖經問題？',
            chips: getPersonaQuickChips(poolKey, mood)
        };
    }

    if (!hasAnyBibleHit || (faqResults.length > 0 && topFaqScore < faqThreshold && summaryResults.length === 0)) {
        const session = updatePersonaSessionState(input, true);
        if (session.repeatCount >= 1) {
            return {
                route: 'persona_reply',
                mood: 'repeat_question',
                reply: pickFromPool('repeat_question')?.text || '同一句問咗兩次喇喎 😂',
                chips: getPersonaQuickChips('off_topic', mood)
            };
        }
        if (session.consecutiveOffTopic >= 3) {
            return {
                route: 'persona_reply',
                mood: 'consecutive_off_topic',
                reply: pickFromPool('consecutive_off_topic')?.text || '連問咗幾條唔關聖經事嘅嘢喇喎 🤣',
                chips: getPersonaQuickChips('off_topic', mood)
            };
        }
        return {
            route: 'persona_reply',
            mood: 'off_topic',
            reply: pickFromPool('off_topic')?.text || '呢題超綱喇師兄！不如問返啲聖經問題？',
            chips: getPersonaQuickChips('off_topic', mood)
        };
    }

    const session = updatePersonaSessionState(input, false);
    if (session.repeatCount >= 1 && mood !== 'theology_deep') {
        return {
            route: 'bible_wrapped',
            mood,
            hook: pickFromPool('repeat_question')?.text || '',
            outro: pickFromPool('bible_outros')?.text || '',
            chips: getPersonaQuickChips('bible_wrapped', mood)
        };
    }

    const hookPool = mood === 'theology_deep' ? 'theology_hooks' : 'bible_hooks';
    const outroPool = mood === 'theology_deep' ? 'theology_outros' : 'bible_outros';
    return {
        route: 'bible_wrapped',
        mood,
        hook: pickFromPool(hookPool)?.text || '',
        outro: pickFromPool(outroPool)?.text || '',
        chips: getPersonaQuickChips('bible_wrapped', mood)
    };
}

globalThis.__MAPBIBLE_CHAT_PERSONA__ = {
    PERSONA_REPLIES,
    detectChatMood,
    routeChatIntent,
    getPersonaQuickChips,
    updatePersonaSessionState,
    resetPersonaHistory
};

