import { execFileSync } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceDirectory = path.join(os.tmpdir(), 'mapbible-strongs-sources');
const openGntDirectory = path.join(sourceDirectory, 'opengnt-base');
const openGntCsv = path.join(openGntDirectory, 'OpenGNT_version3_3.csv');
const openGntZip = path.join(sourceDirectory, 'OpenGNT_BASE_TEXT.zip');
const stepBaseUrl = 'https://raw.githubusercontent.com/STEPBible/STEPBible-Data/master/';
const sourceFiles = [
    {
        localName: '0-TAHOT Gen-Deu - Translators Amalgamated Hebrew OT - STEPBible.org CC BY.txt',
        remoteName: 'TAHOT Gen-Deu - Translators Amalgamated Hebrew OT - STEPBible.org CC BY.txt',
        directory: 'Translators Amalgamated OT+NT'
    },
    {
        localName: '1-TAHOT Jos-Est - Translators Amalgamated Hebrew OT - STEPBible.org CC BY.txt',
        remoteName: 'TAHOT Jos-Est - Translators Amalgamated Hebrew OT - STEPBible.org CC BY.txt',
        directory: 'Translators Amalgamated OT+NT'
    },
    {
        localName: '2-TAHOT Job-Sng - Translators Amalgamated Hebrew OT - STEPBible.org CC BY.txt',
        remoteName: 'TAHOT Job-Sng - Translators Amalgamated Hebrew OT - STEPBible.org CC BY.txt',
        directory: 'Translators Amalgamated OT+NT'
    },
    {
        localName: '3-TAHOT Isa-Mal - Translators Amalgamated Hebrew OT - STEPBible.org CC BY.txt',
        remoteName: 'TAHOT Isa-Mal - Translators Amalgamated Hebrew OT - STEPBible.org CC BY.txt',
        directory: 'Translators Amalgamated OT+NT'
    },
    {
        localName: '6-TBESH - Translators Brief lexicon of Extended Strongs for Hebrew - STEPBible.org CC BY.txt',
        remoteName: 'TBESH - Translators Brief lexicon of Extended Strongs for Hebrew - STEPBible.org CC BY.txt',
        directory: 'Lexicons'
    }
];
const hebrewBookIds = {
    Gen: 'gn', Exo: 'ex', Lev: 'lv', Num: 'nm', Deu: 'dt',
    Jos: 'js', Jdg: 'jud', Rut: 'rt', '1Sa': '1sm', '2Sa': '2sm',
    '1Ki': '1kgs', '2Ki': '2kgs', '1Ch': '1ch', '2Ch': '2ch',
    Ezr: 'ezr', Neh: 'ne', Est: 'et', Job: 'job', Psa: 'ps',
    Pro: 'prv', Ecc: 'ec', Sng: 'so', Isa: 'is', Jer: 'jr',
    Lam: 'lm', Ezk: 'ez', Dan: 'dn', Hos: 'ho', Joe: 'jl',
    Amo: 'am', Oba: 'ob', Jon: 'jn', Mic: 'mi', Nah: 'na',
    Hab: 'hk', Zep: 'zp', Hag: 'hg', Zec: 'zc', Mal: 'ml'
};
const initialTraditionalChineseGlosses = {
    'abundance': '豐盛',
    'beginning': '起初；開端',
    'book': '書卷',
    'darkness': '黑暗',
    'earth': '地；大地',
    'end': '末了；結束',
    'face: surface': '面；表面',
    'first: beginning': '起初；開端',
    'food': '食物',
    'formlessness': '空虛；無形',
    'gift': '禮物；恩賜',
    'God': '神',
    'heaven': '天；天空',
    'light': '光',
    'land: country/planet': '土地；國家；大地',
    '[Obj.]': '受詞標記',
    'upon': '在……上；於',
    'to be': '是；成為',
    'to bind': '捆綁',
    'to break': '打破',
    'to burn': '燃燒',
    'to cease': '停止',
    'to cover': '遮蓋',
    'to create': '創造',
    'to destroy': '毀滅',
    'to divide': '分開',
    'to dwell': '居住',
    'to gather': '聚集',
    'to mock': '嘲笑',
    'to shine': '照耀',
    'to shake': '搖動',
    'to spread': '展開；傳播',
    'wall': '城牆；牆',
    'youth': '年少；青年',
    'void': '空無'
};

