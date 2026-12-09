export const QUIZ_SECTION_SIZE = 500;

const SPIRITUAL_WORDS = [
    ['信心', '盼望', '愛心', '恩典', '憐憫', '平安', '喜樂', '忍耐', '溫柔', '節制', '良善', '恩慈'],
    ['悔改', '赦免', '救恩', '永生', '復活', '得救', '稱義', '成聖', '救贖', '饒恕'],
    ['禱告', '敬拜', '讚美', '感謝', '順服', '服事', '禁食', '奉獻', '默想', '遵行'],
    ['智慧', '公義', '真理', '聖潔', '忠心', '正直', '誠實', '謙卑', '公平', '敬畏']
];
const BLANK = '【 ？ 】';

function groupBy(items, keyFor) {
    const groups = new Map();
    for (const item of items) {
        const key = keyFor(item);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(item);
    }
    return [...groups.values()];
}

function takeBalanced(groups, limit, usedPrompts = new Set()) {
    const active = groups.map(items => items[Symbol.iterator]());
    const result = [];
    while (active.length && result.length < limit) {
        for (let index = 0; index < active.length && result.length < limit;) {
            let entry = active[index].next();
            while (!entry.done && usedPrompts.has(entry.value.prompt)) entry = active[index].next();
            if (entry.done) {
                active.splice(index, 1);
                continue;
            }
            usedPrompts.add(entry.value.prompt);
            result.push(entry.value);
            index += 1;
        }
    }
    return result;
}

function getDistractors(source, answer, labels, reference) {
    const offset = (reference.chapter * 31 + reference.verse * 17 + answer.charCodeAt(0)) % labels.length;
    const wrong = [];
    for (let index = 0; index < labels.length && wrong.length < 12; index += 1) {
        const label = labels[(offset + index) % labels.length];
        if (!source.includes(label) && !answer.includes(label) && !label.includes(answer)) wrong.push(label);
    }
    return wrong;
}

function makeBlank(source, answer, labels, reference, kind) {
    if (!source.includes(answer) || source.includes(BLANK)) return null;
    const wrong = getDistractors(source, answer, labels, reference);
    if (wrong.length < 3) return null;
    return {
        kind, reference, answer, wrong,
        prompt: source.replaceAll(answer, BLANK),
        explanation: `答案是「${answer}」。${source}`
    };
}

function collectEntityQuestions(rows, names, verses, kind) {
    const isPlace = kind === 'place';
    const entries = rows.map(row => ({
        name: (isPlace ? row.name : row.Name)?.trim() || '',
        key: (isPlace ? row.name : row.PersonID)?.trim(),
        refs: `${row.first_appearance_ref || ''},${row.verse_ref || ''}`,
        clue: (isPlace ? row.history : row.Desc)?.trim().replace(/^.*?\|\s*/, '') || ''
    })).filter(entry => entry.key && /^[\p{Script=Han}]{2,12}$/u.test(entry.name));
    const labels = [...new Set(entries.map(entry => entry.name))];
    const blanks = [];
    const clues = [];

    for (const { name, key, refs, clue } of entries) {
        const candidates = [];
        for (const match of refs.matchAll(/([\p{Script=Han}]+)\s*(\d+)\s*[:：]\s*(\d+)/gu)) {
            const [, alias, chapter, verse] = match;
            const book = names.get(alias);
            const entry = verses.get(`${book}:${chapter}:${verse}`);
            if (!entry || entry.text.length < 12 || entry.text.length > 120) continue;
            const question = makeBlank(entry.text, name, labels, entry.reference, kind);
            if (question) candidates.push({ ...question, entity: key });
        }
        if (!candidates.length) continue;
        blanks.push(...candidates);

        if (clue.length >= 14 && clue.length <= 150) {
            const source = clue.includes(name)
                ? clue
                : `${isPlace ? '這是哪個地點？' : '這是哪位人物？'}${clue}`;
            const question = makeBlank(source, name, labels, candidates[0].reference, `${kind}-clue`);
            if (question) clues.push({ ...question, entity: key });
            else if (!source.includes(name)) {
                const wrong = getDistractors(source, name, labels, candidates[0].reference);
                if (wrong.length >= 3) clues.push({
                    kind: `${kind}-clue`, reference: candidates[0].reference, answer: name, wrong,
                    prompt: source, explanation: `答案是「${name}」。${clue}`, entity: key
                });
            }
        }
    }
    const balanceByBook = items => takeBalanced(groupBy(items, item => item.reference.book)
        .map(bookItems => takeBalanced(groupBy(bookItems, item => item.answer), QUIZ_SECTION_SIZE)), QUIZ_SECTION_SIZE);
    return { blanks: balanceByBook(blanks), clues: balanceByBook(clues) };
}

export function buildBibleQuizBanks(bible, bookRows, locationRows, familyRows, getBookId) {
    const names = new Map();
    const verses = new Map();
    const chapterQuestions = [];
    const wordQuestions = new Map(SPIRITUAL_WORDS.flat().map(word => [word, []]));
    const rowsById = new Map(bookRows.map(row => [getBookId(row.CNname), row]));
    const books = bible.map(book => {
        const row = rowsById.get(book.id);
        if (!row) throw new Error(`Missing quiz book metadata: ${book.id}`);
        return { ...book, row };
    });

    for (const { chapters, row } of books) {
        const book = row.CNname.trim();
        names.set(book, book);
        names.set(row.books.trim(), book);
        chapters.forEach((texts, chapterIndex) => {
            const chapter = chapterIndex + 1;
            texts.forEach((text, verseIndex) => {
                const verse = verseIndex + 1;
                const reference = { book, chapter, verse };
                verses.set(`${book}:${chapter}:${verse}`, { text, reference });
                if (text.length < 12 || text.length > 85) return;
                for (const group of SPIRITUAL_WORDS) {
                    for (const word of group) {
                        const question = makeBlank(text, word, group, reference, 'spiritual');
                        if (question) wordQuestions.get(word).push(question);
                    }
                }
            });
            const summary = row[`Chapter ${chapter}`]?.match(/概述：\s*([^\r\n]+)/)?.[1]?.trim();
            if (summary?.length >= 16) {
                const answer = `${book} 第 ${chapter} 章`;
                const wrong = books.filter(other => other.row !== row && other.chapters.length >= chapter)
                    .map(other => `${other.row.CNname.trim()} 第 ${chapter} 章`);
                if (wrong.length >= 3) chapterQuestions.push({
                    kind: 'chapter', reference: { book, chapter, verse: 1 }, answer, wrong,
                    prompt: `這段概述出自哪一章？${summary.replaceAll(book, BLANK)}`,
                    explanation: `出自「${answer}」。${summary}`
                });
            }
        });
    }

    const places = collectEntityQuestions(locationRows, names, verses, 'place');
    const people = collectEntityQuestions(familyRows, names, verses, 'person');
    const usedPrompts = new Set();
    const scripture = [
        ...takeBalanced([...wordQuestions.values()].map(items =>
            takeBalanced(groupBy(items, item => item.reference.book), 200)), 200, usedPrompts),
        ...takeBalanced([places.blanks], 100, usedPrompts),
        ...takeBalanced([people.blanks], 100, usedPrompts),
        ...takeBalanced(groupBy(chapterQuestions, item => item.reference.book), 100, usedPrompts)
    ];
    return {
        scripture,
        geo: takeBalanced([places.blanks, places.clues], QUIZ_SECTION_SIZE, usedPrompts),
        figure: takeBalanced([people.blanks, people.clues], QUIZ_SECTION_SIZE, usedPrompts)
    };
}
