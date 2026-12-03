import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import Papa from 'papaparse';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readProjectFile(relativePath) {
    return fs.readFileSync(path.join(projectRoot, relativePath), 'utf8');
}

function createReadingProgressSandbox(savedProgress = null) {
    const storedValues = new Map(
        savedProgress ? [['mapbible-reading-progress', JSON.stringify(savedProgress)]] : []
    );
    const nodes = new Map();
    const writes = [];
    const dispatchedEvents = [];
    const createNode = () => ({
        textContent: '',
        disabled: false,
        hidden: false,
        style: {},
        dataset: {},
        children: [],
        nextElementSibling: { textContent: '' },
        classList: {
            add() {},
            remove() {},
            toggle() {}
        },
        setAttribute() {},
        replaceChildren(...children) {
            this.children = children;
        },
        appendChild(child) {
            this.children.push(child);
        },
        append(...children) {
            this.children.push(...children);
        }
    });
    const document = {
        addEventListener() {},
        getElementById(id) {
            if (!nodes.has(id)) nodes.set(id, createNode());
            return nodes.get(id);
        },
        querySelector() {
            return createNode();
        },
        createElement() {
            return createNode();
        }
    };
    const sandbox = {
        document,
        CustomEvent: class {
            constructor(type, options = {}) {
                this.type = type;
                this.detail = options.detail;
            }
        },
        window: {
            setTimeout() { return 1; },
            clearTimeout() {},
            requestAnimationFrame: callback => callback(),
            dispatchEvent(event) {
                dispatchedEvents.push(event);
            }
        },
        localStorage: {
            getItem(key) {
                return storedValues.get(key) || null;
            },
            setItem(key, value) {
                writes.push([key, value]);
                storedValues.set(key, value);
            },
            removeItem(key) {
                storedValues.delete(key);
            }
        },
        console
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/reading-progress.js')}
        globalThis.testLoadReadingProgress = loadReadingProgress;
        globalThis.testGrantChapterRewards = grantChapterRewards;
        globalThis.testParseBibleOutline = parseBibleOutline;
        globalThis.testBuildBibleAchievements = buildBibleAchievements;
        globalThis.testPrepareGenesisAchievements = outline => {
            BIBLE_ACHIEVEMENTS = parseBibleOutline('創世記', outline);
            achievementDefinitionsLoaded = true;
        };
        globalThis.testSetBibleChapterRead = setBibleChapterRead;
        globalThis.testSetBibleReadingProgress = setBibleReadingProgress;
        globalThis.testAdvanceAchievementToast = () => {
            achievementToastVisible = false;
            showNextAchievementToast();
        };
        globalThis.testGetAchievementToastQueue = () =>
            achievementToastQueue.map(achievement => achievement.title);
        globalThis.testUpgradeHouse = upgradeHouse;
        globalThis.testRecruitVillager = recruitVillager;
        globalThis.testRenderHouse = renderHouse;`,
        sandbox
    );
    return { sandbox, nodes, writes, dispatchedEvents };
}

test('local script references resolve with exact filename casing', () => {
    const html = readProjectFile('index.html');
    const scriptPaths = Array.from(html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi), match => match[1]);
    const localScriptPaths = scriptPaths.filter(src => !/^https?:\/\//i.test(src));

    for (const scriptPath of localScriptPaths) {
        const relativePath = scriptPath.replace(/^\/+/, '');
        const existsInProject = fs.existsSync(path.join(projectRoot, relativePath));
        const existsInPublic = fs.existsSync(path.join(projectRoot, 'public', relativePath));
        assert.ok(existsInProject || existsInPublic, `${scriptPath} must exist`);
    }

    const rootJavaScript = fs.readdirSync(projectRoot)
        .filter(file => file.endsWith('.js') && file !== 'eslint.config.js');
    assert.deepEqual(rootJavaScript.sort(), ['postcss.config.js', 'tailwind.config.js']);
    assert.ok(html.includes('href="asset/favicon.ico"'));
    assert.ok(html.includes('href="asset/favicon.png"'));
    assert.ok(html.includes('/asset/og-image.jpg'));
    assert.doesNotMatch(html, /cdnjs\.cloudflare\.com\/ajax\/libs\/PapaParse/);
    assert.ok(html.includes('src="/src/register-service-worker.js"'));
    const serviceWorkerRegistration = readProjectFile('src/register-service-worker.js');
    assert.ok(serviceWorkerRegistration.includes('import.meta.env?.PROD === true'));
    assert.ok(serviceWorkerRegistration.includes("register('/service-worker.js', { scope: '/' })"));
    assert.ok(serviceWorkerRegistration.includes("getRegistration('/')"));
    assert.equal(fs.existsSync(path.join(projectRoot, 'public', 'service-worker.js')), true);
    assert.equal(fs.existsSync(path.join(projectRoot, 'src', 'service-worker.js')), false);
    assert.equal(fs.existsSync(path.join(projectRoot, 'src', 'sw', 'service-worker.ts')), false);
});

test('the production service worker keeps offline downloads optional and precaches reference snapshots', () => {
    const worker = readProjectFile('public/service-worker.js');
    const requiredAssetsDeclaration = worker.match(/const REQUIRED_ASSETS = \[([\s\S]*?)\];/);
    assert.ok(requiredAssetsDeclaration, 'REQUIRED_ASSETS should be declared');
    const preCachedTranslationsDeclaration = worker.match(/const PRE_CACHED_TRANSLATIONS = \[([\s\S]*?)\];/);
    assert.ok(preCachedTranslationsDeclaration, 'PRE_CACHED_TRANSLATIONS should be declared');
    const preCachedReferenceDeclaration = worker.match(/const PRE_CACHED_REFERENCE_DATA = \[([\s\S]*?)\];/);
    assert.ok(preCachedReferenceDeclaration, 'PRE_CACHED_REFERENCE_DATA should be declared');
    const preCachedMapDeclaration = worker.match(/const PRE_CACHED_MAP_DATA = \[([\s\S]*?)\];/);
    assert.ok(preCachedMapDeclaration, 'PRE_CACHED_MAP_DATA should be declared');
    const optionalOfflineDeclaration = worker.match(/const PRE_CACHED_OFFLINE_ASSETS = \[([\s\S]*?)\];/);
    assert.ok(optionalOfflineDeclaration, 'PRE_CACHED_OFFLINE_ASSETS should be declared');

    const preCachedTranslations = Array.from(
        preCachedTranslationsDeclaration[1].matchAll(/["']([^"']+)["']/g),
        match => match[1]
    );
    const preCachedReferenceData = Array.from(
        preCachedReferenceDeclaration[1].matchAll(/["']([^"']+)["']/g),
        match => match[1]
    );
    const preCachedMapData = Array.from(
        preCachedMapDeclaration[1].matchAll(/["']([^"']+)["']/g),
        match => match[1]
    );
    const optionalOfflineAssets = Array.from(
        optionalOfflineDeclaration[1].matchAll(/["']([^"']+)["']/g),
        match => match[1]
    );
    const requiredAssets = Array.from(
        requiredAssetsDeclaration[1].matchAll(/["']([^"']+)["']/g),
        match => match[1]
    );
    for (const asset of [...requiredAssets, ...preCachedTranslations, ...preCachedReferenceData, ...preCachedMapData]) {
        const relativePath = asset === '/' ? 'index.html' : asset.replace(/^\/+/, '');
        const existsInProject = fs.existsSync(path.join(projectRoot, relativePath));
        const existsInPublic = fs.existsSync(path.join(projectRoot, 'public', relativePath));
        assert.ok(existsInProject || existsInPublic, `${asset} must exist in the build inputs`);
    }

    assert.deepEqual(preCachedTranslations, ['/json/cuv.json', '/json/kjv.json']);
    assert.deepEqual(preCachedReferenceData, [
        '/data/locations.csv',
        '/data/journeys.csv',
        '/data/family.csv',
        '/data/geo.csv',
        '/data/bible.csv'
    ]);
    assert.deepEqual(preCachedMapData, [
        '/data/natural-earth-50m-countries.geojson',
        '/data/natural-earth-10m-biblical-region.geojson',
        '/data/geo-timeline.geojson'
    ]);
    assert.deepEqual(optionalOfflineAssets, ['/json/cuv.json', '/json/kjv.json']);
    assert.ok(worker.includes('...PRE_CACHED_MAP_DATA'));
    assert.ok(!requiredAssets.includes('/json/cuv.json'));
    assert.ok(!requiredAssets.includes('/json/kjv.json'));
    assert.ok(!requiredAssets.includes('/data/natural-earth-50m-countries.geojson'));
    assert.ok(!requiredAssets.includes('/data/natural-earth-10m-biblical-region.geojson'));
    assert.ok(worker.includes('PRE_CACHED_DATA.includes(asset) ? dataCache : appCache'));
    assert.ok(worker.includes('tile\\.openstreetmap'));
    assert.ok(worker.includes("const BUILD_ID = '__BUILD_ID__';"));
    assert.ok(worker.includes("const APP_CACHE = `${CACHE_PREFIX}app-${BUILD_ID}`;"));
    assert.ok(worker.includes("const DATA_CACHE = `${CACHE_PREFIX}data-${BUILD_ID}`;"));
    assert.ok(worker.includes("event.data?.type !== 'SET_OFFLINE_ACCESS'"));
    assert.ok(worker.includes('.then(removeOfflineAccessAssets)'));
});

test('a failed Service Worker update leaves the previous build cache untouched', async () => {
    const workerSource = readProjectFile('public/service-worker.js');
    const stores = new Map();
    const origin = 'https://mapbible.test';

    function createWorker(buildId, failAt) {
        const listeners = {};
        const cacheStorage = {
            async open(name) {
                if (!stores.has(name)) stores.set(name, new Map());
                const store = stores.get(name);
                return {
                    async put(request, response) {
                        const key = typeof request === 'string' ? request : request.url;
                        store.set(key, response.clone());
                    },
                    async match(request) {
                        const key = typeof request === 'string' ? request : request.url;
                        return store.get(key)?.clone() || null;
                    }
                };
            },
            async keys() {
                return [...stores.keys()];
            },
            async delete(name) {
                return stores.delete(name);
            }
        };
        const sandbox = {
            URL,
            Request,
            Response,
            caches: cacheStorage,
            console: { warn() {} },
            fetch: async (request) => {
                const url = new URL(typeof request === 'string' ? request : request.url, origin);
                if (url.pathname === failAt) return new Response('failed', { status: 503 });
                return new Response(url.pathname === '/index.html' ? '<html></html>' : `asset:${url.pathname}`);
            },
            self: {
                location: { origin },
                addEventListener(type, listener) {
                    listeners[type] = listener;
                },
                async skipWaiting() {},
                clients: { async claim() {} }
            }
        };

        vm.runInNewContext(
            `${workerSource.replace("'__BUILD_ID__'", JSON.stringify(buildId))}\nglobalThis.testCacheNames = [APP_CACHE, DATA_CACHE];`,
            sandbox
        );

        return { listeners, sandbox };
    }

    async function install(worker) {
        let pendingInstall;
        worker.listeners.install({
            waitUntil(promise) {
                pendingInstall = promise;
            }
        });
        await pendingInstall;
    }

    const firstBuild = createWorker('build-a', null);
    await install(firstBuild);
    const [oldAppCache, oldDataCache] = firstBuild.sandbox.testCacheNames;
    const oldHtml = await stores.get(oldAppCache).get('/index.html').clone().text();

    const failedUpdate = createWorker('build-b', '/data/journeys.csv');
    await assert.rejects(install(failedUpdate), /Failed to precache \/data\/journeys\.csv/);
    assert.equal(await stores.get(oldAppCache).get('/index.html').clone().text(), oldHtml);
    assert.ok(stores.has(oldDataCache), 'the active build data cache should remain available');
});

test('all packaged Bible translations parse and contain 66 books', () => {
    for (const version of ['bbe', 'cuv', 'kjv', 'ncv']) {
        const books = JSON.parse(readProjectFile(`json/${version}.json`).replace(/^\uFEFF/, ''));
        assert.equal(books.length, 66, `${version} should contain 66 books`);
        assert.ok(books.every(book => Array.isArray(book.chapters)), `${version} chapters should be arrays`);
    }
});

test('Bible book picker filters all 66 books by testament', () => {
    const bookSelection = { innerHTML: '' };
    const sandbox = {
        bookSelection,
        document: {
            addEventListener() {},
            getElementById(id) {
                return id === 'menuBookSelection' ? bookSelection : null;
            }
        },
        window: { addEventListener() {} },
        navigator: {},
        console,
        setTimeout,
        clearTimeout
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/bible.js')}
        globalThis.testRenderBibleBooks = testament => {
            activeBibleTestament = testament;
            renderBookList();
            return bookSelection.innerHTML;
        };`,
        sandbox
    );

    const oldTestament = sandbox.testRenderBibleBooks('OT');
    const newTestament = sandbox.testRenderBibleBooks('NT');

    assert.equal(Array.from(oldTestament.matchAll(/onclick="selectBook\('/g)).length, 39);
    assert.equal(Array.from(newTestament.matchAll(/onclick="selectBook\('/g)).length, 27);
    assert.match(oldTestament, /創世記/);
    assert.doesNotMatch(oldTestament, /馬太福音/);
    assert.match(newTestament, /馬太福音/);
    assert.doesNotMatch(newTestament, /創世記/);
});

test('Bible information snapshot contains 66 book mappings and the full information schema', () => {
    const parsed = Papa.parse(readProjectFile('public/data/bible.csv'), {
        header: true,
        skipEmptyLines: 'greedy'
    });
    const bookFields = [
        'books',
        'CNname',
        'BookSummary',
        'Background',
        'Outline',
        'KeyThemes',
        'Author',
        'DateWritten',
        'Audience',
        'Source'
    ];
    const expectedHeaders = [
        ...bookFields,
        ...Array.from({ length: 150 }, (_, index) => `Chapter ${index + 1}`)
    ];
    assert.deepEqual(parsed.meta.fields, expectedHeaders);
    assert.equal(parsed.errors.length, 0);
    assert.equal(parsed.data.length, 66);
    assert.ok(parsed.data.every(row => row.books && row.CNname));
    assert.equal(new Set(parsed.data.map(row => row.books)).size, 66);
    assert.equal(new Set(parsed.data.map(row => row.CNname)).size, 66);
    const genesis = parsed.data.find(row => row.books === '創');
    assert.equal(genesis?.CNname, '創世記');
    assert.ok(genesis?.BookSummary?.trim());
    for (let chapter = 1; chapter <= 50; chapter += 1) {
        assert.ok(genesis?.[`Chapter ${chapter}`]?.trim(), `Genesis chapter ${chapter} should have a summary`);
        assert.ok(
            genesis[`Chapter ${chapter}`].includes(`創世記${chapter}:`),
            `Genesis chapter ${chapter} should include a Scripture reference`
        );
    }
    assert.equal(genesis?.['Chapter 51'], '');
    assert.equal(genesis?.['Chapter 150'], '');
});

test('Bible helper retrieves matching local summaries with chapter references', async () => {
    const sandbox = {
        window: {},
        document: { addEventListener() {} }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/bible-chatbot.js')}
        globalThis.testSearchBibleSummaries = searchBibleSummaries;
        globalThis.testFindChatBibleReference = findChatBibleReference;
        globalThis.testIsDirectChatBibleReference = isDirectChatBibleReference;`,
        sandbox
    );
    sandbox.loadBibleInformationRows = async () => [
        {
            CNname: '創世記',
            BookSummary: '創世記描述創造與以色列祖先。',
            KeyThemes: '創造與立約',
            'Chapter 1': '概述：上帝創造天地與生命。\n分段大綱：\n創世記1:1-31｜創造天地與生命。'
        },
        {
            CNname: '創世記',
            'Chapter 37': '概述：約瑟遭兄長嫉妒並被賣到埃及。\n分段大綱：\n創世記37:12-28｜約瑟被賣往埃及。'
        },
        {
            CNname: '馬太福音',
            'Chapter 6': '概述：耶穌教導門徒禱告並談到憂慮。\n分段大綱：\n馬太福音6:5-15｜耶穌教導門徒禱告。'
        },
        {
            CNname: '出埃及記',
            'Chapter 9': '概述：埃及牲畜遭遇疫病。'
        }
    ];

    const josephResults = await sandbox.testSearchBibleSummaries('約瑟為什麼被賣到埃及？');
    assert.equal(josephResults[0].book, '創世記');
    assert.equal(josephResults[0].chapter, 37);
    assert.match(josephResults[0].excerpt, /約瑟/);
    assert.ok(!josephResults.some(result => result.book === '出埃及記'));

    const prayerResults = await sandbox.testSearchBibleSummaries('prayer');
    assert.equal(prayerResults[0].book, '馬太福音');
    assert.equal(prayerResults[0].chapter, 6);

    const johnReference = sandbox.testFindChatBibleReference('John 3:16');
    assert.equal(sandbox.testIsDirectChatBibleReference('John 3:16', johnReference), true);
    assert.equal(sandbox.testIsDirectChatBibleReference('What does John 3:16 mean?', johnReference), false);
});

test('Bible helper shows an assistant typing bubble only while waiting for Firebase AI Logic', async () => {
    const messages = {
        children: [],
        scrollTop: 0,
        scrollHeight: 40,
        appendChild(element) {
            this.children.push(element);
            element.parent = this;
        },
        removeChild(element) {
            this.children.splice(this.children.indexOf(element), 1);
        }
    };
    class FakeElement {
        constructor(tagName) {
            this.tagName = tagName;
            this.children = [];
            this.attributes = {};
        }

        appendChild(element) {
            this.children.push(element);
            element.parent = this;
        }

        setAttribute(name, value) {
            this.attributes[name] = value;
        }

        remove() {
            if (this.parent) this.parent.removeChild(this);
        }
    }

    let resolveAi;
    const sandbox = {
        window: {},
        document: {
            addEventListener() {},
            createElement: tagName => new FakeElement(tagName),
            getElementById: () => messages
        },
        __MAPBIBLE_FIREBASE_AI_GENERATE__: () => new Promise(resolve => {
            resolveAi = resolve;
        })
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/bible-chatbot.js')}
        globalThis.testRequestBibleChatAnswer = requestBibleChatAnswer;`,
        sandbox
    );

    const request = sandbox.testRequestBibleChatAnswer('Explain forgiveness.', []);
    assert.equal(messages.children.length, 1);
    const indicator = messages.children[0];
    assert.match(indicator.className, /assistant/);
    assert.equal(indicator.attributes.role, 'status');
    assert.equal(indicator.children[0].textContent, '正在輸入');
    assert.equal(indicator.children[1].children.length, 3);

    resolveAi({ answer: 'A grounded answer.', model: 'gemini-2.5-flash' });
    await request;
    assert.equal(messages.children.length, 0);

    sandbox.__MAPBIBLE_FIREBASE_AI_GENERATE__ = () => Promise.reject(new Error('network unavailable'));
    const failedRequest = await sandbox.testRequestBibleChatAnswer('Try again.', []).catch(error => error);
    assert.equal(failedRequest.message, 'network unavailable');
    assert.equal(messages.children.length, 0);
});

test('AI chat formats bold text and links only the first cited verse without adding summary replies', async () => {
    const messages = {
        children: [],
        scrollTop: 0,
        scrollHeight: 40,
        appendChild(element) {
            this.children.push(element);
            element.parent = this;
        }
    };
    class FakeElement {
        constructor(tagName) {
            this.tagName = tagName;
            this.children = [];
            this.attributes = {};
            this.listeners = {};
        }

        appendChild(element) {
            this.children.push(element);
            element.parent = this;
        }

        addEventListener(name, listener) {
            this.listeners[name] = listener;
        }
    }

    let jumpedTo;
    const sandbox = {
        BIBLE_BOOKS: [
            { name: '創世記', chapters: 50 },
            { name: '羅馬書', chapters: 16 },
            { name: '猶大書', chapters: 1 }
        ],
        window: {
            getBookId: book => book,
            loadBibleVersionData: async () => [{
                id: '猶大書',
                chapters: [Array.from({ length: 5 }, (_, index) => ({ verse: index + 1 }))]
            }],
            jumpToBible: (...reference) => { jumpedTo = reference; }
        },
        document: {
            addEventListener() {},
            createElement: tagName => new FakeElement(tagName),
            createTextNode: text => ({ tagName: '#text', textContent: text }),
            getElementById: () => messages
        }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/bible-chatbot.js')}
        globalThis.testAppendAiBibleChatAnswer = appendAiBibleChatAnswer;
        globalThis.testFindFirstChatVerseReference = findFirstChatVerseReference;`,
        sandbox
    );

    const range = sandbox.testFindFirstChatVerseReference('羅馬書 4:1–5');
    assert.equal(range.book, '羅馬書');
    assert.equal(range.chapter, 4);
    assert.equal(range.verse, 1);
    assert.equal(range.raw, '羅馬書 4:1–5');

    sandbox.testAppendAiBibleChatAnswer(
        { answer: '**Key point**: Jude 1:5 is first; Genesis 3:1 follows.' },
        'Test question.'
    );
    assert.equal(messages.children.length, 1);
    const paragraph = messages.children[0].children[0];
    const bold = paragraph.children.find(child => child.tagName === 'strong');
    const links = paragraph.children.filter(child => child.tagName === 'a');
    assert.equal(bold.children[0].textContent, 'Key point');
    assert.equal(links.length, 1);
    assert.equal(links[0].textContent, 'Jude 1:5');

    let preventedDefault = false;
    await links[0].listeners.click({ preventDefault() { preventedDefault = true; } });
    assert.equal(preventedDefault, true);
    assert.equal(jumpedTo[0], '猶大書');
    assert.equal(jumpedTo[1], 1);
    assert.equal(jumpedTo[2], 5);
    assert.equal(messages.children.length, 1);
});

test('Continue reading jumps to the first unread chapter', () => {
    let jumpedTo;
    const sandbox = {
        window: {
            getNextUnreadBibleReference: () => ({ book: '出埃及記', chapter: 2 }),
            jumpToBible: (...reference) => { jumpedTo = reference; }
        },
        document: { addEventListener() {} }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/bible-chatbot.js')}
        globalThis.testContinueBibleReading = continueBibleReading;`,
        sandbox
    );
    sandbox.appendChatMessage = () => {};
    sandbox.testContinueBibleReading();

    assert.deepEqual(jumpedTo, ['出埃及記', 2, 1]);
});

test('Chat journey command starts a random journey instead of opening the journey list', () => {
    const messages = [];
    const sandbox = {
        window: { startRandomBibleJourney: () => '摩西出埃及' },
        document: { addEventListener() {} }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/bible-chatbot.js')}
        globalThis.testExecuteChatCommand = executeChatCommand;`,
        sandbox
    );
    sandbox.appendChatMessage = (_role, text) => messages.push(text);

    sandbox.testExecuteChatCommand({ journey: true });

    assert.deepEqual(messages, ['已為你隨機開啟「摩西出埃及」旅程。']);
});

test('Random journey selection only chooses journeys with valid points', () => {
    const source = readProjectFile('src/journey.js');
    const helper = source.match(/window\.startRandomBibleJourney = function\(\) \{[\s\S]*?\n\};/);
    assert.ok(helper, 'startRandomBibleJourney should be declared in src/journey.js');
    let selectedJourney;
    const math = Object.create(Math);
    math.random = () => 0.75;
    const context = {
        window: {},
        journeyDataMap: {
            empty: { id: 'empty', title: 'Empty', points: [] },
            first: { id: 'first', title: 'First', points: [{}] },
            second: { id: 'second', title: 'Second', points: [{}] }
        },
        selectJourney: id => { selectedJourney = id; },
        Math: math
    };
    vm.runInNewContext(helper[0], context);

    assert.equal(context.window.startRandomBibleJourney(), 'Second');
    assert.equal(selectedJourney, 'second');
});

test('Random location selection zooms to a random mapped marker', () => {
    const source = readProjectFile('src/main.js');
    const helper = source.match(/window\.openRandomBibleLocation = function\(\) \{[\s\S]*?\n\};/);
    assert.ok(helper, 'openRandomBibleLocation should be declared in src/main.js');
    const selectedMarker = { locData: { name: '隨機地點' } };
    const calls = [];
    const math = Object.create(Math);
    math.random = () => 0.75;
    const context = {
        window: {},
        allMarkers: [{ locData: { name: '第一個地點' } }, selectedMarker],
        markerCluster: {},
        map: { stop: () => calls.push('stop') },
        changeMode: mode => calls.push(mode),
        searchLocation: name => calls.push(name),
        Math: math
    };
    vm.runInNewContext(helper[0], context);

    assert.equal(context.window.openRandomBibleLocation(), '隨機地點');
    assert.deepEqual(calls, ['default', 'stop', '隨機地點']);
});

test('Random location chat action confirms the map focus action', () => {
    const messages = [];
    const sandbox = {
        window: { openRandomBibleLocation: () => '耶路撒冷' },
        document: { addEventListener() {} }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/bible-chatbot.js')}
        globalThis.testOpenRandomBibleLocationFromChat = openRandomBibleLocationFromChat;`,
        sandbox
    );
    sandbox.appendChatMessage = (_role, text) => messages.push(text);

    sandbox.testOpenRandomBibleLocationFromChat();

    assert.deepEqual(messages, ['已隨機選擇「耶路撒冷」，正在地圖上聚焦並開啟地點資訊。']);
});

test('Daily devotion asks for one chapter, one topic, personal reflection, and a concrete action', async () => {
    let request;
    let recordedQuestion;
    const sandbox = {
        window: {},
        document: { addEventListener() {} }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/bible-chatbot.js')}
        globalThis.testRespondToChatQuestion = respondToChatQuestion;`,
        sandbox
    );
    sandbox.requestBibleChatAnswer = async prompt => {
        request = prompt;
        return { answer: 'Devotion.' };
    };
    sandbox.appendAiBibleChatAnswer = (_result, question) => { recordedQuestion = question; };

    await sandbox.testRespondToChatQuestion('每日靈修');

    assert.match(request, /只聚焦一個聖經章節和一個核心主題/);
    assert.match(request, /兩個連結個人生活的反思問題/);
    assert.match(request, /一項今天可以實踐的具體行動/);
    assert.equal(recordedQuestion, '每日靈修');
});

test('First unread Bible reference follows canonical book and chapter order', () => {
    const source = readProjectFile('src/bible.js');
    const helper = source.match(/window\.findFirstUnreadBibleReference = function\(completedChapters\) \{[\s\S]*?\n\};/);
    const bookData = source.match(/const BIBLE_BOOKS = \[[\s\S]*?\n\];/);
    const bookCountsGetter = source.match(/window\.getBibleBookChapterCounts = function\(\) \{[\s\S]*?\n\};/);
    assert.ok(helper, 'findFirstUnreadBibleReference should be declared in src/bible.js');
    assert.ok(bookData, 'canonical Bible book chapter data should be declared in src/bible.js');
    assert.ok(bookCountsGetter, 'getBibleBookChapterCounts should be declared in src/bible.js');
    const context = {
        window: {},
        BIBLE_BOOKS: [
            { name: '創世記', chapters: 3 },
            { name: '出埃及記', chapters: 2 }
        ]
    };
    vm.runInNewContext(helper[0], context);

    const countsContext = { window: {} };
    vm.runInNewContext(`${bookData[0]}\n${bookCountsGetter[0]}`, countsContext);
    const canonicalBooks = countsContext.window.getBibleBookChapterCounts();
    assert.equal(canonicalBooks.length, 66);
    assert.equal(canonicalBooks.reduce((total, book) => total + book.chapters, 0), 1189);
    assert.deepEqual(
        JSON.parse(JSON.stringify(
            context.window.findFirstUnreadBibleReference(['創世記:1', '創世記:3', '出埃及記:1'])
        )),
        { book: '創世記', chapter: 2 }
    );
    assert.deepEqual(
        JSON.parse(JSON.stringify(
            context.window.findFirstUnreadBibleReference(['創世記:1', '創世記:2', '創世記:3', '出埃及記:1'])
        )),
        { book: '出埃及記', chapter: 2 }
    );
    assert.equal(
        context.window.findFirstUnreadBibleReference([
            '創世記:1', '創世記:2', '創世記:3', '出埃及記:1', '出埃及記:2'
        ]),
        null
    );
});

test('Reading progress supplies completed chapters to the chronological unread lookup', () => {
    let completedChapters;
    const sandbox = {
        window: {
            findFirstUnreadBibleReference: completed => {
                completedChapters = Array.from(completed);
                return { book: '創世記', chapter: 2 };
            }
        },
        document: { addEventListener() {} }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/reading-progress.js')}
        readingProgress.completed = ['創世記:1'];
        globalThis.testGetNextUnreadBibleReference = getNextUnreadBibleReference;`,
        sandbox
    );

    assert.deepEqual(
        JSON.parse(JSON.stringify(sandbox.testGetNextUnreadBibleReference())),
        { book: '創世記', chapter: 2 }
    );
    assert.deepEqual(completedChapters, ['創世記:1']);
    vm.runInContext("readingProgressStorageError = '讀經進度讀取失敗';", sandbox);
    assert.throws(() => sandbox.testGetNextUnreadBibleReference(), /讀經進度讀取失敗/);
});

test('reading progress v1 migration preserves reading history and grants only historical materials', () => {
    const savedProgress = {
        version: 1,
        completed: ['創世記:1', '創世記:2', '出埃及記:1'],
        rewarded: ['創世記:1', '出埃及記:1'],
        tokens: 37,
        seeds: 4,
        activeSeconds: 726,
        tokenSeconds: 32,
        seedSeconds: 71
    };
    const { sandbox, writes } = createReadingProgressSandbox(savedProgress);
    sandbox.testLoadReadingProgress();

    const migrated = JSON.parse(vm.runInContext('JSON.stringify(readingProgress)', sandbox));
    assert.equal(migrated.version, 5);
    assert.deepEqual(migrated.completed, savedProgress.completed);
    assert.deepEqual(migrated.rewarded, savedProgress.rewarded);
    assert.equal(migrated.tokens, 37);
    assert.equal(migrated.seeds, 4);
    assert.equal(migrated.activeSeconds, 726);
    assert.equal(migrated.wood, 10);
    assert.equal(migrated.stone, 6);
    assert.equal(migrated.silver, 2);
    assert.equal(migrated.gold, 1);
    assert.deepEqual(migrated.unlockedAchievements, []);
    assert.deepEqual(migrated.rewardedAchievements, []);
    assert.equal(writes.length, 0, 'migration should wait for a normal save before writing');
});

test('reading progress v2 migration preserves the existing village and all earned resources', () => {
    const savedProgress = {
        version: 2,
        completed: ['創世記:1', '創世記:2'],
        rewarded: ['創世記:1'],
        unlockedAchievements: ['genesis-creation'],
        tokens: 22,
        seeds: 3,
        wood: 12,
        stone: 8,
        silver: 4,
        gold: 2,
        houseLevel: 1,
        villagers: 3,
        activeSeconds: 640,
        tokenSeconds: 40,
        seedSeconds: 100
    };
    const { sandbox, writes } = createReadingProgressSandbox(savedProgress);
    sandbox.testLoadReadingProgress();

    const migrated = JSON.parse(vm.runInContext('JSON.stringify(readingProgress)', sandbox));
    assert.equal(migrated.version, 5);
    assert.deepEqual(migrated.completed, savedProgress.completed);
    assert.deepEqual(migrated.rewarded, savedProgress.rewarded);
    assert.deepEqual(migrated.unlockedAchievements, savedProgress.unlockedAchievements);
    assert.deepEqual(migrated.rewardedAchievements, savedProgress.unlockedAchievements);
    for (const field of [
        'tokens', 'seeds', 'wood', 'stone', 'silver', 'gold',
        'houseLevel', 'villagers', 'activeSeconds', 'tokenSeconds', 'seedSeconds'
    ]) {
        assert.equal(migrated[field], savedProgress[field], `${field} should survive migration`);
    }
    assert.equal(writes.length, 0);
});

test('Bible outline paragraphs produce one range-based achievement each', () => {
    const { sandbox } = createReadingProgressSandbox();
    const rows = Papa.parse(readProjectFile('public/data/bible.csv'), {
        header: true,
        skipEmptyLines: 'greedy'
    }).data;
    const achievements = JSON.parse(JSON.stringify(sandbox.testBuildBibleAchievements(rows)));
    const genesisAchievements = achievements.filter(achievement => achievement.book === '創世記');
    const sacrificeAchievement = achievements.find(achievement =>
        achievement.book === '利未記' && achievement.title === '獻祭規例與祭司承職'
    );

    assert.equal(achievements.length, 260);
    assert.equal(genesisAchievements.length, 8);
    assert.equal(genesisAchievements[0].range, '1:1–2:3');
    assert.equal(genesisAchievements[0].title, '創造與安息');
    assert.notEqual(genesisAchievements[0].description, genesisAchievements[0].title);
    assert.match(genesisAchievements[0].description, /喎|啦|呀|囉/);
    assert.ok(achievements.every(achievement =>
        achievement.description && achievement.description !== achievement.title
    ));
    assert.ok(sacrificeAchievement.isDetailedDescription);
    for (const offering of ['燔祭', '素祭', '平安祭', '贖罪祭', '贖愆祭']) {
        assert.ok(sacrificeAchievement.description.includes(offering), `${offering} should be explained`);
    }
    assert.match(sacrificeAchievement.description, /亞倫一家承職/);
    assert.match(sacrificeAchievement.description, /五分之一/);
    assert.deepEqual(genesisAchievements[0].requiredChapters, ['創世記:1', '創世記:2']);
    assert.equal(genesisAchievements[7].range, '37:1–50:26');
    assert.throws(() => sandbox.testParseBibleOutline('創世記', '缺少經文範圍'), /Invalid outline entry/);
});

test('outline achievements unlock after every chapter in that outline range is checked', () => {
    const { sandbox, nodes } = createReadingProgressSandbox();
    sandbox.testPrepareGenesisAchievements(
        '1:1–2:3 創造與安息；2:4–4:26 伊甸園、人類越界與早期家庭'
    );

    for (const chapter of [1, 2, 3, 4]) {
        sandbox.bibleState = { CNname: '創世記', currentChapter: chapter };
        sandbox.testSetBibleChapterRead(true);
        const progress = JSON.parse(vm.runInContext('JSON.stringify(readingProgress)', sandbox));
        if (chapter === 1) assert.deepEqual(progress.unlockedAchievements, []);
        if (chapter === 2) {
            assert.deepEqual(progress.unlockedAchievements, ['創世記:1:1-2:3']);
            assert.equal(progress.gold, 1);
        }
        if (chapter === 3) assert.equal(progress.unlockedAchievements.length, 1);
        if (chapter === 4) {
            assert.deepEqual(
                progress.unlockedAchievements,
                ['創世記:1:1-2:3', '創世記:2:4-4:26']
            );
            assert.equal(progress.gold, 2);
        }
    }

    assert.equal(nodes.get('achievementToastTitle').textContent, '創造與安息');
    assert.equal(nodes.get('achievementToastDescription').textContent.split('\n').length, 2);
    assert.deepEqual(
        JSON.parse(JSON.stringify(sandbox.testGetAchievementToastQueue())),
        ['伊甸園、人類越界與早期家庭']
    );
    sandbox.testAdvanceAchievementToast();
    assert.equal(nodes.get('achievementToastTitle').textContent, '伊甸園、人類越界與早期家庭');
    assert.deepEqual(JSON.parse(JSON.stringify(sandbox.testGetAchievementToastQueue())), []);

    sandbox.bibleState = { CNname: '創世記', currentChapter: 1 };
    sandbox.testSetBibleChapterRead(false);
    let progress = JSON.parse(vm.runInContext('JSON.stringify(readingProgress)', sandbox));
    assert.deepEqual(progress.unlockedAchievements, ['創世記:2:4-4:26']);
    assert.deepEqual(progress.rewardedAchievements, [
        '創世記:1:1-2:3',
        '創世記:2:4-4:26'
    ]);
    assert.equal(progress.gold, 2);

    sandbox.testSetBibleChapterRead(true);
    progress = JSON.parse(vm.runInContext('JSON.stringify(readingProgress)', sandbox));
    assert.deepEqual([...progress.unlockedAchievements].sort(), [
        '創世記:1:1-2:3',
        '創世記:2:4-4:26'
    ].sort());
    assert.equal(progress.gold, 2);
});

test('bulk progress reconciliation does not unlock an achievement from an intermediate draft state', () => {
    const { sandbox } = createReadingProgressSandbox();
    sandbox.testPrepareGenesisAchievements('1:1–3:1 三章成就');
    sandbox.window.getBibleBookChapterCounts = () => [
        { name: '創世記', chapters: 3 }
    ];

    sandbox.testSetBibleReadingProgress(['創世記:2', '創世記:3']);
    sandbox.testSetBibleReadingProgress(['創世記:1', '創世記:2']);

    const progress = JSON.parse(vm.runInContext('JSON.stringify(readingProgress)', sandbox));
    assert.deepEqual([...progress.completed].sort(), ['創世記:1', '創世記:2'].sort());
    assert.deepEqual(progress.unlockedAchievements, []);
    assert.equal(progress.gold, 0);
});

test('bulk progress saves queue achievement notifications one at a time', () => {
    const { sandbox, nodes } = createReadingProgressSandbox();
    sandbox.testPrepareGenesisAchievements(
        '1:1–2:3 創造與安息；2:4–4:26 伊甸園、人類越界與早期家庭'
    );
    sandbox.window.getBibleBookChapterCounts = () => [
        { name: '創世記', chapters: 4 }
    ];

    const result = JSON.parse(JSON.stringify(
        sandbox.testSetBibleReadingProgress([
            '創世記:1', '創世記:2', '創世記:3', '創世記:4'
        ])
    ));

    assert.equal(result.unlockedAchievements, 2);
    assert.equal(nodes.get('achievementToastTitle').textContent, '創造與安息');
    assert.deepEqual(
        JSON.parse(JSON.stringify(sandbox.testGetAchievementToastQueue())),
        ['伊甸園、人類越界與早期家庭']
    );
    sandbox.testAdvanceAchievementToast();
    assert.equal(nodes.get('achievementToastTitle').textContent, '伊甸園、人類越界與早期家庭');
    assert.deepEqual(JSON.parse(JSON.stringify(sandbox.testGetAchievementToastQueue())), []);
});

test('chapter material rewards are granted only once', () => {
    const { sandbox } = createReadingProgressSandbox();
    assert.equal(sandbox.testGrantChapterRewards('創世記:1'), true);
    assert.equal(sandbox.testGrantChapterRewards('創世記:1'), false);
    const progress = JSON.parse(vm.runInContext('JSON.stringify(readingProgress)', sandbox));
    assert.deepEqual(
        {
            tokens: progress.tokens,
            seeds: progress.seeds,
            wood: progress.wood,
            stone: progress.stone,
            silver: progress.silver,
            gold: progress.gold
        },
        { tokens: 5, seeds: 1, wood: 5, stone: 3, silver: 1, gold: 0 }
    );
    assert.deepEqual(progress.rewarded, ['創世記:1']);
});

test('chapter check-in records completion while unchecking never reclaims earned rewards', () => {
    const { sandbox, nodes, writes } = createReadingProgressSandbox();
    sandbox.bibleState = { CNname: '創世記', currentChapter: 1 };

    sandbox.testSetBibleChapterRead(true);
    let progress = JSON.parse(vm.runInContext('JSON.stringify(readingProgress)', sandbox));
    assert.deepEqual(progress.completed, ['創世記:1']);
    assert.deepEqual(progress.rewarded, ['創世記:1']);
    assert.equal(nodes.get('bibleChapterReadCheckbox').checked, true);
    assert.equal(nodes.get('bibleChapterReadCheckbox').nextElementSibling.textContent, '本章已讀');

    sandbox.testSetBibleChapterRead(false);
    progress = JSON.parse(vm.runInContext('JSON.stringify(readingProgress)', sandbox));
    assert.deepEqual(progress.completed, []);
    assert.deepEqual(progress.rewarded, ['創世記:1']);
    assert.equal(progress.tokens, 5);
    assert.equal(nodes.get('bibleChapterReadCheckbox').checked, false);
    assert.equal(writes.length, 2);
});

test('bulk reading progress edits grant rewards once and preserve them when chapters are unchecked', () => {
    const { sandbox, writes } = createReadingProgressSandbox();
    sandbox.window.getBibleBookChapterCounts = () => [{ name: '創世記', chapters: 2 }];

    const initial = JSON.parse(JSON.stringify(
        sandbox.testSetBibleReadingProgress(['創世記:1', '創世記:2'])
    ));
    assert.deepEqual(initial, {
        changedChapters: 2,
        rewardedChapters: 2,
        unlockedAchievements: 0
    });

    const duplicate = JSON.parse(JSON.stringify(
        sandbox.testSetBibleReadingProgress(['創世記:1', '創世記:2'])
    ));
    assert.deepEqual(duplicate, {
        changedChapters: 0,
        rewardedChapters: 0,
        unlockedAchievements: 0
    });

    const corrected = JSON.parse(JSON.stringify(
        sandbox.testSetBibleReadingProgress(['創世記:2'])
    ));
    const progress = JSON.parse(vm.runInContext('JSON.stringify(readingProgress)', sandbox));
    assert.deepEqual(corrected, {
        changedChapters: 1,
        rewardedChapters: 0,
        unlockedAchievements: 0
    });
    assert.deepEqual(progress.completed, ['創世記:2']);
    assert.deepEqual(progress.rewarded, ['創世記:1', '創世記:2']);
    assert.equal(progress.tokens, 10);
    assert.equal(progress.seeds, 2);
    assert.equal(writes.length, 3);
});

test('cloud progress bridge imports snapshots and publishes meaningful local saves', () => {
    const { sandbox, dispatchedEvents } = createReadingProgressSandbox();
    const cloudProgress = {
        version: 3,
        completed: ['創世記:1'],
        rewarded: ['創世記:1'],
        unlockedAchievements: [],
        tokens: 5,
        seeds: 1,
        wood: 5,
        stone: 3,
        silver: 1,
        gold: 0,
        houseLevel: 0,
        villagers: 1,
        activeSeconds: 0,
        tokenSeconds: 0,
        seedSeconds: 0
    };

    sandbox.window.mapBibleProgress.applyCloudSnapshot(cloudProgress);
    const imported = JSON.parse(JSON.stringify(sandbox.window.mapBibleProgress.getSnapshot()));
    assert.deepEqual(
        imported,
        {
            ...cloudProgress,
            version: 5,
            rewardedAchievements: [],
            upgrades: { garden: 0, grove: 0, lumberyard: 0, walls: 0, plaza: 0, treasury: 0 },
            unlockedFigures: [],
            rewardedFigures: [],
            miniGameStats: {
                dateKey: '',
                dailyRewardsClaimed: 0,
                totalCorrect: 0,
                streak: 0,
                lastPlayDate: ''
            },
            lastActiveTimestamp: 0
        }
    );

    sandbox.bibleState = { CNname: '創世記', currentChapter: 2 };
    sandbox.testSetBibleChapterRead(true);
    const savedEvents = dispatchedEvents.filter(event => event.type === 'mapbible:reading-progress-saved');
    assert.equal(savedEvents.length, 1);
    assert.equal(savedEvents[0].type, 'mapbible:reading-progress-saved');
    assert.deepEqual(
        JSON.parse(JSON.stringify(savedEvents[0].detail.completed)),
        ['創世記:1', '創世記:2']
    );
});

test('house action buttons show current and required resources with affordability colors', () => {
    const { sandbox, nodes } = createReadingProgressSandbox();
    sandbox.testLoadReadingProgress();
    vm.runInContext(
        'readingProgress.wood = 4; readingProgress.stone = 24; readingProgress.silver = 8; readingProgress.tokens = 30; readingProgress.seeds = 0;',
        sandbox
    );

    sandbox.testRenderHouse();

    const getRequirements = id => JSON.parse(vm.runInContext(
        `JSON.stringify(document.getElementById('${id}').children.map(({ textContent, title, className }) => ({ textContent, title, className })))`,
        sandbox
    ));
    const upgradeRequirements = getRequirements('progressUpgradeRequirements');
    const recruitRequirements = getRequirements('progressRecruitRequirements');

    assert.equal(nodes.get('progressHouseNameOverlay').textContent, '風雨棚屋');
    assert.deepEqual(upgradeRequirements.map(({ textContent, title, className }) => [textContent, title, className]), [
        ['4/30 木材', '4/30 木材（香柏木）', 'progress-resource-cost is-insufficient'],
        ['24/20 石材', '24/20 石材', 'progress-resource-cost is-affordable'],
        ['8/8 銀幣', '8/8 銀幣（他連得）', 'progress-resource-cost is-affordable'],
        ['30/30 食物', '30/30 食物（嗎哪）', 'progress-resource-cost is-affordable'],
        ['0/60 章 (5%)', '需完成 60 章（5%）', 'progress-resource-cost is-insufficient']
    ]);
    assert.deepEqual(recruitRequirements.map(({ textContent, title, className }) => [textContent, title, className]), [
        ['4/15 木材', '4/15 木材（香柏木）', 'progress-resource-cost is-insufficient'],
        ['30/5 食物', '30/5 食物（嗎哪）', 'progress-resource-cost is-affordable'],
        ['0/2 活水', '0/2 活水', 'progress-resource-cost is-insufficient']
    ]);
    assert.match(readProjectFile('index.html'), /<small>活水<\/small>/);
});

test('house upgrades spend materials and villager recruitment respects its cap', () => {
    const { sandbox, nodes, writes } = createReadingProgressSandbox();
    vm.runInContext(
        `readingProgress.completed = Array.from({ length: 60 }, (_, idx) => '詩篇:' + (idx + 1));
         readingProgress.wood = 30; readingProgress.stone = 20; readingProgress.silver = 8; readingProgress.tokens = 30;`,
        sandbox
    );
    sandbox.testUpgradeHouse();

    let progress = JSON.parse(vm.runInContext('JSON.stringify(readingProgress)', sandbox));
    assert.equal(progress.houseLevel, 1);
    assert.deepEqual(
        { wood: progress.wood, stone: progress.stone, silver: progress.silver, tokens: progress.tokens },
        { wood: 0, stone: 0, silver: 0, tokens: 0 }
    );
    assert.match(nodes.get('progressHouseStatus').textContent, /建造完成/);
    assert.equal(writes.length, 1);

    vm.runInContext(
        'readingProgress.wood = 15; readingProgress.tokens = 5; readingProgress.seeds = 2;',
        sandbox
    );
    sandbox.testRecruitVillager();
    progress = JSON.parse(vm.runInContext('JSON.stringify(readingProgress)', sandbox));
    assert.equal(progress.villagers, 2);
    assert.equal(progress.wood, 0);
    assert.equal(progress.tokens, 0);
    assert.equal(progress.seeds, 0);

    vm.runInContext('readingProgress.villagers = 8;', sandbox);
    sandbox.testRecruitVillager();
    progress = JSON.parse(vm.runInContext('JSON.stringify(readingProgress)', sandbox));
    assert.equal(progress.villagers, 8);
    assert.match(nodes.get('progressHouseStatus').textContent, /上限/);
});

test('house upgrade enforces 60-chapter milestone gate before Stage 1', () => {
    const { sandbox, nodes } = createReadingProgressSandbox();
    vm.runInContext(
        'readingProgress.completed = ["創世記:1"]; readingProgress.wood = 100; readingProgress.stone = 100; readingProgress.silver = 50; readingProgress.tokens = 100;',
        sandbox
    );
    sandbox.testUpgradeHouse();
    const progress = JSON.parse(vm.runInContext('JSON.stringify(readingProgress)', sandbox));
    assert.equal(progress.houseLevel, 0);
    assert.match(nodes.get('progressHouseStatus').textContent, /60 章/);
});

test('city landmarks spend surplus resources and walls expand villager cap', () => {
    const { sandbox } = createReadingProgressSandbox();
    vm.runInContext('readingProgress.wood = 100; readingProgress.stone = 100; readingProgress.silver = 50; readingProgress.seeds = 30;', sandbox);

    const okGarden = sandbox.window.mapBibleProgress.upgradeLandmark('garden');
    const okWalls = sandbox.window.mapBibleProgress.upgradeLandmark('walls');
    assert.equal(okGarden, true);
    assert.equal(okWalls, true);

    const progress = JSON.parse(vm.runInContext('JSON.stringify(readingProgress)', sandbox));
    assert.equal(progress.upgrades.garden, 1);
    assert.equal(progress.upgrades.walls, 1);
    assert.equal(vm.runInContext('getMaxVillagers()', sandbox), 10);
});

test('completing figure chapters unlocks prophets/apostles and grants bonus once', () => {
    const { sandbox } = createReadingProgressSandbox();
    sandbox.window.getBibleBookChapterCounts = () => [
        { name: '創世記', chapters: 50 }
    ];
    sandbox.testSetBibleReadingProgress(['創世記:1', '創世記:2', '創世記:3', '創世記:4', '創世記:5']);
    let progress = JSON.parse(vm.runInContext('JSON.stringify(readingProgress)', sandbox));
    assert.deepEqual(progress.unlockedFigures, ['abraham']);
    assert.deepEqual(progress.rewardedFigures, ['abraham']);
    // 5 chapters (25 wood, 15 stone, 5 silver, 0 gold) + Abraham bonus (10 wood, 10 stone, 5 silver, 1 gold)
    assert.equal(progress.wood, 35);
    assert.equal(progress.stone, 25);
    assert.equal(progress.silver, 10);
    assert.equal(progress.gold, 1);

    // Unchecking and re-checking does not double-grant figure bonus
    sandbox.testSetBibleReadingProgress(['創世記:1']);
    sandbox.testSetBibleReadingProgress(['創世記:1', '創世記:2', '創世記:3', '創世記:4', '創世記:5']);
    progress = JSON.parse(vm.runInContext('JSON.stringify(readingProgress)', sandbox));
    assert.equal(progress.gold, 1);
});

test('offline catch-up grants capped 8-hour food and living water only', () => {
    const tenHoursAgo = Date.now() - 10 * 3600 * 1000;
    const { sandbox } = createReadingProgressSandbox({
        version: 5,
        completed: [],
        rewarded: [],
        unlockedAchievements: [],
        rewardedAchievements: [],
        tokens: 0,
        seeds: 0,
        wood: 5,
        stone: 3,
        silver: 1,
        gold: 0,
        houseLevel: 0,
        villagers: 1,
        activeSeconds: 0,
        tokenSeconds: 0,
        seedSeconds: 0,
        upgrades: { garden: 0, grove: 0, walls: 0, plaza: 0 },
        unlockedFigures: [],
        rewardedFigures: [],
        lastActiveTimestamp: tenHoursAgo
    });
    sandbox.testLoadReadingProgress();
    const progress = JSON.parse(vm.runInContext('JSON.stringify(readingProgress)', sandbox));
    // 8 hours = 28800s * (1/180) * 0.5 = 80 food; 28800s * (1/360) * 0.5 = 40 water
    assert.equal(progress.tokens, 80);
    assert.equal(progress.seeds, 40);
    assert.equal(progress.wood, 5);
    assert.equal(progress.stone, 3);
    assert.equal(progress.silver, 1);
    assert.equal(progress.gold, 0);
});

test('mini-game rewards apply plaza multiplier and respect daily 10-reward cap', () => {
    const { sandbox } = createReadingProgressSandbox();
    vm.runInContext('readingProgress.upgrades.plaza = 2;', sandbox); // 1.5x multiplier

    const first = JSON.parse(JSON.stringify(
        sandbox.window.mapBibleProgress.recordMiniGameReward({
            correct: true,
            baseReward: { tokens: 8, seeds: 2, wood: 4, stone: 2 }
        })
    ));
    assert.deepEqual(first.awarded, { tokens: 12, seeds: 3, wood: 6, stone: 3 });
    assert.equal(first.remainingDailyRewards, 9);
    assert.equal(first.streak, 1);

    for (let i = 0; i < 9; i += 1) {
        sandbox.window.mapBibleProgress.recordMiniGameReward({
            correct: true,
            baseReward: { tokens: 8, seeds: 2, wood: 4, stone: 2 }
        });
    }
    const eleventh = JSON.parse(JSON.stringify(
        sandbox.window.mapBibleProgress.recordMiniGameReward({
            correct: true,
            baseReward: { tokens: 8, seeds: 2, wood: 4, stone: 2 }
        })
    ));
    assert.deepEqual(eleventh.awarded, {});
    assert.equal(eleventh.remainingDailyRewards, 0);
    assert.equal(eleventh.totalCorrect, 11);
});

test('CCBibleStudy commentary paths cover all 66 Bible books', () => {
    const source = readProjectFile('src/bible.js');
    const readObject = name => {
        const match = source.match(new RegExp(`const ${name} = (\\{[\\s\\S]*?\\n\\});`));
        assert.ok(match, `${name} should be declared in src/bible.js`);
        return vm.runInNewContext(`(${match[1]})`);
    };
    const bookNames = Object.keys(readObject('BIBLE_ID_MAP'));
    const studyPaths = readObject('CCBIBLE_STUDY_BOOK_PATHS');

    assert.deepEqual(Object.keys(studyPaths), bookNames);
    assert.equal(bookNames.length, 66);
    assert.equal(studyPaths['創世記'], 'Old%20Testament/01Gen/01CT');
    assert.equal(studyPaths['約翰福音'], 'New%20Testament/43John/43CT');
    for (const path of Object.values(studyPaths)) {
        assert.match(path, /^(Old|New)%20Testament\/\d{2}[^/]+\/\d{2}CT$/);
        assert.equal(path.match(/\/(\d{2})CT$/)?.[1], path.match(/\/(\d{2})[^/]+\/\d{2}CT$/)?.[1]);
    }
});

test('CCBibleStudy Psalm links use the site three-digit page numbers', () => {
    const source = readProjectFile('src/bible.js');
    const declaration = source.match(
        /function appendCcbibleStudyLink\(container, bookName, chapter = null\) \{[\s\S]*?\n\}/
    );
    assert.ok(declaration, 'appendCcbibleStudyLink should be declared in src/bible.js');
    const studyPaths = (() => {
        const match = source.match(/const CCBIBLE_STUDY_BOOK_PATHS = (\{[\s\S]*?\n\});/);
        assert.ok(match, 'CCBIBLE_STUDY_BOOK_PATHS should be declared in src/bible.js');
        return vm.runInNewContext(`(${match[1]})`);
    })();
    const document = {
        createElement: () => ({ children: [], appendChild(child) { this.children.push(child); } }),
        createTextNode: text => ({ textContent: text })
    };
    const context = { CCBIBLE_STUDY_BOOK_PATHS: studyPaths, document };
    vm.runInNewContext(`${declaration[0]}\nglobalThis.testAppendCcbibleStudyLink = appendCcbibleStudyLink;`, context);
    const linkFor = chapter => {
        const container = { children: [], appendChild(child) { this.children.push(child); } };
        context.testAppendCcbibleStudyLink(container, '詩篇', chapter);
        return container.children[0].children[1].href;
    };

    assert.equal(
        linkFor(null),
        'https://www.ccbiblestudy.org/Old%20Testament/19Psa/19CT000.htm'
    );
    assert.equal(
        linkFor(1),
        'https://www.ccbiblestudy.org/Old%20Testament/19Psa/19CT001.htm'
    );
    assert.equal(
        linkFor(119),
        'https://www.ccbiblestudy.org/Old%20Testament/19Psa/19CT119.htm'
    );
});

test('production runtime and Bible files stay synchronized from canonical sources', () => {
    for (const file of ['bible.js', 'Geo.js', 'journey.js', 'family.js', 'main.js', 'bible-chatbot.js']) {
        assert.equal(
            readProjectFile(`public/src/${file}`),
            readProjectFile(`src/${file}`),
            `public/src/${file} should be generated from src/${file}`
        );
    }

    for (const file of ['bbe.json', 'cuv.json', 'kjv.json', 'ncv.json']) {
        assert.equal(
            readProjectFile(`public/json/${file}`),
            readProjectFile(`json/${file}`),
            `public/json/${file} should be generated from json/${file}`
        );
    }
});

test('both runtimes cache spreadsheet CSV responses and fall back to cached data', async () => {
    for (const file of ['src/main.js', 'public/src/main.js']) {
        const main = readProjectFile(file);
        const helperStart = main.indexOf("const REFERENCE_DATA_CACHE = 'mapbible-data-v1';");
        const helperEnd = main.indexOf('async function syncLocationData', helperStart);
        assert.notEqual(helperStart, -1, `${file} must define the reference cache`);
        assert.notEqual(helperEnd, -1, `${file} must define the location sync after the cache helpers`);

        const cachedCsv = 'name,latitude,longitude\nTest Place,1,2\n';
        const responses = new Map();
        let online = true;
        const cache = {
            async put(url, response) {
                responses.set(url, await response.text());
            },
            async match(url) {
                const text = responses.get(url);
                return text === undefined ? null : { text: async () => text };
            }
        };
        const sandbox = {
            window: {
                caches: true,
                MAPBIBLE_REFERENCE_FEEDS: {
                    locations: { url: 'https://example.test/reference.csv', snapshotPath: '/data/reference.csv' }
                }
            },
            caches: { open: async () => cache },
            fetch: async (url) => {
                if (url === '/data/reference.csv') {
                    return { ok: true, text: async () => cachedCsv };
                }
                if (!online) throw new Error('offline');
                return {
                    ok: true,
                    clone: () => ({ text: async () => cachedCsv }),
                    text: async () => cachedCsv
                };
            },
            console: { warn() {}, error() {} },
            Papa: { parse: (text, options) => ({ data: [{ text, download: options.download }] }) }
        };

        vm.runInNewContext(
            `${main.slice(helperStart, helperEnd)}\nglobalThis.testLoadReferenceCsvText = loadReferenceCsvText; globalThis.testParseReferenceCsv = parseReferenceCsv;`,
            sandbox
        );
        const url = 'https://example.test/reference.csv';
        assert.equal(await sandbox.testLoadReferenceCsvText(url), cachedCsv, `${file} should return network CSV`);
        online = false;
        const offlineCsv = await sandbox.testLoadReferenceCsvText(url);
        assert.equal(offlineCsv, cachedCsv, `${file} should return cached CSV offline`);
        assert.equal(sandbox.testParseReferenceCsv(offlineCsv)[0].download, false, `${file} should parse cached CSV locally`);
        responses.clear();
        assert.equal(
            await sandbox.testLoadReferenceCsvText(url),
            cachedCsv,
            `${file} should fall back to its bundled snapshot on a fresh offline install`
        );
        await assert.rejects(sandbox.testLoadReferenceCsvText(`${url}?uncached`), /offline/, `${file} should report a cold offline miss`);
    }
});

test('HTML escape helper encodes markup delimiters', () => {
    const sandbox = { window: {} };
    const utilitySource = readProjectFile('src/utils.js').replace(/^export /m, '');
    vm.runInNewContext(utilitySource, sandbox);
    assert.equal(
        sandbox.window.escapeHTML(`<tag a="'&">`),
        '&lt;tag a=&quot;&#39;&amp;&quot;&gt;'
    );
});

test('Bible matcher index compiles literal aliases and caches by source arrays', () => {
    const sandbox = {
        console,
        setTimeout,
        clearTimeout,
        navigator: {},
        window: { addEventListener() {} },
        document: { readyState: 'loading', addEventListener() {} }
    };
    vm.createContext(sandbox);
    vm.runInContext(`${readProjectFile('src/bible.js')}\nglobalThis.testGetBibleLinkSearchIndex = getBibleLinkSearchIndex;`, sandbox);

    const familyTree = [{
        personID: 'person-1',
        name: '雅各',
        en: 'Jacob',
        Name_also: 'Israel',
        exclusions: '',
        verse_ref: '',
        OT_NT: 'OT',
        children: [],
        olderSiblings: [],
        youngerSiblings: []
    }];
    const locations = [{
        name: 'Jericho (ancient)',
        en: 'Jericho',
        name_also: '',
        exclusions: ''
    }];
    sandbox.bibleFamilyTree = familyTree;
    sandbox.bibleLocations = locations;

    const firstIndex = sandbox.testGetBibleLinkSearchIndex();
    assert.equal(sandbox.testGetBibleLinkSearchIndex(), firstIndex);
    assert.equal(firstIndex.people.find(person => person.name === '雅各').regex.test('雅 各'), true);
    assert.equal(firstIndex.people.find(person => person.name === 'Jacob').regex.test('Jacob'), true);
    assert.equal(firstIndex.locations.find(location => location.name === 'Jericho (ancient)').regex.test('Jericho (ancient)'), true);

    sandbox.bibleLocations = locations.slice();
    assert.notEqual(sandbox.testGetBibleLinkSearchIndex(), firstIndex);
});

test('single-character Han aliases require matching anchor aliases and aligned verses', () => {
    const sandbox = {
        console,
        setTimeout,
        clearTimeout,
        navigator: {},
        window: { addEventListener() {} },
        document: { readyState: 'loading', addEventListener() {} }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/bible.js')}
        globalThis.testBuildBibleLinkSearchIndex = buildBibleLinkSearchIndex;
        globalThis.testIsAliasConfirmed = isAliasConfirmed;
        globalThis.testAreVerseCountsAligned = areVerseCountsAligned;`,
        sandbox
    );

    const index = sandbox.testBuildBibleLinkSearchIndex([{
        personID: 'Dan001',
        name: '但',
        en: 'Dan',
        Name_also: '但支派, Tribe of Dan',
        verse_ref: '出埃及記31:6',
        OT_NT: 'OT',
        children: [],
        olderSiblings: [],
        youngerSiblings: []
    }, {
        personID: 'Shem001',
        name: '閃',
        en: 'Shem',
        Name_also: '',
        verse_ref: '路加福音3:36',
        OT_NT: 'OT',
        children: [],
        olderSiblings: [],
        youngerSiblings: []
    }], [
        { name: '但', en: 'Dan', name_also: '但支派, Tribe of Dan', exclusions: '但', verse_confirm: '創世記1:1' },
        { name: '耶路撒冷', en: 'Jerusalem', name_also: 'Old City, Yerushalayim' }
    ]);
    const danPerson = index.people.find(person => person.name === '但');
    const shemPerson = index.people.find(person => person.name === '閃');
    const danAlias = index.locations.find(alias => alias.name === '但');
    const jerusalemAlias = index.locations.find(alias => alias.name === '耶路撒冷');
    const cuvBooks = JSON.parse(readProjectFile('json/cuv.json'));
    const kjvBooks = JSON.parse(readProjectFile('json/kjv.json'));
    const cuvGenesis = cuvBooks.find(book => book.id === 'gn');
    const kjvGenesis = kjvBooks.find(book => book.id === 'gn');
    const kjvGenesis28Chapter = kjvGenesis.chapters[27];
    const kjvGenesis28Verse19 = kjvGenesis28Chapter[18];
    const cuvGenesis5Chapter = cuvGenesis.chapters[4];
    const kjvGenesis5Chapter = kjvGenesis.chapters[4];
    const cuvExodus19Chapter = cuvBooks.find(book => book.id === 'ex').chapters[18];
    const kjvExodus19Chapter = kjvBooks.find(book => book.id === 'ex').chapters[18];
    const personAliasConfirmation = {
        requiresCrossVersionConfirmation: danPerson.requiresCrossVersionConfirmation,
        counterpartAliases: danPerson.entries[0].counterpartAliases
    };
    const shemAliasConfirmation = {
        requiresCrossVersionConfirmation: shemPerson.requiresCrossVersionConfirmation,
        counterpartAliases: shemPerson.entries[0].counterpartAliases
    };

    assert.equal(danPerson.entries[0].personID, 'Dan001');
    assert.equal(danPerson.entries[0].refs.join(','), '出埃及記31:6');
    assert.equal(sandbox.testAreVerseCountsAligned(22, kjvGenesis28Chapter), true);
    assert.equal(sandbox.testIsAliasConfirmed(personAliasConfirmation, kjvGenesis28Verse19, true), false);
    assert.equal(sandbox.testIsAliasConfirmed(danAlias, kjvGenesis28Verse19, true), false);
    assert.match(cuvExodus19Chapter[15], /閃/);
    assert.equal(sandbox.testAreVerseCountsAligned(cuvExodus19Chapter.length, kjvExodus19Chapter), true);
    assert.equal(sandbox.testIsAliasConfirmed(shemAliasConfirmation, kjvExodus19Chapter[15], true), false);
    assert.match(cuvGenesis5Chapter[31], /閃/);
    assert.equal(sandbox.testAreVerseCountsAligned(cuvGenesis5Chapter.length, kjvGenesis5Chapter), true);
    assert.equal(sandbox.testIsAliasConfirmed(shemAliasConfirmation, kjvGenesis5Chapter[31], true), true);
    assert.equal(danAlias.requiresCrossVersionConfirmation, true);
    for (const alias of [danAlias, personAliasConfirmation]) {
        assert.equal(sandbox.testIsAliasConfirmed(alias, 'The tribe of Dan settled there.', true), true);
        assert.equal(sandbox.testIsAliasConfirmed(alias, 'Daniel went there.', true), false);
        assert.equal(sandbox.testIsAliasConfirmed(alias, 'But he went there.', true), false);
        assert.equal(sandbox.testIsAliasConfirmed(alias, 'The tribe of Dan settled there.', false), false);
        assert.equal(sandbox.testIsAliasConfirmed(alias, undefined, false), false);
    }
    assert.equal(sandbox.testIsAliasConfirmed(jerusalemAlias, undefined, false), true);
    assert.ok(index.locations.some(alias => alias.name === 'Old City'));
    assert.equal(Object.hasOwn(danAlias, 'exclusions'), false);
    assert.equal(Object.hasOwn(danAlias, 'originalLoc'), false);
    assert.equal(Object.hasOwn(danPerson, 'exclusions'), false);
    assert.equal(sandbox.testAreVerseCountsAligned(42, Array(42)), true);
    assert.equal(sandbox.testAreVerseCountsAligned(42, Array(43)), false);
});

test('first-appearance search skips unconfirmed single-Han aliases and returns a Bible reference', async () => {
    const sandbox = {
        console,
        setTimeout,
        clearTimeout,
        navigator: {},
        window: { addEventListener() {} },
        document: { readyState: 'loading', addEventListener() {} }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/bible.js')}
        globalThis.testFindFirstPersonBibleReference = findFirstPersonBibleReference;
        globalThis.setTestBibleData = (cuv, kjv) => {
            bibleCache.cuv = cuv;
            bibleCache.kjv = kjv;
        };`,
        sandbox
    );

    const makeGenesisChapters = () => Array.from(
        { length: 5 },
        (_, chapterIndex) => Array(chapterIndex === 4 ? 32 : 1).fill('')
    );
    const cuvChapters = makeGenesisChapters();
    cuvChapters[0][0] = '閃電劃過天空。';
    cuvChapters[4][31] = '挪亞生了閃、含、雅弗。';
    const kjvChapters = makeGenesisChapters();
    kjvChapters[0][0] = 'Lightning crossed the sky.';
    kjvChapters[4][31] = 'Noah begat Shem, Ham, and Japheth.';

    sandbox.setTestBibleData(
        [{ id: 'gn', chapters: cuvChapters }],
        [{ id: 'gn', chapters: kjvChapters }]
    );
    sandbox.bibleFamilyTree = [{
        personID: 'Shem001',
        name: '閃',
        en: 'Shem',
        Name_also: '',
        verse_ref: '路加福音3:36',
        OT_NT: '',
        children: [],
        olderSiblings: [],
        youngerSiblings: []
    }];
    sandbox.bibleLocations = [];

    assert.equal(
        await sandbox.testFindFirstPersonBibleReference(sandbox.bibleFamilyTree[0]),
        '創世記 5:32'
    );

    sandbox.setTestBibleData(
        JSON.parse(readProjectFile('json/cuv.json').replace(/^\uFEFF/, '')),
        JSON.parse(readProjectFile('json/kjv.json').replace(/^\uFEFF/, ''))
    );
    assert.equal(
        await sandbox.testFindFirstPersonBibleReference(sandbox.bibleFamilyTree[0]),
        '創世記 5:32'
    );
});

test('duplicate person names require and honor a PersonID-specific first-appearance reference', async () => {
    const sandbox = {
        console,
        setTimeout,
        clearTimeout,
        navigator: {},
        window: { addEventListener() {} },
        document: { readyState: 'loading', addEventListener() {} }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/bible.js')}
        globalThis.testFindFirstPersonBibleReference = findFirstPersonBibleReference;
        globalThis.setTestBibleData = cuv => { bibleCache.cuv = cuv; };`,
        sandbox
    );

    const chapters = Array.from({ length: 5 }, (_, index) =>
        Array(index === 3 ? 17 : index === 4 ? 18 : 1).fill('Enoch')
    );
    sandbox.setTestBibleData([{ id: 'gn', chapters }]);
    sandbox.bibleFamilyTree = [{
        personID: 'Enoch001',
        name: '以諾',
        en: 'Enoch',
        Name_also: '',
        verse_ref: '創世記4:17,創世記4:18',
        first_appearance_ref: '創世記4:17',
        children: [],
        olderSiblings: [],
        youngerSiblings: []
    }, {
        personID: 'Enoch002',
        name: '以諾',
        en: 'Enoch',
        Name_also: '',
        verse_ref: '路加福音3:37',
        first_appearance_ref: '創世記5:18',
        children: [],
        olderSiblings: [],
        youngerSiblings: []
    }];
    sandbox.bibleLocations = [];

    assert.equal(
        await sandbox.testFindFirstPersonBibleReference(sandbox.bibleFamilyTree[0]),
        '創世記 4:17'
    );
    assert.equal(
        await sandbox.testFindFirstPersonBibleReference(sandbox.bibleFamilyTree[1]),
        '創世記 5:18'
    );
    await assert.rejects(
        sandbox.testFindFirstPersonBibleReference({
            ...sandbox.bibleFamilyTree[1],
            first_appearance_ref: ''
        }),
        error => error.code === 'DUPLICATE_PERSON_NAME'
    );
});

test('missing sidebar scripture loads the referenced verse from CUV', async () => {
    const requests = [];
    const sandbox = {
        navigator: {},
        window: { addEventListener() {} },
        document: {
            readyState: 'loading',
            addEventListener() {},
            querySelectorAll() { return []; }
        },
        async fetch(url) {
            requests.push(url);
            return {
                ok: true,
                async json() {
                    return [{ id: 'gn', chapters: [['起初，神創造天地。']] }];
                }
            };
        }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/bible.js')}
        globalThis.testLoadCuvVerseText = loadCuvVerseText;
        globalThis.testBibleCache = bibleCache;`,
        sandbox
    );
    sandbox.testBibleCache.kjv = [{ id: 'gn', chapters: [['In the beginning']] }];

    assert.equal(
        await sandbox.testLoadCuvVerseText('創世記 1:1'),
        '起初，神創造天地。'
    );
    assert.deepEqual(requests, ['./json/cuv.json']);
});

test('journey years honor history eras and default Adam to BC 4004', () => {
    const sandbox = { window: {} };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/journey.js')}
        globalThis.testBuildJourneyDataMap = buildJourneyDataMap;
        globalThis.testGetJourneyData = getJourneyData;`,
        sandbox
    );

    sandbox.testBuildJourneyDataMap([
        {
            names: 'adam',
            name: '伊甸園',
            locations: '底格里斯河',
            period: '4004',
            history: '伊甸園四河之一，底格里斯河。',
            lat: '35.51',
            lng: '43.55'
        },
        {
            names: 'abraham',
            name: '亞伯拉罕',
            locations: '吾珥',
            period: '2090',
            history: 'BC 2090 | 亞伯拉罕的家鄉',
            lat: '30.96',
            lng: '46.10'
        },
        {
            names: 'modern-journey',
            locations: '耶路撒冷',
            period: '30',
            history: 'AD 30 | 旅程開始',
            lat: '31.78',
            lng: '35.23'
        },
        {
            names: 'period-fallback',
            locations: '未知',
            period: '4004',
            history: '沒有標示年代',
            lat: '31',
            lng: '35'
        }
    ]);

    assert.equal(sandbox.testGetJourneyData('adam').points[0].year, -4004);
    assert.equal(sandbox.testGetJourneyData('abraham').points[0].year, -2090);
    assert.equal(sandbox.testGetJourneyData('modern-journey').points[0].year, 30);
    assert.equal(sandbox.testGetJourneyData('period-fallback').points[0].year, 4004);
});

test('journey points preserve English location names for the sidebar', () => {
    const sandbox = { window: {} };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/journey.js')}
        globalThis.testBuildJourneyDataMap = buildJourneyDataMap;
        globalThis.testGetJourneyData = getJourneyData;`,
        sandbox
    );

    sandbox.testBuildJourneyDataMap([{
        names: 'adam',
        locations: '伊甸園 (上游學說)',
        en: 'Eden',
        lat: '38.8568',
        lng: '39.9463'
    }]);

    assert.equal(sandbox.testGetJourneyData('adam').points[0].en, 'Eden');
});

test('Bible verse text supports native selection without opening the custom copy menu', () => {
    const scheduledTimers = [];
    const verseText = {};
    let intersectsVerseText = true;
    const sandbox = {
        navigator: {},
        clearTimeout() {},
        window: {
            addEventListener() {},
            getSelection() {
                return {
                    isCollapsed: false,
                    rangeCount: 1,
                    getRangeAt() {
                        return { intersectsNode: node => node === verseText && intersectsVerseText };
                    }
                };
            },
            setTimeout(callback, delay) {
                scheduledTimers.push({ callback, delay });
                return scheduledTimers.length;
            }
        },
        document: { readyState: 'loading', addEventListener() {} }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/bible.js')}
        globalThis.testHasSelectedVerseText = hasSelectedVerseText;
        globalThis.testSetupVerseCopyInteractions = setupVerseCopyInteractions;`,
        sandbox
    );

    const listeners = {};
    const row = {
        dataset: {},
        addEventListener(type, listener) { listeners[type] = listener; },
        querySelector(selector) { return selector === '.verse-text' ? verseText : null; }
    };
    sandbox.testSetupVerseCopyInteractions(row);

    const textTarget = { closest: selector => selector === '.verse-text' ? verseText : null };
    listeners.pointerdown({
        pointerType: 'touch',
        button: 0,
        clientX: 10,
        clientY: 10,
        target: textTarget
    });
    let defaultPrevented = false;
    listeners.contextmenu({
        target: textTarget,
        preventDefault() { defaultPrevented = true; }
    });

    assert.equal(scheduledTimers.length, 0, 'long-press on text should be left to native selection');
    assert.equal(defaultPrevented, false, 'native text context menu should remain available');
    assert.equal(sandbox.testHasSelectedVerseText(row), true);
    intersectsVerseText = false;
    assert.equal(sandbox.testHasSelectedVerseText(row), false);
    assert.match(
        readProjectFile('src/styles/main.css'),
        /\.verse-text\s*\{[^}]*cursor:\s*text;[^}]*-webkit-user-select:\s*text;[^}]*user-select:\s*text;/s
    );
});

test('touch dragging selects Bible text without a long press', () => {
    const verseText = {};
    const anchorNode = { nodeType: 3, parentElement: { closest: () => verseText } };
    const focusNode = { nodeType: 3, parentElement: { closest: () => verseText } };
    const selections = [];
    const listeners = {};
    const selection = {
        setBaseAndExtent(...positions) { selections.push(positions); }
    };
    const sandbox = {
        navigator: {},
        window: {
            addEventListener() {},
            getSelection() { return selection; }
        },
        document: {
            readyState: 'loading',
            addEventListener() {},
            getElementById: () => ({ contains: node => node === verseText }),
            caretPositionFromPoint: x => ({
                offsetNode: x < 20 ? anchorNode : focusNode,
                offset: x < 20 ? 1 : 3
            })
        }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/bible.js')}
        globalThis.testSetupVerseTextSelection = setupVerseTextSelection;`,
        sandbox
    );

    verseText.addEventListener = (type, listener) => { listeners[type] = listener; };
    verseText.contains = node => node === anchorNode;
    sandbox.testSetupVerseTextSelection(verseText);

    listeners.pointerdown({
        pointerType: 'touch',
        button: 0,
        clientX: 10,
        clientY: 10
    });
    assert.equal(selections.length, 0, 'touching without moving should not select text');

    let defaultPrevented = false;
    listeners.pointermove({
        clientX: 30,
        clientY: 10,
        preventDefault() { defaultPrevented = true; }
    });
    assert.equal(defaultPrevented, true);
    assert.deepEqual(selections[0], [anchorNode, 1, focusNode, 3]);
});

test('Bible chapter swipe is ignored while verse text is selected', () => {
    const listeners = {};
    const informationListeners = {};
    let selectionIsActive = true;
    const readerArea = {
        addEventListener(type, listener) { listeners[type] = listener; },
        contains(node) { return node === verseAnchor || node === verseFocus; }
    };
    const informationArea = {
        addEventListener(type, listener) { informationListeners[type] = listener; },
        contains() { return false; },
        scrollTop: 100
    };
    const verseAnchor = {};
    const verseFocus = {};
    const selectedOffsets = [];
    const sandbox = {
        navigator: {},
        window: {
            addEventListener() {},
            getSelection() {
                return {
                    isCollapsed: !selectionIsActive,
                    rangeCount: selectionIsActive ? 1 : 0,
                    anchorNode: selectionIsActive ? verseAnchor : null,
                    focusNode: selectionIsActive ? verseFocus : null
                };
            }
        },
        document: {
            readyState: 'loading',
            addEventListener() {},
            getElementById: id => {
                if (id === 'bibleReadingArea') return readerArea;
                if (id === 'bibleInformationArea') return informationArea;
                return null;
            }
        }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/bible.js')}
        changeChapterByOffset = offset => globalThis.testSelectedOffsets.push(offset);
        updateBibleTestamentButtons = () => {};
        renderBibleInformation = () => Promise.resolve();
        globalThis.testSelectedOffsets = [];
        globalThis.testInitSwipeFeature = initSwipeFeature;`,
        sandbox
    );

    sandbox.testInitSwipeFeature();
    listeners.touchstart({ changedTouches: [{ screenX: 200 }] });
    listeners.touchend({ changedTouches: [{ screenX: 50 }] });
    assert.deepEqual(Array.from(sandbox.testSelectedOffsets), []);

    selectionIsActive = false;
    listeners.touchstart({ changedTouches: [{ screenX: 200 }] });
    listeners.touchend({ changedTouches: [{ screenX: 50 }] });
    assert.deepEqual(Array.from(sandbox.testSelectedOffsets), [1]);
});

test('Bible information swipe navigates books and chapters in their respective tabs', () => {
    const informationListeners = {};
    const informationArea = {
        addEventListener(type, listener) { informationListeners[type] = listener; },
        contains() { return false; },
        scrollTop: 100
    };
    const sandbox = {
        navigator: {},
        window: { addEventListener() {}, getSelection: () => null },
        document: {
            readyState: 'loading',
            addEventListener() {},
            getElementById: id => id === 'bibleInformationArea' ? informationArea : null
        }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/bible.js')}
        updateBibleTestamentButtons = () => {};
        renderBibleInformation = () => Promise.resolve();
        globalThis.testInitSwipeFeature = initSwipeFeature;
        globalThis.testBibleState = bibleState;
        globalThis.testSetInformationTab = tab => { bibleInformationTab = tab; };
        globalThis.testSetViewMode = mode => { bibleViewMode = mode; };`,
        sandbox
    );

    sandbox.testSetViewMode('information');
    sandbox.testInitSwipeFeature();
    informationListeners.touchstart({ changedTouches: [{ screenX: 200 }] });
    informationListeners.touchend({ changedTouches: [{ screenX: 50 }] });
    assert.equal(sandbox.testBibleState.CNname, '出埃及記');
    assert.equal(sandbox.testBibleState.currentChapter, 1);
    assert.equal(informationArea.scrollTop, 0);

    sandbox.testSetInformationTab('chapter');
    informationListeners.touchstart({ changedTouches: [{ screenX: 200 }] });
    informationListeners.touchend({ changedTouches: [{ screenX: 50 }] });
    assert.equal(sandbox.testBibleState.CNname, '出埃及記');
    assert.equal(sandbox.testBibleState.currentChapter, 2);

    informationListeners.touchstart({ changedTouches: [{ screenX: 50 }] });
    informationListeners.touchend({ changedTouches: [{ screenX: 200 }] });
    assert.equal(sandbox.testBibleState.currentChapter, 1);
    informationListeners.touchstart({ changedTouches: [{ screenX: 50 }] });
    informationListeners.touchend({ changedTouches: [{ screenX: 200 }] });
    assert.equal(sandbox.testBibleState.CNname, '創世記');
    assert.equal(sandbox.testBibleState.currentChapter, 50);
});

test('family nodes open first appearance on double click and mobile double tap', async () => {
    const openedReferences = [];
    const sandbox = {
        console,
        setTimeout,
        clearTimeout,
        window: {
            addEventListener() {},
            escapeHTML: value => String(value ?? ''),
            async findFirstPersonBibleReference() { return '創世記 5:32'; },
            openBibleWithVerse(reference) { openedReferences.push(reference); }
        },
        document: {
            addEventListener() {},
            createElement() {
                return {
                    style: {},
                    children: [],
                    listeners: {},
                    classList: { add() {}, remove() {}, contains() { return false; } },
                    addEventListener(type, listener) { this.listeners[type] = listener; },
                    querySelector() { return null; },
                    appendChild(child) { this.children.push(child); }
                };
            }
        }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/family.js')}
        globalThis.testBuildFamilyDataMap = buildFamilyDataMap;
        globalThis.testCreateMainNode = createMainNode;
        globalThis.testCreateSiblingBranch = createSiblingBranch;`,
        sandbox
    );

    const [female] = sandbox.testBuildFamilyDataMap([{
        PersonID: 'Eve001',
        Name: '夏娃',
        Gender: ' f ',
        Main: 'Y',
        Generation: '1'
    }]);
    const femaleMainNode = sandbox.testCreateMainNode(female, 1);
    const femaleSiblingBranch = sandbox.testCreateSiblingBranch({
        personID: 'Sarah001',
        name: '撒拉',
        gender: 'F',
        children: []
    });
    const maleMainNode = sandbox.testCreateMainNode({ personID: 'Adam001', name: '亞當', gender: 'M' }, 1);
    const styles = readProjectFile('src/styles/main.css');

    assert.equal(female.gender, 'F');
    assert.equal(femaleMainNode.className, 'main-axis-node female-node');
    assert.equal(femaleSiblingBranch.children[0].className, 'sibling-node female-node');
    assert.equal(maleMainNode.className, 'main-axis-node');
    assert.match(styles, /\.main-axis-node\.female-node,[\s\S]*?background:\s*#fce4ec;/);

    let defaultPrevented = false;
    let propagationStopped = false;
    await femaleMainNode.ondblclick({
        preventDefault() { defaultPrevented = true; },
        stopPropagation() { propagationStopped = true; }
    });
    await femaleSiblingBranch.children[0].ondblclick({
        preventDefault() {},
        stopPropagation() {}
    });
    assert.equal(defaultPrevented, true);
    assert.equal(propagationStopped, true);
    assert.deepEqual(openedReferences, ['創世記 5:32', '創世記 5:32']);

    const touchPoint = (clientX, clientY) => ({ clientX, clientY });
    const touchEvent = point => ({
        target: { closest() { return null; } },
        touches: [point],
        changedTouches: [point],
        preventDefault() { this.defaultPrevented = true; }
    });
    const singleTapNode = sandbox.testCreateMainNode({ personID: 'SingleTap001', name: '單擊' }, 1);
    singleTapNode.listeners.touchstart(touchEvent(touchPoint(10, 10)));
    await singleTapNode.listeners.touchend(touchEvent(touchPoint(10, 10)));
    assert.equal(openedReferences.length, 2, 'a single tap should not open the first appearance');

    const doubleTapNode = sandbox.testCreateMainNode({ personID: 'DoubleTap001', name: '雙擊' }, 1);
    doubleTapNode.listeners.touchstart(touchEvent(touchPoint(10, 10)));
    await doubleTapNode.listeners.touchend(touchEvent(touchPoint(10, 10)));
    doubleTapNode.listeners.touchstart(touchEvent(touchPoint(10, 10)));
    const secondTap = touchEvent(touchPoint(10, 10));
    await doubleTapNode.listeners.touchend(secondTap);
    assert.equal(secondTap.defaultPrevented, true);
    let suppressedClick = false;
    doubleTapNode.onclick({
        preventDefault() { suppressedClick = true; },
        stopPropagation() {}
    });
    assert.equal(suppressedClick, true, 'the second synthetic click should be suppressed');
    assert.deepEqual(openedReferences, ['創世記 5:32', '創世記 5:32', '創世記 5:32']);
});

test('family genealogy views select separate Luke and Matthew lines and reset Matthew to Abraham', () => {
    const sandbox = {
        window: { addEventListener() {} },
        document: {
            addEventListener() {},
            getElementById() { return null; },
            querySelectorAll() { return []; }
        }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/family.js')}
        globalThis.testBuildFamilyDataMap = buildFamilyDataMap;
        globalThis.testSetFamilyGenealogy = setFamilyGenealogy;`,
        sandbox
    );

    const rows = [
        { PersonID: 'Abraham001', Name: '亞伯拉罕', Main: 'Y', Main_Matthew: 'Y', Generation: '21' },
        { PersonID: 'David001', Name: '大衛', ParentID: 'Abraham001', Main: 'Y', Main_Matthew: 'Y', Generation: '34' },
        { PersonID: 'Nathan001', Name: '拿單', ParentID: 'David001', Main: 'Y', SourceView: 'Luke', Generation: '35' },
        { PersonID: 'Solomon001', Name: '所羅門', ParentID: 'David001', Main_Matthew: 'Y', SourceView: 'Matthew', Generation: '35' },
        { PersonID: 'JosephLuke001', Name: '約瑟', ParentID: 'Nathan001', Main: 'Y', SourceView: 'Luke', Generation: '36' },
        { PersonID: 'JosephMatthew001', Name: '約瑟', ParentID: 'Solomon001', Main_Matthew: 'Y', SourceView: 'Matthew', Generation: '36' }
    ];

    const luke = sandbox.testBuildFamilyDataMap(rows);
    assert.deepEqual(Array.from(luke, person => person.personID), [
        'Abraham001', 'David001', 'Nathan001', 'JosephLuke001'
    ]);

    const matthew = sandbox.testBuildFamilyDataMap(rows, 'matthew');
    assert.deepEqual(Array.from(matthew, person => person.personID), [
        'Abraham001', 'David001', 'Solomon001', 'JosephMatthew001'
    ]);

    const resetTargets = [];
    sandbox.resetToAdam = personID => resetTargets.push(personID);
    sandbox.renderTree = () => {};
    sandbox.testSetFamilyGenealogy('matthew');
    assert.deepEqual(resetTargets, ['Abraham001']);

    const html = readProjectFile('index.html');
    assert.match(html, /data-family-genealogy="luke">路加福音的家譜/);
    assert.match(html, /data-family-genealogy="matthew">馬太福音家譜/);
});

test('Bio mode searches Family rows by Chinese name, English name, and stable ID', () => {
    const sandbox = { window: {} };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/Bio.js')}
        globalThis.testFilterBioPeople = filterBioPeople;`,
        sandbox
    );

    const people = [
        { Name: '亞當', en: 'Adam', PersonID: 'Adam001' },
        { Name: '夏娃', en: 'Eve', PersonID: 'Eve001' }
    ];
    assert.deepEqual(
        Array.from(sandbox.testFilterBioPeople(people, 'adam'), person => person.PersonID),
        ['Adam001']
    );
    assert.deepEqual(
        Array.from(sandbox.testFilterBioPeople(people, '夏娃'), person => person.PersonID),
        ['Eve001']
    );
    assert.deepEqual(
        Array.from(sandbox.testFilterBioPeople(people, 'EVE001'), person => person.PersonID),
        ['Eve001']
    );
});

test('Bio mode fills missing Biography values from the bundled Family snapshot only', () => {
    const sandbox = { window: {} };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/Bio.js')}
        globalThis.testMergeFamilyBiographyRows = mergeFamilyBiographyRows;`,
        sandbox
    );

    const onlineRows = [
        { PersonID: 'Adam001', Biography: '' },
        { PersonID: 'Eve001', Biography: 'Online biography' },
        { PersonID: 'Cain001', Biography: '' }
    ];
    const snapshotRows = [
        { PersonID: 'Adam001', Biography: 'Bundled biography' },
        { PersonID: 'Eve001', Biography: 'Older bundled biography' },
        { PersonID: 'Abel001', Biography: 'Unmatched biography' }
    ];

    assert.deepEqual(
        Array.from(sandbox.testMergeFamilyBiographyRows(onlineRows, snapshotRows), row => row.Biography),
        ['Bundled biography', 'Online biography', '']
    );
});

test('Bio scripture index references render as interactive Bible links', () => {
    const sandbox = { window: {} };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/Bio.js')}
        globalThis.testRenderBioReferenceIndex = renderBioReferenceIndex;`,
        sandbox
    );

    const html = sandbox.testRenderBioReferenceIndex('《創世記17:5》、《路加福音 3:34》。');
    assert.match(html, /data-bio-reference="創世記17:5"/);
    assert.match(html, /data-bio-reference="路加福音3:34"/);
    assert.equal((html.match(/class="bio-reference-link"/g) || []).length, 2);
    assert.doesNotMatch(html, /<script/);
});

test('Bio left and right navigation follows Family sheet order without wrapping', () => {
    const sandbox = { window: {} };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/Bio.js')}
        globalThis.testGetBioPersonAtOffset = getBioPersonAtOffset;`,
        sandbox
    );

    const people = [
        { PersonID: 'Adam001' },
        { PersonID: 'Cain001' },
        { PersonID: 'Abel001' }
    ];
    assert.equal(sandbox.testGetBioPersonAtOffset(people, 'Cain001', -1).PersonID, 'Adam001');
    assert.equal(sandbox.testGetBioPersonAtOffset(people, 'Cain001', 1).PersonID, 'Abel001');
    assert.equal(sandbox.testGetBioPersonAtOffset(people, 'Adam001', -1), null);
    assert.equal(sandbox.testGetBioPersonAtOffset(people, 'Abel001', 1), null);
});

test('all Family records have biography content and Bio mode reference wiring', () => {
    const parsedFamily = Papa.parse(readProjectFile('public/data/family.csv'), {
        header: true,
        skipEmptyLines: 'greedy'
    });
    assert.deepEqual(parsedFamily.errors, []);
    assert.ok(parsedFamily.meta.fields.includes('Biography'), 'Family CSV should include Biography');
    assert.equal(parsedFamily.data.length, 270, 'Family CSV should contain all 270 records');
    for (const person of parsedFamily.data) {
        assert.ok(person.Biography?.trim(), `${person.PersonID} should include Biography`);
    }

    const config = readProjectFile('public/reference-data-config.js');
    assert.match(config, /requiredHeaders:\s*\[[^\]]*'Biography'/);
    const html = readProjectFile('index.html');
    assert.match(html, /onclick="changeMode\('bio'/);
    assert.match(html, /src="\/src\/Bio\.js"/);
    assert.doesNotMatch(html, /id="biomode"[^>]*\bpl-12\b/);
    assert.doesNotMatch(html, /id="bioSearchInput"/);
    assert.match(html, /id="bioPersonSelect"/);
    assert.match(html, /id="bioPersonSelect" aria-label="選擇人物"/);
    assert.doesNotMatch(html, /<span>選擇人物<\/span>/);
    assert.doesNotMatch(html, /id="bioPeopleList"/);
    assert.doesNotMatch(readProjectFile('src/Bio.js'), /在聖經研讀中開啟/);
    const main = readProjectFile('src/main.js');
    assert.match(main, /'bio':\s*\{\s*showSearch:\s*true/);
    assert.match(main, /else if \(mode === 'bio'\) \{\s*handleBioSearch/);
    const styles = readProjectFile('src/styles/main.css');
    assert.match(styles, /#bioModeContainer\s*\{[^}]*inset:\s*4\.5rem 0 0;/s);
});

test('startup loader auto-retries once after 2 seconds and then offers manual retry', () => {
    const main = readProjectFile('src/main.js');
    const functionStart = main.indexOf('function clearStartupRetryState()');
    const functionEnd = main.indexOf('\nstartupRetryTimer = window.setTimeout', functionStart);
    assert.ok(functionStart >= 0 && functionEnd > functionStart, 'startup retry functions should be present');

    let reloadCount = 0;
    const values = new Map();
    const loader = {
        classList: { contains: () => false, add() {} },
        setAttribute() {}
    };
    const spinner = { classList: { add() {} } };
    const message = { textContent: '' };
    const retryButton = {
        classList: { remove() {} },
        onclick: null
    };
    const sandbox = {
        STARTUP_RETRY_STORAGE_KEY: 'mapbible-startup-retried',
        startupRetryTimer: null,
        sessionStorage: {
            getItem(key) { return values.get(key) ?? null; },
            setItem(key, value) { values.set(key, value); },
            removeItem(key) { values.delete(key); }
        },
        window: {
            clearTimeout() {},
            location: { reload() { reloadCount += 1; } }
        },
        document: {
            getElementById(id) {
                return {
                    startupLoader: loader,
                    startupSpinner: spinner,
                    startupMessage: message,
                    startupRetry: retryButton
                }[id] || null;
            }
        },
        console
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${main.slice(functionStart, functionEnd)}
        globalThis.testHandleStartupTimeout = handleStartupTimeout;`,
        sandbox
    );

    sandbox.testHandleStartupTimeout();
    assert.equal(reloadCount, 1, 'the first timeout should automatically reload once');
    assert.equal(values.get('mapbible-startup-retried'), 'true');

    sandbox.testHandleStartupTimeout();
    assert.equal(reloadCount, 1, 'a second timeout should not create a reload loop');
    assert.match(message.textContent, /自動重新整理後仍未完成/);
    assert.equal(typeof retryButton.onclick, 'function');
    retryButton.onclick();
    assert.equal(reloadCount, 2, 'the user can still manually retry');
    assert.equal(values.has('mapbible-startup-retried'), false);
});

test('main startup has one load initializer and no eager Bible prefetch', () => {
    const main = readProjectFile('src/main.js');
    const vendor = readProjectFile('src/vendor.js');
    const html = readProjectFile('index.html');
    assert.equal((main.match(/window\.addEventListener\(['"]load['"]/g) || []).length, 1);
    assert.doesNotMatch(main, /window\.onload\s*=/);
    assert.doesNotMatch(main, /prefetchOtherVersions/);
    assert.ok(vendor.includes("import 'leaflet.markercluster'"));
    assert.ok(main.includes('await window.MAPBIBLE_VENDOR_READY'));
    assert.ok(main.includes("typeof window.L?.markerClusterGroup !== 'function'"));
    assert.ok(html.includes('id="startupLoader"'));
    assert.match(main, /function showStartupError\(/);
    assert.ok(main.includes('const STARTUP_RETRY_DELAY_MS = 2000;'));
    assert.ok(main.includes("sessionStorage.getItem(STARTUP_RETRY_STORAGE_KEY) === 'true'"));
    assert.ok(main.includes('if (alreadyRetried)'));
});

test('main menu puts 3D progress mode first and includes Settings modal', () => {
    const html = readProjectFile('index.html');
    const progressBtnIdx = html.indexOf('id="progressmode"');
    const mapBtnIdx = html.indexOf('id="mapmode"');
    assert.ok(progressBtnIdx > 0 && mapBtnIdx > progressBtnIdx, '#progressmode must appear before #mapmode');
    assert.ok(html.includes('id="settingsmode"'), '#settingsmode must exist in main menu');
    assert.ok(html.includes('id="appSettingsDialog"'), '#appSettingsDialog must exist');
    assert.ok(html.includes('id="zionPanelBuild"'), 'Zion build drawer must exist');
    assert.ok(html.includes('id="zionPanelMinigames"'), 'Zion minigames modal must exist');
    assert.ok(html.includes('id="zionPanelFigures"'), 'Zion figures modal must exist');
    assert.ok(html.includes('id="zionPanelAchievements"'), 'Zion achievements modal must exist');
});

test('app-settings defaults to 3D progress landing page, zh-TW, and audio preferences', () => {
    const settingsSrc = readProjectFile('src/app-settings.js');
    assert.match(settingsSrc, /landingMode:\s*'progress'/);
    assert.match(settingsSrc, /language:\s*'zh-TW'/);
    assert.match(settingsSrc, /sfxEnabled:\s*true/);
    assert.match(settingsSrc, /bgmEnabled:\s*false/);
});

test('all six resources have a dedicated upgradable facility in progress landmarks', () => {
    const { sandbox } = createReadingProgressSandbox();
    const landmarks = JSON.parse(JSON.stringify(sandbox.window.mapBibleProgress.getLandmarks()));
    assert.equal(landmarks.length, 6);
    assert.deepEqual(
        landmarks.map(item => [item.id, item.resourceKey]),
        [
            ['garden', 'seeds'],
            ['grove', 'tokens'],
            ['lumberyard', 'wood'],
            ['walls', 'stone'],
            ['plaza', 'silver'],
            ['treasury', 'gold']
        ]
    );
    vm.runInContext('readingProgress.wood = 200; readingProgress.stone = 200; readingProgress.silver = 200; readingProgress.gold = 20; readingProgress.tokens = 200; readingProgress.seeds = 50;', sandbox);
    assert.equal(sandbox.window.mapBibleProgress.upgradeLandmark('lumberyard'), true);
    assert.equal(sandbox.window.mapBibleProgress.upgradeLandmark('treasury'), true);
    const updated = JSON.parse(vm.runInContext('JSON.stringify(readingProgress.upgrades)', sandbox));
    assert.equal(updated.lumberyard, 1);
    assert.equal(updated.treasury, 1);
});