async function fileExists(filePath) {
    try {
        return (await stat(filePath)).isFile();
    } catch {
        return false;
    }
}

async function downloadFile(url, destination) {
    const response = await fetch(url);
    if (!response.ok || !response.body) {
        throw new Error(`Failed to download source data (${response.status}): ${url}`);
    }

    await mkdir(path.dirname(destination), { recursive: true });
    await pipeline(Readable.fromWeb(response.body), createWriteStream(destination));
}

async function ensureSourceFiles() {
    await mkdir(sourceDirectory, { recursive: true });
    for (const source of sourceFiles) {
        const destination = path.join(sourceDirectory, source.localName);
        if (await fileExists(destination)) continue;

        const url = new URL(
            `${encodeURIComponent(source.directory)}/${encodeURIComponent(source.remoteName)}`,
            stepBaseUrl
        );
        await downloadFile(url, destination);
    }

    if (await fileExists(openGntCsv)) return;
    if (!(await fileExists(openGntZip))) {
        await downloadFile(
            'https://raw.githubusercontent.com/eliranwong/OpenGNT/master/OpenGNT_BASE_TEXT.zip',
            openGntZip
        );
    }

    await mkdir(openGntDirectory, { recursive: true });
    if (process.platform === 'win32') {
        execFileSync('powershell.exe', [
            '-NoProfile',
            '-Command',
            `Expand-Archive -LiteralPath '${openGntZip.replaceAll("'", "''")}' -DestinationPath '${openGntDirectory.replaceAll("'", "''")}' -Force`
        ], { stdio: 'inherit' });
    } else {
        execFileSync('unzip', ['-q', '-o', openGntZip, '-d', openGntDirectory], { stdio: 'inherit' });
    }
}

function normalizeWord(value) {
    return String(value || '')
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]/gu, '');
}

function normalizeStrongId(value) {
    const match = String(value || '').match(/([HG])0*(\d{1,5})([A-Z]?)/i);
    if (!match) return null;
    return `${match[1].toUpperCase()}${Number(match[2])}${match[3].toUpperCase()}`;
}

function parseOpenGntCell(value) {
    return String(value || '')
        .replace(/^\u3014/u, '')
        .replace(/\u3015$/u, '')
        .split('\uFF5C');
}

function alignVerseWords(displayText, taggedWords, splitHebrewHyphens = false) {
    const displayWords = String(displayText || '').split(/\s+/u).filter(Boolean);
    const displayParts = displayWords.flatMap((word, wordIndex) => {
        const segments = splitHebrewHyphens ? word.split(/[?־]/u) : [word];
        return segments
            .map(normalizeWord)
            .filter(Boolean)
            .map(text => ({ text, wordIndex }));
    });
    const result = displayWords.map(() => new Set());
    const rows = taggedWords.filter(word => word.text);
    const scores = Array.from({ length: rows.length + 1 }, () => new Uint16Array(displayParts.length + 1));

    for (let rowIndex = rows.length - 1; rowIndex >= 0; rowIndex--) {
        for (let partIndex = displayParts.length - 1; partIndex >= 0; partIndex--) {
            scores[rowIndex][partIndex] = rows[rowIndex].text === displayParts[partIndex].text
                ? scores[rowIndex + 1][partIndex + 1] + 1
                : Math.max(scores[rowIndex + 1][partIndex], scores[rowIndex][partIndex + 1]);
        }
    }

    let matchedParts = 0;
    let rowIndex = 0;
    let partIndex = 0;
    while (rowIndex < rows.length && partIndex < displayParts.length) {
        if (rows[rowIndex].text === displayParts[partIndex].text) {
            matchedParts++;
            if (rows[rowIndex].strong) {
                result[displayParts[partIndex].wordIndex].add(rows[rowIndex].strong);
            }
            rowIndex++;
            partIndex++;
        } else if (scores[rowIndex + 1][partIndex] >= scores[rowIndex][partIndex + 1]) {
            rowIndex++;
        } else {
            partIndex++;
        }
    }

    return {
        words: result.map(ids => [...ids]),
        matchedParts,
        totalParts: displayParts.length
    };
}

async function loadBibleJson(fileName) {
    return JSON.parse(await readFile(path.join(projectRoot, 'json', fileName), 'utf8'));
}

function createWordMap(books) {
    return Object.fromEntries(books.map(book => [
        book.id,
        book.chapters.map(chapter => chapter.map(text => String(text || '').split(/\s+/u).filter(Boolean).map(() => null)))
    ]));
}

function countBibleWords(books) {
    let count = 0;
    for (const book of books) {
        for (const chapter of book.chapters) {
            for (const verse of chapter) {
                count += String(verse || '').split(/\s+/u).filter(Boolean).length;
            }
        }
    }
    return count;
}

function setWordMapVerse(wordMap, bookId, chapterIndex, verseIndex, words) {
    const verse = wordMap[bookId]?.[chapterIndex]?.[verseIndex];
    if (!verse) return;
    wordMap[bookId][chapterIndex][verseIndex] = words.map(ids => ids.length ? ids : null);
}

function addLexiconEntry(entries, strongId, entry) {
    if (!strongId || !entry.lemma || !entry.gloss) return;
    if (!entries[strongId]) entries[strongId] = { strongId, ...entry };
}

function addHebrewLexicon(entries, line) {
    const columns = line.replace(/^\uFEFF/u, '').split('\t');
    const eStrong = normalizeStrongId(columns[0]);
    const dStrong = normalizeStrongId(columns[1]);
    const lemma = columns[3]?.trim();
    const transliteration = columns[4]?.trim();
    const gloss = columns[6]?.trim();
    if (!eStrong || !dStrong || !lemma || !gloss) return;

    const entry = {
        language: 'hebrew',
        lemma,
        transliteration: transliteration || '',
        gloss
    };
    addLexiconEntry(entries, dStrong, entry);
    addLexiconEntry(entries, eStrong, entry);
}

async function buildHebrewWordMap(hebrewBooks, lexiconEntries) {
    const wordMap = createWordMap(hebrewBooks);
    const taggedVerses = new Map();
    const totalWords = countBibleWords(hebrewBooks);
    let mappedWords = 0;
    let matchedParts = 0;
    let totalParts = 0;

    for (const source of sourceFiles.filter(item => item.remoteName.startsWith('TAHOT '))) {
        const text = await readFile(path.join(sourceDirectory, source.localName), 'utf8');
        for (const line of text.split(/\r?\n/u)) {
            const columns = line.split('\t');
            const reference = columns[0]?.match(/^([A-Za-z0-9]+)\.(\d+)\.(\d+)#(\d+)=/u);
            const bookId = reference && hebrewBookIds[reference[1]];
            if (!bookId) continue;

            const key = `${bookId}:${Number(reference[2]) - 1}:${Number(reference[3]) - 1}`;
            const surface = normalizeWord((columns[1] || '').split('\\')[0]);
            const strong = normalizeStrongId((columns[8] || '').match(/H\d{4,5}[A-Z]?/u)?.[0]);
            if (!taggedVerses.has(key)) taggedVerses.set(key, []);
            taggedVerses.get(key).push({
                order: Number(reference[4]),
                text: surface,
                strong
            });
        }
    }

    for (const [key, words] of taggedVerses) {
        words.sort((left, right) => left.order - right.order);
        const [bookId, chapterIndex, verseIndex] = key.split(':');
        const displayText = hebrewBooks
            .find(book => book.id === bookId)
            ?.chapters?.[Number(chapterIndex)]?.[Number(verseIndex)];
        if (typeof displayText !== 'string') continue;

        const aligned = alignVerseWords(displayText, words, true);
        const verifiedWords = aligned.words.map(ids => ids.filter(id => lexiconEntries[id]));
        mappedWords += verifiedWords.filter(ids => ids.length).length;
        matchedParts += aligned.matchedParts;
        totalParts += aligned.totalParts;
        setWordMapVerse(wordMap, bookId, Number(chapterIndex), Number(verseIndex), verifiedWords);
    }

    return {
        wordMap: { formatVersion: 1, books: wordMap },
        totalWords,
        mappedWords,
        matchedParts,
        totalParts
    };
}

async function buildGreekWordMap(greekBooks, lexiconEntries) {
    const wordMap = createWordMap(greekBooks);
    const taggedVerses = new Map();
    const lines = (await readFile(openGntCsv, 'utf8')).split(/\r?\n/u);
    const totalWords = countBibleWords(greekBooks);
    let mappedWords = 0;
    let matchedParts = 0;
    let totalParts = 0;

    for (const line of lines.slice(1)) {
        const columns = line.split('\t');
        const reference = parseOpenGntCell(columns[6]);
        const word = parseOpenGntCell(columns[7]);
        const bookIndex = Number(reference[0]) - 40;
        const bookId = greekBooks[bookIndex]?.id;
        const chapterIndex = Number(reference[1]) - 1;
        const verseIndex = Number(reference[2]) - 1;
        if (!bookId || !Number.isInteger(chapterIndex) || !Number.isInteger(verseIndex)) continue;

        const key = `${bookId}:${chapterIndex}:${verseIndex}`;
        const strong = normalizeStrongId(word[5]);
        const strongId = word[5]?.match(/[G]\d{1,5}[A-Z]?/u)?.[0];
        const fields = parseOpenGntCell(columns[9]);
        const gloss = parseOpenGntCell(columns[10])[0]?.trim();
        addLexiconEntry(lexiconEntries, strong, {
            language: 'greek',
            lemma: word[3]?.trim() || word[2]?.trim(),
            transliteration: fields[1]?.trim() || fields[0]?.trim() || '',
            gloss
        });

        if (!taggedVerses.has(key)) taggedVerses.set(key, []);
        taggedVerses.get(key).push({
            text: normalizeWord(word[2]),
            strong: normalizeStrongId(strongId)
        });
    }

    for (const [key, words] of taggedVerses) {
        const [bookId, chapterIndex, verseIndex] = key.split(':');
        const displayText = greekBooks
            .find(book => book.id === bookId)
            ?.chapters?.[Number(chapterIndex)]?.[Number(verseIndex)];
        if (typeof displayText !== 'string') continue;

        const aligned = alignVerseWords(displayText, words);
        const verifiedWords = aligned.words.map(ids => ids.filter(id => lexiconEntries[id]));
        mappedWords += verifiedWords.filter(ids => ids.length).length;
        matchedParts += aligned.matchedParts;
        totalParts += aligned.totalParts;
        setWordMapVerse(wordMap, bookId, Number(chapterIndex), Number(verseIndex), verifiedWords);
    }

    for (const book of greekBooks) {
        for (let chapterIndex = 0; chapterIndex < book.chapters.length; chapterIndex++) {
            for (let verseIndex = 0; verseIndex < book.chapters[chapterIndex].length; verseIndex++) {
                const text = book.chapters[chapterIndex][verseIndex];
                if (!text) continue;
                const words = wordMap[book.id][chapterIndex][verseIndex];
                if (words.some(word => word === null)) {
                    throw new Error(`OpenGNT word alignment is incomplete at ${book.id} ${chapterIndex + 1}:${verseIndex + 1}`);
                }
            }
        }
    }

    return {
        wordMap: { formatVersion: 1, books: wordMap },
        totalWords,
        mappedWords,
        matchedParts,
        totalParts
    };
}

function retainKnownLexiconEntries(wordMap, lexiconEntries) {
    for (const chapters of Object.values(wordMap.books)) {
        for (const verses of chapters) {
            for (let verseIndex = 0; verseIndex < verses.length; verseIndex++) {
                verses[verseIndex] = verses[verseIndex]
                    ?.map(ids => ids?.filter(id => lexiconEntries[id]) || null)
                    .map(ids => ids?.length ? ids : null) || [];
            }
        }
    }
}

function collectUsedLexiconEntries(wordMaps, lexiconEntries) {
    const usedIds = new Set();
    for (const wordMap of wordMaps) {
        for (const chapters of Object.values(wordMap.books)) {
            for (const verses of chapters) {
                for (const word of verses.flat()) {
                    if (word) word.forEach(id => usedIds.add(id));
                }
            }
        }
    }

    return Object.fromEntries([...usedIds].map(id => [id, lexiconEntries[id]]));
}

function buildStrongTranslationEntries(lexiconEntries, existingTranslations) {
    return Object.fromEntries(Object.entries(lexiconEntries).map(([strongId, entry]) => {
        const gloss = entry.gloss.trim();
        const previous = existingTranslations[strongId];
        const zhHant = previous?.gloss === gloss && typeof previous.zhHant === 'string'
            ? previous.zhHant.trim()
            : initialTraditionalChineseGlosses[gloss] || '';
        return [strongId, {
            gloss,
            zhHant,
            status: zhHant ? 'translated' : 'needs-translation'
        }];
    }));
}

await ensureSourceFiles();

const hebrewBooks = await loadBibleJson('wlc.json');
const greekBooks = await loadBibleJson('ognt.json');
const lexiconEntries = Object.create(null);
const hebrewLexiconFile = sourceFiles.find(source => source.remoteName.startsWith('TBESH '));
const hebrewLexiconText = await readFile(path.join(sourceDirectory, hebrewLexiconFile.localName), 'utf8');
for (const line of hebrewLexiconText.split(/\r?\n/u)) {
    addHebrewLexicon(lexiconEntries, line);
}

const hebrew = await buildHebrewWordMap(hebrewBooks, lexiconEntries);
const greek = await buildGreekWordMap(greekBooks, lexiconEntries);
retainKnownLexiconEntries(hebrew.wordMap, lexiconEntries);
retainKnownLexiconEntries(greek.wordMap, lexiconEntries);
const usedLexiconEntries = collectUsedLexiconEntries(
    [hebrew.wordMap, greek.wordMap],
    lexiconEntries
);

const jsonDirectory = path.join(projectRoot, 'json');
await mkdir(jsonDirectory, { recursive: true });
const translationFile = path.join(jsonDirectory, 'translation.json');
let existingTranslations = {};
if (await fileExists(translationFile)) {
    const previousData = JSON.parse(await readFile(translationFile, 'utf8'));
    if (previousData.formatVersion !== 1 || !previousData.entries || typeof previousData.entries !== 'object') {
        throw new Error('Invalid existing Strong translation catalog');
    }
    existingTranslations = previousData.entries;
}
const translations = {
    formatVersion: 1,
    language: 'zh-Hant',
    entries: buildStrongTranslationEntries(usedLexiconEntries, existingTranslations)
};
await Promise.all([
    writeFile(path.join(jsonDirectory, 'wlc-strongs-map.json'), `${JSON.stringify(hebrew.wordMap)}\n`),
    writeFile(path.join(jsonDirectory, 'ognt-strongs-map.json'), `${JSON.stringify(greek.wordMap)}\n`),
    writeFile(path.join(jsonDirectory, 'strongs-lexicon.json'), `${JSON.stringify({
        formatVersion: 1,
        entries: usedLexiconEntries
    })}\n`),
    writeFile(translationFile, `${JSON.stringify(translations)}\n`)
]);

console.log(`Hebrew: ${hebrew.mappedWords}/${hebrew.totalWords} WLC words have verified Strong entries; ${Math.round(hebrew.matchedParts / Math.max(hebrew.totalParts, 1) * 1000) / 10}% surface-form alignment.`);
console.log(`Greek: ${greek.mappedWords}/${greek.totalWords} OpenGNT words have verified Strong entries; ${Math.round(greek.matchedParts / Math.max(greek.totalParts, 1) * 1000) / 10}% surface-form alignment.`);
console.log(`Strong dictionary entries: ${Object.keys(usedLexiconEntries).length}.`);
console.log(`Traditional Chinese Strong glosses: ${Object.values(translations.entries).filter(entry => entry.status === 'translated').length}/${Object.keys(translations.entries).length} translated.`);
