import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import Papa from 'papaparse';
import faqSubmit from '../netlify/functions/faq-submit.mjs';
import {
    getLocationAliases,
    getRecommendedMethod,
    makeAuditRows,
    mergeReviewClassifications,
    scanLocationOccurrences
} from '../scripts/audit-location-links.js';
import {
    CHARACTER_PROP_MAP, DEFAULT_PROP_HAND, HAND_PROP_SPECS, PROP_HANDS
} from '../src/props.js';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readProjectFile(relativePath) {
    return fs.readFileSync(path.join(projectRoot, relativePath), 'utf8');
}

test('Bible quiz has 500 unique, verse-linked questions in each section', async () => {
    const { buildBibleQuizBanks } = await import('../src/bible-quiz-bank.js');
    const bible = JSON.parse(readProjectFile('json/cuv.json'));
    const bookMap = vm.runInNewContext(`(${readProjectFile('src/bible.js')
        .match(/const BIBLE_ID_MAP = (\{[\s\S]*?\});/)[1]})`);
    const readRows = name => Papa.parse(readProjectFile(`public/data/${name}.csv`), {
        header: true, skipEmptyLines: 'greedy'
    }).data;
    const banks = buildBibleQuizBanks(
        bible, readRows('bible').reverse(), readRows('locations'), readRows('family'), name => bookMap[name]
    );
    const expected = {
        scripture: { spiritual: 200, place: 100, person: 100, chapter: 100 },
        geo: { place: 250, 'place-clue': 250 },
        figure: { person: 250, 'person-clue': 250 }
    };
    const seen = new Set();
    const books = new Map(bible.map(book => [book.id, book]));
    for (const [mode, questions] of Object.entries(banks)) {
        assert.equal(questions.length, 500);
        const counts = {};
        for (const question of questions) {
            assert.ok(!seen.has(question.prompt), `Repeated quiz prompt: ${question.prompt}`);
            seen.add(question.prompt);
            counts[question.kind] = (counts[question.kind] || 0) + 1;
            const { book, chapter, verse } = question.reference;
            const text = books.get(bookMap[book])?.chapters[chapter - 1]?.[verse - 1];
            assert.ok(text, `Invalid quiz hint: ${book} ${chapter}:${verse}`);
            assert.ok(question.wrong.length >= 3);
            assert.equal(new Set([question.answer, ...question.wrong]).size, question.wrong.length + 1);
            if (['spiritual', 'place', 'person'].includes(question.kind)) {
                assert.ok(text.includes(question.answer));
                assert.equal(question.prompt, text.replaceAll(question.answer, '【 ？ 】'));
                assert.ok(question.wrong.every(label => !text.includes(label)));
            }
        }
        assert.deepEqual(counts, expected[mode]);
    }
    for (const word of ['信心', '盼望']) {
        assert.ok(banks.scripture.some(question => question.kind === 'spiritual' && question.answer === word));
    }
});

function createAppSettingsSandbox(savedSettings = null, navigatorOverrides = {}) {
    const storedValues = new Map(
        savedSettings ? [['mapbible-app-settings', JSON.stringify(savedSettings)]] : []
    );
    const dispatchedEvents = [];
    const sandbox = {
        CustomEvent: class {
            constructor(type, options = {}) {
                this.type = type;
                this.detail = options.detail;
            }
        },
        document: {
            addEventListener() {},
            querySelectorAll() {
                return [];
            },
            getElementById() {
                return null;
            },
            documentElement: {}
        },
        localStorage: {
            getItem(key) {
                return storedValues.get(key) || null;
            },
            setItem(key, value) {
                storedValues.set(key, value);
            }
        },
        navigator: {
            userAgent: 'test',
            hardwareConcurrency: 8,
            deviceMemory: 8,
            ...navigatorOverrides
        },
        window: {
            addEventListener() {},
            clearInterval() {},
            dispatchEvent(event) {
                dispatchedEvents.push(event);
            }
        },
        console
    };
    vm.createContext(sandbox);
    vm.runInContext(readProjectFile('src/app-settings.js'), sandbox);
    return { settings: sandbox.window.mapBibleSettings, dispatchedEvents, storedValues, sandbox };
}

test('default interaction and background music volumes are both 50 percent', () => {
    const { settings } = createAppSettingsSandbox();
    assert.equal(settings.getSettings().sfxVolume, 0.5);
    assert.equal(settings.getSettings().bgmEnabled, false);
    assert.equal(settings.getSettings().bgmVolume, 0.5);
});

test('game audio loads on demand, reuses effects, and pauses music in the background', async () => {
    const { settings, sandbox } = createAppSettingsSandbox();
    const fetched = [];
    const tracks = [];
    const musicGains = [];
    const notes = [];
    let effectStarts = 0;
    let musicLoadCalls = 0;
    sandbox.document.visibilityState = 'visible';
    sandbox.fetch = async url => {
        fetched.push(url);
        return { ok: true, arrayBuffer: async () => new ArrayBuffer(0) };
    };
    sandbox.window.Audio = class {
        paused = true;
        constructor() { tracks.push(this); }
        load() { musicLoadCalls += 1; }
        play() { this.paused = false; return Promise.resolve(); }
        pause() { this.paused = true; }
    };
    sandbox.window.AudioContext = class {
        state = 'running';
        currentTime = 0;
        createGain() {
            return {
                connect() {},
                gain: { setTargetAtTime: value => musicGains.push(value), setValueAtTime() {}, exponentialRampToValueAtTime() {} }
            };
        }
        createOscillator() {
            return { connect() {}, start() {}, stop() {}, frequency: { setValueAtTime: value => notes.push(value) } };
        }
        createMediaElementSource() { return { connect() {} }; }
        async decodeAudioData() { return {}; }
        createBufferSource() { return { connect() {}, start() { effectStarts += 1; } }; }
    };
    assert.equal(tracks.length, 0);
    settings.updateSettings({ bgmEnabled: true, bgmVolume: 0.2 });
    assert.equal(tracks.length, 1);
    assert.match(tracks[0].src, /little-happiness\.mp3$/);
    assert.equal(tracks[0].preload, 'auto');
    assert.equal(musicLoadCalls, 1);
    assert.equal(tracks[0].loop, true);
    assert.equal(tracks[0].paused, false);
    assert.equal(musicGains.at(-1), 0.2);
    sandbox.document.visibilityState = 'hidden';
    vm.runInContext('syncBgmPlayback()', sandbox);
    assert.equal(tracks[0].paused, true);
    sandbox.document.visibilityState = 'visible';
    vm.runInContext('syncBgmPlayback()', sandbox);
    assert.equal(tracks[0].paused, false);
    settings.updateSettings({ bgmEnabled: false });
    assert.equal(tracks[0].paused, true);

    const { playSfx } = sandbox.window.mapBibleAudio;
    playSfx('card-reveal');
    assert.deepEqual(notes, [587.33], 'card reveal uses the deployed version’s confirm beep');
    await new Promise(resolve => setImmediate(resolve));
    playSfx('card-reveal');
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(notes, [587.33, 587.33]);
    assert.deepEqual(fetched, []);
    assert.equal(effectStarts, 0);
    notes.length = 0;
    playSfx('achievement');
    assert.deepEqual(notes.slice(0, 4), [523.25, 659.25, 783.99, 1046.5]);
    assert.deepEqual(notes.slice(4), [1318.51, 1567.98], 'achievement fanfare adds a soft sparkle tail');
    const actionMelodies = ['click', 'quiz-hint', 'villager-recruit', 'sanctuary-upgrade'].map(kind => {
        notes.length = 0;
        playSfx(kind);
        return notes.join(',');
    });
    assert.equal(new Set(actionMelodies).size, actionMelodies.length);
    settings.updateSettings({ sfxEnabled: false });
    notes.length = 0;
    playSfx('card-reveal');
    playSfx('page-turn');
    assert.equal(fetched.length, 0);
    assert.equal(notes.length, 0);
});

function createReadingProgressSandbox(savedProgress = null) {
    const storedValues = new Map(
        savedProgress ? [['mapbible-reading-progress', JSON.stringify(savedProgress)]] : []
    );
    const nodes = new Map();
    const writes = [];
    const dispatchedEvents = [];
    const createNode = () => {
        const classes = new Set();
        return {
            textContent: '',
            disabled: false,
            hidden: false,
            style: {},
            dataset: {},
            children: [],
            nextElementSibling: { textContent: '' },
            classList: {
                add(...names) { names.forEach(name => classes.add(name)); },
                remove(...names) { names.forEach(name => classes.delete(name)); },
                toggle(name, force) {
                    if (force === undefined ? !classes.has(name) : force) classes.add(name);
                    else classes.delete(name);
                    return classes.has(name);
                },
                contains(name) { return classes.has(name); }
            },
            listeners: {},
            attributes: {},
            addEventListener(type, listener) {
                this.listeners[type] = listener;
            },
            setAttribute(name, value) {
                this.attributes[name] = value;
            },
            replaceChildren(...children) {
                this.children = children;
            },
            appendChild(child) {
                this.children.push(child);
            },
            append(...children) {
                this.children.push(...children);
            },
        };
    };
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
        CHARACTER_PROP_MAP,
        PROP_HANDS,
        document,
        Event: class {
            constructor(type) { this.type = type; }
        },
        CustomEvent: class {
            constructor(type, options = {}) {
                this.type = type;
                this.detail = options.detail;
            }
        },
        window: {
            location: {
                href: 'https://mapbible.example/',
                origin: 'https://mapbible.example'
            },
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
        `${readProjectFile('src/reading-progress.js').replace(
            /^import \{ CHARACTER_PROP_MAP, PROP_HANDS \} from '\.\/props\.js';\r?\n/,
            ''
        )}
        globalThis.testLoadReadingProgress = loadReadingProgress;
        globalThis.testGrantChapterRewards = grantChapterRewards;
        globalThis.testParseBibleOutline = parseBibleOutline;
        globalThis.testBuildBibleAchievements = buildBibleAchievements;
        globalThis.testPrepareGenesisAchievements = outline => {
            BIBLE_ACHIEVEMENTS = parseBibleOutline('創世記', outline);
            achievementDefinitionsLoaded = true;
        };
        globalThis.testRenderAchievements = renderAchievements;
        globalThis.testSetBibleChapterRead = setBibleChapterRead;
        globalThis.testSetBibleReadingProgress = setBibleReadingProgress;
        globalThis.testAdvanceAchievementToast = () => {
            achievementToastVisible = false;
            showNextAchievementToast();
        };
        globalThis.testGetAchievementToastQueue = () =>
            achievementToastQueue.map(achievement => achievement.title);
        globalThis.testGetDeferredAchievementToastQueue = () =>
            deferredAchievementToastQueue.map(achievement => achievement.title);
        globalThis.testShowFigureUnlockReveal = showFigureUnlockReveal;
        globalThis.testCompleteFigureUnlockReveals = () => {
            figureUnlockRevealQueue = [];
            figureUnlockRevealActive = false;
            resolveFigureUnlockRevealWaiters();
        };
        globalThis.testUpgradeHouse = upgradeHouse;
        globalThis.testRecruitVillager = recruitVillager;
        globalThis.testRenderHouse = renderHouse;
        globalThis.testRenderFigures = renderFigures;
        globalThis.testGetBiblicalFiguresState = getBiblicalFiguresState;
        globalThis.testRenderReadingProgress = renderReadingProgress;
        globalThis.testShowResourceHourlyRate = showResourceHourlyRate;
        globalThis.testDismissResourceHourlyRate = dismissResourceHourlyRate;`,
        sandbox
    );
    return { sandbox, nodes, writes, dispatchedEvents };
}

test('graphics settings default to Auto quality and a 30 FPS cap', () => {
    const { settings } = createAppSettingsSandbox();
    const current = settings.getSettings();

    assert.equal(current.graphicsQuality, 'auto');
    assert.equal(current.graphicsFps, 30);
});

test('graphics settings persist supported FPS caps and reject unsupported values', () => {
    const { settings, dispatchedEvents, storedValues } = createAppSettingsSandbox({
        graphicsQuality: 'auto'
    });

    settings.updateSettings({ graphicsFps: 60 });
    assert.equal(settings.getSettings().graphicsFps, 60);
    assert.equal(JSON.parse(storedValues.get('mapbible-app-settings')).graphicsFps, 60);
    assert.equal(dispatchedEvents[dispatchedEvents.length - 1].detail.graphicsFps, 60);

    settings.updateSettings({ graphicsFps: 45 });
    assert.equal(settings.getSettings().graphicsFps, 30);
    assert.equal(settings.getSettings().graphicsQuality, 'auto');
});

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
    assert.ok(html.includes('src="/src/services/register-service-worker.js"'));
    const serviceWorkerRegistration = readProjectFile('src/services/register-service-worker.js');
    assert.ok(serviceWorkerRegistration.includes('import.meta.env?.DEV === true'));
    assert.ok(serviceWorkerRegistration.includes("register('/service-worker.js', { scope: '/' })"));
    assert.ok(serviceWorkerRegistration.includes("getRegistration('/')"));
    assert.ok(serviceWorkerRegistration.includes('window.location.reload()'));
    assert.equal(fs.existsSync(path.join(projectRoot, 'public', 'service-worker.js')), true);
    assert.equal(fs.existsSync(path.join(projectRoot, 'src', 'service-worker.js')), false);
    assert.equal(fs.existsSync(path.join(projectRoot, 'src', 'sw', 'service-worker.ts')), false);
});

test('the production service worker keeps offline downloads optional and precaches reference snapshots', () => {
    const worker = readProjectFile('public/service-worker.js');
    const requiredAssetsDeclaration = worker.match(/const REQUIRED_ASSETS = \[([\s\S]*?)\];/);
    assert.ok(requiredAssetsDeclaration, 'REQUIRED_ASSETS should be declared');
    const preCachedReferenceDeclaration = worker.match(/const PRE_CACHED_REFERENCE_DATA = \[([\s\S]*?)\];/);
    assert.ok(preCachedReferenceDeclaration, 'PRE_CACHED_REFERENCE_DATA should be declared');
    const preCachedMapDeclaration = worker.match(/const PRE_CACHED_MAP_DATA = \[([\s\S]*?)\];/);
    assert.ok(preCachedMapDeclaration, 'PRE_CACHED_MAP_DATA should be declared');
    const preCachedFigureDeclaration = worker.match(/const PRE_CACHED_FIGURE_ASSETS = \[([\s\S]*?)\];/);
    assert.ok(preCachedFigureDeclaration, 'PRE_CACHED_FIGURE_ASSETS should be declared');
    const preCachedZion3DDeclaration = worker.match(/const PRE_CACHED_ZION3D_ASSETS = \[([\s\S]*?)\];/);
    assert.ok(preCachedZion3DDeclaration, 'PRE_CACHED_ZION3D_ASSETS should be declared');
    const optionalOfflineDeclaration = worker.match(/const PRE_CACHED_OFFLINE_ASSETS = \[([\s\S]*?)\];/);
    assert.ok(optionalOfflineDeclaration, 'PRE_CACHED_OFFLINE_ASSETS should be declared');

    const preCachedReferenceData = Array.from(
        preCachedReferenceDeclaration[1].matchAll(/["']([^"']+)["']/g),
        match => match[1]
    );
    const preCachedMapData = Array.from(
        preCachedMapDeclaration[1].matchAll(/["']([^"']+)["']/g),
        match => match[1]
    );
    const preCachedFigureAssets = Array.from(
        preCachedFigureDeclaration[1].matchAll(/["']([^"']+)["']/g),
        match => match[1]
    );
    const preCachedZion3DAssets = Array.from(
        preCachedZion3DDeclaration[1].matchAll(/["']([^"']+)["']/g),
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
    for (const asset of [
        ...requiredAssets,
        ...preCachedReferenceData,
        ...preCachedMapData,
        ...preCachedFigureAssets
    ]) {
        const relativePath = asset === '/' ? 'index.html' : asset.replace(/^\/+/, '');
        const existsInProject = fs.existsSync(path.join(projectRoot, relativePath));
        const existsInPublic = fs.existsSync(path.join(projectRoot, 'public', relativePath));
        assert.ok(existsInProject || existsInPublic, `${asset} must exist in the build inputs`);
    }

    assert.deepEqual(preCachedReferenceData, [
        '/data/locations.csv',
        '/data/journeys.csv',
        '/data/family.csv',
        '/data/geo.csv',
        '/data/geo-coordinates.csv',
        '/data/bible.csv',
        '/data/faq.csv'
    ]);
    assert.deepEqual(preCachedMapData, [
        '/data/natural-earth-50m-countries.geojson',
        '/data/natural-earth-10m-biblical-region.geojson',
        '/data/natural-earth-10m-biblical-details.geojson',
        '/data/natural-earth-50m-biblical-relief.webp',
        '/data/geo-feature-metadata.json'
    ]);
    const characterModels = fs.readdirSync(path.join(projectRoot, 'public/asset/zion3d/characters'))
        .filter(file => file.endsWith('.glb'))
        .sort()
        .map(file => `/asset/zion3d/characters/${file}`);
    assert.deepEqual(preCachedFigureAssets.slice(1), characterModels);
    assert.equal(preCachedFigureAssets[0], '/asset/zion3d/cards/bible-adventure-card-back.jpg');
    assert.ok(optionalOfflineDeclaration[1].indexOf("'/json/cuv.json'")
        < optionalOfflineDeclaration[1].indexOf('...PRE_CACHED_FIGURE_ASSETS'),
    'Bible translations should be queued before character models');
    assert.ok(optionalOfflineDeclaration[1].indexOf('...PRE_CACHED_MAP_DATA')
        < optionalOfflineDeclaration[1].indexOf('...PRE_CACHED_FIGURE_ASSETS'),
    'offline map data should be queued before character models');
    assert.ok(optionalOfflineAssets.includes('/json/cuv.json'));
    assert.ok(optionalOfflineAssets.includes('/json/kjv.json'));
    assert.ok(!optionalOfflineAssets.includes('/json/wlc.json'));
    assert.ok(!optionalOfflineAssets.includes('/json/ognt.json'));
    assert.ok(preCachedZion3DAssets.includes('/asset/zion3d/nature/cow.glb'));
    assert.ok(preCachedZion3DAssets.includes('/asset/zion3d/nature/sheep.glb'));
    assert.ok(!optionalOfflineAssets.some(asset => asset.startsWith('/asset/zion3d/props/')),
        'prop GLBs must stream on demand rather than flood PRE_CACHED_OFFLINE_ASSETS');
    assert.ok(worker.includes('const OFFLINE_CACHE_BASE_BUDGET = 40 * 1024 * 1024;'));
    assert.ok(worker.includes('...PRE_CACHED_MAP_DATA'));
    assert.ok(!requiredAssets.includes('/json/cuv.json'));
    assert.ok(!requiredAssets.includes('/json/kjv.json'));
    assert.ok(!requiredAssets.includes('/data/faq.csv'));
    assert.ok(!requiredAssets.includes('/data/natural-earth-50m-countries.geojson'));
    assert.ok(!requiredAssets.includes('/data/natural-earth-10m-biblical-region.geojson'));
    assert.ok(!requiredAssets.includes('/data/natural-earth-10m-biblical-details.geojson'));
    assert.ok(worker.includes('PRE_CACHED_DATA.includes(asset) ? dataCache : appCache'));
    assert.ok(worker.includes('tile\\.openstreetmap'));
    assert.ok(worker.includes("const BUILD_ID = '__BUILD_ID__';"));
    assert.ok(worker.includes("const APP_CACHE = `${CACHE_PREFIX}app-${BUILD_ID}`;"));
    assert.ok(worker.includes("const DATA_CACHE = `${CACHE_PREFIX}data-${BUILD_ID}`;"));
    assert.ok(worker.includes("const BIBLE_VERSIONS_CACHE = `${CACHE_PREFIX}bible-versions-v1`;"));
    assert.match(worker, /activeCaches = new Set\([\s\S]*?BIBLE_VERSIONS_CACHE/);
    assert.ok(worker.includes("event.data?.type !== 'SET_OFFLINE_ACCESS'"));
    assert.ok(worker.includes('.then(removeOfflineAccessAssets)'));
    assert.ok(worker.includes('/asset/zion3d/characters/'));
    assert.ok(worker.includes('/asset/zion3d/props/'));
    assert.ok(worker.includes('/asset/zion3d/nature/'));
    assert.ok(worker.includes('const isZion3DModel = isLocalResource'));
    const main = readProjectFile('src/main.js');
    assert.match(main, /if \(event\.data\.status === 'ready'\)\s*\{\s*window\.mapBibleZion3D\?\.sync\?\.\(\);\s*\}/);
    assert.ok(worker.includes('SATELLITE_TILE_URL_PREFIX'));
    assert.ok(worker.includes('SATELLITE_TILE_PATH_PREFIX'));
});

test('offline asset downloads retry transient network failures and report exhausted retries', async () => {
    const worker = readProjectFile('public/service-worker.js');
    const functionStart = worker.indexOf('async function fetchOfflineAsset(');
    const functionEnd = worker.indexOf('\nasync function cacheOfflineAccessAssets', functionStart);
    assert.ok(functionStart >= 0 && functionEnd > functionStart, 'offline fetch retry helper should exist');

    let attempts = 0;
    const sandbox = {
        OFFLINE_ASSET_FETCH_MAX_ATTEMPTS: 3,
        fetch: async () => {
            attempts += 1;
            if (attempts < 3) throw new TypeError('Failed to fetch');
            return { ok: true, status: 200 };
        },
        setTimeout(callback) {
            callback();
            return 1;
        }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${worker.slice(functionStart, functionEnd)}
        globalThis.testFetchOfflineAsset = fetchOfflineAsset;`,
        sandbox
    );

    const signal = { aborted: false };
    const response = await sandbox.testFetchOfflineAsset(
        '/data/natural-earth-10m-biblical-details.geojson',
        signal
    );
    assert.equal(response.status, 200);
    assert.equal(attempts, 3, 'transient network failures should be retried before succeeding');

    attempts = 0;
    sandbox.fetch = async () => {
        attempts += 1;
        throw new TypeError('Failed to fetch');
    };
    await assert.rejects(
        sandbox.testFetchOfflineAsset('/data/natural-earth-10m-biblical-details.geojson', signal),
        /Failed to download offline asset \/data\/natural-earth-10m-biblical-details\.geojson: Failed to fetch/
    );
    assert.equal(attempts, 3, 'the download should stop after the configured retry limit');
});

test('hand props ship as compact GLBs with individual Hand.R fitting', () => {
    const scene = readProjectFile('src/zion-3d-scene.js');
    const propIds = [
        'alabaster_jar', 'balance', 'carpenter_mallet', 'censer', 'eden_fruit', 'flame',
        'fish_net', 'harp', 'horn_oil', 'keys', 'lamp', 'medical_kit', 'quill', 'scepter',
        'scroll', 'sheaf', 'shield', 'sling', 'staff', 'star', 'sword', 'tablets',
        'tambourine', 'trowel', 'trumpet'
    ];

    for (const propId of propIds) {
        const modelPath = path.join(projectRoot, 'public', 'asset', 'zion3d', 'props', `${propId}.glb`);
        assert.ok(fs.existsSync(modelPath), `${propId}.glb must be published`);
        const model = fs.readFileSync(modelPath);
        assert.equal(model.toString('ascii', 0, 4), 'glTF', `${propId}.glb must be binary glTF`);
        const sizeLimit = propId === 'fish_net' ? 350 * 1024 : 300 * 1024;
        assert.ok(model.length <= sizeLimit, `${propId}.glb must stay within its size budget`);
        assert.ok(scene.includes(`/asset/zion3d/props/${propId}.glb`), `${propId} must be loadable`);
        const spec = HAND_PROP_SPECS[propId];
        assert.ok(spec.size > 0 && spec.grip.length === 3 && spec.position.length === 3, `${propId} must be individually adjustable`);
        assert.equal(spec.tucked, true, `${propId} should use the tucked carry pose`);
        assert.equal(spec.elbow, 0.36, `${propId} should use the shared elbow bend`);
        assert.equal(spec.wrap, true, `${propId} should use the wrapped grip`);
    }

    assert.match(scene, /handSocket\.add\(mount\)/);
});

test('figure card animations are staggered and transition without idle gaps', async () => {
    const {
        getCardAnimationCue,
        getCardAnimationEnvelope,
        getRevealAnimationCue
    } = await import('../src/character-animation.js');
    const times = Array.from({ length: 1600 }, (_, index) => index * 0.05);
    const adamSchedule = times.map(time => getCardAnimationCue('adam', time).action);
    const eveSchedule = times.map(time => getCardAnimationCue('eve', time).action);

    assert.ok(adamSchedule.includes('walk'));
    assert.ok(adamSchedule.includes('wave'));
    assert.ok(!adamSchedule.includes('idle'), 'figure card previews should not pause between actions');
    assert.notDeepEqual(adamSchedule, eveSchedule);
    const revealActions = times.map(time => getRevealAnimationCue('abraham', time).action);
    const revealTransitions = [];
    revealActions.forEach((action, index) => {
        if (action !== (index === 0 ? null : revealActions[index - 1]) && action !== 'idle') {
            revealTransitions.push(action);
        }
    });
    for (const action of ['jump', 'cheer', 'dance', 'wave', 'spin', 'clap']) {
        assert.ok(revealActions.includes(action), `unlock reveals should repeat the ${action} action`);
    }
    const propCardActions = times.map(time =>
        getCardAnimationCue('abraham', time, 0, true).action
    );
    const propRevealActions = times.map(time =>
        getRevealAnimationCue('abraham', time, 0, true).action
    );
    for (const action of ['propLook', 'propShift', 'propInspect', 'propNod']) {
        assert.ok(propCardActions.includes(action), `prop card previews should include ${action}`);
        assert.ok(propRevealActions.includes(action), `prop unlock reveals should include ${action}`);
    }
    for (const action of ['wave', 'cheer', 'jump', 'spin', 'clap']) {
        assert.ok(!propCardActions.includes(action), `prop card previews should avoid ${action}`);
        assert.ok(!propRevealActions.includes(action), `prop unlock reveals should avoid ${action}`);
    }
    for (let index = 1; index < revealTransitions.length; index += 1) {
        assert.notEqual(revealTransitions[index], revealTransitions[index - 1]);
    }
    for (const figureId of ['adam', 'eve', 'moses', 'david']) {
        for (const time of times) {
            const cue = getCardAnimationCue(figureId, time);
            assert.ok(cue.progress >= 0 && cue.progress <= 1);
        }
    }

    assert.equal(getCardAnimationEnvelope(0), 0);
    assert.equal(getCardAnimationEnvelope(1), 0);
    assert.equal(getCardAnimationEnvelope(0.5), 1);
    assert.ok(getCardAnimationEnvelope(0.01) < 0.001);
    assert.ok(getCardAnimationEnvelope(0.99) < 0.001);

});

async function assertRaisedArmPoses(figureId) {
    const { Bone, Group, Matrix4, Quaternion, Vector3 } = await import('three');
    const {
        animateCharacterAction,
        animateCharacterInstance,
        createCharacterAnimationState
    } = await import('../src/character-animation.js');
    const bytes = fs.readFileSync(path.join(projectRoot, `public/asset/zion3d/characters/${figureId}.glb`));
    const jsonLength = bytes.readUInt32LE(12);
    const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
    const joints = new Set(gltf.skins.flatMap(skin => skin.joints));
    const nodes = gltf.nodes.map((node, index) => {
        const object = joints.has(index) ? new Bone() : new Group();
        object.name = node.name || '';
        if (node.matrix) {
            new Matrix4().fromArray(node.matrix).decompose(object.position, object.quaternion, object.scale);
        } else {
            object.position.fromArray(node.translation || [0, 0, 0]);
            object.quaternion.fromArray(node.rotation || [0, 0, 0, 1]);
            object.scale.fromArray(node.scale || [1, 1, 1]);
        }
        return object;
    });
    gltf.nodes.forEach((node, index) => {
        for (const child of node.children || []) nodes[index].add(nodes[child]);
    });
    const root = new Group();
    gltf.scenes[gltf.scene || 0].nodes.forEach(index => root.add(nodes[index]));
    const bones = {};
    root.traverse(node => {
        if (node.isBone) bones[node.name] = node;
    });
    root.updateMatrixWorld(true);
    const rightHandBeforeRelaxation = bones['Hand.R'].getWorldPosition(new Vector3());
    const leftHandBeforeRelaxation = bones['Hand.L'].getWorldPosition(new Vector3());
    const originalRightForearm = bones['LowerArm.R'].quaternion.clone();
    const originalLeftForearm = bones['LowerArm.L'].quaternion.clone();
    const animationState = createCharacterAnimationState(bones);
    const instance = { root, bones, ...animationState };
    root.updateMatrixWorld(true);
    const rightHandAtRest = bones['Hand.R'].getWorldPosition(new Vector3());
    const leftHandAtRest = bones['Hand.L'].getWorldPosition(new Vector3());
    if (['abraham', 'samson'].includes(figureId)) {
        assert.ok(rightHandAtRest.x > rightHandBeforeRelaxation.x, 'right forearm should bend inward');
        assert.ok(leftHandAtRest.x < leftHandBeforeRelaxation.x, 'left forearm should bend inward');
        assert.ok(Math.abs(originalRightForearm.angleTo(animationState.restQuat['LowerArm.R']) - Math.PI / 18) < 1e-4);
        assert.ok(Math.abs(originalLeftForearm.angleTo(animationState.restQuat['LowerArm.L']) - Math.PI / 18) < 1e-4);
    }
    const shoulderPosition = bones['Shoulder.R'].getWorldPosition(new Vector3());
    const getTwistAngle = (boneName, axis) => {
        const relative = animationState.armRestQuat[boneName].clone().invert()
            .multiply(bones[boneName].quaternion);
        const vector = new Vector3(relative.x, relative.y, relative.z);
        const twistVector = axis.clone().multiplyScalar(vector.dot(axis));
        const twist = new Quaternion(
            twistVector.x, twistVector.y, twistVector.z, relative.w
        ).normalize();
        return 2 * Math.atan2(
            new Vector3(twist.x, twist.y, twist.z).dot(axis),
            twist.w
        );
    };
    const assertNoForearmRoll = (side) => {
        const rig = animationState.waveRig[side];
        const forearmTwist = getTwistAngle(`LowerArm.${side}`, rig.forearmLongAxis);
        const handTwist = getTwistAngle(`Hand.${side}`, rig.handLongAxis);
        assert.ok(Math.abs(forearmTwist) <= 0.5, `the ${side} forearm twist must remain under 0.5 radians`);
        assert.ok(Math.abs(handTwist) < 1e-5, `the ${side} wrist must not twist around its longitudinal axis`);
    };

    animateCharacterAction(instance, 'wave', 0.5, 1.125);
    root.updateMatrixWorld(true);
    const handPosition = bones['Hand.R'].getWorldPosition(new Vector3());

    assert.ok(handPosition.x < shoulderPosition.x, 'the right hand should stay on the character right side');
    assert.ok(handPosition.y > shoulderPosition.y, 'the right hand should be raised above the shoulder');
    assert.ok(handPosition.z > shoulderPosition.z, 'the hand should stay in front, not move behind the character');
    assertNoForearmRoll('R');
    const wavePalmNormal = new Vector3(0, 0, 1).applyQuaternion(
        bones['Hand.R'].getWorldQuaternion(new Quaternion())
    );
    assert.ok(wavePalmNormal.z < 0, 'the raised palm should face forward');
    const upperArmTwist = Math.abs(getTwistAngle(
        'UpperArm.R',
        animationState.waveRig.R.upperArmLongAxis
    ));
    assert.ok(
        upperArmTwist >= 50 * Math.PI / 180 &&
            upperArmTwist <= 60 * Math.PI / 180 + 1e-5,
        'the upper arm should absorb the intentional outward roll'
    );

    const forearmAtPeak = bones['LowerArm.R'].quaternion.clone();
    const handAtPeak = bones['Hand.R'].quaternion.clone();
    animateCharacterAction(instance, 'wave', 0.5, 1.3);
    assert.ok(
        forearmAtPeak.angleTo(bones['LowerArm.R'].quaternion) > 0.05,
        'the forearm should oscillate while the arm is raised'
    );
    assert.ok(
        handAtPeak.angleTo(bones['Hand.R'].quaternion) > 0.05,
        'the wrist should trail the forearm wave'
    );
    assertNoForearmRoll('R');

    for (const animationMode of ['ambient', 'reveal']) {
        for (const progress of [0.25, 0.7]) {
            animateCharacterInstance(instance, 0, {
                animationMode,
                figureId,
                phase: 0,
                pointerX: 0,
                shareElapsed: progress * 2.25
            });
            assertNoForearmRoll('R');
        }
        animateCharacterInstance(instance, 0, {
            animationMode,
            figureId,
            phase: 0,
            pointerX: 0,
            shareElapsed: 0
        });
        assert.ok(
            bones['LowerArm.R'].quaternion.equals(animationState.restQuat['LowerArm.R']),
            `${animationMode} animation should reset the forearm to the relaxed I-pose`
        );
        assert.ok(
            bones['LowerArm.L'].quaternion.equals(animationState.restQuat['LowerArm.L']),
            `${animationMode} animation should reset both sides to the relaxed I-pose`
        );
    }

    if (['abraham', 'samson'].includes(figureId)) {
        for (const [name, rotation] of Object.entries(animationState.restQuat)) {
            bones[name].quaternion.copy(rotation);
        }
        root.position.set(0, 0, 0);
        root.rotation.set(0, 0, 0);
        animateCharacterAction(instance, 'cheer', 0.5);
        root.updateMatrixWorld(true);

        for (const side of ['L', 'R']) {
            const hand = bones[`Hand.${side}`].getWorldPosition(new Vector3());
            const shoulder = bones[`Shoulder.${side}`].getWorldPosition(new Vector3());
            assert.ok(hand.y > shoulder.y, `the ${side} cheering hand should be raised above the shoulder`);
            assertNoForearmRoll(side);
        }
    }
}

for (const figureId of Object.keys(CHARACTER_PROP_MAP)) {
    test(`right-hand wave and two-handed cheer raise the hands without forearm roll (${figureId})`,
        () => assertRaisedArmPoses(figureId));
}

test('figure card props retain their configured grip through animation changes', async () => {
    const { Bone, Group, Quaternion, Vector3 } = await import('three');
    const {
        ANIMATED_BONE_NAMES,
        animateCharacterInstance,
        createCharacterAnimationState,
        getCardAnimationCue
    } = await import('../src/character-animation.js');
    const bones = {};
    for (const name of [...ANIMATED_BONE_NAMES, 'Hand.L']) {
        bones[name] = new Bone();
        bones[name].name = name;
    }
    const animationState = createCharacterAnimationState(bones);
    const tuckedHandRest = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.3);
    const instance = {
        root: new Group(),
        bones,
        ...animationState,
        handSockets: { R: bones['Hand.R'] },
        tuckedHandRests: { R: tuckedHandRest },
        holdingProps: [{ hand: 'R', spec: HAND_PROP_SPECS.staff }]
    };
    const actionTimes = {};
    for (let time = 0; time < 40; time += 0.01) {
        const action = getCardAnimationCue('adam', time, 0, true).action;
        if (action === 'propLook' || action === 'propInspect') actionTimes[action] = time;
        if (actionTimes.propLook !== undefined && actionTimes.propInspect !== undefined) break;
    }
    assert.ok(actionTimes.propLook !== undefined && actionTimes.propInspect !== undefined);

    const rotations = [];
    for (const time of [actionTimes.propLook, actionTimes.propInspect]) {
        animateCharacterInstance(instance, time, {
            animationMode: 'ambient',
            figureId: 'adam',
            phase: 0,
            pointerX: 0,
            hasProps: true
        });
        rotations.push({
            upperArm: bones['UpperArm.R'].quaternion.clone(),
            lowerArm: bones['LowerArm.R'].quaternion.clone(),
            hand: bones['Hand.R'].quaternion.clone()
        });
    }
    assert.ok(rotations[0].upperArm.equals(rotations[1].upperArm));
    assert.ok(rotations[0].lowerArm.equals(rotations[1].lowerArm));
    assert.ok(rotations[0].hand.equals(rotations[1].hand));
    assert.ok(rotations[0].hand.equals(tuckedHandRest));

    const expectedElbow = animationState.restQuat['LowerArm.R'].clone()
        .multiply(new Quaternion().setFromAxisAngle(
            animationState.localAxes['LowerArm.R'].x,
            -HAND_PROP_SPECS.staff.elbow
        ));
    assert.ok(rotations[0].lowerArm.equals(expectedElbow));
});

test('biblical figure prop assignments are centralized in props.js', () => {
    const readingProgress = readProjectFile('src/reading-progress.js');
    const figuresStart = readingProgress.indexOf('const BIBLICAL_FIGURES = [');
    const figuresEnd = readingProgress.indexOf('\nconst RESOURCE_LABELS', figuresStart);
    assert.ok(figuresStart >= 0 && figuresEnd > figuresStart);
    const { sandbox } = createReadingProgressSandbox();
    const figures = JSON.parse(vm.runInContext(
        'JSON.stringify(testGetBiblicalFiguresState())',
        sandbox
    ));
    const figureIds = figures.map(figure => figure.id);
    assert.deepEqual(figureIds, [
        'adam', 'eve', 'noah', 'abraham', 'sarah', 'isaac', 'jacob', 'joseph',
        'moses', 'aaron', 'miriam', 'joshua', 'deborah', 'gideon', 'samson', 'ruth',
        'david', 'samuel', 'solomon', 'elijah', 'elisha', 'jonah', 'isaiah', 'jeremiah',
        'nehemiah', 'ezra', 'esther', 'job', 'ezekiel', 'daniel', 'joseph_carpenter',
        'mary', 'john_baptist', 'peter', 'john', 'matthew', 'mary_magdalene', 'paul',
        'timothy', 'luke'
    ]);
    assert.equal(figures.length, 40);
    const figureUnlockBooks = figures.map(figure => {
        assert.equal(figure.books.length, 1, `${figure.id} must unlock from one book`);
        return figure.books[0];
    });
    assert.equal(new Set(figureUnlockBooks).size, figures.length,
        'each Bible book may unlock at most one current figure');
    const bibleBookChapters = new Map(Array.from(
        readProjectFile('src/bible.js').matchAll(/\{ name: "([^"]+)", chapters: (\d+) \}/g),
        match => [match[1], Number(match[2])]
    ));
    const unlockBookPositions = figureUnlockBooks
        .map(book => [...bibleBookChapters.keys()].indexOf(book))
        .sort((first, second) => first - second);
    assert.ok(unlockBookPositions.every(position => position >= 0),
        'figure unlock books must be in the 66-book canon');
    assert.ok(unlockBookPositions.slice(1).every((position, index) =>
        position - unlockBookPositions[index] <= 4
    ), 'current figure unlocks should be spread across the canon');
    for (const figure of figures) {
        assert.ok(figure.name && figure.title && figure.role && figure.icon, `${figure.id} needs identity details`);
        assert.ok(figure.bioPersonId, `${figure.id} needs an exact biography identity`);
        assert.ok(
            figure.bioSummary.length >= 90 && figure.bioSummary.length <= 140,
            `${figure.id} needs a biography summary of about 100 Traditional Chinese characters`
        );
        assert.ok(figure.books.length > 0 && figure.requiredCount > 0, `${figure.id} needs a reading requirement`);
        assert.ok(figure.book && figure.chapter && figure.mapPlace, `${figure.id} needs navigation targets`);
        assert.equal(figure.mapPos.length, 2, `${figure.id} needs map coordinates`);
        assert.deepEqual(Object.keys(figure.stats), ['faith', 'wisdom', 'courage', 'compassion']);
        assert.ok(figure.murmurs.length > 0, `${figure.id} needs character dialogue`);
        assert.ok(
            figure.requiredCount <= bibleBookChapters.get(figure.books[0]),
            `${figure.id} unlock threshold must fit within ${figure.books[0]}`
        );
    }

    assert.equal(Object.keys(CHARACTER_PROP_MAP).length, 40, 'the map should cover all biblical figures in the 3D sheet');
    for (const figureId of figureIds) {
        assert.ok(CHARACTER_PROP_MAP[figureId], `${figureId} should have a prop assignment`);
    }
    for (const [figureId, propIds] of Object.entries(CHARACTER_PROP_MAP)) {
        assert.ok(Array.isArray(propIds) && propIds.length > 0, `${figureId} should have an ordered prop list`);
        assert.ok(propIds.length <= PROP_HANDS.length, `${figureId} should not exceed the available hand count`);
        assert.ok(propIds.some(propId => propId !== ''), `${figureId} should hold at least one prop`);
        for (const propId of propIds) {
            if (propId === '') continue;
            assert.ok(HAND_PROP_SPECS[propId], `${propId} should have a hand prop spec`);
        }
    }
    assert.deepEqual(CHARACTER_PROP_MAP.ruth, ['sheaf']);
    assert.deepEqual(CHARACTER_PROP_MAP.esther, ['scepter']);
    assert.deepEqual(CHARACTER_PROP_MAP.joshua, ['sword', 'shield']);
    assert.deepEqual(CHARACTER_PROP_MAP.david, ['sling', 'harp']);
    assert.deepEqual(CHARACTER_PROP_MAP.miriam, ['tambourine']);
    assert.deepEqual(CHARACTER_PROP_MAP.mary_magdalene, ['alabaster_jar']);
    assert.deepEqual(CHARACTER_PROP_MAP.samson, ['', 'shield']);
    assert.deepEqual(figures.find(figure => figure.id === 'samson').props, [
        { prop: 'shield', hand: 'L' }
    ]);
    assert.equal(DEFAULT_PROP_HAND, 'R');
    assert.deepEqual(PROP_HANDS, ['R', 'L']);
});

test('characters can attach and position props in both hands', async () => {
    const previousWindow = globalThis.window;
    const previousDocument = globalThis.document;
    const hadWindow = Object.hasOwn(globalThis, 'window');
    const hadDocument = Object.hasOwn(globalThis, 'document');
    globalThis.window = {};
    globalThis.document = { readyState: 'loading', addEventListener() {} };
    try {
        const { Bone, BoxGeometry, Group, Mesh, Quaternion, Vector3 } = await import('three');
        const { attachHandPropModel, updateHandPropTransform } = await import('../src/zion-3d-scene.js?dual-prop-test');
        const root = new Group();
        const rightForearm = new Group();
        const leftForearm = new Group();
        const rightHand = new Bone();
        const leftHand = new Bone();
        rightHand.position.y = -0.25;
        leftHand.position.y = -0.25;
        rightForearm.add(rightHand);
        leftForearm.add(leftHand);
        root.add(rightForearm, leftForearm);
        const along = new Vector3(0, -1, 0);
        const rightInward = new Vector3(1, 0, 0);
        const leftInward = new Vector3(-1, 0, 0);
        const rig = {
            root,
            normScale: 1,
            bones: { 'LowerArm.R': rightForearm, 'LowerArm.L': leftForearm },
            handSockets: { R: rightHand, L: leftHand },
            gripFrames: {
                R: { along, inward: rightInward, length: 0.25 },
                L: { along, inward: leftInward, length: 0.25 }
            }
        };
        const template = { scene: new Mesh(new BoxGeometry(1, 2, 1)) };
        const rightProp = attachHandPropModel(rig, 'staff', template, 'R');
        const leftProp = attachHandPropModel(rig, 'shield', template, 'L');
        assert.equal(rightProp.parent, rightHand);
        assert.equal(leftProp.parent, leftHand);
        assert.equal(rig.handPropTransforms.length, 2);
        const rightPalm = rightInward.clone().applyQuaternion(rightHand.getWorldQuaternion(new Quaternion()));
        const leftPalm = leftInward.clone().applyQuaternion(leftHand.getWorldQuaternion(new Quaternion()));
        assert.ok(leftPalm.distanceTo(rightPalm.multiply(new Vector3(-1, 1, 1))) < 1e-6,
            'the left palm should mirror the right instead of twisting outward');

        root.rotation.y = Math.PI / 3;
        updateHandPropTransform(rig);
        const forward = new Vector3(0, 0, 1).applyQuaternion(root.getWorldQuaternion(new Quaternion()));
        forward.y = 0;
        forward.normalize();
        const right = new Vector3(0, -1, 0).cross(forward);
        for (const [index, transform] of rig.handPropTransforms.entries()) {
            const handOffset = index === 1 ? -1 : 1;
            const expected = transform.handSocket.localToWorld(transform.palmAnchor.clone())
                .addScaledVector(right, HAND_PROP_SPECS[index === 0 ? 'staff' : 'shield'].position[0] * handOffset)
                .addScaledVector(new Vector3(0, -1, 0), -HAND_PROP_SPECS[index === 0 ? 'staff' : 'shield'].position[1])
                .addScaledVector(forward, HAND_PROP_SPECS[index === 0 ? 'staff' : 'shield'].position[2]);
            assert.ok(transform.mount.getWorldPosition(new Vector3()).distanceTo(expected) < 1e-6);
        }
    } finally {
        if (hadWindow) globalThis.window = previousWindow;
        else delete globalThis.window;
        if (hadDocument) globalThis.document = previousDocument;
        else delete globalThis.document;
    }
});

test('left staff-tilted hand props mirror across the character midplane without flipping over', async () => {
    const previousWindow = globalThis.window;
    const previousDocument = globalThis.document;
    const hadWindow = Object.hasOwn(globalThis, 'window');
    const hadDocument = Object.hasOwn(globalThis, 'document');
    globalThis.window = {};
    globalThis.document = { readyState: 'loading', addEventListener() {} };
    try {
        const { Bone, BoxGeometry, Group, Mesh, Vector3 } = await import('three');
        const { attachHandPropModel } = await import('../src/zion-3d-scene.js?censer-mirror-test');
        const root = new Group();
        const rightForearm = new Group();
        const leftForearm = new Group();
        rightForearm.position.x = 0.3;
        leftForearm.position.x = -0.3;
        const rightHand = new Bone();
        const leftHand = new Bone();
        rightHand.position.y = -0.25;
        leftHand.position.y = -0.25;
        rightForearm.add(rightHand);
        leftForearm.add(leftHand);
        root.add(rightForearm, leftForearm);
        const rig = {
            root,
            normScale: 1,
            bones: { 'LowerArm.R': rightForearm, 'LowerArm.L': leftForearm },
            handSockets: { R: rightHand, L: leftHand },
            gripFrames: {
                R: { along: new Vector3(0, -1, 0), inward: new Vector3(1, 0, 0), length: 0.25 },
                L: { along: new Vector3(0, -1, 0), inward: new Vector3(-1, 0, 0), length: 0.25 }
            }
        };
        const template = { scene: new Mesh(new BoxGeometry(1, 1, 1)) };
        const rightCenser = attachHandPropModel(rig, 'censer', template, 'R');
        const leftCenser = attachHandPropModel(rig, 'censer', template, 'L');
        const point = new Vector3(0.13, 0.27, -0.17);
        const rightWorld = rightCenser.children[0].localToWorld(point.clone());
        const leftWorld = leftCenser.children[0].localToWorld(point.clone());

        assert.ok(leftWorld.distanceTo(new Vector3(-rightWorld.x, rightWorld.y, rightWorld.z)) < 1e-6,
            'the left censer should be a reflection of the right-hand censer across character-right');
    } finally {
        if (hadWindow) globalThis.window = previousWindow;
        else delete globalThis.window;
        if (hadDocument) globalThis.document = previousDocument;
        else delete globalThis.document;
    }
});

test('hand prop scale multiplier scales prop size and configured hand offsets', async () => {
    const previousWindow = globalThis.window;
    const previousDocument = globalThis.document;
    const hadWindow = Object.hasOwn(globalThis, 'window');
    const hadDocument = Object.hasOwn(globalThis, 'document');
    globalThis.window = {};
    globalThis.document = { readyState: 'loading', addEventListener() {} };
    try {
        const { Bone, BoxGeometry, Group, Mesh } = await import('three');
        const { attachHandPropModel } = await import('../src/zion-3d-scene.js?scaled-prop-test');
        const root = new Group();
        const handSocket = new Bone();
        root.add(handSocket);
        const rig = {
            root,
            normScale: 1,
            bones: {},
            handSockets: { R: handSocket }
        };
        const scaleMultiplier = 0.5;
        const mount = attachHandPropModel(
            rig,
            'staff',
            { scene: new Mesh(new BoxGeometry(1, 2, 1)) },
            'R',
            scaleMultiplier
        );

        assert.ok(Math.abs(mount.scale.x - HAND_PROP_SPECS.staff.size / 2 * scaleMultiplier) < 1e-6);
        assert.deepEqual(
            rig.handPropTransforms[0].position,
            HAND_PROP_SPECS.staff.position.map(offset => offset * scaleMultiplier)
        );
    } finally {
        if (hadWindow) globalThis.window = previousWindow;
        else delete globalThis.window;
        if (hadDocument) globalThis.document = previousDocument;
        else delete globalThis.document;
    }
});

test('hand props wait for character models, including models queued while loading', async () => {
    const source = readProjectFile('src/zion-3d-scene.js');
    const method = source.match(/    async ensureCharacterModelsLoaded\(keys\) \{[\s\S]*?\n    \}/);
    assert.ok(method);
    const load = vm.runInNewContext(`({${method[0]}}).ensureCharacterModelsLoaded`, {
        CHARACTER_MODEL_PATHS: { abraham: 'abraham', ruth: 'ruth', moses: 'moses' },
        PROP_MODEL_PATHS: { staff: 'staff', scroll: 'scroll' }
    });
    const requests = new Map();
    const controller = {
        quality: 'high',
        glbTemplates: {},
        glbLoadingPromises: new Map(),
        pendingCharacterKeys: new Set(),
        characterLoadBatch: null,
        characterLoader: { load(url, complete) { requests.set(url, complete); } },
        updateCharacterActorsForModelKey() {},
        syncFromProgressState() {}
    };
    const turn = () => new Promise(resolve => setImmediate(resolve));
    const batch = load.call(controller, ['staff', 'abraham', 'ruth']);
    await turn();
    assert.deepEqual([...requests.keys()], ['abraham', 'ruth']);
    const nextBatch = load.call(controller, ['scroll', 'moses']);
    requests.get('abraham')({});
    await turn();
    assert.deepEqual([...requests.keys()], ['abraham', 'ruth']);
    requests.get('ruth')({});
    await turn();
    assert.deepEqual([...requests.keys()], ['abraham', 'ruth', 'moses']);
    requests.get('moses')({});
    await turn();
    assert.deepEqual([...requests.keys()], ['abraham', 'ruth', 'moses', 'staff', 'scroll']);
    requests.get('staff')({});
    requests.get('scroll')({});
    await Promise.all([batch, nextBatch]);
});

test('staff grip stays at the palm as the arm swings, and pasture models follow their walking route', async () => {
    const previousWindow = globalThis.window;
    const previousDocument = globalThis.document;
    const hadWindow = Object.hasOwn(globalThis, 'window');
    const hadDocument = Object.hasOwn(globalThis, 'document');
    globalThis.window = {};
    globalThis.document = { readyState: 'loading', addEventListener() {} };
    try {
        const {
            Bone, Box3, BoxGeometry, BufferAttribute, Group, Mesh, Quaternion, Skeleton, SkinnedMesh, Vector3
        } = await import('three');
        const {
            attachHandPropModel, createGroundAnimalModel, getPastureAnimalPlacements,
            getTerrainSurfaceHeight, updateHandPropTransform, updatePastureAnimal
        } = await import('../src/zion-3d-scene.js?pose-test');
        const arm = new Group();
        const hand = new Bone();
        const root = new Group();
        root.rotation.y = 0.7;
        root.add(arm);
        arm.scale.setScalar(2);
        arm.rotation.x = -0.4;
        hand.position.y = -0.25;
        arm.add(hand);
        const staff = new Mesh(new BoxGeometry(1, 2, 1));
        const rig = { root, handSocket: hand, bones: { 'LowerArm.R': arm }, normScale: 2 };
        const mount = attachHandPropModel(rig, 'staff', { scene: staff });
        assert.ok(mount);
        const grip = new Vector3(-0.21, -0.20, -0.11);
        const staffScale = mount.getWorldScale(new Vector3());
        assert.ok(Math.abs(staffScale.y * 2 - 2.05) < 1e-6);
        const handGeometry = new BoxGeometry(0.03, 0.2, 0.07).translate(0, -0.10, 0);
        const skinIndices = new Uint16Array(handGeometry.attributes.position.count * 4);
        const skinWeights = new Float32Array(skinIndices.length);
        for (let i = 0; i < skinWeights.length; i += 4) skinWeights[i] = 1;
        handGeometry.setAttribute('skinIndex', new BufferAttribute(skinIndices, 4));
        handGeometry.setAttribute('skinWeight', new BufferAttribute(skinWeights, 4));
        const skin = new SkinnedMesh(handGeometry);
        hand.add(skin);
        skin.bind(new Skeleton([hand]));
        const scroll = attachHandPropModel({
            ...rig, gripFrame: { along: new Vector3(0, -1, 0), inward: new Vector3(0, 0, -1), length: 0.25 }
        }, 'scroll', { scene: staff });
        const carryAxis = prop => new Vector3(0, 1, 0)
            .applyQuaternion(prop.getWorldQuaternion(new Quaternion()))
            .applyQuaternion(root.getWorldQuaternion(new Quaternion()).invert());
        assert.ok(carryAxis(scroll).z > 0.90, 'scroll points forward alongside the waist');
        const rest = handGeometry.attributes.position;
        const curled = skin.geometry.attributes.position;
        for (let i = 0; i < rest.count; i++) {
            if (rest.getY(i) < -0.18) assert.ok(curled.getZ(i) < rest.getZ(i) - 0.05, 'fingers curl toward the palm');
            else assert.equal(curled.getZ(i), rest.getZ(i), 'vertices by the wrist remain fixed');
        }
        for (const pitch of [-0.4, 0.28]) {
            arm.rotation.x = pitch;
            root.rotation.y += 0.42;
            updateHandPropTransform(rig);
            updateHandPropTransform(rig);
            const raisedStaffAxis = new Vector3(0, 0.5, Math.sqrt(3) / 2);
            assert.ok(carryAxis(mount).distanceTo(raisedStaffAxis) < 1e-6, 'the staff tip stays raised 30 degrees');
            const expectedAnchor = hand.localToWorld(rig.handPropTransform.palmAnchor.clone());
            const characterForward = new Vector3(0, 0, 1).applyQuaternion(root.getWorldQuaternion(new Quaternion()));
            characterForward.y = 0;
            characterForward.normalize();
            const characterDown = new Vector3(0, -1, 0);
            const characterRight = new Vector3().crossVectors(characterDown, characterForward);
            const [offsetX, offsetY, offsetZ] = HAND_PROP_SPECS.staff.position;
            expectedAnchor
                .addScaledVector(characterRight, offsetX)
                .addScaledVector(characterDown, -offsetY)
                .addScaledVector(characterForward, offsetZ);
            assert.ok(mount.getWorldPosition(new Vector3()).distanceTo(expectedAnchor) < 1e-6,
                'the staff position offset does not accumulate across updates');
            assert.ok(mount.children[0].localToWorld(grip.clone()).distanceTo(expectedAnchor) < 1e-6,
                'the configured grip point remains at the prop anchor');
            const scrollAxis = new Vector3(0, 1, 0).applyQuaternion(scroll.getWorldQuaternion(new Quaternion()));
            const wrist = hand.getWorldPosition(new Vector3());
            const forearm = wrist.clone().sub(arm.getWorldPosition(new Vector3())).normalize();
            const palmNormal = new Vector3(0, 0, -1).applyQuaternion(hand.getWorldQuaternion(new Quaternion()));
            assert.ok(Math.abs(scrollAxis.dot(forearm)) < 1e-6);
            assert.ok(Math.abs(scrollAxis.dot(palmNormal)) < 1e-6);
            const scrollGrip = hand.localToWorld(new Vector3(0, -0.25 * 0.44, -0.25 * 0.28));
            assert.ok(scroll.children[0].localToWorld(new Vector3(0, -0.20, 0)).distanceTo(scrollGrip) < 1e-6);
        }

        const quillRig = { root, handSocket: hand, bones: rig.bones, normScale: 2 };
        const originalQuillPosition = HAND_PROP_SPECS.quill.position;
        try {
            HAND_PROP_SPECS.quill.position = [0, 0, 0];
            const quillBase = attachHandPropModel(quillRig, 'quill', { scene: staff });
            HAND_PROP_SPECS.quill.position = [0.03, -0.04, 0.05];
            const quill = attachHandPropModel(quillRig, 'quill', { scene: staff });
            for (const heading of [0, Math.PI / 2]) {
                root.rotation.y = heading;
                updateHandPropTransform(quillRig);
                const delta = quill.getWorldPosition(new Vector3()).sub(quillBase.getWorldPosition(new Vector3()));
                const expected = new Vector3(-0.03, -0.04, 0.05).applyQuaternion(root.quaternion);
                assert.ok(delta.distanceTo(expected) < 1e-6, 'each prop can offset in character-facing axes');
            }

            const leftForearm = new Group();
            leftForearm.position.x = -0.3;
            const leftHand = new Bone();
            leftHand.position.y = -0.25;
            leftForearm.add(leftHand);
            root.add(leftForearm);
            const leftRig = {
                root,
                normScale: 2,
                bones: { 'LowerArm.L': leftForearm },
                handSockets: { L: leftHand },
                gripFrames: {
                    L: { along: new Vector3(0, -1, 0), inward: new Vector3(0, 0, -1), length: 0.25 }
                }
            };
            const leftQuill = attachHandPropModel(leftRig, 'quill', { scene: staff }, 'L');
            assert.ok(leftQuill);
            assert.equal(leftQuill.parent, leftHand);
            assert.ok(leftQuill.scale.x < 0, 'left-hand prop geometry should be mirrored');
            updateHandPropTransform(leftRig);
            const leftExpected = leftHand.localToWorld(leftRig.handPropTransform.palmAnchor.clone());
            const facingForward = new Vector3(0, 0, 1).applyQuaternion(root.getWorldQuaternion(new Quaternion()));
            facingForward.y = 0;
            facingForward.normalize();
            const facingDown = new Vector3(0, -1, 0);
            const facingRight = new Vector3().crossVectors(facingDown, facingForward);
            leftExpected
                .addScaledVector(facingRight, -0.03)
                .addScaledVector(facingDown, 0.04)
                .addScaledVector(facingForward, 0.05);
            assert.ok(leftQuill.getWorldPosition(new Vector3()).distanceTo(leftExpected) < 1e-6,
                'left-hand mounting mirrors the right-hand position offset');

            const dualRig = {
                root,
                normScale: 2,
                bones: { 'LowerArm.R': arm, 'LowerArm.L': leftForearm },
                handSockets: { R: hand, L: leftHand },
                gripFrames: {
                    R: { along: new Vector3(0, -1, 0), inward: new Vector3(0, 0, -1), length: 0.25 },
                    L: { along: new Vector3(0, -1, 0), inward: new Vector3(0, 0, -1), length: 0.25 }
                }
            };
            const rightStaff = attachHandPropModel(dualRig, 'staff', { scene: staff }, 'R');
            const leftShield = attachHandPropModel(dualRig, 'shield', { scene: staff }, 'L');
            assert.equal(rightStaff.parent, hand);
            assert.equal(leftShield.parent, leftHand);
            assert.equal(dualRig.handPropTransforms.length, 2, 'both hand offsets should be retained');
            updateHandPropTransform(dualRig);
        } finally {
            HAND_PROP_SPECS.quill.position = originalQuillPosition;
        }

        const placement = getPastureAnimalPlacements().find(({ kind }) => kind === 'cow');
        const model = createGroundAnimalModel(new Mesh(new BoxGeometry(1, 1, 2)), placement.kind);
        assert.ok(model);
        assert.ok(Math.abs(new Box3().setFromObject(model, true).min.y) < 1e-6);
        const animal = { root: new Group(), model, isGlb: true, placement };
        updatePastureAnimal(animal, 0);
        const before = animal.root.position.clone();
        updatePastureAnimal(animal, 1);
        const after = animal.root.position.clone();
        assert.ok(Math.hypot(after.x - before.x, after.z - before.z) > 0.5);
        assert.ok(Math.hypot(after.x - placement.x, after.z - placement.z) <= 2.01);
        assert.equal(after.y, getTerrainSurfaceHeight(after.x, after.z));
        const forward = new Vector3(0, 0, 1).applyQuaternion(animal.root.quaternion);
        updatePastureAnimal(animal, 1.01);
        const movement = animal.root.position.clone().sub(after).setY(0);
        // Compare with the tangent at the previous sample, ignoring changes in terrain height.
        assert.ok(forward.dot(movement.normalize()) > 0.99);
    } finally {
        if (hadWindow) globalThis.window = previousWindow;
        else delete globalThis.window;
        if (hadDocument) globalThis.document = previousDocument;
        else delete globalThis.document;
    }
});

test('cow, sheep and donkey GLBs lift and swing all four hooves without moving the torso mesh', async t => {
    for (const [key, value] of Object.entries({
        window: {},
        document: { readyState: 'loading', addEventListener() {} },
        self: globalThis,
        createImageBitmap: async () => ({ width: 1, height: 1 })
    })) {
        const previous = Object.getOwnPropertyDescriptor(globalThis, key);
        Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
        t.after(() => {
            if (previous) Object.defineProperty(globalThis, key, previous);
            else delete globalThis[key];
        });
    }
    const { Box3, Group, Vector3 } = await import('three');
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
    const {
        animateGroundAnimalWalk, createGroundAnimalModel, getTerrainSurfaceHeight
    } = await import('../src/zion-3d-scene.js?animal-walk-test');
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const root = new Group();
    root.position.y = getTerrainSurfaceHeight(0, 0);
    for (const kind of ['cow', 'sheep', 'donkey']) {
        const bytes = fs.readFileSync(path.join(projectRoot, 'public', 'asset', 'zion3d', 'nature', `${kind}.glb`));
        const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
        const model = createGroundAnimalModel(scene, kind);
        model.updateMatrixWorld(true);
        const bounds = new Box3().setFromObject(model, true);
        const actualHeight = bounds.max.y - bounds.min.y;
        assert.ok(Math.abs(actualHeight - model.userData.groundWalk.height) < 0.02,
            `${kind} should be normalized to its configured height`);
        assert.ok(Math.abs(bounds.min.y) < 0.02, `${kind} should rest on the ground`);
        const mesh = model.children.find(child => child.isSkinnedMesh);
        const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
        const hoofVertices = Array.from({ length: 4 }, (_, leg) =>
            Array.from({ length: position.count }, (_, i) => i).find(i =>
                position.getY(i) < 0.06 && skinIndex.getY(i) === leg + 1 && skinWeight.getY(i) > 0.98));
        assert.ok(hoofVertices.every(Number.isInteger), `${kind} needs a weighted hoof in each quadrant`);
        const torsoVertex = Array.from({ length: position.count }, (_, i) => i)
            .find(i => position.getY(i) > 0.9 && skinWeight.getX(i) === 1);
        model.updateMatrixWorld(true);
        for (const i of hoofVertices) {
            assert.ok(mesh.getVertexPosition(i, new Vector3())
                .distanceTo(new Vector3().fromBufferAttribute(position, i)) < 1e-6, `${kind} bind pose must not move the hooves`);
        }
        const samples = Array.from({ length: 24 }, (_, frame) => {
            animateGroundAnimalWalk(model, root, 0.7, frame * 0.05, 0);
            model.updateMatrixWorld(true);
            return [...hoofVertices, torsoVertex].map(i => mesh.getVertexPosition(i, new Vector3()));
        });
        for (let leg = 0; leg < 4; leg++) {
            const hoof = samples.map(sample => sample[leg]);
            assert.ok(Math.max(...hoof.map(p => p.y)) - Math.min(...hoof.map(p => p.y)) > 0.08, `${kind} leg ${leg} should lift`);
            assert.ok(Math.max(...hoof.map(p => p.z)) - Math.min(...hoof.map(p => p.z)) > 0.25, `${kind} leg ${leg} should swing`);
        }
        assert.notEqual(samples.findIndex(s => s[0].y > samples[0][0].y + 0.06),
            samples.findIndex(s => s[1].y > samples[0][1].y + 0.06), `${kind} rear hooves should lift on different beats`);
        assert.ok(samples.every(sample => sample[4].distanceTo(samples[0][4]) < 1e-6));
    }
});

test('online satellite uses Esri while offline satellite tiles cover the region through zoom eight', () => {
    const worker = readProjectFile('public/service-worker.js');
    const main = readProjectFile('src/main.js');
    const functionStart = worker.indexOf('function getOfflineSatelliteTileUrls()');
    const functionEnd = worker.indexOf('\nconst REQUIRED_ASSETS', functionStart);
    assert.ok(functionStart >= 0 && functionEnd > functionStart, 'satellite tile generator should be present');
    assert.match(worker, /SATELLITE_BOUNDS = \{ west: -15, east: 65, south: 5, north: 52 \}/);
    assert.match(worker, /SATELLITE_MIN_ZOOM = 0/);
    const [, maxZoom] = worker.match(/const SATELLITE_MAX_ZOOM = (\d+);/) ?? [];
    assert.equal(Number(maxZoom), 8);

    const sandbox = {
        SATELLITE_BOUNDS: { west: -15, east: 65, south: 5, north: 52 },
        SATELLITE_MIN_ZOOM: 0,
        SATELLITE_MAX_ZOOM: Number(maxZoom),
        SATELLITE_TILE_URL_PREFIX: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_CorrectedReflectance_TrueColor/default/2026-11-20/GoogleMapsCompatible_Level9'
    };
    vm.runInNewContext(
        `${worker.slice(functionStart, functionEnd)}
        globalThis.testGetOfflineSatelliteTileUrls = getOfflineSatelliteTileUrls;`,
        sandbox
    );
    const urls = sandbox.testGetOfflineSatelliteTileUrls();
    assert.equal(urls.length, 3244);
    assert.equal(urls[0], `${sandbox.SATELLITE_TILE_URL_PREFIX}/0/0/0.jpeg`);
    assert.ok(urls.includes(`${sandbox.SATELLITE_TILE_URL_PREFIX}/8/104/153.jpeg`));
    assert.ok(urls.every(url => Number(url.slice(sandbox.SATELLITE_TILE_URL_PREFIX.length + 1).split('/')[0]) <= Number(maxZoom)));
    assert.match(main, /satellite:\s*L\.tileLayer\('https:\/\/server\.arcgisonline\.com\/ArcGIS\/rest\/services\/World_Imagery\/MapServer\/tile\/\{z\}\/\{y\}\/\{x\}'/);
    assert.match(main, /satellite:[\s\S]*?maxZoom: 19,\s*maxNativeZoom: 17,/);
    assert.match(main, /satelliteOffline:\s*L\.tileLayer\('https:\/\/gibs\.earthdata\.nasa\.gov\/wmts\/epsg3857\/best\/MODIS_Terra_CorrectedReflectance_TrueColor\/default\/2026-11-20\/GoogleMapsCompatible_Level9\/\{z\}\/\{y\}\/\{x\}\.jpeg/);
    assert.match(main, new RegExp(`satelliteOffline:[^\\r\\n]+\\r?\\n\\s*maxZoom: 19,\\r?\\n\\s*maxNativeZoom: ${maxZoom},`));
    assert.match(main, /NASA GIBS/);
    assert.match(main, /Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community/);
    assert.doesNotMatch(main, /attribution:\s*offlineAttribution/);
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

    const failedUpdate = createWorker('build-b', '/data/locations.csv');
    await assert.rejects(install(failedUpdate), /Failed to precache \/data\/locations\.csv/);
    assert.equal(await stores.get(oldAppCache).get('/index.html').clone().text(), oldHtml);
    assert.ok(stores.has(oldDataCache), 'the active build data cache should remain available');
});

test('a cache write failure does not block a successful network response', async () => {
    const workerSource = readProjectFile('public/service-worker.js');
    const fetchStart = workerSource.indexOf('async function fetchAndCache(');
    const fetchEnd = workerSource.indexOf('\nfunction getPageAssets', fetchStart);
    assert.ok(fetchStart >= 0 && fetchEnd > fetchStart);
    const sandbox = {
        fetch: async () => new Response('network response'),
        console: { warn() {} }
    };
    vm.runInNewContext(
        `${workerSource.slice(fetchStart, fetchEnd)}\nglobalThis.testFetchAndCache = fetchAndCache;`,
        sandbox
    );

    const response = await sandbox.testFetchAndCache({
        async put() { throw new DOMException('Entry was not found.', 'NotFoundError'); }
    }, new Request('https://mapbible.test/assets/app.js'));

    assert.equal(await response.text(), 'network response');
});

test('Zion assets prefer the pinned GitHub CDN and fall back to the same-origin asset', async () => {
    const workerSource = readProjectFile('public/service-worker.js');
    const helperStart = workerSource.indexOf('async function fetchZionAsset(');
    const helperEnd = workerSource.indexOf('\nasync function fetchAndCache', helperStart);
    assert.ok(helperStart >= 0 && helperEnd > helperStart);
    assert.match(
        workerSource,
        /const ZION_ASSET_CDN_BASE = 'https:\/\/cdn\.jsdelivr\.net\/gh\/marcochow327\/MapBible@__ZION_ASSET_COMMIT__\/public';/
    );
    assert.ok(workerSource.includes('isZion3DAsset ? fetchZionAsset(request)'));
    const viteConfig = readProjectFile('vite.config.ts');
    assert.ok(viteConfig.includes("process.env.COMMIT_REF || 'HEAD'"));
    assert.ok(viteConfig.includes(".replace('__ZION_ASSET_COMMIT__', commitRef)"));
    assert.match(viteConfig, /server:\s*\{\s*allowedHosts:\s*\['\.trycloudflare\.com'\]/);

    const helper = workerSource.slice(helperStart, helperEnd);
    const assetRequest = new Request(
        'https://mapbible.test/asset/zion3d/characters/aaron.glb'
    );
    const cdnBase = 'https://cdn.jsdelivr.net/gh/marcochow327/MapBible@c70ca014bb1feb1b0b87fe5caccea4bbef4f306b/public';

    let calls = [];
    let warnings = [];
    let sandbox = {
        URL,
        Response,
        ZION_ASSET_CDN_BASE: cdnBase,
        console: { warn(...args) { warnings.push(args); } },
        fetch: async (url, options) => {
            calls.push([typeof url === 'string' ? url : url.url, options]);
            return new Response('GitHub asset');
        }
    };
    vm.runInNewContext(`${helper}\nglobalThis.testFetchZionAsset = fetchZionAsset;`, sandbox);
    let response = await sandbox.testFetchZionAsset(assetRequest);
    assert.equal(await response.text(), 'GitHub asset');
    assert.equal(calls.length, 1);
    assert.equal(
        calls[0][0],
        `${cdnBase}/asset/zion3d/characters/aaron.glb`
    );
    assert.equal(calls[0][1].mode, 'cors');
    assert.equal(calls[0][1].credentials, 'omit');

    calls = [];
    warnings = [];
    sandbox.fetch = async (url, options) => {
        calls.push([typeof url === 'string' ? url : url.url, options]);
        if (typeof url === 'string' && url.startsWith(cdnBase)) {
            return new Response('missing on GitHub', { status: 404 });
        }
        return new Response('Netlify fallback');
    };
    response = await sandbox.testFetchZionAsset(assetRequest);
    assert.equal(await response.text(), 'Netlify fallback');
    assert.equal(calls.length, 2);
    assert.equal(calls[1][0], assetRequest.url);
    assert.equal(warnings.length, 1);

    calls = [];
    warnings = [];
    sandbox.fetch = async (url, options) => {
        calls.push([typeof url === 'string' ? url : url.url, options]);
        if (typeof url === 'string' && url.startsWith(cdnBase)) {
            throw new TypeError('CDN is unavailable');
        }
        return new Response('Netlify fallback after CDN network failure');
    };
    response = await sandbox.testFetchZionAsset(assetRequest);
    assert.equal(await response.text(), 'Netlify fallback after CDN network failure');
    assert.equal(calls.length, 2);
    assert.equal(calls[1][0], assetRequest.url);
    assert.equal(warnings.length, 1);
});

test('stale-while-revalidate falls back to cached assets quietly when the network is unavailable', async () => {
    const workerSource = readProjectFile('public/service-worker.js');
    const fetchStart = workerSource.indexOf('async function fetchAndCache(');
    const fetchEnd = workerSource.indexOf('\nfunction getPageAssets', fetchStart);
    const refreshStart = workerSource.indexOf('function staleWhileRevalidate(');
    const refreshEnd = workerSource.indexOf('\nself.addEventListener(\'fetch\'', refreshStart);
    assert.ok(fetchStart >= 0 && fetchEnd > fetchStart);
    assert.ok(refreshStart >= 0 && refreshEnd > refreshStart);
    const functions = `${workerSource.slice(fetchStart, fetchEnd)}\n${workerSource.slice(refreshStart, refreshEnd)}`;

    async function requestCachedAsset(cachedBody) {
        const warnings = [];
        let update;
        const cache = {
            async match() {
                return cachedBody === null ? null : new Response(cachedBody);
            },
            async put() {}
        };
        const sandbox = {
            URL,
            Response,
            caches: { async open() { return cache; } },
            console: { warn(...args) { warnings.push(args); } },
            fetch: async () => { throw new TypeError('Failed to fetch'); },
            self: { location: { origin: 'https://mapbible.test' } }
        };
        vm.runInNewContext(
            `${functions}\nglobalThis.testStaleWhileRevalidate = staleWhileRevalidate;`,
            sandbox
        );
        const event = {
            request: new Request('https://mapbible.test/assets/app.css'),
            waitUntil(promise) { update = promise; }
        };
        return { response: sandbox.testStaleWhileRevalidate(event, 'app-cache'), warnings, update: () => update };
    }

    const cached = await requestCachedAsset('previous stylesheet');
    assert.equal(await (await cached.response).text(), 'previous stylesheet');
    await cached.update();
    assert.equal(cached.warnings.length, 0);

    const uncached = await requestCachedAsset(null);
    await assert.rejects(uncached.response, /Failed to fetch/);
    await uncached.update();
    assert.equal(uncached.warnings.length, 1);
});

test('all packaged Bible translations parse and contain 66 books', () => {
    for (const version of ['bbe', 'cuv', 'kjv', 'web']) {
        const books = JSON.parse(readProjectFile(`json/${version}.json`).replace(/^\uFEFF/, ''));
        assert.equal(books.length, 66, `${version} should contain 66 books`);
        assert.ok(books.every(book => Array.isArray(book.chapters)), `${version} chapters should be arrays`);
    }
});

test('WEB import uses canonical book IDs and excludes scraped footnote artifacts', () => {
    const web = JSON.parse(readProjectFile('json/web.json'));
    const kjv = JSON.parse(readProjectFile('json/kjv.json'));
    assert.deepEqual(web.map(book => book.id), kjv.map(book => book.id));
    assert.equal(
        web[0].chapters[0][0],
        'In the beginning, God created the heavens and the earth.'
    );
    assert.ok(web.every(book => book.chapters.every(chapter =>
        chapter.every(verse => !verse.includes('(Elohim).') && !/\s+[,.?!;:]/u.test(verse))
    )));
});

test('Bible book picker filters all 66 books by testament', () => {
    const bookSelection = { innerHTML: '', classList: { add() {} } };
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
    assert.doesNotMatch(oldTestament, /選擇經卷/);
    assert.match(newTestament, /馬太福音/);
    assert.doesNotMatch(newTestament, /選擇經卷/);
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
    assert.equal(parsed.meta.fields.length, expectedHeaders.length);
    assert.deepEqual([...parsed.meta.fields].sort(), [...expectedHeaders].sort());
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

test('Bible reference feed logs success once after validating its rows', async () => {
    const source = readProjectFile('src/bible.js');
    const loader = source.match(/async function loadBibleInformationRows\(\) \{[\s\S]*?\n\}/);
    assert.ok(loader);
    const successLogs = [];
    const sandbox = {
        BIBLE_ID_MAP: { 創世記: 'gen' },
        bibleInformationRows: null,
        bibleInformationLoadPromise: null,
        loadReferenceCsvText: async () => 'bible csv',
        console: { log: message => successLogs.push(message) },
        window: {
            MAPBIBLE_REFERENCE_FEEDS: { bible: { url: 'https://example.test/bible.csv' } },
            parseChatCsv: async () => ({
                errors: [],
                meta: { fields: ['books', 'CNname'] },
                data: [{ books: '創', CNname: '創世記' }]
            })
        }
    };
    vm.runInNewContext(`${loader[0]}\nglobalThis.testLoadBibleRows = loadBibleInformationRows;`, sandbox);

    await sandbox.testLoadBibleRows();
    await sandbox.testLoadBibleRows();
    assert.deepEqual(successLogs, ['✅ Bible 同步成功！']);
});

test('FAQ feed logs success once after indexing its rows', async () => {
    const source = readProjectFile('src/bible-chatbot.js');
    const loader = source.match(/async function loadBibleChatFaq\(\) \{[\s\S]*?\n\}/);
    assert.ok(loader);
    const successLogs = [];
    const sandbox = {
        bibleChatFaqPromise: null,
        buildBibleChatFaqIndex: async rows => ({ entries: rows }),
        loadReferenceCsvText: async () => 'faq csv',
        console: { log: message => successLogs.push(message) },
        window: {
            MAPBIBLE_REFERENCE_FEEDS: {
                faq: {
                    url: 'https://example.test/faq.csv',
                    requiredHeaders: ['question', 'answer']
                }
            },
            parseChatCsv: async () => ({
                errors: [],
                meta: { fields: ['question', 'answer'] },
                data: [{ question: 'Question?', answer: 'Answer.' }]
            })
        }
    };
    vm.runInNewContext(`${loader[0]}\nglobalThis.testLoadFaq = loadBibleChatFaq;`, sandbox);

    await sandbox.testLoadFaq();
    await sandbox.testLoadFaq();
    assert.deepEqual(successLogs, ['✅ FAQ 同步成功！']);
});

test('chat fallback preloads the on-demand FAQ and Bible feeds only once', async () => {
    const source = readProjectFile('src/bible-chatbot.js');
    const loader = source.match(/function preloadChatReferenceData\(\) \{[\s\S]*?\n\}/);
    assert.ok(loader);
    let faqLoads = 0;
    let bibleLoads = 0;
    let resolveFaq;
    let resolveBible;
    const sandbox = {
        chatReferenceDataReady: false,
        chatReferenceDataWarmupPromise: null,
        loadBibleChatFaq: () => {
            faqLoads += 1;
            return new Promise(resolve => { resolveFaq = resolve; });
        },
        console: { error: (...args) => assert.fail(`Unexpected prefetch error: ${args.join(' ')}`) },
        window: {
            loadBibleInformationRows: () => {
                bibleLoads += 1;
                return new Promise(resolve => { resolveBible = resolve; });
            }
        }
    };
    vm.runInNewContext(
        `${loader[0]}
        globalThis.testPreloadChatReferenceData = preloadChatReferenceData;
        globalThis.testChatReferenceDataReady = () => chatReferenceDataReady;`,
        sandbox
    );

    const firstLoad = sandbox.testPreloadChatReferenceData();
    const duplicateLoad = sandbox.testPreloadChatReferenceData();
    assert.equal(firstLoad, duplicateLoad);
    await Promise.resolve();
    assert.equal(faqLoads, 1);
    assert.equal(bibleLoads, 1);
    resolveFaq([]);
    resolveBible([]);
    await firstLoad;
    assert.equal(sandbox.testChatReferenceDataReady(), true);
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

test('AI chat formats bold text and links every cited verse without adding summary replies', async () => {
    const messages = {
        children: [],
        scrollTop: 0,
        scrollHeight: 40,
        appendChild(element) {
            this.children.push(element);
            element.parent = this;
        }
    };
    const chatPanel = {
        hidden: false,
        attributes: {},
        setAttribute(name, value) {
            this.attributes[name] = value;
        }
    };
    const chatToggle = {
        attributes: {},
        setAttribute(name, value) {
            this.attributes[name] = value;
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
            { name: '馬太福音', chapters: 28 },
            { name: '羅馬書', chapters: 16 },
            { name: '猶大書', chapters: 1 }
        ],
        window: {
            getBookId: book => book,
            loadBibleVersionData: async () => [{
                id: '猶大書',
                chapters: [Array.from({ length: 5 }, (_, index) => ({ verse: index + 1 }))]
            }, {
                id: '馬太福音',
                chapters: [[{ verse: 1 }]]
            }],
            jumpToBible: (...reference) => { jumpedTo = reference; }
        },
        document: {
            addEventListener() {},
            createElement: tagName => new FakeElement(tagName),
            createTextNode: text => ({ tagName: '#text', textContent: text }),
            getElementById: id => ({
                bibleChatPanel: chatPanel,
                bibleChatToggle: chatToggle,
                bibleChatWidget: {},
                bibleChatMessages: messages
            })[id] || messages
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
    const bookOnlyReference = sandbox.testFindFirstChatVerseReference('馬太福音');
    assert.equal(bookOnlyReference.book, '馬太福音');
    assert.equal(bookOnlyReference.chapter, 1);
    assert.equal(bookOnlyReference.verse, 1);

    sandbox.testAppendAiBibleChatAnswer(
        { answer: '**Key point**: Jude 1:5 is first; Genesis 3:1 follows. Read Matthew and 馬太福音 for context.' },
        'Test question.'
    );
    assert.equal(messages.children.length, 1);
    const paragraph = messages.children[0].children[0];
    const bold = paragraph.children.find(child => child.tagName === 'strong');
    const links = paragraph.children.filter(child => child.tagName === 'a');
    assert.equal(bold.children[0].textContent, 'Key point');
    assert.equal(links.length, 4);
    assert.equal(links[0].textContent, 'Jude 1:5');
    assert.equal(links[1].textContent, 'Genesis 3:1');
    assert.equal(links[2].textContent, 'Matthew');
    assert.equal(links[3].textContent, '馬太福音');

    let preventedDefault = false;
    await links[0].listeners.click({ preventDefault() { preventedDefault = true; } });
    assert.equal(preventedDefault, true);
    assert.equal(jumpedTo[0], '猶大書');
    assert.equal(jumpedTo[1], 1);
    assert.equal(jumpedTo[2], 5);
    assert.equal(chatPanel.hidden, true);
    assert.equal(chatPanel.attributes['aria-hidden'], 'true');
    assert.equal(chatToggle.attributes['aria-expanded'], 'false');
    await links[3].listeners.click({ preventDefault() {} });
    assert.deepEqual(jumpedTo, ['馬太福音', 1, 1]);
    assert.equal(messages.children.length, 1);
});

test('Continue reading jumps to the first unread chapter', () => {
    let jumpedTo;
    let panelOpen = true;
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
    sandbox.setChatPanelOpen = isOpen => { panelOpen = isOpen; };
    sandbox.testContinueBibleReading();

    assert.deepEqual(jumpedTo, ['出埃及記', 2, 1]);
    assert.equal(panelOpen, false);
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
    const selectedMarker = { locData: { name: '我又要飛啦~' } };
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

    assert.equal(context.window.openRandomBibleLocation(), '我又要飛啦~');
    assert.deepEqual(calls, ['default', 'stop', '我又要飛啦~']);
});

test('AI chat random-location suggestion uses the playful label and command', () => {
    const html = readProjectFile('index.html');
    const chatbot = readProjectFile('src/bible-chatbot.js');
    assert.match(html, /data-chat-suggestion="我又要飛啦~">我又要飛啦~<\/button>/);
    assert.match(chatbot, /quickAction === '我又要飛啦~'\s*\|\|\s*quickAction === '隨機地點'/);
});

test('Chat dispatches explicit commands first and treats other inputs as questions', async () => {
    const actions = [];
    const faqQueries = [];
    const sandbox = { window: {}, document: { addEventListener() {} } };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/bible-chatbot.js')}
        globalThis.testRespondToChatQuestion = respondToChatQuestion;`,
        sandbox
    );
    sandbox.executeChatCommand = command => actions.push(command.mode);
    sandbox.continueBibleReading = () => actions.push('continue');
    sandbox.openRandomBibleLocationFromChat = () => actions.push('random');
    sandbox.openChatBibleReference = async reference => actions.push(`${reference.book}:${reference.chapter}`);
    sandbox.searchBibleSummaries = async () => [];
    sandbox.requestBibleChatAnswer = async () => assert.fail('Gemini should not be called in FAQ-only mode');
    sandbox.showLocalFaqAnswer = async question => { faqQueries.push(question); };

    for (const input of ['地圖', '請打開地圖', '繼續讀經', '我又要飛啦~', 'John 3:16']) {
        await sandbox.testRespondToChatQuestion(input);
    }
    assert.deepEqual(actions, ['default', 'default', 'continue', 'random', '約翰福音:3']);
    assert.deepEqual(faqQueries, []);

    for (const input of ['打開地圖後怎樣了解背景？', 'What does John 3:16 mean?', '禱告']) {
        await sandbox.testRespondToChatQuestion(input);
    }
    assert.deepEqual(faqQueries, ['打開地圖後怎樣了解背景？', 'What does John 3:16 mean?', '禱告']);
});

test('Random location chat action confirms the map focus action', () => {
    const messages = [];
    let panelOpen = true;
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
    sandbox.setChatPanelOpen = isOpen => { panelOpen = isOpen; };

    assert.equal(sandbox.testOpenRandomBibleLocationFromChat(), true);

    assert.deepEqual(messages, ['已隨機選擇「耶路撒冷」，正在地圖上聚焦並開啟地點資訊。']);
    assert.equal(panelOpen, false);

    sandbox.window.openRandomBibleLocation = () => null;
    panelOpen = true;
    assert.equal(sandbox.testOpenRandomBibleLocationFromChat(), false);
    assert.equal(panelOpen, true);
});

test('Daily devotion selects a chapter and answers locally from FAQ and Bible summaries', async () => {
    const messages = [];
    const faqQueries = [];
    const faqOptions = [];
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
    sandbox.requestBibleChatAnswer = async () => assert.fail('Gemini should not be called for local daily devotion');
    sandbox.searchBibleSummaries = async () => [
        { title: '創世記 第 1 章', excerpt: '上帝創造天地。', book: '創世記', chapter: 1 }
    ];
    sandbox.appendChatMessage = (_role, text) => messages.push(text);
    sandbox.showLocalFaqAnswer = async (query, _summaries, _available, options) => {
        faqQueries.push(query);
        faqOptions.push(options);
    };

    await sandbox.testRespondToChatQuestion('每日靈修');

    assert.match(messages[0], /^今日靈修經文：/);
    assert.equal(faqQueries.length, 1);
    assert.equal(faqOptions[0].dailyDevotion, true);
});

test('Daily devotion chooses uniformly among all Bible chapters, not uniformly by book', () => {
    const sandbox = {
        window: {
            getBibleBookChapterCounts: () => [
                { name: '創世記', chapters: 3 },
                { name: '詩篇', chapters: 1 }
            ]
        },
        document: { addEventListener() {} },
        Math: { random: () => 0.51, floor: Math.floor }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/bible-chatbot.js')}
        globalThis.testPickRandomDailyDevotionChapter = pickRandomDailyDevotionChapter;`,
        sandbox
    );

    assert.equal(sandbox.testPickRandomDailyDevotionChapter(), '創世記 第 3 章');
});

test('Daily devotion prioritizes tagged FAQ entries and rotates between close matches', async () => {
    const answers = [];
    const sandbox = {
        window: {},
        document: {
            addEventListener() {},
            createElement() {},
            getElementById() { return null; }
        },
        console: { error() {}, warn() {} }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/bible-chatbot.js')}
        globalThis.testShowLocalFaqAnswer = showLocalFaqAnswer;`,
        sandbox
    );
    sandbox.loadBibleChatFaq = async () => [
        {
            question: '每日靈修：創世記第1章的創造提醒什麼？',
            keywords: '每日靈修, 創世記, 第1章, 創造',
            answer: '今天可以留意：上帝創造天地，使混沌有了秩序。'
        },
        {
            question: '每日靈修：創世記第1章如何看待光明？',
            keywords: '每日靈修, 創世記, 第1章, 光明',
            answer: '今天可以留意：光明照亮創造的開始，也帶來新的盼望。'
        },
        {
            question: '創世記第1章的內容是什麼？',
            keywords: '創世記, 第1章, 創造',
            answer: '一般 FAQ 不應取代已標記的每日靈修內容。'
        }
    ];
    sandbox.appendFormattedAiChatMessage = async (text, options) => {
        answers.push({ text, options });
    };

    await sandbox.testShowLocalFaqAnswer('創世記 第 1 章', [], true, { dailyDevotion: true });
    await sandbox.testShowLocalFaqAnswer('創世記 第 1 章', [], true, { dailyDevotion: true });

    assert.equal(answers.length, 2);
    assert.notEqual(answers[0].text, answers[1].text);
    assert.ok(answers.every(answer => /今天一起慢慢讀|不必急著找很深的答案|讀完這段後/.test(answer.text)));
    assert.ok(answers.some(answer => answer.text.includes('使混沌有了秩序')));
    assert.ok(answers.some(answer => answer.text.includes('帶來新的盼望')));
    assert.ok(answers.every(answer => !answer.text.includes('一般 FAQ 不應取代')));
});

test('FAQ search ranks by question and keywords, handles short Chinese keywords, and ignores answer text', async () => {
    const sandbox = { window: {}, document: { addEventListener() {} } };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/bible-chatbot.js')}
        globalThis.testSearchBibleChatFaq = searchBibleChatFaq;`,
        sandbox
    );
    sandbox.loadBibleChatFaq = async () => [
        { question: 'What is forgiveness?', keywords: 'forgiveness', answer: 'A prior answer' },
        { question: 'What is prayer?', keywords: 'prayer', answer: 'forgiveness and mercy' },
        { question: '為什麼摩西不能進入迦南地？', keywords: '摩西,迦南地,擊打磐石', answer: '因擊打磐石。' },
        { question: '約瑟為什麼被兄弟賣到埃及？', keywords: '約瑟,埃及,創世記', answer: '兄長嫉妒。' }
    ];

    const forgivenessResults = await sandbox.testSearchBibleChatFaq('What is forgiveness?');
    assert.equal(forgivenessResults.length, 1);
    assert.equal(forgivenessResults[0].question, 'What is forgiveness?');

    const mosesResults = await sandbox.testSearchBibleChatFaq('摩西為何不能進迦南');
    assert.equal(mosesResults[0].question, '為什麼摩西不能進入迦南地？');
});

test('Question answer rendering combines content into one natural human-tone answer message', () => {
    const messages = [];
    const sandbox = { window: {}, document: { addEventListener() {} } };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/bible-chatbot.js')}
        globalThis.testAppendFaqAnswerMessage = appendFaqAnswerMessage;
        globalThis.testAppendBibleSummaryResults = appendBibleSummaryResults;`,
        sandbox
    );
    sandbox.appendFormattedAiChatMessage = text => messages.push(text);
    sandbox.appendChatMessage = (_role, text, reference) => messages.push({ text, reference });

    sandbox.testAppendFaqAnswerMessage([
        { question: 'Best match?', answer: 'First answer.', score: 100 },
        { question: 'Related match?', answer: 'Second answer.', score: 80 },
        { question: 'Weak match?', answer: 'Third answer.', score: 20 }
    ], [], { question: 'Best match?' });
    assert.equal(messages.length, 1);
    assert.match(messages[0], /First answer\./);
    assert.doesNotMatch(messages[0], /Second answer\./);
    assert.doesNotMatch(messages[0], /最相關 FAQ：|相關 FAQ：/);
    assert.match(messages[0], /\?\s*$/);

    messages.length = 0;
    sandbox.testAppendFaqAnswerMessage([], [
        { title: 'Chapter 1', excerpt: 'First summary', book: '創世記', chapter: 1 },
        { title: 'Chapter 2', excerpt: 'Second summary', book: '創世記', chapter: 2 },
        { title: 'Chapter 3', excerpt: 'Third summary', book: '創世記', chapter: 3 }
    ]);
    assert.equal(messages.length, 1);
    assert.match(messages[0].text, /Chapter 1/);
    assert.match(messages[0].text, /Chapter 2/);
    assert.equal(messages[0].reference.book, '創世記');
    assert.equal(messages[0].reference.chapter, 1);
});

test('Xenova/paraphrase-multilingual-MiniLM-L12-v2 semantic model re-ranks paraphrases, adapts length by complexity, and updates suggestions to 2 short follow-up questions', async () => {
    const modelSource = readProjectFile('src/bible-chat-model.js');
    assert.match(modelSource, /Xenova\/paraphrase-multilingual-MiniLM-L12-v2/);

    const suggestionContainer = {
        children: [{ textContent: '每日靈修' }, { textContent: '繼續讀經' }, { textContent: '我又要飛啦~' }],
        get firstChild() {
            return this.children[0] || null;
        },
        removeChild(node) {
            const idx = this.children.indexOf(node);
            if (idx >= 0) this.children.splice(idx, 1);
        },
        appendChild(node) {
            this.children.push(node);
        }
    };

    const messagesContainer = {
        children: [],
        scrollTop: 0,
        scrollHeight: 100,
        appendChild(node) {
            node.parent = this;
            this.children.push(node);
        },
        removeChild(node) {
            const idx = this.children.indexOf(node);
            if (idx >= 0) this.children.splice(idx, 1);
        }
    };

    class FakeElement {
        constructor(tagName) {
            this.tagName = tagName;
            this.children = [];
            this.attributes = {};
            this.dataset = {};
            this.textContent = '';
        }
        appendChild(child) {
            child.parent = this;
            this.children.push(child);
        }
        setAttribute(name, value) {
            this.attributes[name] = value;
        }
        remove() {
            if (this.parent) this.parent.removeChild(this);
        }
    }

    const formattedCalls = [];
    const sandbox = {
        window: {},
        document: {
            addEventListener() {},
            createElement: tagName => new FakeElement(tagName),
            getElementById: id => (id === 'bibleChatMessages' ? messagesContainer : null),
            querySelector: sel => (sel === '.bible-chat-suggestions' ? suggestionContainer : null)
        },
        console: { error() {}, warn() {} },
        __MAPBIBLE_CHAT_SEMANTIC__: {
            modelId: 'Xenova/paraphrase-multilingual-MiniLM-L12-v2',
            embedTexts: async texts => texts.map(text => {
                if (/心裡很慌|馬太福音如何描述禱告/.test(text)) return Float32Array.from([0.96, 0.28]);
                if (/大衛/.test(text)) return Float32Array.from([0.1, 0.99]);
                return Float32Array.from([0.5, 0.5]);
            }),
            cosineSimilarity: (a, b) => a[0] * b[0] + a[1] * b[1],
            classifyTone: async () => ({ tone: 'comfort', score: 0.82 })
        }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/bible-chatbot.js')}
        globalThis.testSearchBibleChatFaq = searchBibleChatFaq;
        globalThis.testShowLocalFaqAnswer = showLocalFaqAnswer;
        globalThis.testAnalyzeComplexity = analyzeChatQuestionComplexity;
        globalThis.testComposeGrounded = composeGroundedHumanAnswer;
        globalThis.testPickFaqAnswerResult = pickFaqAnswerResult;
        globalThis.testCreateChatChipGroupElement = createChatChipGroupElement;`,
        sandbox
    );

    sandbox.loadBibleChatFaq = async () => [
        {
            question: '馬太福音如何描述禱告？',
            keywords: '馬太福音,禱告,主禱文',
            answer: '根據馬太福音的記載，耶穌對禱告的教導主要集中在幾個方面：\n- 耶穌在馬太福音 6:6 提醒門徒在內室向暗中察看的天父禱告。\n- 禱告不需堆砌空洞字句，因為天父早已知道所需。\n- 主禱文教導門徒先求神的國與神的義。\n- 禱告也連結於饒恕他人的過犯。'
        },
        {
            question: '大衛為什麼被稱為合神心意的人？',
            keywords: '大衛,合神心意,悔改',
            answer: '大衛在撒母耳記展現真誠悔改。'
        },
        {
            question: '當《腓立比書》4章6至7節說「應當一無掛慮，只要凡事藉著禱告、祈求和感謝，將你們所要的告訴神」時，基督徒該如何面對焦慮？',
            keywords: '腓立比書,禱告,一無掛慮',
            answer: '腓立比書提醒以禱告交託。'
        }
    ];
    sandbox.appendFormattedAiChatMessage = (text, opts) => {
        formattedCalls.push({ text, opts });
    };

    const semanticMatches = await sandbox.testSearchBibleChatFaq('最近心裡很慌睡不著');
    assert.equal(semanticMatches[0].question, '馬太福音如何描述禱告？');

    const conciseComplexity = sandbox.testAnalyzeComplexity('大衛犯了甚麼罪？');
    const detailedComplexity = sandbox.testAnalyzeComplexity('請全面比較並詳細說明馬太福音與路加福音中主禱文的歷史脈絡與神學意義？');
    assert.equal(conciseComplexity.tier, 'concise');
    assert.equal(detailedComplexity.tier, 'detailed');

    const multiBulletAnswer = [
        '根據聖經記載，重點集中在幾個方面：',
        '- 第一點：撒母耳記下 11:4 記載大衛與拔示巴的事件及烏利亞之死。',
        '- 第二點：先知拿單奉神差遣指責這違背摩西律法的罪。',
        '- 第三點：大衛在詩篇 51:4 真誠痛悔認罪。',
        '- 第四點：後續王朝因此經歷家庭動盪與管教。'
    ].join('\n');
    const conciseComposed = sandbox.testComposeGrounded(multiBulletAnswer, { question: '大衛犯了甚麼罪？' });
    const detailedComposed = sandbox.testComposeGrounded(multiBulletAnswer, {
        question: '請全面詳細說明大衛犯罪事件的歷史脈絡與神學意義有哪些？'
    });
    assert.ok(conciseComposed.length < detailedComposed.length);
    assert.match(conciseComposed, /撒母耳記下 11:4/);
    assert.match(conciseComposed, /[？?]\s*$/);
    const firstNaturalAnswer = sandbox.testComposeGrounded('這段經文提醒人要彼此相愛。', { question: '彼此相愛' });
    const secondNaturalAnswer = sandbox.testComposeGrounded('這段經文提醒人要彼此相愛。', { question: '彼此相愛' });
    assert.notEqual(firstNaturalAnswer, secondNaturalAnswer);

    const devotionalFaqs = [
        { question: '每日靈修：創世記第1章的創造提醒什麼？', keywords: '每日靈修', score: 80 },
        { question: '每日靈修：創世記第1章如何看待光明？', keywords: '每日靈修', score: 74 },
        { question: '不相關的每日靈修答案', keywords: '每日靈修', score: 20 },
        { question: '普通 FAQ 的高分結果', keywords: '', score: 100 }
    ];
    const firstDevotionFaq = sandbox.testPickFaqAnswerResult(devotionalFaqs, '創世記 第1章', { dailyDevotion: true });
    const secondDevotionFaq = sandbox.testPickFaqAnswerResult(devotionalFaqs, '創世記 第1章', { dailyDevotion: true });
    assert.notEqual(firstDevotionFaq.question, secondDevotionFaq.question);
    assert.ok([devotionalFaqs[0].question, devotionalFaqs[1].question].includes(firstDevotionFaq.question));
    assert.ok([devotionalFaqs[0].question, devotionalFaqs[1].question].includes(secondDevotionFaq.question));

    await sandbox.testShowLocalFaqAnswer('最近心裡很慌睡不著', []);
    assert.equal(formattedCalls.length, 1);
    assert.equal(suggestionContainer.children.length, 3);
    assert.equal(formattedCalls[0].opts.followUps.length, 2);
    assert.ok(formattedCalls[0].opts.followUps.every(item => item.label.length <= 26));

    const personaFollowUps = sandbox.testCreateChatChipGroupElement('💬 延伸追問：', ['每日靈修', '繼續讀經']);
    const personaButtons = personaFollowUps.children[1].children;
    assert.deepEqual(personaButtons.map(button => button.textContent), ['每日靈修', '繼續讀經']);
    assert.deepEqual(personaButtons.map(button => button.dataset.chatSuggestion), ['每日靈修', '繼續讀經']);
});

test('assistant Markdown tables render as semantic, scrollable table elements', () => {
    const chatbot = readProjectFile('src/bible-chatbot.js');
    class FakeNode {
        constructor(tagName) {
            this.tagName = tagName.toUpperCase();
            this.children = [];
            this.attributes = {};
            this.listeners = {};
        }
        appendChild(child) {
            this.children.push(child);
        }
        setAttribute(key, value) {
            this.attributes[key] = value;
        }
        addEventListener(name, callback) {
            this.listeners[name] = callback;
        }
        set textContent(value) {
            this.children = [];
            this._textContent = value;
        }
        get textContent() {
            return (this._textContent || '') +
                this.children.map(child => child.textContent || '').join('');
        }
    }

    const sandbox = {
        BIBLE_BOOKS: [{ name: '撒母耳記上' }],
        window: {},
        document: {
            addEventListener() {},
            createElement: tag => new FakeNode(tag),
            createTextNode: text => ({ nodeType: 3, textContent: text })
        }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${chatbot}
        globalThis.testAppendAssistantMessage = appendFormattedAssistantMessage;`,
        sandbox
    );

    const container = new FakeNode('div');
    sandbox.testAppendAssistantMessage(
        container,
        '## 以色列的兒子\n\n參考 撒母耳記上 13:14 和 撒母耳記上 16:1\n\n| 次序 | 經文 |\n| --- | --- |\n| 1 | 撒母耳記上 13:14 |'
    );

    assert.equal(container.children[0].tagName, 'H2');
    assert.equal(container.children[0].textContent, '以色列的兒子');
    const referenceLinks = container.children[1].children.filter(child => child.tagName === 'A');
    assert.deepEqual(referenceLinks.map(link => link.textContent), ['撒母耳記上 13:14', '撒母耳記上 16:1']);

    const tableWrap = container.children[2];
    assert.equal(tableWrap.className, 'bible-chat-table-wrap');
    const table = tableWrap.children[0];
    assert.equal(table.tagName, 'TABLE');
    assert.deepEqual(table.children[0].children[0].children.map(cell => cell.textContent), ['次序', '經文']);
    assert.equal(table.children[0].children[0].children[0].attributes.scope, 'col');
    const tableReference = table.children[1].children[0].children[1].children[0];
    assert.equal(tableReference.tagName, 'A');
    assert.equal(tableReference.textContent, '撒母耳記上 13:14');
    assert.equal(tableReference.href, '#bible-reader');
});

test('Segmented typewriter reveals paragraphs progressively and finishes cleanly', async () => {
    const timers = [];
    const messages = {
        children: [],
        scrollTop: 0,
        scrollHeight: 80,
        appendChild(el) {
            this.children.push(el);
        }
    };
    class FakeNode {
        constructor(tagName) {
            this.tagName = tagName;
            this.children = [];
            this.hidden = false;
            this.classList = { add() {} };
            this.attributes = {};
            this.dataset = {};
        }
        appendChild(child) {
            this.children.push(child);
        }
        setAttribute(k, v) {
            this.attributes[k] = v;
        }
    }
    const sandbox = {
        window: {
            requestAnimationFrame: cb => cb(),
            setTimeout: fn => {
                timers.push(fn);
                return timers.length;
            },
            clearTimeout() {},
            matchMedia: () => ({ matches: false })
        },
        document: {
            addEventListener() {},
            createElement: tag => new FakeNode(tag),
            createTextNode: text => ({ tagName: '#text', nodeType: 3, textContent: text }),
            getElementById: () => messages
        }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/bible-chatbot.js')}
        globalThis.testAppendFormatted = appendFormattedAiChatMessage;`,
        sandbox
    );

    const streamPromise = sandbox.testAppendFormatted('第一段內容\n\n第二段內容', {
        stream: true,
        followUps: [{ label: '延伸問題一？', query: '延伸問題一？' }]
    });
    const messageEl = messages.children[0];
    assert.equal(messageEl.children[1].hidden, true);
    assert.equal(messageEl.children[2].hidden, true);

    let guard = 0;
    while (timers.length > 0 && guard < 100) {
        const next = timers.shift();
        next();
        guard += 1;
    }
    await streamPromise;
    assert.equal(messageEl.children[0].children[0].textContent, '第一段內容');
    assert.equal(messageEl.children[1].children[0].textContent, '第二段內容');
    assert.equal(messageEl.children[1].hidden, false);
    assert.equal(messageEl.children[2].hidden, false);
});

test('Questions use Google FAQ.csv first and fall back to Bible summaries without calling Gemini', async () => {
    const messages = [];
    const formattedAnswers = [];
    const feed = {
        url: 'https://example.test/faq.csv',
        snapshotPath: '/data/faq.csv',
        requiredHeaders: ['created_at', 'question', 'keywords', 'answer', 'model']
    };
    const sandbox = {
        window: {
            MAPBIBLE_REFERENCE_FEEDS: { faq: feed },
            parseChatCsv: async csv => Papa.parse(csv, { header: true, skipEmptyLines: 'greedy' })
        },
        document: { addEventListener() {} },
        console: { log() {}, warn() {}, error() {} },
        Papa,
        loadReferenceCsvText: async () => Papa.unparse([
            feed.requiredHeaders,
            ['2026-01-01', '為什麼摩西不能進入迦南地？', '摩西,迦南地,擊打磐石', '摩西在加低斯擊打磐石。', 'gemini-2.5-flash']
        ])
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/bible-chatbot.js')}
        globalThis.testRespondToChatQuestion = respondToChatQuestion;`,
        sandbox
    );
    sandbox.searchBibleSummaries = async () => [
        { title: '馬太福音 第 6 章', excerpt: '饒恕與禱告', book: '馬太福音', chapter: 6 }
    ];
    sandbox.requestBibleChatAnswer = async () => assert.fail('Gemini should not be called');
    sandbox.appendChatMessage = (_role, text) => messages.push(text);
    sandbox.appendFormattedAiChatMessage = text => formattedAnswers.push(text);

    await sandbox.testRespondToChatQuestion('摩西不能進入迦南地的原因');
    assert.equal(formattedAnswers.length, 1);
    assert.match(formattedAnswers[0], /摩西在加低斯擊打磐石。/);
    assert.doesNotMatch(formattedAnswers[0], /最相關 FAQ：|相關 FAQ：/);

    await sandbox.testRespondToChatQuestion('馬太福音禱告');
    assert.equal(messages.length, 1);
    assert.match(messages[0], /馬太福音 第 6 章/);
});

test('FAQ submit validates headers and appends only safe FAQ rows', async t => {
    const oldUrl = process.env.MAPBIBLE_SHEETS_SCRIPT_URL;
    const oldToken = process.env.MAPBIBLE_SHEETS_TOKEN;
    const oldAdminToken = process.env.MAPBIBLE_FAQ_SUBMIT_TOKEN;
    process.env.MAPBIBLE_SHEETS_SCRIPT_URL = 'https://script.google.com/macros/s/test/exec';
    process.env.MAPBIBLE_SHEETS_TOKEN = 'test-token';
    process.env.MAPBIBLE_FAQ_SUBMIT_TOKEN = 'test-faq-submit-admin-token';
    t.after(() => {
        if (oldUrl === undefined) delete process.env.MAPBIBLE_SHEETS_SCRIPT_URL;
        else process.env.MAPBIBLE_SHEETS_SCRIPT_URL = oldUrl;
        if (oldToken === undefined) delete process.env.MAPBIBLE_SHEETS_TOKEN;
        else process.env.MAPBIBLE_SHEETS_TOKEN = oldToken;
        if (oldAdminToken === undefined) delete process.env.MAPBIBLE_FAQ_SUBMIT_TOKEN;
        else process.env.MAPBIBLE_FAQ_SUBMIT_TOKEN = oldAdminToken;
    });
    let headers = 'created_at,question,keywords,answer,model\n';
    let forwarded;
    t.mock.method(globalThis, 'fetch', async (_url, options) => {
        if (!options.method) return new Response(headers);
        forwarded = JSON.parse(options.body);
        return Response.json({ ok: true });
    });
    const makeRequest = (withAuth = true) => new Request('https://example.test/faq', {
        method: 'POST',
        headers: withAuth ? { Authorization: 'Bearer test-faq-submit-admin-token' } : {},
        body: JSON.stringify({ question: '=malicious', keywords: 'test', answer: 'Answer', model: 'gemini-test' })
    });
    assert.equal((await faqSubmit(makeRequest(false))).status, 401);
    assert.equal((await faqSubmit(makeRequest())).status, 200);
    assert.equal(forwarded.sheetName, 'FAQ');
    assert.equal(forwarded.mode, 'append');
    assert.equal(forwarded.rows[0][1], "'=malicious");
    headers = '';
    forwarded = undefined;
    assert.equal((await faqSubmit(makeRequest())).status, 503);
    assert.equal(forwarded, undefined);
});

test('FAQ failures show a generic message and log the underlying errors', async () => {
    const messages = [];
    const errors = [];
    const sandbox = {
        window: {},
        document: { addEventListener() {} },
        console: { error: (...args) => errors.push(args) }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/bible-chatbot.js')}
        globalThis.testShowLocalFaqAnswer = showLocalFaqAnswer;
        globalThis.testMaybePublishBibleChatFaq = maybePublishBibleChatFaq;`,
        sandbox
    );
    sandbox.appendChatMessage = (_role, text) => messages.push(text);
    sandbox.searchBibleChatFaq = async () => { throw new Error('FAQ fetch failed'); };
    sandbox.publishBibleChatFaq = async () => { throw new Error('FAQ write failed'); };
    await sandbox.testShowLocalFaqAnswer('question', [], false);
    await sandbox.testMaybePublishBibleChatFaq(true, 'question', { answer: 'answer' });
    assert.deepEqual(messages, ['系統線路暫時繁忙', '系統線路暫時繁忙']);
    assert.deepEqual(errors.map(args => args[1].message), [
        'FAQ fetch failed',
        'FAQ and Bible summary search are unavailable.',
        'FAQ write failed'
    ]);
});

test('Firebase App Check initializes after the local debug flag', () => {
    const firebaseSync = readProjectFile('src/firebase-progress-sync.js');
    const debugFlagIndex = firebaseSync.indexOf('globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN = true;');
    const appCheckImportIndex = firebaseSync.indexOf("await import('firebase/app-check')");
    const appCheckInitializationIndex = firebaseSync.indexOf('appCheckSdk.initializeAppCheck');
    assert.ok(debugFlagIndex >= 0);
    assert.ok(debugFlagIndex < appCheckImportIndex);
    assert.ok(appCheckImportIndex < appCheckInitializationIndex);
    assert.match(
        firebaseSync,
        /if \(!isLocalhost && !recaptchaKey\)\s*\{\s*throw new Error\([^)]*VITE_FIREBASE_APPCHECK_RECAPTCHA_KEY/s
    );
});

test('mobile AI chat keeps its top edge fixed and raises its bottom above the keyboard', () => {
    const chatbot = readProjectFile('src/bible-chatbot.js');
    const functionStart = chatbot.indexOf('function updateChatPanelKeyboardInset(');
    const functionEnd = chatbot.indexOf('\nfunction initializeBibleChatbot', functionStart);
    assert.ok(functionStart >= 0 && functionEnd > functionStart);

    const input = {};
    const values = new Map();
    const panel = {
        style: {
            setProperty(name, value) {
                values.set(name, value);
            },
            removeProperty(name) {
                values.delete(name);
            }
        }
    };
    const sandbox = {
        CHAT_KEYBOARD_INSET_THRESHOLD: 80,
        window: {
            innerHeight: 800,
            visualViewport: { offsetTop: 0, height: 460 },
            matchMedia: () => ({ matches: true })
        },
        document: { activeElement: input }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${chatbot.slice(functionStart, functionEnd)}
        globalThis.testUpdateChatPanelKeyboardInset = updateChatPanelKeyboardInset;`,
        sandbox
    );

    sandbox.testUpdateChatPanelKeyboardInset(panel, input);
    assert.equal(values.get('--chat-keyboard-inset'), '340px');

    sandbox.window.visualViewport.height = 780;
    sandbox.testUpdateChatPanelKeyboardInset(panel, input);
    assert.equal(values.has('--chat-keyboard-inset'), false);

    const styles = readProjectFile('src/styles/main.css');
    const mobileStyles = styles.slice(styles.indexOf('@media (max-width: 760px)'));
    assert.match(
        mobileStyles,
        /\.bible-chat-panel\s*\{[^}]*top:\s*calc\(0\.5rem \+ env\(safe-area-inset-top\)\);[^}]*bottom:\s*max\(\s*calc\(4\.25rem \+ env\(safe-area-inset-bottom\)\),\s*calc\(var\(--chat-keyboard-inset,\s*0px\) \+ 0\.5rem\)\s*\);/s
    );
});

test('opening mobile AI chat does not autofocus or preload reference data', () => {
    const chatbot = readProjectFile('src/bible-chatbot.js');
    const functionStart = chatbot.indexOf('function setChatPanelOpen(');
    const functionEnd = chatbot.indexOf('\nfunction clampChatTogglePosition', functionStart);
    assert.ok(functionStart >= 0 && functionEnd > functionStart);

    let focusCount = 0;
    let warmupCount = 0;
    const panel = { setAttribute() {} };
    const toggle = { setAttribute() {} };
    const sandbox = {
        window: { matchMedia: () => ({ matches: true }) },
        document: {
            getElementById(id) {
                return {
                    bibleChatPanel: panel,
                    bibleChatToggle: toggle,
                    bibleChatWidget: {},
                    bibleChatInput: { focus() { focusCount += 1; } }
                }[id];
            }
        },
        positionChatPanel() {},
        preloadChatReferenceData() { warmupCount += 1; }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${chatbot.slice(functionStart, functionEnd)}
        globalThis.testSetChatPanelOpen = setChatPanelOpen;`,
        sandbox
    );

    sandbox.testSetChatPanelOpen(true);
    assert.equal(focusCount, 0);
    assert.equal(warmupCount, 0);

    sandbox.window.matchMedia = () => ({ matches: false });
    sandbox.testSetChatPanelOpen(true);
    assert.equal(focusCount, 1);
    assert.equal(warmupCount, 0);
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
    const dispatchedEvents = [];
    const sandbox = {
        CHARACTER_PROP_MAP,
        PROP_HANDS,
        Event: class TestEvent {
            constructor(type) { this.type = type; }
        },
        window: {
            dispatchEvent(event) { dispatchedEvents.push(event.type); },
            findFirstUnreadBibleReference: completed => {
                completedChapters = Array.from(completed);
                return { book: '創世記', chapter: 2 };
            }
        },
        document: { addEventListener() {} }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/reading-progress.js').replace(
            /^import \{ CHARACTER_PROP_MAP, PROP_HANDS \} from '\.\/props\.js';\r?\n/,
            ''
        )}
        readingProgress.completed = ['創世記:1'];
        globalThis.testGetNextUnreadBibleReference = getNextUnreadBibleReference;`,
        sandbox
    );

    assert.deepEqual(
        JSON.parse(JSON.stringify(sandbox.testGetNextUnreadBibleReference())),
        { book: '創世記', chapter: 2 }
    );
    assert.deepEqual(completedChapters, ['創世記:1']);
    assert.deepEqual(dispatchedEvents, ['mapbible:reading-progress-ready']);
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

test('achievement reference buttons open the first verse in their range', () => {
    const { sandbox, nodes } = createReadingProgressSandbox();
    const openedReferences = [];
    sandbox.window.openBibleWithVerse = reference => openedReferences.push(reference);
    sandbox.testPrepareGenesisAchievements('1:1–2:3 創造與安息');
    sandbox.testRenderAchievements();

    const referenceButton = nodes.get('progressAchievementGrid').children[0].children[1];
    assert.equal(referenceButton.type, 'button');
    assert.equal(referenceButton.textContent, '創世記 1:1–2:3');
    assert.equal(referenceButton.attributes['aria-label'], '開啟創世記 1:1–2:3');
    referenceButton.listeners.click();
    assert.deepEqual(openedReferences, ['創世記 1:1']);
});

test('achievement reading nudge appears only for sections spanning more than ten chapters', () => {
    const { sandbox } = createReadingProgressSandbox();
    const tenChapterDescription = sandbox.testParseBibleOutline(
        '創世記',
        '1:1–10:1 十章範圍'
    )[0].description;
    const elevenChapterDescription = sandbox.testParseBibleOutline(
        '創世記',
        '1:1–11:1 十一章範圍'
    )[0].description;

    assert.doesNotMatch(tenChapterDescription, /呢段跨/);
    assert.doesNotMatch(tenChapterDescription, /一章都要睇入腦/);
    assert.match(elevenChapterDescription, /呢段跨 11 章，逐章跟住讀，唔好跳讀呃自己。/);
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
    assert.equal(nodes.get('achievementToastDescription').textContent.split('\n').length, 1);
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

test('achievement notifications wait until all figure unlock cards are revealed', () => {
    const { sandbox, nodes } = createReadingProgressSandbox();
    sandbox.document.body = sandbox.document.createElement('body');
    sandbox.document.getElementById('achievementToastTitle');
    sandbox.document.getElementById('achievementToastDescription');

    sandbox.testShowFigureUnlockReveal({
        id: 'abraham',
        name: '亞伯拉罕',
        title: '信心之父',
        icon: '🧔',
        quote: '憑信前行',
        props: []
    });
    vm.runInContext(
        "showAchievementToast({ title: '章節成就', description: '已解鎖' })",
        sandbox
    );
    sandbox.testShowFigureUnlockReveal({
        id: 'moses',
        name: '摩西',
        title: '帶領者',
        icon: '🧔',
        quote: '走過曠野',
        props: []
    });

    assert.equal(vm.runInContext('figureUnlockRevealActive', sandbox), true);
    assert.equal(vm.runInContext('figureUnlockRevealQueue.length', sandbox), 1);
    assert.deepEqual(
        JSON.parse(JSON.stringify(sandbox.testGetAchievementToastQueue())),
        []
    );
    assert.deepEqual(
        JSON.parse(JSON.stringify(sandbox.testGetDeferredAchievementToastQueue())),
        ['章節成就']
    );
    assert.equal(nodes.get('achievementToastTitle').textContent, '');
    assert.equal(vm.runInContext('achievementToastVisible', sandbox), false);

    sandbox.testCompleteFigureUnlockReveals();

    assert.equal(vm.runInContext('figureUnlockRevealActive', sandbox), false);
    assert.deepEqual(
        JSON.parse(JSON.stringify(sandbox.testGetDeferredAchievementToastQueue())),
        []
    );
    assert.equal(nodes.get('achievementToastTitle').textContent, '章節成就');
    assert.equal(vm.runInContext('achievementToastVisible', sandbox), true);
});

test('swiping up on an achievement toast clears queued notices without undoing unlocks', () => {
    const { sandbox, nodes } = createReadingProgressSandbox();
    const played = [];
    const timers = new Map();
    let nextTimer = 0;
    sandbox.window.setTimeout = (callback, delay) => {
        timers.set(++nextTimer, { callback, delay });
        return nextTimer;
    };
    sandbox.window.clearTimeout = id => timers.delete(id);
    sandbox.window.mapBibleAudio = { playSfx: kind => played.push(kind) };
    vm.runInContext("bindAchievementToastSwipe(document.getElementById('achievementToast'))", sandbox);
    sandbox.testPrepareGenesisAchievements('1:1–2:3 創造與安息；2:4–4:26 伊甸園、人類越界與早期家庭');
    sandbox.window.getBibleBookChapterCounts = () => [{ name: '創世記', chapters: 4 }];
    sandbox.testSetBibleReadingProgress(['創世記:1', '創世記:2', '創世記:3', '創世記:4']);

    const toast = nodes.get('achievementToast');
    const touch = { pointerType: 'touch', isPrimary: true, pointerId: 1, clientX: 80, clientY: 105 };
    toast.listeners.pointerdown(touch);
    toast.listeners.pointerup({ ...touch, clientX: 150, clientY: 55 });
    assert.equal(sandbox.testGetAchievementToastQueue().length, 1);
    toast.listeners.pointerdown(touch);
    toast.listeners.pointercancel(touch);
    toast.listeners.pointerup({ ...touch, clientY: 50 });
    assert.equal(sandbox.testGetAchievementToastQueue().length, 1);

    toast.listeners.pointerdown(touch);
    toast.listeners.pointerup({ ...touch, clientY: 50 });
    assert.equal(sandbox.testGetAchievementToastQueue().length, 0);
    assert.equal(toast.classList.contains('is-visible'), false);
    const exit = [...timers.values()].find(timer => timer.delay === 250);
    assert.ok(exit);
    exit.callback();
    assert.equal(toast.hidden, true);
    assert.equal(played.filter(kind => kind === 'achievement').length, 1);
    assert.equal(vm.runInContext('readingProgress.unlockedAchievements.length', sandbox), 2);

    vm.runInContext("showAchievementToast({ title: 'Later achievement', description: '' })", sandbox);
    assert.equal(toast.hidden, false);
    assert.equal(nodes.get('achievementToastTitle').textContent, 'Later achievement');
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
        ['30/30 食物', '30/30 食物', 'progress-resource-cost is-affordable'],
        ['0/60 章 (5%)', '需完成 60 章（5%）', 'progress-resource-cost is-insufficient']
    ]);
    assert.deepEqual(recruitRequirements.map(({ textContent, title, className }) => [textContent, title, className]), [
        ['4/15 木材', '4/15 木材（香柏木）', 'progress-resource-cost is-insufficient'],
        ['30/5 食物', '30/5 食物', 'progress-resource-cost is-affordable'],
        ['0/2 活水', '0/2 活水', 'progress-resource-cost is-insufficient']
    ]);
    assert.match(readProjectFile('index.html'), /<small>活水<\/small>/);
    assert.match(readProjectFile('index.html'), /title="食物"/);
    assert.doesNotMatch(readProjectFile('src/reading-progress.js'), /食物（嗎哪）|嗎哪設施/);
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
    // Genesis now unlocks one figure only, while Abraham's five-chapter threshold remains unchanged.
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

test('new figure unlocks show the Bible Adventure card back before the character front', () => {
    const { sandbox } = createReadingProgressSandbox();
    const sounds = [];
    sandbox.window.mapBibleAudio = { playSfx: kind => sounds.push(kind) };
    const revealHost = {
        children: [],
        appendChild(child) {
            this.children.push(child);
        }
    };
    sandbox.document.body = revealHost;
    assert.equal(vm.runInContext('Boolean(document.body)', sandbox), true);
    sandbox.window.getBibleBookChapterCounts = () => [
        { name: '創世記', chapters: 50 }
    ];
    sandbox.testSetBibleReadingProgress(
        Array.from({ length: 5 }, (_, index) => `創世記:${index + 1}`)
    );

    assert.ok(vm.runInContext('readingProgress.unlockedFigures.length > 0', sandbox));
    assert.equal(revealHost.children.length, 1);
    const dialog = revealHost.children[0];
    assert.equal(dialog.attributes.role, 'dialog');
    assert.equal(dialog.attributes['aria-modal'], 'true');

    const descendants = [];
    const visit = node => {
        descendants.push(node);
        node.children.forEach(visit);
    };
    visit(dialog);
    assert.ok(descendants.some(node =>
        node.src === '/asset/zion3d/cards/bible-adventure-card-back.jpg'
    ));
    assert.ok(descendants.some(node =>
        typeof node.src === 'string' && node.src.startsWith('/asset/zion3d/cards/')
            && node.src.endsWith('.jpg') && node.src !== '/asset/zion3d/cards/bible-adventure-card-back.jpg'
    ));
    assert.ok(descendants.some(node =>
        node.className === 'figure-unlock-glb-canvas' && node.dataset.figureId === 'abraham'
    ));
    const revealCanvas = descendants.find(node => node.className === 'figure-unlock-glb-canvas');
    assert.deepEqual(JSON.parse(revealCanvas.dataset.props), [{ prop: 'staff', hand: 'R' }]);
    const card = descendants.find(node => node.className === 'figure-unlock-card');
    const stage = descendants.find(node => node.className === 'figure-unlock-stage');
    const frontBadge = descendants.find(node => node.className === 'figure-unlock-front-badge');
    const styles = readProjectFile('src/styles/main.css');
    const expectedFoilRank = vm.runInContext(
        'getFigureFoilRank(BIBLICAL_FIGURES.find(figure => figure.id === "abraham"))',
        sandbox
    );
    const rarityLabels = { 1: '普通', 2: '稀有', 3: '史詩', 4: '傳說' };
    assert.equal(card.dataset.foilRank, String(expectedFoilRank));
    assert.equal(stage.dataset.foilRank, String(expectedFoilRank));
    assert.ok(['common', 'rare', 'epic', 'legendary'].includes(card.dataset.foilRarity));
    assert.equal(frontBadge.textContent, `✦ ${rarityLabels[expectedFoilRank]}角色解鎖`);
    assert.match(styles, /\.figure-unlock-card\[data-foil-rarity="legendary"\] \.figure-unlock-card-face\s*\{[^}]*conic-gradient/s);
    assert.match(styles, /\.figure-unlock-card\[data-foil-rarity="legendary"\] \.figure-unlock-front-details\s*\{[^}]*linear-gradient/s);
    assert.match(styles, /\.figure-unlock-stage\[data-foil-rank="4"\] \.figure-unlock-spark\s*\{[^}]*#ff8be9/s);
    assert.match(styles, /\.progress-figure-card\[data-foil-rarity="legendary"\] \.tcg-footer\s*\{[^}]*linear-gradient/s);
    assert.match(styles, /\.figure-unlock-overlay\s*\{[^}]*background:\s*rgba\(0, 0, 0, 0\.92\);[^}]*animation:\s*figure-unlock-overlay-in 1s/s);
    assert.match(styles, /\.figure-unlock-card\s*\{[^}]*animation:\s*figure-unlock-card-pop 1s[^;]* 1s both;/s);
    assert.match(styles, /@keyframes figure-unlock-card-pop\s*\{\s*from\s*\{\s*opacity:\s*1;\s*transform:\s*translateY\(110vh\) scale\(1\) rotateZ\(0\);/s);
    const dismissButton = descendants.find(node => node.className === 'figure-unlock-dismiss');
    const skipButton = descendants.find(node => node.className === 'figure-unlock-skip');
    const shareActions = descendants.find(node => node.className === 'figure-unlock-share-actions');
    const shareModalButton = descendants.find(node => node.textContent === '分享角色卡');
    const prompt = descendants.find(node => node.className === 'figure-unlock-card-prompt');
    const sparks = descendants.find(node => node.className === 'figure-unlock-sparks');
    assert.equal(prompt.textContent, '點擊卡片翻開，迎接新角色！');
    assert.equal(skipButton.textContent, '跳過');
    assert.equal(skipButton.attributes['aria-label'], '跳過所有角色解鎖卡片');
    assert.equal(shareModalButton.textContent, '分享角色卡');
    assert.equal(shareModalButton.disabled, true);
    assert.deepEqual(shareActions.children.map(node => node.textContent), ['分享角色卡']);
    assert.equal(vm.runInContext('figureUnlockRevealActive', sandbox), true);
    assert.equal(sparks.children.length, 40);
    assert.ok(stage.children.indexOf(sparks) < stage.children.indexOf(card));
    assert.equal(card.children.includes(sparks), false);
    assert.equal(card.type, 'button');
    assert.equal(card.attributes['aria-pressed'], 'false');
    assert.equal(dismissButton.disabled, true);
    assert.equal(sounds.includes('card-reveal'), false);
    card.listeners.click();
    assert.equal(card.classList.contains('is-revealed'), true);
    assert.equal(card.attributes['aria-pressed'], 'true');
    assert.equal(stage.classList.contains('is-revealed'), true);
    assert.equal(dismissButton.disabled, false);
    card.listeners.click();
    skipButton.listeners.click();
    assert.equal(sounds.filter(kind => kind === 'card-reveal').length, 1);
    assert.equal(vm.runInContext('figureUnlockRevealQueue.length', sandbox), 0);
});

test('unlock and share card character framing moves toward a shared vertical position', () => {
    const styles = readProjectFile('src/styles/main.css');
    const shareMedia = readProjectFile('src/figure-share-media.js');
    assert.match(styles, /\.figure-unlock-glb-canvas\s*\{[^}]*top:\s*53%;/s);
    assert.match(styles, /@media \(max-width: 600px\)[\s\S]*?\.figure-unlock-glb-canvas\s*\{[^}]*top:\s*53%;/);
    assert.match(styles, /@media \(max-width: 360px\)[\s\S]*?\.figure-unlock-glb-canvas\s*\{[^}]*top:\s*53%;/);
    assert.match(shareMedia, /drawImage\(characterCanvas,\s*CARD\.x \+ 14,\s*CARD\.y \+ 270,\s*CARD\.width - 28,\s*500\)/);
});

test('figure biography lookup prefers person IDs when names are shared', () => {
    const main = readProjectFile('src/main.js');
    const start = main.indexOf('window.openFigureBio = function(personName) {');
    const end = main.indexOf('\n};', start) + 3;
    assert.ok(start >= 0 && end > start);

    const selectedPeople = [];
    const modes = [];
    const sandbox = {
        window: {
            familyDataRows: [
                { Name: '約瑟', PersonID: 'Joseph001' },
                { Name: '約瑟', PersonID: 'Joseph003' }
            ],
            selectBioPerson: personId => selectedPeople.push(personId),
            setTimeout(callback) { callback(); }
        },
        changeMode: mode => modes.push(mode)
    };
    vm.createContext(sandbox);
    vm.runInContext(main.slice(start, end), sandbox);
    sandbox.window.openFigureBio('Joseph003');

    assert.deepEqual(modes, ['bio']);
    assert.deepEqual(selectedPeople, ['Joseph003']);
});

test('selecting an unlocked person from the figure panel focuses them in the Zion scene', () => {
    const { sandbox, nodes } = createReadingProgressSandbox();
    sandbox.window.getBibleBookChapterCounts = () => [
        { name: '創世記', chapters: 50 }
    ];
    sandbox.testSetBibleReadingProgress([
        '創世記:1', '創世記:2', '創世記:3', '創世記:4', '創世記:5'
    ]);

    const actions = [];
    sandbox.window.mapBibleSettings = {
        closeZionPanels: () => actions.push('close')
    };
    sandbox.window.mapBibleZion3D = {
        inspectFigure: figureId => actions.push(`focus:${figureId}`)
    };
    sandbox.testRenderFigures();

    const card = nodes.get('progressFiguresGrid').children[3];
    assert.equal(card.attributes.role, 'button');
    assert.equal(card.attributes['aria-label'], '亞伯拉罕 角色卡，點擊翻面');
    const findNode = (node, className) => {
        if (node.className === className) return node;
        for (const child of node.children || []) {
            const match = findNode(child, className);
            if (match) return match;
        }
        return null;
    };
    const findButton = findNode(card, 'tcg-find-btn');
    assert.ok(findButton, 'unlocked character card should expose the find action');
    const biography = findNode(card, 'tcg-bio-summary');
    assert.ok(biography, 'unlocked character card should show a biography summary');
    assert.equal(biography.children[0].textContent, '📜 生平概要');
    assert.match(biography.children[1].textContent, /蒙召離開故鄉前往迦南/);
    const cardBack = card.children[0].children[1];
    const backMeta = findNode(cardBack, 'tcg-back-meta');
    const figureActions = findNode(cardBack, 'progress-figure-actions');
    const shareActions = findNode(cardBack, 'figure-unlock-share-actions');
    assert.ok(backMeta);
    assert.ok(figureActions);
    assert.ok(shareActions);
    assert.match(backMeta.textContent, /^常駐聖城：.+｜「.+」$/);
    assert.deepEqual(
        cardBack.children.map(node => node.className),
        ['tcg-back-header', 'tcg-bio-summary', 'tcg-back-meta', 'progress-figure-actions',
            'figure-unlock-share-actions', 'figure-unlock-share-status']
    );
    assert.deepEqual(
        shareActions.children.map(node => node.textContent),
        ['分享角色卡']
    );
    findButton.listeners.click({ stopPropagation() {} });
    assert.deepEqual(actions, ['close', 'focus:abraham']);
    card.listeners.click({
        target: {
            closest: selector => selector.includes('.progress-figure-actions button') ? {} : null
        }
    });
    assert.deepEqual(actions, ['close', 'focus:abraham']);

    const scene = readProjectFile('src/zion-3d-scene.js');
    const inspectFigureStart = scene.indexOf('    inspectFigure(figureId) {');
    const inspectFigureEnd = scene.indexOf('    renderFacilityInspector(facilityId) {', inspectFigureStart);
    assert.match(scene.slice(inspectFigureStart, inspectFigureEnd), /this\.focusAnim = \{[\s\S]*?duration: 1100/);
});

test('figure focus camera is positioned in front of the actor', async () => {
    const THREE = await import('three');
    const scene = readProjectFile('src/zion-3d-scene.js');
    const focusStart = scene.indexOf('export function getFigureFrontFocusPose(root) {');
    const focusEnd = scene.indexOf('\n}', focusStart) + 2;
    const sandbox = { THREE };
    vm.createContext(sandbox);
    vm.runInContext(
        `${scene.slice(focusStart, focusEnd).replace(/^export /, '')}\n` +
        'globalThis.testGetFigureFrontFocusPose = getFigureFrontFocusPose;',
        sandbox
    );
    const root = new THREE.Object3D();
    root.position.set(1, 2, 3);
    root.rotation.y = Math.PI / 2;
    const { cameraPosition, target } = sandbox.testGetFigureFrontFocusPose(root);
    assert.equal(target.x, 1);
    assert.equal(target.y, 3.5);
    assert.equal(target.z, 3);
    const cameraDirection = cameraPosition.clone().sub(target);
    cameraDirection.y = 0;
    cameraDirection.normalize();
    assert.ok(cameraDirection.distanceTo(new THREE.Vector3(1, 0, 0)) < 1e-9);
});

test('locked figure cards render a centered 3D lock with full grayscale styling', () => {
    const { sandbox, nodes } = createReadingProgressSandbox();
    sandbox.testRenderFigures();

    const card = nodes.get('progressFiguresGrid').children[0];
    assert.match(card.className, /is-locked/);
    const containsBiography = node =>
        node.className === 'tcg-bio-summary' ||
        (node.children || []).some(containsBiography);
    assert.equal(containsBiography(card), false, 'locked character cards should not reveal biography summaries');
    const front = card.children[0].children[0];
    const artFrame = front.children.find(child => child.className === 'tcg-art-frame');
    const lockVisual = artFrame.children.find(child => child.className === 'tcg-locked-visual');
    assert.ok(lockVisual, 'locked character art should have a lock overlay');
    assert.equal(lockVisual.attributes['aria-hidden'], 'true');
    assert.equal(lockVisual.children[0].className, 'tcg-lock-3d');

    const styles = readProjectFile('src/styles/main.css');
    assert.match(styles, /\.progress-figure-card\.is-locked \.tcg-card-face\s*\{[^}]*filter:\s*grayscale\(1\)/s);
    assert.match(styles, /\.tcg-locked-visual\s*\{[^}]*position:\s*absolute;[^}]*inset:\s*0;[^}]*place-items:\s*center;/s);
});

test('figure foil ranks follow ability-score quartiles with stronger pixel offsets at higher ranks', () => {
    const { sandbox, nodes } = createReadingProgressSandbox();
    sandbox.testRenderFigures();

    const figures = JSON.parse(vm.runInContext(
        'JSON.stringify(BIBLICAL_FIGURES.map(({ id, stats }) => ({ id, stats })))',
        sandbox
    ));
    const rankedFigures = figures
        .map((figure, index) => ({
            ...figure,
            index,
            score: Object.values(figure.stats).reduce((total, value) => total + value, 0)
        }))
        .sort((first, second) => first.score - second.score || first.index - second.index);
    const cards = nodes.get('progressFiguresGrid').children;
    const indexOfFigure = id => figures.findIndex(figure => figure.id === id);

    assert.equal(cards[indexOfFigure(rankedFigures[0].id)].dataset.foilRank, '1');
    assert.equal(cards[indexOfFigure(rankedFigures[rankedFigures.length - 1].id)].dataset.foilRank, '4');
    assert.deepEqual(new Set(cards.map(card => card.dataset.foilRank)), new Set(['1', '2', '3', '4']));
});

test('figure cards expose a future foil tier marker and apply foil only as an overlay', () => {
    const { sandbox, nodes } = createReadingProgressSandbox();
    vm.runInContext("BIBLICAL_FIGURES[0].foilTier = 'important'", sandbox);
    vm.runInContext('BIBLICAL_FIGURES[0].foilRank = 4', sandbox);
    sandbox.testRenderFigures();

    const cards = nodes.get('progressFiguresGrid').children;
    assert.equal(cards[0].dataset.foilTier, 'important');
    assert.equal(cards[0].dataset.foilRank, '4');
    assert.equal(cards[0].dataset.foilRarity, 'legendary');
    assert.equal(cards[1].dataset.foilTier, 'standard');
    assert.ok(['1', '2', '3', '4'].includes(cards[1].dataset.foilRank));
    assert.ok(['common', 'rare', 'epic', 'legendary'].includes(cards[1].dataset.foilRarity));
    const styles = readProjectFile('src/styles/main.css');
    assert.match(styles, /\.tcg-art-frame::after\s*\{[^}]*mix-blend-mode:\s*overlay;/s);
    assert.match(styles, /\.progress-figure-card\[data-foil-rank="4"\] \.tcg-art-frame::after\s*\{[^}]*--foil-opacity:\s*0\.32;[^}]*--foil-offset-x:\s*12px;/s);
    assert.match(styles, /\.progress-figure-card\[data-foil-rank="4"\] \.tcg-art-frame::after\s*\{[\s\S]*?linear-gradient\([\s\S]*?rgba\(255, 39, 93, 0\.72\)[\s\S]*?rgba\(62, 148, 255, 0\.76\)/);
    assert.match(styles, /\.progress-figure-card\[data-foil-rarity="legendary"\] \.tcg-basic-badge\s*\{[^}]*linear-gradient/s);
    assert.match(styles, /\.progress-figure-card\[data-foil-rarity="legendary"\] \.tcg-card-front\s*\{[^}]*conic-gradient/s);
    assert.match(styles, /\.progress-figure-card\[data-foil-rank="4"\] \.tcg-art-frame::before\s*\{[^}]*opacity:\s*0\.76;/s);
    assert.match(styles, /@keyframes foil-center-star[\s\S]*?rotate\(8deg\)/);
    assert.match(styles, /\.progress-figure-card\[data-foil-tier="important"\] \.tcg-art-frame::after\s*\{[^}]*--foil-opacity:\s*0\.28;/s);
    assert.match(styles, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.progress-figure-card\.is-foil-active\s*\{\s*transform:\s*none;/);
    assert.match(styles, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?foil-center-star[\s\S]*?animation:\s*none;/);
});

test('figure foil follows one large card with a capped tilt and resets on leave or touch release', () => {
    const { sandbox, nodes } = createReadingProgressSandbox();
    sandbox.testRenderFigures();

    const grid = nodes.get('progressFiguresGrid');
    const [largeCard, smallCard] = grid.children;
    const findNode = (node, className) => {
        if (node.className === className) return node;
        for (const child of node.children) {
            const found = findNode(child, className);
            if (found) return found;
        }
        return null;
    };
    const prepareCard = (card, width) => {
        card.clientWidth = width;
        card.getBoundingClientRect = () => ({ left: 0, top: 0, width, height: 600 });
        card.querySelector = selector => selector === '.tcg-art-frame'
            ? findNode(card, 'tcg-art-frame')
            : null;
        card.querySelector('.tcg-art-frame').getBoundingClientRect =
            () => ({ left: 0, top: 100, width, height: 300 });
        card.style.setProperty = (name, value) => {
            card.style[name] = value;
        };
    };
    prepareCard(largeCard, 400);
    prepareCard(smallCard, 250);
    const targetFor = card => ({ closest: selector => selector === '.progress-figure-card' ? card : null });

    grid.listeners.pointermove({
        target: targetFor(largeCard), pointerType: 'mouse', clientX: 400, clientY: 600
    });
    assert.equal(largeCard.classList.contains('is-foil-active'), true);
    assert.equal(largeCard.style['--foil-tilt-x'], '-8.00deg');
    assert.equal(largeCard.style['--foil-tilt-y'], '8.00deg');
    assert.equal(largeCard.style['--foil-x'], '100.0%');

    grid.listeners.pointermove({
        target: targetFor(smallCard), pointerType: 'mouse', clientX: 100, clientY: 200
    });
    assert.equal(largeCard.classList.contains('is-foil-active'), false);
    assert.equal(smallCard.classList.contains('is-foil-active'), false);

    grid.listeners.pointerdown({
        target: targetFor(largeCard), pointerType: 'touch', isPrimary: true,
        pointerId: 7, clientX: 100, clientY: 200
    });
    grid.listeners.pointermove({
        target: targetFor(largeCard), pointerType: 'touch',
        pointerId: 7, clientX: 140, clientY: 240
    });
    grid.listeners.pointerup({ pointerId: 7 });
    assert.equal(largeCard.classList.contains('is-foil-active'), false);
    assert.equal(largeCard.dataset.foilDragged, 'true');

    let prevented = false;
    largeCard.listeners.click({
        target: { closest: () => null },
        preventDefault() { prevented = true; }
    });
    assert.equal(prevented, true);
    assert.equal(largeCard.dataset.foilDragged, undefined);
    assert.equal(largeCard.classList.contains('is-flipped'), false);
});

test('figure cards keep their GLB canvases across unchanged progress refreshes', () => {
    const { sandbox, nodes } = createReadingProgressSandbox();
    sandbox.testRenderFigures();
    const grid = nodes.get('progressFiguresGrid');
    const firstCard = grid.children[0];
    sandbox.testRenderFigures();

    assert.equal(grid.children[0], firstCard);
});

test('resource chips show current hourly gains without putting them in achievements', () => {
    const html = readProjectFile('index.html');
    const source = readProjectFile('src/reading-progress.js');
    const { sandbox } = createReadingProgressSandbox();
    const notice = sandbox.document.getElementById('zionResourceRateNotice');

    sandbox.testShowResourceHourlyRate('food');
    assert.equal(notice.textContent, '食物 +20/小時');
    sandbox.testShowResourceHourlyRate('water');
    assert.equal(notice.textContent, '活水 +10/小時');

    vm.runInContext('readingProgress.villagers = 2; readingProgress.upgrades.grove = 1;', sandbox);
    sandbox.testShowResourceHourlyRate('food');
    assert.equal(notice.textContent, '食物 +28/小時');

    for (const [resource, label] of [
        ['wood', '木材'], ['stone', '石材'], ['silver', '銀幣'], ['gold', '金幣']
    ]) {
        sandbox.testShowResourceHourlyRate(resource);
        assert.equal(notice.textContent, `${label} +0/小時`);
    }

    assert.equal(notice.hidden, false);
    assert.match(html, /data-resource-rate="food"/);
    assert.match(html, /data-resource-rate="gold"/);
    assert.doesNotMatch(html, /id="progressProductionSummary"/);
    assert.doesNotMatch(source, /目前聖城產量/);
});

test('resource gain notices fade when a different location is tapped', () => {
    const { sandbox } = createReadingProgressSandbox();
    const notice = sandbox.document.getElementById('zionResourceRateNotice');

    sandbox.testShowResourceHourlyRate('stone');
    sandbox.testDismissResourceHourlyRate({ target: { closest: () => null } });

    assert.equal(notice.hidden, false);
    assert.equal(notice.classList.contains('is-fading'), true);

    sandbox.testShowResourceHourlyRate('gold');
    assert.equal(notice.textContent, '金幣 +0/小時');
    assert.equal(notice.classList.contains('is-fading'), false);

    const styles = readProjectFile('src/styles/main.css');
    const source = readProjectFile('src/reading-progress.js');
    const mobileStyles = styles.slice(styles.indexOf('@media (max-width: 760px)'));
    assert.match(styles, /\.zion-resource-rate-notice\.is-fading\s*\{[^}]*opacity:\s*0;/s);
    assert.match(source, /document\.addEventListener\('pointerdown', dismissResourceHourlyRate\)/);
    assert.match(styles, /\.zion-resource-rate-notice\s*\{[^}]*top:\s*calc\(100% \+ 0\.35rem\);[^}]*left:\s*var\(--resource-rate-notice-offset,\s*50%\);[^}]*transform:\s*translateX\(-50%\);/s);
    assert.match(source, /chipRect\.left \+ chipRect\.width \/ 2 - resourceBarRect\.left - resourceBar\.clientLeft/);
    assert.doesNotMatch(mobileStyles, /\.zion-resource-rate-notice\s*\{[^}]*top:/s);
    assert.doesNotMatch(mobileStyles, /\.zion-hud-top\.has-resource-rate-notice \.zion-hud-actions/);
});

test('reading overview combines completion, companion time, and latest completed book', () => {
    const html = readProjectFile('index.html');
    const { sandbox, nodes } = createReadingProgressSandbox();
    sandbox.window.getBibleBookChapterCounts = () => [
        { name: '創世記', chapters: 50 },
        { name: '出埃及記', chapters: 40 }
    ];
    sandbox.testSetBibleReadingProgress(['創世記:1', '出埃及記:3']);
    vm.runInContext('readingProgress.activeSeconds = 3661;', sandbox);
    sandbox.testRenderReadingProgress();

    assert.equal(nodes.get('progressSummaryPercent').textContent, '0.2%');
    assert.equal(nodes.get('progressActiveTime').textContent, '1 小時 1 分鐘');
    assert.equal(nodes.get('progressRecentBook').textContent, '出埃及記');
    assert.match(html, /class="zion-subcard progress-overview-card"[\s\S]*id="progressRecentList"/);
    assert.match(html, /讀經完成進度[\s\S]*陪伴時間：[\s\S]*最近完成書卷：/);
});

test('guest mode hides the cloud status panel but sync messages remain visible', () => {
    const html = readProjectFile('index.html');
    const firebaseSync = readProjectFile('src/firebase-progress-sync.js');
    const setStatusStart = firebaseSync.indexOf('function setCloudStatus(');
    const setStatusEnd = firebaseSync.indexOf('\nfunction formatFirebaseError(', setStatusStart);
    const cloudStatus = { textContent: '', dataset: {} };
    const syncControls = { hidden: true };
    const sandbox = {
        cloudStatus,
        signInButton: null,
        signedInUser: null,
        document: {
            getElementById(id) {
                return id === 'progressSyncControls' ? syncControls : null;
            }
        },
        notifyCloudSyncState() {}
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${firebaseSync.slice(setStatusStart, setStatusEnd)}
        globalThis.testSetCloudStatus = setCloudStatus;`,
        sandbox
    );

    sandbox.testSetCloudStatus('');
    assert.equal(syncControls.hidden, true);
    sandbox.testSetCloudStatus('已同步至 Google 帳戶。', 'success');
    assert.equal(syncControls.hidden, false);
    assert.equal(cloudStatus.textContent, '已同步至 Google 帳戶。');
    assert.match(html, /id="progressSyncControls" class="progress-sync-controls" hidden/);
    assert.doesNotMatch(html, /訪客模式：進度、資源與村莊只儲存在這部裝置中/);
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

test('Firebase sign-in falls back to redirect when the popup is unavailable', async () => {
    const source = readProjectFile('src/firebase-progress-sync.js');
    const start = source.indexOf('async function beginGoogleSignIn()');
    const end = source.indexOf('\nfunction continueAsGuest()', start);
    assert.notEqual(start, -1);
    assert.notEqual(end, -1);

    const calls = [];
    const statuses = [];
    class GoogleAuthProvider {}
    const sandbox = {
        firebaseAuthSdk: {
            GoogleAuthProvider,
            async signInWithPopup() {
                calls.push('popup');
                const error = new Error('popup blocked');
                error.code = 'auth/popup-blocked';
                throw error;
            },
            async signInWithRedirect(_auth, provider) {
                calls.push(provider instanceof GoogleAuthProvider ? 'redirect' : 'invalid-provider');
            }
        },
        auth: {},
        setCloudStatus: message => statuses.push(message),
        closeEntryDialog() {},
        reportFirebaseError: () => assert.fail('redirect fallback should not report an error')
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${source.slice(start, end)}\nglobalThis.testBeginGoogleSignIn = beginGoogleSignIn;`,
        sandbox
    );

    await sandbox.testBeginGoogleSignIn();

    assert.deepEqual(calls, ['popup', 'redirect']);
    assert.match(statuses[1], /改用頁面跳轉/);
    assert.match(source, /await firebaseAuthSdk\.getRedirectResult\(auth\)/);
});

test('slow reference feeds fall back to their bundled snapshot after five seconds', async () => {
    const main = readProjectFile('src/main.js');
    const helperStart = main.indexOf("const REFERENCE_DATA_CACHE = 'mapbible-data-v1';");
    const helperEnd = main.indexOf('async function syncLocationData', helperStart);
    const snapshot = 'name,latitude,longitude\nBundled Place,1,2\n';
    const sandbox = {
        AbortController,
        window: {
            caches: true,
            MAPBIBLE_REFERENCE_FEEDS: {
                locations: { url: 'https://example.test/reference.csv', snapshotPath: '/data/reference.csv' }
            },
            setTimeout(callback, delay) {
                assert.equal(delay, 5000);
                callback();
                return 1;
            },
            clearTimeout() {}
        },
        AbortController,
        caches: { async open() { return null; } },
        fetch: async (url, options) => {
            if (url === '/data/reference.csv') return { ok: true, text: async () => snapshot };
            if (options.signal.aborted) throw new Error('request timed out');
            throw new Error('expected the request to time out');
        },
        console: { warn() {}, error() {} },
        Papa: { parse: (text, options) => ({ data: [{ text, download: options.download }] }) }
    };

    vm.runInNewContext(
        `${main.slice(helperStart, helperEnd)}\nglobalThis.testLoadReferenceCsvText = loadReferenceCsvText;`,
        sandbox
    );

    assert.equal(await sandbox.testLoadReferenceCsvText('https://example.test/reference.csv'), snapshot);
});

test('on-demand reference loading indicator tracks concurrent feeds and clears when complete', () => {
    const main = readProjectFile('src/main.js');
    const helperStart = main.indexOf("const REFERENCE_DATA_CACHE = 'mapbible-data-v1';");
    const helperEnd = main.indexOf('async function syncLocationData', helperStart);
    const indicator = {
        hidden: true,
        attributes: new Map(),
        setAttribute(name, value) { this.attributes.set(name, value); },
        removeAttribute(name) { this.attributes.delete(name); }
    };
    const label = { textContent: '' };
    const elapsed = { textContent: '' };
    let intervalId = 0;
    const clearedIntervals = [];
    const sandbox = {
        window: {
            setInterval(_callback, delay) {
                assert.equal(delay, 1000);
                return ++intervalId;
            },
            clearInterval(id) { clearedIntervals.push(id); }
        },
        document: {
            getElementById(id) {
                return {
                    referenceDataLoadingIndicator: indicator,
                    referenceDataLoadingLabel: label,
                    referenceDataLoadingElapsed: elapsed
                }[id] || null;
            }
        }
    };
    vm.runInNewContext(
        `${main.slice(helperStart, helperEnd)}
        globalThis.testBeginReferenceDataLoading = beginReferenceDataLoading;`,
        sandbox
    );

    const finishGeo = sandbox.testBeginReferenceDataLoading('Geo');
    const finishCoordinates = sandbox.testBeginReferenceDataLoading('GeoCoordinates');
    assert.equal(indicator.hidden, false);
    assert.equal(label.textContent, '正在載入 Geo、GeoCoordinates…');
    assert.equal(elapsed.textContent, '已等候 0 秒');

    finishGeo();
    assert.equal(indicator.hidden, false);
    assert.equal(label.textContent, '正在載入 GeoCoordinates…');
    finishCoordinates();
    assert.equal(indicator.hidden, true);
    assert.equal(indicator.attributes.has('aria-busy'), false);
    assert.deepEqual(clearedIntervals, [1]);
});

test('reference data loading indicator is centered in the viewport', () => {
    const styles = readProjectFile('src/styles/main.css');
    const start = styles.indexOf('.reference-data-loading-indicator {');
    const end = styles.indexOf('\n}', start);
    const rule = styles.slice(start, end);

    assert.match(rule, /position:\s*fixed;/);
    assert.match(rule, /top:\s*50%;/);
    assert.match(rule, /left:\s*50%;/);
    assert.match(rule, /transform:\s*translate\(-50%,\s*-50%\);/);
    assert.match(rule, /max-width:\s*calc\(100vw - 1rem\);/);
});

test('bundled location snapshot maps entries before live synchronization', async () => {
    const main = readProjectFile('src/main.js');
    const helperStart = main.indexOf('function mapLocationRows(rows)');
    const helperEnd = main.indexOf('async function syncJourneyData', helperStart);
    const rows = [{
        id: '7',
        name: 'Bundled Place',
        name_also: '',
        exclusions: 'Bundled Place false-positive',
        en: 'Bundled Place',
        lat: '31.7',
        lng: '35.2',
        history: 'History',
        verse_confirm: '創世記10:10',
        verse_exclusion: '馬可福音6:27,路加福音19:13',
        verse_ref: 'Genesis 1:1',
        verse_text: 'Text'
    }];
    const requests = [];
    const sandbox = {
        window: {
            MAPBIBLE_REFERENCE_FEEDS: {
                locations: { snapshotPath: '/data/locations.csv' }
            }
        },
        fetch: async url => {
            requests.push(url);
            return { ok: true, text: async () => 'bundled csv' };
        },
        parseReferenceCsv: (text, options) => {
            assert.equal(text, 'bundled csv');
            assert.equal(typeof options.transformHeader, 'function');
            return rows;
        }
    };

    vm.runInNewContext(
        `${main.slice(helperStart, helperEnd)}
        globalThis.testLoadLocalLocationSnapshot = loadLocalLocationSnapshot;
        globalThis.testMapLocationRows = mapLocationRows;`,
        sandbox
    );

    const locations = await sandbox.testLoadLocalLocationSnapshot();

    assert.deepEqual(requests, ['/data/locations.csv']);
    assert.equal(locations.length, 1);
    assert.equal(locations[0].id, 7);
    assert.deepEqual(Array.from(locations[0].pos), [31.7, 35.2]);
    assert.equal(locations[0].exclusions, 'Bundled Place false-positive');
    assert.equal(locations[0].verse.ref, 'Genesis 1:1');
    assert.equal(locations[0].verse_confirm, '創世記10:10');
    assert.equal(locations[0].verse_exclusion, '馬可福音6:27,路加福音19:13');
    assert.throws(
        () => sandbox.testMapLocationRows([{ ...rows[0], lat: '', lng: '' }]),
        /Invalid coordinates for location 7 \(Bundled Place\)/
    );
});

test('location audit scans each alias and recommends whitelist on a 50 percent tie', () => {
    const location = {
        id: '7',
        name: '大河',
        name_also: '幼發拉底, Euphrates',
        verse_confirm: ''
    };
    const aliases = getLocationAliases(location);
    assert.deepEqual(aliases, ['大河', '幼發拉底', 'Euphrates']);

    const candidates = scanLocationOccurrences(
        [location],
        [{ id: 'gn', chapters: [['大河與幼發拉底；Euphrates。']] }],
        new Map([['gn', '創世記']])
    );
    assert.deepEqual(candidates.map(candidate => [candidate.alias, candidate.reference]), [
        ['大河', '創世記1:1'],
        ['幼發拉底', '創世記1:1'],
        ['Euphrates', '創世記1:1']
    ]);

    assert.equal(getRecommendedMethod([
        { classification: 'true', occurrences: 1 },
        { classification: 'false', occurrences: 1 }
    ]), 'whitelist');
    assert.equal(getRecommendedMethod([
        { classification: 'true', occurrences: 2 },
        { classification: 'false', occurrences: 1 }
    ]), 'blacklist');
    assert.equal(getRecommendedMethod([
        { classification: 'true', occurrences: 1 },
        { classification: 'false', occurrences: 0 }
    ]), 'unrestricted');
    assert.equal(getRecommendedMethod([
        { classification: 'false', occurrences: 1 }
    ]), 'SUSPECT_ROW');
    assert.equal(getRecommendedMethod([
        { classification: '', occurrences: 1 }
    ]), 'NEEDS_CLASSIFICATION');
});

test('location audit derives verse classifications from whitelist and blacklist fields', () => {
    const locations = [
        { id: 'w', name: '白名地', verse_confirm: '創世記1:1' },
        { id: 'b', name: '黑名地', verse_exclusion: '創世記1:2' },
        { id: 'u', name: '自由地' },
        { id: 'x', name: '重疊地', verse_confirm: '創世記1:1', verse_exclusion: '創世記1:2' }
    ];
    const candidates = scanLocationOccurrences(
        locations,
        [{
            id: 'gn',
            chapters: [[
                '白名地 黑名地 自由地 重疊地',
                '白名地 黑名地 自由地 重疊地',
                '白名地 黑名地 自由地 重疊地'
            ]]
        }],
        new Map([['gn', '創世記']])
    );
    const forLocation = id => candidates.filter(candidate => candidate.location_id === id);
    const whitelist = forLocation('w');
    const blacklist = forLocation('b');
    const unrestricted = forLocation('u');
    const both = forLocation('x');

    assert.deepEqual(whitelist.map(item => item.classification), ['true', 'false', 'false']);
    assert.deepEqual(blacklist.map(item => item.classification), ['true', 'false', 'true']);
    assert.deepEqual(unrestricted.map(item => item.classification), ['true', 'true', 'true']);
    assert.deepEqual(both.map(item => item.classification), ['true', 'false', 'false']);
    assert.equal(getRecommendedMethod(whitelist), 'whitelist');
    assert.equal(getRecommendedMethod(blacklist), 'blacklist');
    assert.equal(getRecommendedMethod(unrestricted), 'unrestricted');
    assert.equal(getRecommendedMethod(both), 'whitelist');
});

test('location audit review CSV only overrides nonblank policy-derived classifications', () => {
    const candidate = {
        location_id: '7',
        location_name: '白名地',
        alias: '白名地',
        reference: '創世記1:1',
        classification: 'true'
    };
    const reviewed = mergeReviewClassifications([candidate], [{
        location_id: '7',
        location_name: '白名地',
        alias: '白名地',
        reference: '創世記1:1',
        classification: ''
    }]);
    assert.equal(reviewed[0].classification, 'true');
});

test('location audit validates shared references across aliases and reports method divergence', () => {
    const locations = [
        {
            id: 'shared',
            name: '主城',
            name_also: '城甲,聖城,Unknown',
            verse_exclusion: '創世記1:3,創世記1:5'
        },
        {
            id: 'divergent',
            name: '約但河',
            name_also: '約但',
            verse_exclusion: '創世記1:2'
        }
    ];
    const candidates = scanLocationOccurrences(
        locations,
        [{
            id: 'gn',
            chapters: [[
                '城甲 聖城 約但河',
                '城甲 約但平原',
                '城甲 約但河',
                '聖城',
                '聖城'
            ]]
        }],
        new Map([['gn', '創世記']])
    );
    const rows = makeAuditRows(locations, candidates);
    const shared = rows.filter(row => row.location_id === 'shared');
    const divergent = rows.filter(row => row.location_id === 'divergent');

    assert.ok(shared.every(row => row.row_recommended_method === 'blacklist'));
    assert.ok(shared.every(row => row.row_compliant === true));
    assert.ok(shared.every(row => row.alias_diverges_from_other_aliases === ''));
    assert.ok(divergent.every(row => row.row_recommended_method === 'REVIEW_ALIAS_DIVERGENCE'));
    assert.ok(divergent.every(row => row.row_compliant === 'REVIEW'));
    assert.ok(divergent.every(row => row.alias_diverges_from_other_aliases));
});

test('location reference feed requires whitelist and blacklist headers', () => {
    const configSandbox = { window: {} };
    vm.runInNewContext(readProjectFile('public/reference-data-config.js'), configSandbox);
    const headers = configSandbox.window.MAPBIBLE_REFERENCE_FEEDS.locations.requiredHeaders;
    assert.ok(headers.includes('verse_confirm'));
    assert.ok(headers.includes('verse_exclusion'));
});

test('the Vite app bundles reading progress from canonical source modules', () => {
    const html = readProjectFile('index.html');
    const entry = readProjectFile('src/reading-progress-entry.js');

    assert.match(html, /<script type="module" src="\/src\/reading-progress-entry\.js"><\/script>/);
    assert.equal(entry.trim(), "import './reading-progress.js';");
    for (const file of ['reading-progress.js', 'props.js', 'character-animation.js', 'tcg-glb-preview.js']) {
        assert.equal(fs.existsSync(new URL(`../public/src/${file}`, import.meta.url)), false,
            `public/src/${file} must not shadow the Vite module`);
    }
});

test('production runtime and Bible files stay synchronized from canonical sources', () => {
    for (const file of ['translation.js', 'bible.js', 'Geo.js', 'journey.js', 'family.js', 'Bio.js', 'main.js', 'bible-chatbot.js']) {
        assert.equal(
            readProjectFile(`public/src/${file}`),
            readProjectFile(`src/${file}`),
            `public/src/${file} should be generated from src/${file}`
        );
    }

    for (const file of [
        'bbe.json', 'cuv.json', 'kjv.json', 'web.json', 'wlc.json', 'ognt.json',
        'wlc-strongs-map.json', 'ognt-strongs-map.json', 'strongs-lexicon.json', 'translation.json'
    ]) {
        assert.equal(
            readProjectFile(`public/json/${file}`),
            readProjectFile(`json/${file}`),
            `public/json/${file} should be generated from json/${file}`
        );
    }
});

test('Strong translation catalog covers every source gloss and flags unfinished translations', () => {
    const lexicon = JSON.parse(readProjectFile('json/strongs-lexicon.json'));
    const translations = JSON.parse(readProjectFile('json/translation.json'));

    assert.equal(translations.formatVersion, 1);
    assert.equal(translations.language, 'zh-Hant');
    assert.deepEqual(Object.keys(translations.entries).sort(), Object.keys(lexicon.entries).sort());
    for (const [strongId, sourceEntry] of Object.entries(lexicon.entries)) {
        const translation = translations.entries[strongId];
        assert.equal(translation.gloss, sourceEntry.gloss, `source gloss mismatch for ${strongId}`);
        assert.ok(
            translation.status === 'translated' || translation.status === 'needs-translation',
            `unknown translation status for ${strongId}`
        );
        assert.equal(
            translation.status === 'translated',
            Boolean(translation.zhHant),
            `translation status does not match Chinese text for ${strongId}`
        );
    }

    assert.equal(translations.entries.H7225G.zhHant, '起初；開端');
    assert.equal(translations.entries.G976.zhHant, '書卷');
});

test('downloadable original-language Bible datasets contain aligned source text', () => {
    const wlc = JSON.parse(readProjectFile('json/wlc.json'));
    const ognt = JSON.parse(readProjectFile('json/ognt.json'));
    const genesis = wlc.find(book => book.id === 'gn');
    const matthew = ognt.find(book => book.id === 'mt');

    assert.equal(wlc.length, 39);
    assert.equal(ognt.length, 27);
    assert.match(genesis.chapters[0][0], /[\u0590-\u05FF]/);
    assert.match(genesis.chapters[0][6], /אֶת־הָרָקִיעַ/u);
    assert.doesNotMatch(genesis.chapters[0][6], /\?/u);
    assert.match(matthew.chapters[0][0], /[\u0370-\u03FF]/);
    assert.ok(ognt.some(book => book.chapters.some(chapter => chapter.some(verse => verse === ''))),
        'OpenGNT verse slots absent from the source should remain explicit empty strings');
});

test('original-language word maps only expose aligned Strong entries with a matching lexicon', () => {
    const wlc = JSON.parse(readProjectFile('json/wlc.json'));
    const ognt = JSON.parse(readProjectFile('json/ognt.json'));
    const wlcMap = JSON.parse(readProjectFile('json/wlc-strongs-map.json'));
    const ogntMap = JSON.parse(readProjectFile('json/ognt-strongs-map.json'));
    const lexicon = JSON.parse(readProjectFile('json/strongs-lexicon.json'));
    const hebrewVerse = wlc.find(book => book.id === 'gn').chapters[0][0];
    const greekVerse = ognt.find(book => book.id === 'mt').chapters[0][0];
    const hebrewWords = wlcMap.books.gn[0][0];
    const greekWords = ogntMap.books.mt[0][0];

    assert.equal(wlcMap.formatVersion, 1);
    assert.equal(ogntMap.formatVersion, 1);
    assert.equal(lexicon.formatVersion, 1);
    assert.equal(hebrewWords.length, hebrewVerse.split(/\s+/u).length);
    assert.equal(greekWords.length, greekVerse.split(/\s+/u).length);
    assert.deepEqual(hebrewWords[0], ['H7225G']);
    assert.equal(lexicon.entries.H7225G.gloss, 'first: beginning');
    assert.deepEqual(greekWords[0], ['G976']);
    assert.equal(lexicon.entries.G976.gloss, 'book');

    for (const wordMap of [wlcMap, ogntMap]) {
        for (const chapters of Object.values(wordMap.books)) {
            for (const verses of chapters) {
                for (const word of verses.flat()) {
                    if (word) {
                        for (const strongId of word) {
                            assert.ok(lexicon.entries[strongId], `missing Strong lexicon entry: ${strongId}`);
                        }
                    }
                }
            }
        }
    }
});

test('progress checklist drag ranges clear partial books and restore selection outside the range', () => {
    const source = readProjectFile('src/reading-progress.js');
    const helperStart = source.indexOf('function applyProgressChecklistRange(');
    const helperEnd = source.indexOf('\nfunction initializeProgressChecklistRangeSelection', helperStart);
    assert.ok(helperStart >= 0 && helperEnd > helperStart, 'progress range selection helper should exist');

    const sandbox = {};
    vm.createContext(sandbox);
    vm.runInContext(
        `${source.slice(helperStart, helperEnd)}
        globalThis.testApplyProgressChecklistRange = applyProgressChecklistRange;`,
        sandbox
    );

    const items = [
        { chapters: [false, false] },
        { chapters: [true, false] },
        { chapters: [false, false] },
        { chapters: [true, true] },
        { chapters: [false, false] }
    ];
    const initialSelection = items.map(item => [...item.chapters]);
    const setRangeSelection = (item, selected) => {
        const chapters = item.chapters.map(() => selected);
        if (chapters.every((value, index) => value === item.chapters[index])) return false;
        item.chapters = chapters;
        return true;
    };
    const restoreSelection = (item, selection) => {
        if (selection.every((value, index) => value === item.chapters[index])) return false;
        item.chapters = [...selection];
        return true;
    };
    let previousEndIndex = 3;
    let rangeWasApplied = false;
    const applyRange = endIndex => {
        const result = sandbox.testApplyProgressChecklistRange(
        items,
        initialSelection,
        3,
        previousEndIndex,
        endIndex,
        false,
        rangeWasApplied,
        setRangeSelection,
        restoreSelection
        );
        previousEndIndex = endIndex;
        rangeWasApplied = result.rangeApplied;
        return result.changed;
    };

    assert.equal(applyRange(1), true);
    assert.deepEqual(items.map(({ chapters }) => chapters), [
        [false, false], [false, false], [false, false], [false, false], [false, false]
    ]);
    assert.equal(applyRange(2), true);
    assert.deepEqual(items.map(({ chapters }) => chapters), [
        [false, false], [true, false], [false, false], [false, false], [false, false]
    ]);

    const expanded = sandbox.testApplyProgressChecklistRange(
        items,
        initialSelection,
        3,
        previousEndIndex,
        4,
        false,
        rangeWasApplied,
        setRangeSelection,
        restoreSelection
    );
    assert.equal(expanded.changed, false, 'already-clear chapters in the expanded range should remain unchanged');
    assert.deepEqual(items.map(({ chapters }) => chapters), [
        [false, false], [true, false], [false, false], [false, false], [false, false]
    ]);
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
            AbortController,
            window: {
                caches: true,
                MAPBIBLE_REFERENCE_FEEDS: {
                    locations: { url: 'https://example.test/reference.csv', snapshotPath: '/data/reference.csv' }
                },
                setTimeout,
                clearTimeout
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

test('location exclusions suppress only matching verse occurrences', async () => {
    const hyperlinks = [];
    const rows = [];
    const textSpans = [];
    const sandbox = {
        console,
        setTimeout,
        clearTimeout,
        navigator: {},
        window: { addEventListener() {} },
        document: {
            readyState: 'loading',
            body: { appendChild() {} },
            addEventListener() {},
            getElementById() { return null; },
            querySelectorAll(selector) {
                if (selector === '.verse-row') return rows;
                if (selector === '.bible-hyperlink') return hyperlinks;
                return [];
            },
            createDocumentFragment() {
                return {
                    children: [],
                    appendChild(child) { this.children.push(child); }
                };
            },
            createElement() {
                const classes = new Set();
                const element = {
                    dataset: {},
                    classList: {
                        add(...names) { names.forEach(name => classes.add(name)); },
                        contains(name) { return classes.has(name); }
                    },
                    addEventListener() {}
                };
                hyperlinks.push(element);
                return element;
            },
            createTextNode(textContent) { return { nodeType: 3, textContent }; }
        }
    };
    const makeVerseRow = (verseNumber, text) => {
        const textSpan = {
            textContent: text,
            children: [],
            querySelector() { return null; },
            replaceChildren(fragment) { this.children = fragment.children; }
        };
        textSpans.push(textSpan);
        const row = {
            className: `verse-row verse-line-${verseNumber}`,
            parentElement: { querySelectorAll: () => rows },
            querySelector(selector) {
                return selector === '.text-stone-800' ? textSpan : null;
            }
        };
        rows.push(row);
        return row;
    };
    makeVerseRow(1, 'Sela Petra');
    makeVerseRow(2, 'Sela');

    vm.createContext(sandbox);
    sandbox.__rows = rows;
    sandbox.__textSpans = textSpans;
    vm.runInContext(
        `${readProjectFile('src/bible.js')}
        bibleFamilyTree = [];
        bibleLocations = [{
            name: 'Sela',
            en: 'Sela',
            exclusions: 'Sela Petra'
        }];
        bibleHighlightModes = new Set(['locations']);
        globalThis.testProcessBibleLinks = processBibleLinks;`,
        sandbox
    );

    await sandbox.testProcessBibleLinks();

    const locationLinks = span => span.children.filter(child =>
        child.classList?.contains('location-link')
    );
    assert.equal(locationLinks(textSpans[0]).length, 0);
    assert.equal(textSpans[0].children.map(child => child.textContent).join(''), 'Sela Petra');
    assert.equal(locationLinks(textSpans[1]).length, 1);
    assert.equal(locationLinks(textSpans[1])[0].textContent, 'Sela');
});

test('location verse_exclusion suppresses links only on explicitly excluded verses', async () => {
    const hyperlinks = [];
    const rows = [];
    const textSpans = [];
    const sandbox = {
        console,
        setTimeout,
        clearTimeout,
        navigator: {},
        window: { addEventListener() {} },
        document: {
            readyState: 'loading',
            body: { appendChild() {} },
            addEventListener() {},
            getElementById() { return null; },
            querySelectorAll(selector) {
                if (selector === '.verse-row') return rows;
                if (selector === '.bible-hyperlink') return hyperlinks;
                return [];
            },
            createDocumentFragment() {
                return {
                    children: [],
                    appendChild(child) { this.children.push(child); }
                };
            },
            createElement() {
                const classes = new Set();
                const element = {
                    dataset: {},
                    classList: {
                        add(...names) { names.forEach(name => classes.add(name)); },
                        contains(name) { return classes.has(name); }
                    },
                    addEventListener() {}
                };
                hyperlinks.push(element);
                return element;
            },
            createTextNode(textContent) { return { nodeType: 3, textContent }; }
        }
    };
    const makeVerseRow = (verseNumber, text) => {
        const textSpan = {
            textContent: text,
            children: [],
            querySelector() { return null; },
            replaceChildren(fragment) { this.children = fragment.children; }
        };
        textSpans.push(textSpan);
        rows.push({
            className: `verse-row verse-line-${verseNumber}`,
            parentElement: { querySelectorAll: () => rows },
            querySelector(selector) {
                return selector === '.text-stone-800' ? textSpan : null;
            }
        });
    };

    vm.createContext(sandbox);
    sandbox.__rows = rows;
    sandbox.__textSpans = textSpans;
    vm.runInContext(
        `${readProjectFile('src/bible.js')}
        bibleFamilyTree = [];
        bibleLocations = [{
            id: 394,
            name: '拿約',
            en: 'Naioth',
            verse_exclusion: '馬可福音6:27,路加福音19:13'
        }];
        bibleHighlightModes = new Set(['locations']);
        globalThis.testProcessBibleLinks = processBibleLinks;
        globalThis.testSetBibleReference = (bookName, bookId, chapter) => {
            bibleState.CNname = bookName;
            bibleState.currentBook = bookId;
            bibleState.currentChapter = chapter;
        };`,
        sandbox
    );
    const locationLinks = span => span.children.filter(child =>
        child.classList?.contains('location-link')
    );

    sandbox.testSetBibleReference('馬可福音', 'mk', 6);
    makeVerseRow(27, '隨即差一個護衛兵，吩咐約翰的頭來。');
    await sandbox.testProcessBibleLinks();
    assert.equal(locationLinks(textSpans[0]).length, 0);

    rows.length = 0;
    sandbox.testSetBibleReference('路加福音', 'lk', 19);
    makeVerseRow(13, '叫了他的十個僕人來，交給他們十錠銀子。');
    await sandbox.testProcessBibleLinks();
    assert.equal(locationLinks(textSpans[1]).length, 0);

    rows.length = 0;
    sandbox.testSetBibleReference('馬可福音', 'mk', 6);
    makeVerseRow(28, '他和撒母耳往拿約去居住。');
    await sandbox.testProcessBibleLinks();
    assert.equal(locationLinks(textSpans[2]).length, 1);
    assert.equal(locationLinks(textSpans[2])[0].textContent, '拿約');
});

test('location whitelist, blacklist, aliases, and Han substring boundaries follow precedence rules', async () => {
    const rows = [];
    const textSpans = [];
    const warnings = [];
    const sandbox = {
        console: { ...console, warn: (...args) => warnings.push(args.join(' ')) },
        setTimeout,
        clearTimeout,
        navigator: {},
        window: { addEventListener() {} },
        document: {
            readyState: 'loading',
            body: { appendChild() {} },
            addEventListener() {},
            getElementById() { return null; },
            querySelectorAll(selector) {
                if (selector === '.verse-row') return rows;
                if (selector === '.bible-hyperlink') return [];
                return [];
            },
            createDocumentFragment() {
                return {
                    children: [],
                    appendChild(child) { this.children.push(child); }
                };
            },
            createElement() {
                const classes = new Set();
                return {
                    dataset: {},
                    classList: {
                        add(...names) { names.forEach(name => classes.add(name)); },
                        contains(name) { return classes.has(name); }
                    },
                    addEventListener() {}
                };
            },
            createTextNode(textContent) { return { nodeType: 3, textContent }; }
        }
    };
    const texts = [
        '白名地',
        '白名地',
        '黑名地',
        '黑名地',
        '重疊地',
        '重疊地',
        '自由地',
        '他們到了阿斐，從那裡出發。',
        '亞伯拉罕'
    ];
    texts.forEach((text, index) => {
        const textSpan = {
            textContent: text,
            children: [],
            querySelector() { return null; },
            replaceChildren(fragment) { this.children = fragment.children; }
        };
        textSpans.push(textSpan);
        rows.push({
            className: `verse-row verse-line-${index + 1}`,
            parentElement: { querySelectorAll: () => rows },
            querySelector(selector) {
                return selector === '.text-stone-800' ? textSpan : null;
            }
        });
    });

    vm.createContext(sandbox);
    sandbox.__rows = rows;
    sandbox.__textSpans = textSpans;
    vm.runInContext(
        `${readProjectFile('src/bible.js')}
        bibleFamilyTree = [];
        bibleLocations = [
            { id: 1, name: '白名地', verse_confirm: '創世記1:2' },
            { id: 2, name: '黑名地', verse_exclusion: '創世記1:3' },
            { id: 3, name: '重疊地', verse_confirm: '創世記1:5', verse_exclusion: '創世記1:5' },
            { id: 4, name: '自由地' },
            { id: 5, name: '主名稱', name_also: '阿斐' },
            { id: 6, name: '幼發拉底河', name_also: '伯拉', exclusions: '亞伯拉罕' }
        ];
        bibleHighlightModes = new Set(['locations']);
        globalThis.testProcessBibleLinks = processBibleLinks;
        globalThis.testSetBibleReference = (bookName, bookId, chapter) => {
            bibleState.CNname = bookName;
            bibleState.currentBook = bookId;
            bibleState.currentChapter = chapter;
        };`,
        sandbox
    );
    sandbox.testSetBibleReference('創世記', 'gn', 1);
    await sandbox.testProcessBibleLinks();

    const locationLinks = span => span.children.filter(child =>
        child.classList?.contains('location-link')
    );
    assert.equal(locationLinks(textSpans[0]).length, 0, 'whitelist excludes unlisted verses');
    assert.equal(locationLinks(textSpans[1])[0].textContent, '白名地', 'whitelist includes listed verses');
    assert.equal(locationLinks(textSpans[2]).length, 0, 'blacklist suppresses listed verses');
    assert.equal(locationLinks(textSpans[3])[0].textContent, '黑名地', 'blacklist allows unlisted verses');
    assert.equal(locationLinks(textSpans[4])[0].textContent, '重疊地', 'whitelist takes precedence over blacklist');
    assert.equal(locationLinks(textSpans[5]).length, 0, 'whitelist remains restrictive outside listed verses');
    assert.equal(locationLinks(textSpans[6])[0].textContent, '自由地', 'blank rules allow all matching verses');
    assert.equal(locationLinks(textSpans[7])[0].textContent, '阿斐', 'aliases use their row rule');
    assert.equal(locationLinks(textSpans[8]).length, 0, 'an alias inside a longer Han name is not linked');
    assert.ok(warnings.some(warning => warning.includes('both verse_confirm and verse_exclusion')));
});

test('location names next to Han text link before punctuation and verse_ref does not restrict them', async () => {
    const rows = [];
    const textSpans = [];
    const sandbox = {
        console,
        setTimeout,
        clearTimeout,
        navigator: {},
        window: { addEventListener() {} },
        document: {
            readyState: 'loading',
            body: { appendChild() {} },
            addEventListener() {},
            getElementById() { return null; },
            querySelectorAll(selector) {
                if (selector === '.verse-row') return rows;
                return [];
            },
            createDocumentFragment() {
                return {
                    children: [],
                    appendChild(child) { this.children.push(child); }
                };
            },
            createElement() {
                const classes = new Set();
                return {
                    dataset: {},
                    classList: {
                        add(...names) { names.forEach(name => classes.add(name)); },
                        contains(name) { return classes.has(name); }
                    },
                    addEventListener() {},
                    get isLocationLink() { return classes.has('location-link'); }
                };
            },
            createTextNode(textContent) { return { nodeType: 3, textContent }; }
        }
    };
    const makeVerseRow = (verseNumber, text) => {
        const textSpan = {
            textContent: text,
            children: [],
            querySelector() { return null; },
            replaceChildren(fragment) { this.children = fragment.children; }
        };
        textSpans.push(textSpan);
        rows.push({
            className: `verse-row verse-line-${verseNumber}`,
            parentElement: { querySelectorAll: () => rows },
            querySelector(selector) {
                return selector === '.text-stone-800' ? textSpan : null;
            }
        });
    };

    vm.createContext(sandbox);
    sandbox.__rows = rows;
    sandbox.__textSpans = textSpans;
    vm.runInContext(
        `${readProjectFile('src/bible.js')}
        bibleFamilyTree = [];
        bibleLocations = [{
            name: '俄斐',
            en: 'Ophir',
            verse: { ref: '列王紀上9:28' }
        }];
        bibleHighlightModes = new Set(['locations']);
        globalThis.testProcessBibleLinks = processBibleLinks;
        globalThis.testSetBibleReference = (bookName, bookId, chapter) => {
            bibleState.CNname = bookName;
            bibleState.currentBook = bookId;
            bibleState.currentChapter = chapter;
        };`,
        sandbox
    );
    sandbox.testSetBibleReference('列王紀上', '1ki', 9);
    makeVerseRow(28, '他們到了俄斐，從那裡得了金子。');
    await sandbox.testProcessBibleLinks();

    const locationLinks = span => span.children.filter(child => child.isLocationLink);
    assert.equal(locationLinks(textSpans[0]).length, 1);
    assert.equal(locationLinks(textSpans[0])[0].textContent, '俄斐');

    rows.length = 0;
    sandbox.testSetBibleReference('列王紀上', '1ki', 10);
    makeVerseRow(11, '他們到了俄斐，從那裡得了金子。');
    await sandbox.testProcessBibleLinks();
    assert.equal(locationLinks(textSpans[1]).length, 1);
});

test('Bible matcher enforces Han word boundaries and confirms ambiguous English aliases across translations', () => {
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
        globalThis.testIsAliasConfirmedAcrossTranslations = isAliasConfirmedAcrossTranslations;
        globalThis.testNameAliasMatches = nameAliasMatches;`,
        sandbox
    );

    const makePerson = (personID, name, en, exclusions = '') => ({
        personID,
        name,
        en,
        Name_also: '',
        exclusions,
        verse_ref: '',
        OT_NT: 'OT',
        children: [],
        olderSiblings: [],
        youngerSiblings: []
    });
    const index = sandbox.testBuildBibleLinkSearchIndex([
        makePerson('Put001', '普特', 'Put'),
        makePerson('Dust001', '灰塵', 'Dust'),
        makePerson('Rapha001', '拉法', 'Rapha', '阿拉法')
    ], []);
    const personAlias = index.people.find(alias => alias.name === '拉法');
    const ambiguousEnglishAlias = index.people.find(alias => alias.name === 'Put');
    const dustAlias = index.people.find(alias => alias.name === 'Dust');

    assert.ok(personAlias);
    assert.equal(sandbox.testNameAliasMatches('阿拉法', personAlias), false);
    assert.equal(sandbox.testNameAliasMatches('（拉法）', personAlias), true);
    assert.equal(ambiguousEnglishAlias.requiresCrossVersionConfirmation, true);
    assert.equal(sandbox.testIsAliasConfirmedAcrossTranslations(
        ambiguousEnglishAlias.entries[0],
        '普特在那裡。',
        'Put was there.',
        true
    ), true);
    assert.equal(sandbox.testIsAliasConfirmedAcrossTranslations(
        ambiguousEnglishAlias.entries[0],
        '塵土在那裡。',
        'Put was there.',
        true
    ), false);
    assert.equal(sandbox.testIsAliasConfirmedAcrossTranslations(
        ambiguousEnglishAlias.entries[0],
        '普特在那裡。',
        'The dust was there.',
        true
    ), false);
    assert.equal(dustAlias.requiresCrossVersionConfirmation, true);
    assert.equal(sandbox.testIsAliasConfirmedAcrossTranslations(
        dustAlias.entries[0],
        '塵土在那裡。',
        'The dust was there.',
        true
    ), false);
    assert.equal(sandbox.testIsAliasConfirmedAcrossTranslations(
        dustAlias.entries[0],
        '灰塵在那裡。',
        'The dust was there.',
        true
    ), true);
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
        globalThis.testIsAliasConfirmedAcrossTranslations = isAliasConfirmedAcrossTranslations;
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
    }, {
        personID: 'Gideon001',
        name: '基甸',
        en: 'Gideon',
        children: [],
        olderSiblings: [],
        youngerSiblings: []
    }], [
        { name: '但', en: 'Dan', name_also: '但支派, Tribe of Dan', exclusions: '但是,但有,但願,不但', verse_confirm: '創世記1:1' },
        { name: '耶路撒冷', en: 'Jerusalem', name_also: 'Old City, Yerushalayim' }
    ]);
    const danPerson = index.people.find(person => person.name === '但');
    const shemPerson = index.people.find(person => person.name === '閃');
    const danAlias = index.locations.find(alias => alias.name === '但');
    const jerusalemAlias = index.locations.find(alias => alias.name === '耶路撒冷');
    const cuvBooks = JSON.parse(readProjectFile('json/cuv.json'));
    const kjvBooks = JSON.parse(readProjectFile('json/kjv.json'));
    const cuvJudges8 = cuvBooks.find(book => book.id === 'jud').chapters[7];
    const kjvJudges8 = kjvBooks.find(book => book.id === 'jud').chapters[7];
    const gideonHan = index.people.find(alias => alias.name === '基甸');
    const gideonEnglish = index.people.find(alias => alias.name === 'Gideon');
    for (const verseIndex of [1, 2]) {
        assert.match(cuvJudges8[verseIndex], /基\s*甸/);
        assert.doesNotMatch(kjvJudges8[verseIndex], /\bGideon\b/i);
        assert.equal(sandbox.testIsAliasConfirmed(gideonHan, kjvJudges8[verseIndex], true), true);
    }
    assert.equal(sandbox.testIsAliasConfirmed(gideonEnglish, undefined, false), true);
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
    assert.ok(danAlias.confirmedVerses.has('創世記1:1'));
    assert.equal(jerusalemAlias.confirmedVerses, null, 'blank location verse_confirm must not restrict matching');
    for (const alias of [danAlias, personAliasConfirmation]) {
        assert.equal(sandbox.testIsAliasConfirmed(alias, 'The tribe of Dan settled there.', true), true);
        assert.equal(sandbox.testIsAliasConfirmed(alias, 'Daniel went there.', true), false);
        assert.equal(sandbox.testIsAliasConfirmed(alias, 'But he went there.', true), false);
        assert.equal(sandbox.testIsAliasConfirmed(alias, 'The tribe of Dan settled there.', false), false);
        assert.equal(sandbox.testIsAliasConfirmed(alias, undefined, false), false);
    }
    assert.equal(sandbox.testIsAliasConfirmed(jerusalemAlias, undefined, false), true);
    assert.ok(index.locations.some(alias => alias.name === 'Old City'));
    assert.deepEqual(Array.from(danAlias.exclusions), ['但是', '但有', '但願', '不但']);
    assert.equal(Object.hasOwn(danAlias, 'originalLoc'), false);
    assert.equal(Object.hasOwn(danPerson, 'exclusions'), false);
    assert.equal(sandbox.testAreVerseCountsAligned(42, Array(42)), true);
    assert.equal(sandbox.testAreVerseCountsAligned(42, Array(43)), false);
});

test('English aliases for single-Han people require matching CUV and KJV verses', () => {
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
        globalThis.testIsAliasConfirmedAcrossTranslations = isAliasConfirmedAcrossTranslations;
        globalThis.testAreVerseCountsAligned = areVerseCountsAligned;`,
        sandbox
    );

    const onAlias = sandbox.testBuildBibleLinkSearchIndex([{
        personID: 'On001',
        name: '安',
        en: 'On',
        exclusions: '安息,安慰',
        verse_ref: '民數記16:1',
        OT_NT: 'OT',
        children: [],
        olderSiblings: [],
        youngerSiblings: []
    }], []).people.find(alias => alias.name === 'On');
    const cuvBooks = JSON.parse(readProjectFile('json/cuv.json'));
    const kjvBooks = JSON.parse(readProjectFile('json/kjv.json'));
    const cuvGenesis = cuvBooks.find(book => book.id === 'gn').chapters[0];
    const kjvGenesis = kjvBooks.find(book => book.id === 'gn').chapters[0];
    const cuvNumbers = cuvBooks.find(book => book.id === 'nm').chapters[15];
    const kjvNumbers = kjvBooks.find(book => book.id === 'nm').chapters[15];
    const confirmVerse = (cuvVerses, kjvVerses, verseIndex) =>
        sandbox.testIsAliasConfirmedAcrossTranslations(
            onAlias.entries[0],
            cuvVerses[verseIndex],
            kjvVerses[verseIndex],
            sandbox.testAreVerseCountsAligned(cuvVerses.length, kjvVerses)
        );

    assert.equal(onAlias.requiresCrossVersionConfirmation, true);
    assert.equal(onAlias.regex.test('the face of the deep; and the Spirit moved on the waters'), false);
    assert.equal(onAlias.regex.test('On, the son of Peleth'), true);
    assert.equal(confirmVerse(cuvGenesis, kjvGenesis, 1), false);
    assert.match(cuvNumbers[0], /安/);
    assert.match(kjvNumbers[0], /\bOn\b/);
    assert.equal(confirmVerse(cuvNumbers, kjvNumbers, 0), true);
    assert.doesNotMatch(cuvNumbers[1], /安/);
    assert.doesNotMatch(kjvNumbers[1], /\bOn\b/);
    assert.equal(confirmVerse(cuvNumbers, kjvNumbers, 1), false);
});

test('duplicate single-Han person aliases resolve to the unique aligned English counterpart', () => {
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
        globalThis.testAreVerseCountsAligned = areVerseCountsAligned;
        globalThis.testSelectPersonEntryForVerse = selectPersonEntryForVerse;`,
        sandbox
    );

    const familyTree = [
        { personID: 'Shaul001', name: '掃羅', en: 'Shaul', verse_ref: '創世記36:37', OT_NT: 'OT' },
        { personID: 'Shaul002', name: '掃羅', en: 'Shaul', verse_ref: '創世記46:10', OT_NT: 'OT' },
        { personID: 'Saul001', name: '掃羅', en: 'Saul', verse_ref: '撒母耳記上9:2', OT_NT: 'OT' }
    ].map(person => ({ ...person, Name_also: '掃', children: [], olderSiblings: [], youngerSiblings: [] }));
    const personAlias = sandbox.testBuildBibleLinkSearchIndex(familyTree, []).people
        .find(alias => alias.name === '掃');
    const cuvBooks = JSON.parse(readProjectFile('json/cuv.json'));
    const kjvBooks = JSON.parse(readProjectFile('json/kjv.json'));
    const cuvChapter = cuvBooks.find(book => book.id === '1sm').chapters[21];
    const kjvChapter = kjvBooks.find(book => book.id === '1sm').chapters[21];
    const cuvVerse = cuvChapter[20];
    const kjvVerse = kjvChapter[20];
    const aligned = sandbox.testAreVerseCountsAligned(cuvChapter.length, kjvChapter);
    const confirmEntry = entry => sandbox.testIsAliasConfirmed({
        requiresCrossVersionConfirmation: personAlias.requiresCrossVersionConfirmation,
        counterpartAliases: entry.counterpartAliases
    }, kjvVerse, aligned);

    assert.match(cuvVerse, /掃羅/);
    assert.match(kjvVerse, /\bSaul\b/);
    assert.equal(aligned, true);
    assert.equal(personAlias.entries.find(entry => entry.otNtType === 'OT').personID, 'Shaul001');
    assert.equal(confirmEntry(personAlias.entries.find(entry => entry.personID === 'Shaul001')), false);
    assert.equal(
        sandbox.testSelectPersonEntryForVerse(personAlias, '撒母耳記上22:21', 'OT', confirmEntry).entry.personID,
        'Saul001'
    );
});

test('person verse_confirm selects exact people, falls back to the blank primary, and exposes ambiguous confirmations', () => {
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
        globalThis.testSelectPersonEntryForVerse = selectPersonEntryForVerse;`,
        sandbox
    );
    const alias = sandbox.testBuildBibleLinkSearchIndex([
        {
            personID: 'Other001',
            name: '撒迦利亞',
            en: 'Zechariah',
            verse_ref: '撒迦利亞書1:1',
            verse_confirm: '',
            OT_NT: 'OT'
        },
        {
            personID: 'Primary001',
            name: '撒迦利亞',
            en: 'Zechariah',
            verse_ref: '撒迦利亞書1:1',
            verse_confirm: '',
            Main: 'Y',
            OT_NT: 'OT'
        },
        {
            personID: 'Prophet001',
            name: '撒迦利亞',
            en: 'Zechariah',
            verse_ref: '撒迦利亞書1:1',
            verse_confirm: '撒迦利亞書1:1',
            OT_NT: 'OT'
        },
        {
            personID: 'Priest001',
            name: '撒迦利亞',
            en: 'Zechariah',
            verse_ref: '歷代志下24:20',
            verse_confirm: '馬太福音23:35',
            OT_NT: 'OT'
        },
        {
            personID: 'AnotherConfirmed001',
            name: '撒迦利亞',
            en: 'Zechariah',
            verse_ref: '撒迦利亞書1:1',
            verse_confirm: '馬太福音23:35',
            OT_NT: 'OT'
        },
        {
            personID: 'NoConfirmation001',
            name: '撒迦利亞',
            en: 'Zechariah',
            verse_ref: '撒迦利亞書1:1',
            verse_confirm: '無',
            OT_NT: 'OT'
        }
    ], []).people.find(person => person.name === '撒迦利亞');
    const isConfirmed = () => true;

    const exact = sandbox.testSelectPersonEntryForVerse(alias, '撒迦利亞書1:1', 'OT', isConfirmed);
    assert.equal(exact.entry.personID, 'Prophet001');
    assert.deepEqual(Array.from(exact.ambiguousEntries, entry => entry.personID), []);

    const ambiguous = sandbox.testSelectPersonEntryForVerse(alias, '馬太福音23:35', 'NT', isConfirmed);
    assert.equal(ambiguous.entry, null);
    assert.deepEqual(
        Array.from(ambiguous.ambiguousEntries, entry => entry.personID),
        ['Priest001', 'AnotherConfirmed001']
    );

    const fallback = sandbox.testSelectPersonEntryForVerse(alias, '約翰福音3:16', 'NT', isConfirmed);
    assert.equal(fallback.entry.personID, 'Primary001');
    assert.deepEqual(Array.from(fallback.ambiguousEntries, entry => entry.personID), []);

    const johnAlias = sandbox.testBuildBibleLinkSearchIndex([
        {
            personID: 'JohnTheBaptist001',
            name: '施洗約翰',
            en: 'John the Baptist',
            Name_also: '約翰',
            verse_ref: '馬太福音3:1,路加福音1:13',
            verse_confirm: '',
            OT_NT: 'NT'
        },
        {
            personID: 'JohnTheApostle001',
            name: '約翰',
            en: 'John',
            verse_ref: '馬太福音4:21,約翰福音13:23',
            verse_confirm: '馬太福音4:21,馬太福音10:2',
            OT_NT: 'NT'
        }
    ], []).people.find(person => person.name === '約翰');
    const outOfList = sandbox.testSelectPersonEntryForVerse(
        johnAlias,
        '馬可福音6:27',
        'NT',
        isConfirmed
    );
    assert.equal(outOfList.entry.personID, 'JohnTheBaptist001');
    assert.deepEqual(Array.from(outOfList.ambiguousEntries), []);

    const noUnconfirmedCandidate = sandbox.testSelectPersonEntryForVerse(
        johnAlias,
        '馬可福音6:27',
        'NT',
        () => false
    );
    assert.equal(noUnconfirmedCandidate.entry, null);
    assert.deepEqual(Array.from(noUnconfirmedCandidate.ambiguousEntries), []);
});

test('unaligned Bible chapter warnings are emitted once per chapter', () => {
    const warnings = [];
    const sandbox = {
        console: { warn: (...args) => warnings.push(args), error() {} },
        setTimeout,
        clearTimeout,
        navigator: {},
        window: { addEventListener() {} },
        document: { readyState: 'loading', addEventListener() {} }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/bible.js')}
        globalThis.testWarnAboutUnalignedBibleChapter = warnAboutUnalignedBibleChapter;`,
        sandbox
    );

    sandbox.testWarnAboutUnalignedBibleChapter('1kgs', 22);
    sandbox.testWarnAboutUnalignedBibleChapter('1kgs', 22);
    sandbox.testWarnAboutUnalignedBibleChapter('1sm', 20);

    assert.equal(warnings.length, 2);
    assert.match(warnings[0][0], /1kgs 22/);
    assert.match(warnings[1][0], /1sm 20/);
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
        /\.verse-text\s*\{[^}]*cursor:\s*text;[^}]*touch-action:\s*pan-y;[^}]*-webkit-user-select:\s*text;[^}]*user-select:\s*text;/s
    );
});

test('touch dragging selects Bible text only after a same-position double tap', () => {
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

    let defaultPrevented = false;
    listeners.pointermove({
        clientX: 30,
        clientY: 10,
        preventDefault() { defaultPrevented = true; }
    });
    assert.equal(defaultPrevented, false, 'a one-finger swipe should not start text selection');
    assert.equal(selections.length, 0);

    listeners.pointerdown({
        pointerType: 'touch',
        button: 0,
        clientX: 10,
        clientY: 10
    });
    listeners.pointerup({
        clientX: 10,
        clientY: 10,
        preventDefault() {}
    });
    listeners.pointerdown({
        pointerType: 'touch',
        button: 0,
        clientX: 50,
        clientY: 10
    });
    listeners.pointermove({
        clientX: 70,
        clientY: 10,
        preventDefault() { defaultPrevented = true; }
    });
    assert.equal(selections.length, 0, 'taps at different positions should not arm text selection');
    listeners.pointerup({
        clientX: 70,
        clientY: 10,
        preventDefault() {}
    });

    listeners.pointerdown({
        pointerType: 'touch',
        button: 0,
        clientX: 10,
        clientY: 10
    });
    listeners.pointerup({
        clientX: 10,
        clientY: 10,
        preventDefault() {}
    });
    listeners.pointerdown({
        pointerType: 'touch',
        button: 0,
        clientX: 10,
        clientY: 10
    });
    listeners.pointermove({
        clientX: 30,
        clientY: 10,
        preventDefault() { defaultPrevented = true; }
    });
    assert.equal(defaultPrevented, true);
    assert.deepEqual(selections[0], [anchorNode, 1, focusNode, 3]);
    listeners.pointerup({
        clientX: 30,
        clientY: 10,
        preventDefault() {}
    });
});

test('Bible chapter navigation only responds to horizontal swipes when text is unselected', () => {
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
    listeners.touchstart({ changedTouches: [{ screenX: 200, screenY: 100 }] });
    listeners.touchend({ changedTouches: [{ screenX: 50, screenY: 110 }] });
    assert.deepEqual(Array.from(sandbox.testSelectedOffsets), []);

    selectionIsActive = false;
    listeners.touchstart({ changedTouches: [{ screenX: 200, screenY: 100 }] });
    listeners.touchend({ changedTouches: [{ screenX: 50, screenY: 110 }] });
    assert.deepEqual(Array.from(sandbox.testSelectedOffsets), [1]);

    listeners.touchstart({ changedTouches: [{ screenX: 200, screenY: 100 }] });
    listeners.touchend({ changedTouches: [{ screenX: 180, screenY: 220 }] });
    assert.deepEqual(Array.from(sandbox.testSelectedOffsets), [1], 'vertical swipes should remain verse scrolling');
});

test('pulling, dragging, or wheeling at the final verse completes the chapter and celebrates', () => {
    const listeners = {};
    const indicatorListeners = {};
    const classes = new Set();
    const stars = [];
    const label = { textContent: '' };
    const indicator = {
        style: {},
        getBoundingClientRect() { return { left: 20, width: 200, bottom: 400 }; },
        classList: {
            add(...names) { names.forEach(name => classes.add(name)); },
            remove(...names) { names.forEach(name => classes.delete(name)); },
            contains(name) { return classes.has(name); },
            toggle(name, force) {
                if (force) classes.add(name);
                else classes.delete(name);
            }
        },
        querySelector(selector) { return selector === '.bible-chapter-pull-label' ? label : null; },
        addEventListener(type, listener) { indicatorListeners[type] = listener; },
        setPointerCapture() {}
    };
    const checkbox = {
        checked: false,
        disabled: false,
        addEventListener() {}
    };
    const sparkLayers = [];
    const timers = new Map();
    let nextTimerId = 0;
    let randomSeed = 1234567;
    const testMath = Object.create(Math);
    testMath.random = () => {
        randomSeed = (randomSeed * 16807) % 2147483647;
        return randomSeed / 2147483647;
    };
    const scrollContainer = {
        id: 'col-cuv',
        scrollHeight: 500,
        scrollTop: 400,
        clientHeight: 100,
        addEventListener(type, listener) { listeners[type] = listener; }
    };
    let completed = 0;
    const sandbox = {
        console,
        navigator: {},
        Math: testMath,
        window: {
            addEventListener() {},
            setBibleChapterRead(value) {
                assert.equal(value, true);
                checkbox.checked = true;
                completed += 1;
            },
            setTimeout(callback, delay) {
                const id = ++nextTimerId;
                timers.set(id, { callback, delay });
                return id;
            },
            clearTimeout(id) { timers.delete(id); }
        },
        document: {
            readyState: 'loading',
            addEventListener() {},
            body: { appendChild(layer) { sparkLayers.push(layer); } },
            getElementById(id) {
                if (id === 'bibleChapterPull-cuv') return indicator;
                if (id === 'bibleChapterReadCheckbox') return checkbox;
                return null;
            },
            createElement() {
                const sparkProperties = {};
                return {
                    children: [],
                    style: {
                        left: '',
                        top: '',
                        setProperty(name, value) { sparkProperties[name] = value; }
                    },
                    sparkProperties,
                    setAttribute() {},
                    appendChild(spark) {
                        this.children.push(spark);
                        stars.push(spark);
                    },
                    remove() { this.removed = true; }
                };
            }
        }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/bible.js')}
        globalThis.testSetupChapterCompletionPull = setupChapterCompletionPull;
        globalThis.testGetBibleChapterCompletionMessages = getBibleChapterCompletionMessages;`,
        sandbox
    );
    const englishMessages = sandbox.testGetBibleChapterCompletionMessages('kjv');
    assert.equal(englishMessages.initial, '⬆ Swipe up / drag up to complete chapter');
    const chineseMessages = sandbox.testGetBibleChapterCompletionMessages('cuv');
    assert.match(chineseMessages.initial, /⬆ 向上拉/);
    assert.match(chineseMessages.pulling, /繼續向上拉/);
    assert.match(chineseMessages.scrolling, /繼續向下捲動/);
    assert.equal(englishMessages.markRead, 'Mark chapter as read');
    assert.equal(englishMessages.completed, 'Chapter completed!');
    assert.equal(
        sandbox.testGetBibleChapterCompletionMessages('bbe').initial,
        englishMessages.initial,
        'English translations should use the same English prompt'
    );
    sandbox.testSetupChapterCompletionPull(scrollContainer);

    listeners.touchstart({ touches: [{ clientX: 80, clientY: 200 }] });
    let defaultPrevented = false;
    listeners.touchmove({
        touches: [{ clientX: 200, clientY: 300 }],
        preventDefault() { defaultPrevented = true; }
    });
    assert.equal(defaultPrevented, false, 'horizontal movement should not activate the pull gesture');
    listeners.touchend();
    assert.equal(completed, 0);

    listeners.touchstart({ touches: [{ clientX: 80, clientY: 200 }] });
    listeners.touchmove({
        touches: [{ clientX: 80, clientY: 270 }],
        preventDefault() { defaultPrevented = true; }
    });
    listeners.touchend();
    assert.equal(defaultPrevented, false, 'downward swipes should not activate the pull gesture');
    assert.equal(completed, 0, 'downward swipes should not complete the chapter');

    listeners.touchstart({ touches: [{ clientX: 80, clientY: 200 }] });
    listeners.touchmove({
        touches: [{ clientX: 80, clientY: 130 }],
        preventDefault() { defaultPrevented = true; }
    });
    assert.equal(defaultPrevented, true, 'upward swipes should activate the pull gesture');
    listeners.touchend();
    assert.equal(completed, 0, 'releasing below the threshold should not complete the chapter');

    listeners.touchstart({ touches: [{ clientX: 80, clientY: 200 }] });
    listeners.touchmove({
        touches: [{ clientX: 80, clientY: 80 }],
        preventDefault() { defaultPrevented = true; }
    });
    assert.match(indicator.style.height, /px$/);
    listeners.touchend();

    assert.equal(completed, 1);
    assert.equal(checkbox.checked, true);
    assert.equal(classes.has('is-celebrating'), true);
    assert.equal(stars.length, 40);
    assert.equal(sparkLayers.length, 1);
    assert.equal(sparkLayers[0].className, 'bible-chapter-completion-spark-layer');
    assert.equal(stars[0].className, 'bible-chapter-completion-spark');
    const sparkPositions = stars.map(spark => Number.parseFloat(spark.style.left));
    const sparkAngles = stars.map(spark => Number.parseFloat(spark.sparkProperties['--spark-angle']));
    const sparkDistances = stars.map(spark => Number.parseFloat(spark.sparkProperties['--spark-distance']));
    const sparkDelays = stars.map(spark => Number.parseFloat(spark.sparkProperties['--spark-delay']));
    const sparkScales = stars.map(spark => Number.parseFloat(spark.sparkProperties['--spark-scale']));
    assert.ok(new Set(sparkPositions).size > 30, 'sparks should start from varied bottom positions');
    assert.ok(sparkPositions.every(position => position >= 36 && position <= 204));
    assert.ok(new Set(sparkAngles).size > 30, 'sparks should use varied directions');
    assert.ok(sparkAngles.every(angle => angle >= -48 && angle <= 48));
    assert.ok(new Set(sparkDistances).size > 30, 'sparks should travel different distances');
    assert.ok(sparkDistances.every(distance => distance >= 18 && distance <= 40));
    assert.ok(new Set(sparkDelays).size > 30, 'sparks should launch with varied timing');
    assert.ok(sparkDelays.every(delay => delay >= 0 && delay <= 280));
    assert.ok(new Set(sparkScales).size > 20, 'sparks should use varied sizes');
    assert.ok(sparkScales.every(scale => scale >= 0.75 && scale <= 1.35));
    assert.equal(stars[0].style.top, '400px');
    assert.equal(label.textContent, '本章已完成！');

    checkbox.checked = false;
    classes.delete('is-celebrating');
    stars.length = 0;
    listeners.scroll();
    indicatorListeners.pointerdown({
        pointerType: 'mouse',
        button: 0,
        pointerId: 7,
        clientX: 80,
        clientY: 200,
        preventDefault() {}
    });
    indicatorListeners.pointermove({
        pointerType: 'mouse',
        pointerId: 7,
        clientX: 80,
        clientY: 80,
        preventDefault() {}
    });
    indicatorListeners.pointerup({ pointerType: 'mouse', pointerId: 7 });

    assert.equal(completed, 2);
    assert.equal(checkbox.checked, true);
    assert.equal(classes.has('is-celebrating'), true);
    assert.equal(stars.length, 40);

    checkbox.checked = false;
    classes.delete('is-celebrating');
    stars.length = 0;
    listeners.scroll();
    let wheelPrevented = false;
    listeners.wheel({
        deltaY: 60,
        preventDefault() { wheelPrevented = true; }
    });
    listeners.wheel({
        deltaY: 60,
        preventDefault() { wheelPrevented = true; }
    });
    assert.equal(wheelPrevented, true);
    assert.equal(completed, 2, 'wheel input should wait for the user to pause');
    const releaseTimer = Array.from(timers.values()).filter(timer => timer.delay === 260).pop();
    assert.ok(releaseTimer, 'wheel input should have a release timer');
    releaseTimer.callback();

    assert.equal(completed, 3);
    assert.equal(checkbox.checked, true);
    assert.equal(classes.has('is-celebrating'), true);
    assert.equal(stars.length, 40);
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

test('parallel genealogy person cards link to the matching row in the other genealogy', () => {
    const navigation = [];
    const centeredPeople = [];
    const createNode = () => ({
        style: {},
        children: [],
        listeners: {},
        classList: { add() {}, remove() {}, contains() { return false; } },
        addEventListener(type, listener) { this.listeners[type] = listener; },
        setAttribute() {},
        querySelector() { return null; },
        appendChild(child) { this.children.push(child); }
    });
    const sandbox = {
        console,
        window: {
            addEventListener() {},
            escapeHTML: value => String(value ?? ''),
            requestAnimationFrame: callback => callback()
        },
        document: {
            addEventListener() {},
            getElementById() { return null; },
            querySelectorAll() { return []; },
            createElement: createNode
        }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/family.js')}
        globalThis.testBuildFamilyDataMap = buildFamilyDataMap;
        globalThis.testCreateMainNode = createMainNode;
        globalThis.testCreateSiblingBranch = createSiblingBranch;
        globalThis.testGetSamePersonLinkTarget = getSamePersonLinkTarget;
        globalThis.testSetSamePersonLinkCallbacks = (setGenealogy, centerPerson) => {
            setFamilyGenealogy = setGenealogy;
            resetToAdam = centerPerson;
        };`,
        sandbox
    );
    const rows = Papa.parse(readProjectFile('public/data/family.csv'), {
        header: true,
        skipEmptyLines: 'greedy'
    }).data;
    const matthewTree = sandbox.testBuildFamilyDataMap(rows, 'matthew');
    const joseph = matthewTree.find(person => person.PersonID === 'Joseph003');
    const target = sandbox.testGetSamePersonLinkTarget(joseph);
    const card = sandbox.testCreateMainNode(joseph, 36);
    const link = card.children.find(child => child.className === 'same-person-link hide-on-zoom');
    const siblingBranch = sandbox.testCreateSiblingBranch({
        ...joseph,
        personID: joseph.PersonID,
        name: joseph.Name,
        children: []
    });
    const siblingCard = siblingBranch.children[0];
    const siblingLink = siblingCard.children.find(
        child => child.className === 'same-person-link hide-on-zoom'
    );
    const rowByID = new Map(rows.map(row => [row.PersonID, row]));
    [
        ['Joseph003', 'Joseph004', 'luke'],
        ['Zorobabel001', 'Zerubbabel001', 'luke'],
        ['Salathiel001', 'Shealtiel001', 'luke']
    ].forEach(([personID, targetID, genealogy]) => {
        const pairTarget = sandbox.testGetSamePersonLinkTarget(rowByID.get(personID));
        assert.deepEqual(JSON.parse(JSON.stringify(pairTarget)), {
            personID: targetID,
            genealogy,
            name: rowByID.get(targetID).Name
        });
        const reciprocalTarget = sandbox.testGetSamePersonLinkTarget(rowByID.get(targetID));
        assert.equal(reciprocalTarget.personID, personID);
    });
    sandbox.testSetSamePersonLinkCallbacks(
        genealogy => navigation.push(genealogy),
        personID => centeredPeople.push(personID)
    );

    assert.deepEqual(JSON.parse(JSON.stringify(target)), {
        personID: 'Joseph004',
        genealogy: 'luke',
        name: '約瑟'
    });
    assert.equal(link.textContent, '同一人（另一家譜）');
    assert.equal(siblingLink.textContent, '同一人（另一家譜）');
    let defaultPrevented = false;
    let propagationStopped = false;
    link.listeners.click({
        preventDefault() { defaultPrevented = true; },
        stopPropagation() { propagationStopped = true; }
    });
    assert.deepEqual(navigation, ['luke']);
    assert.deepEqual(centeredPeople, ['Joseph004']);
    assert.equal(defaultPrevented, true);
    assert.equal(propagationStopped, true);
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
        globalThis.testGetPersonGeneration = getPersonGeneration;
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
    const timelineOptionIdx = html.indexOf('data-family-genealogy="lifespan"');
    const lukeOptionIdx = html.indexOf('data-family-genealogy="luke"');
    const matthewOptionIdx = html.indexOf('data-family-genealogy="matthew"');
    assert.ok(timelineOptionIdx >= 0 && timelineOptionIdx < lukeOptionIdx && lukeOptionIdx < matthewOptionIdx);
    assert.match(html, /data-family-genealogy="luke">路加福音的家譜/);
    assert.match(html, /data-family-genealogy="matthew">馬太福音家譜/);

    const mainSource = readProjectFile('src/main.js');
    const familySetupStart = mainSource.indexOf("'family': {");
    const familySetupEnd = mainSource.indexOf("'bio': {", familySetupStart);
    const familySetup = mainSource.slice(familySetupStart, familySetupEnd);
    assert.match(familySetup, /window\.setFamilyGenealogy\('lifespan'\)/);
    assert.match(familySetup, /options\.familyGenealogy === 'luke'/);

    const bibleSource = readProjectFile('src/bible.js');
    assert.match(bibleSource, /changeMode\('family', undefined, \{ familyGenealogy: genealogy \}\)/);
});

test('Matthew genealogy ordering and generation labels use Matthew_Generation', () => {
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
        globalThis.testGetPersonGeneration = getPersonGeneration;`,
        sandbox
    );
    const rows = [
        { PersonID: 'First001', Name: '甲', Main: 'Y', Main_Matthew: 'Y', Generation: '30', Matthew_Generation: '21' },
        { PersonID: 'Second001', Name: '乙', Main: 'Y', Main_Matthew: 'Y', Generation: '20', Matthew_Generation: '34' },
        { PersonID: 'Third001', Name: '丙', Main: 'Y', Main_Matthew: 'Y', Generation: '10', Matthew_Generation: '35' }
    ];

    assert.deepEqual(
        Array.from(sandbox.testBuildFamilyDataMap(rows, 'matthew'), person => person.personID),
        ['First001', 'Second001', 'Third001']
    );
    assert.equal(sandbox.testGetPersonGeneration({ Generation: '30', Matthew_Generation: '21' }), 21);
    sandbox.testBuildFamilyDataMap(rows, 'luke');
    assert.equal(sandbox.testGetPersonGeneration({ Generation: '30', Matthew_Generation: '21' }), 30);
});

test('combined Group values map each role token to its lifespan filter', () => {
    const sandbox = {
        window: { addEventListener() {} },
        document: { addEventListener() {} }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/family.js')}
        globalThis.testGetLifespanRoleGroups = getLifespanRoleGroups;`,
        sandbox
    );

    const groups = sandbox.testGetLifespanRoleGroups(
        { Group: '彌賽亞主軸, 南國猶大王' },
        null,
        new Map()
    );
    assert.deepEqual(Array.from(groups), ['messiah', 'kings']);
});

test('mobile lifespan legend is compact and draggable to the two bottom corners', () => {
    const familySource = readProjectFile('src/family.js');
    assert.match(familySource, /let activeLifespanLegendCorner = 'bottom-left'/);
    assert.match(familySource, /let activeLifespanLegendCollapsed = false/);
    assert.match(familySource, /let activeLifespanStages = new Set\(\['s4', 's5'\]\)/);
    assert.match(familySource, /let activeLifespanGroup = 'kings'/);
    assert.match(familySource, /id: 's4', title: '4\. 建國與南國猶大', desc: '統一王國至南國猶大時期/);
    assert.match(familySource, /id: 's5', title: '5\. 北國以色列', desc: '北國以色列時期/);
    assert.match(familySource, /width: min\(640px, 32vw\)/);
    assert.match(familySource, /@media \(max-width: 1279px\)[\s\S]*?max-height: 44vh/);
    assert.match(familySource, /@media \(max-width: 767px\)[\s\S]*?width: min\(250px, calc\(100vw - 16px\)\)/);
    assert.match(familySource, /@media \(max-width: 767px\)[\s\S]*?data-corner="bottom-right"\]\s*\{ bottom: calc\(1rem \+ env\(safe-area-inset-bottom\)\); \}/);
    assert.match(familySource, /@media \(max-width: 760px\)[\s\S]*?data-corner="bottom-right"\]\s*\{ bottom: calc\(0\.65rem \+ 15px \+ env\(safe-area-inset-bottom\)\); \}/);
    assert.match(familySource, /\.lifespan-legend-filter\[data-collapsed="true"\]\s*\{\s*width: 3\.5rem;/);
    assert.match(familySource, /\.lifespan-legend-expand-button\s*\{\s*width: 3\.5rem;\s*height: 3\.5rem;\s*font-size: 1\.5rem;/);
    assert.match(familySource, /lifespan-legend-sections flex flex-row gap-2/);
    assert.match(
        familySource,
        /\.lifespan-stage-filters,\s*\.lifespan-group-filters\s*\{\s*display:\s*grid;\s*grid-template-columns:\s*minmax\(0, 1fr\)/
    );
    assert.equal((familySource.match(/ensureLifespanTimelineStyles\(\);/g) || []).length, 2);
    assert.doesNotMatch(familySource, /\.lifespan-legend-filter\[data-corner="top-(left|right)"\]/);
    assert.match(familySource, /\.lifespan-legend-filter\[data-corner="bottom-left"\]/);
    assert.match(familySource, /\.lifespan-legend-filter\[data-corner="bottom-right"\]/);
    assert.match(familySource, /@media \(min-width: 768px\)[\s\S]*?data-corner="bottom-right"\]\s*\{ bottom: 40px; \}/);
    assert.match(familySource, /\.lifespan-legend-filter\[data-collapsed="true"\] \.lifespan-legend-filter-content \{ display: none; \}/);
    assert.match(familySource, /class="lifespan-legend-expand-button" aria-label="展開篩選面板"/);
    assert.match(familySource, /class="lifespan-legend-collapse-button" aria-label="收起篩選面板"/);
    assert.match(familySource, /activeLifespanLegendCollapsed = true/);
    assert.match(familySource, /activeLifespanLegendCollapsed = false/);
    assert.match(familySource, /\.lifespan-stage-desc\s*\{\s*display:\s*none;/);
    assert.match(familySource, /id="lifespanLegendFilter"[^>]*data-corner="\$\{activeLifespanLegendCorner\}"/);
    assert.match(familySource, /dragHandle\.setPointerCapture\(event\.pointerId\)/);
    assert.match(familySource, /activeLifespanLegendCorner = `bottom-\$\{horizontal\}`/);
});

test('lifespan timeline canvas sits below the family header and supports two-axis dragging', () => {
    const familySource = readProjectFile('src/family.js');
    assert.match(
        familySource,
        /const headerBottom = headerEl\s*\?\s*headerEl\.getBoundingClientRect\(\)\.bottom\s*-\s*container\.getBoundingClientRect\(\)\.top\s*:\s*64;/
    );
    assert.match(familySource, /timelineEl\.style\.top = `\$\{Math\.max\(0, headerBottom\)\}px`/);
    assert.match(familySource, /\.lifespan-chart-canvas \{ cursor: grab; touch-action: none; user-select: none; \}/);
    assert.match(familySource, /id="lifespanChartCanvas" class="[^"]*lifespan-chart-canvas"/);
    assert.match(familySource, /chartCanvas\?\.addEventListener\('pointerdown'/);
    assert.match(familySource, /timelineEl\.scrollLeft = chartPanState\.scrollLeft - deltaX/);
    assert.match(familySource, /timelineEl\.scrollTop = chartPanState\.scrollTop - deltaY/);
    assert.match(familySource, /if \(el === draggedPersonTrigger\)/);
    assert.match(familySource, /@media \(max-width: 767px\)[\s\S]*?\.lifespan-timeline-viewport\s*\{[\s\S]*?scrollbar-width:\s*none;/);
    assert.match(familySource, /@media \(max-width: 767px\)[\s\S]*?\.lifespan-timeline-viewport\s*\{[^}]*padding-top:\s*0;/);
    assert.match(familySource, /\.lifespan-timeline-viewport::-webkit-scrollbar\s*\{\s*display:\s*none;/);
    assert.match(familySource, /lifespan-timeline-viewport/);
    assert.match(familySource, /const friction = Math\.exp\(-elapsed \/ 220\)/);
    assert.match(familySource, /chartVelocityX = chartVelocityX \* 0\.65 \+ sampleX \* 0\.35/);
    assert.match(familySource, /chartVelocityY = chartVelocityY \* 0\.65 \+ sampleY \* 0\.35/);
    assert.match(familySource, /if \(suppressClick && state\.moved\) \{[\s\S]*?startChartInertia\(\)/);
    assert.match(familySource, /lifespanPanInertiaFrameId = requestAnimationFrame\(animate\)/);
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

test('Bio desktop navigation buttons follow Family order and disable at the ends', () => {
    const people = [
        { Name: '亞當', en: 'Adam', PersonID: 'Adam001', Biography: '簡介：第一位人物' },
        { Name: '該隱', en: 'Cain', PersonID: 'Cain001', Biography: '簡介：第二位人物' },
        { Name: '亞伯', en: 'Abel', PersonID: 'Abel001', Biography: '簡介：第三位人物' }
    ];
    const elements = {
        bioPersonSelect: {
            innerHTML: '',
            value: '',
            onchange: null
        },
        bioPersonDetails: {
            innerHTML: '',
            onclick: null
        },
        bioModeContent: {
            ontouchstart: null,
            ontouchend: null
        },
        bioPersonPrevious: {
            disabled: false,
            onclick: null,
            attributes: {},
            setAttribute(name, value) { this.attributes[name] = value; }
        },
        bioPersonNext: {
            disabled: false,
            onclick: null,
            attributes: {},
            setAttribute(name, value) { this.attributes[name] = value; }
        }
    };
    const sandbox = {
        window: { familyDataRows: people },
        document: { getElementById: id => elements[id] || null }
    };
    vm.createContext(sandbox);
    vm.runInContext(readProjectFile('src/Bio.js'), sandbox);
    sandbox.window.initBioMode(people);

    assert.equal(elements.bioPersonPrevious.disabled, true);
    assert.equal(elements.bioPersonNext.disabled, false);
    elements.bioPersonNext.onclick();
    assert.equal(elements.bioPersonSelect.value, 'Cain001');
    assert.equal(elements.bioPersonPrevious.disabled, false);
    elements.bioPersonNext.onclick();
    assert.equal(elements.bioPersonSelect.value, 'Abel001');
    assert.equal(elements.bioPersonNext.disabled, true);
    elements.bioPersonPrevious.onclick();
    assert.equal(elements.bioPersonSelect.value, 'Cain001');
    assert.equal(elements.bioPersonPrevious.attributes['aria-label'], '上一位人物');
    assert.equal(elements.bioPersonNext.attributes['aria-label'], '下一位人物');

    const html = readProjectFile('index.html');
    assert.match(html, /id="bioPersonPrevious"/);
    assert.match(html, /id="bioPersonNext"/);
    const styles = readProjectFile('src/styles/main.css');
    assert.match(styles, /@media \(min-width: 641px\)\s*\{\s*\.bio-person-nav\s*\{\s*display: flex;/);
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

test('Bio scripture index does not link bare numbers outside immediate reference lists', () => {
    const sandbox = { window: {} };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/Bio.js')}
        globalThis.testRenderBioReferenceIndex = renderBioReferenceIndex;`,
        sandbox
    );

    const html = sandbox.testRenderBioReferenceIndex('出7:7；摩西八十歲時（80），徒7:23, 30。');
    assert.match(html, /data-bio-reference="出埃及記7:7"/);
    assert.match(html, /data-bio-reference="使徒行傳7:23"/);
    assert.match(html, /data-bio-reference="使徒行傳7:30"/);
    assert.doesNotMatch(html, /data-bio-reference="使徒行傳7:80"/);
    assert.equal((html.match(/class="bio-reference-link"/g) || []).length, 3);
});

test('Bio scripture chapter ranges link to the first verse of the starting chapter', () => {
    const sandbox = { window: {} };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/Bio.js')}
        globalThis.testRenderBioReferenceIndex = renderBioReferenceIndex;`,
        sandbox
    );

    const html = sandbox.testRenderBioReferenceIndex('出3-15章；出19-40章');
    assert.match(html, /data-bio-reference="出埃及記3:1">出3-15章<\/button>/);
    assert.match(html, /data-bio-reference="出埃及記19:1">出19-40章<\/button>/);
    assert.equal((html.match(/class="bio-reference-link"/g) || []).length, 2);
});

test('Bio scripture cross-chapter ranges render as one link to the starting verse', () => {
    const sandbox = { window: {} };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/Bio.js')}
        globalThis.testRenderBioReferenceIndex = renderBioReferenceIndex;`,
        sandbox
    );

    const html = sandbox.testRenderBioReferenceIndex('創3:23-4:1');
    assert.match(html, /data-bio-reference="創世記3:23">創3:23-4:1<\/button>/);
    assert.equal((html.match(/class="bio-reference-link"/g) || []).length, 1);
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
    assert.ok(
        parsedFamily.data.length >= 270,
        `Family CSV should contain at least 270 records (found ${parsedFamily.data.length})`
    );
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

test('startup loader shows accessible percentage progress', () => {
    const main = readProjectFile('src/main.js');
    const html = readProjectFile('index.html');
    const functionStart = main.indexOf('function updateStartupProgress(value)');
    const functionEnd = main.indexOf('\nfunction clearStartupTimeout()', functionStart);
    assert.ok(functionStart >= 0 && functionEnd > functionStart, 'startup progress updater should be present');
    assert.match(html, /id="startupProgressBar"[^>]*role="progressbar"[^>]*aria-valuenow="0"/);
    assert.match(html, /id="startupProgressLabel"[^>]*>0%<\/span>/);
    assert.match(html, /class="flex w-64 flex-col items-center gap-2">[\s\S]*id="startupProgressBar"[\s\S]*id="startupProgressLabel"/);

    function createProgressHarness(savedTimings = null) {
        let now = 0;
        let intervalCallback = null;
        const attributes = { 'aria-valuenow': '0' };
        const fill = { style: { width: '0%' } };
        const label = { textContent: '0%' };
        const storage = {};
        if (savedTimings) storage['mapbible-startup-step-timings-v1'] = JSON.stringify(savedTimings);
        const sandbox = {
            document: {
                getElementById(id) {
                    return {
                        startupProgressBar: { setAttribute(name, value) { attributes[name] = value; } },
                        startupProgressFill: fill,
                        startupProgressLabel: label
                    }[id] || null;
                }
            },
            localStorage: {
                getItem(key) { return storage[key] || null; },
                setItem(key, value) { storage[key] = value; }
            },
            performance: { now() { return now; } },
            window: {
                setInterval(callback) { intervalCallback = callback; return 1; },
                clearInterval() {}
            },
            console,
            Math
        };
        vm.createContext(sandbox);
        vm.runInContext(
            `const STARTUP_PROGRESS_STORAGE_KEY = 'mapbible-startup-step-timings-v1';
            const STARTUP_PROGRESS_STEP_IDS = ['vendor', 'appMap', 'basemap', 'landing', 'ready'];
            const STARTUP_PROGRESS_FALLBACK_ESTIMATE_MS = 1000;
            let startupProgressStepsCompleted = 0;
            let startupProgressCurrentStepId = null;
            let startupProgressCurrentStepStartedAt = 0;
            let startupProgressStepEstimates = null;
            let startupProgressStepTimings = {};
            let startupProgressTimer = null;
            let startupProgressDisplayedPercent = 0;
            ${main.slice(functionStart, functionEnd)}
            globalThis.testBeginStartupProgressStep = beginStartupProgressStep;
            globalThis.testCompleteStartupProgressStep = completeStartupProgressStep;
            globalThis.testTickStartupProgress = updateStartupProgressFromTiming;`,
            sandbox
        );
        return {
            sandbox,
            attributes,
            fill,
            label,
            storage,
            setNow(value) { now = value; },
            tick() { intervalCallback?.(); }
        };
    }

    const steps = ['vendor', 'appMap', 'basemap', 'landing', 'ready'];
    const durations = [500, 1500, 2000, 250, 750];
    const expectedPercents = [0, 0, 26, 27, 100];
    const firstLoad = createProgressHarness();
    let elapsedMs = 0;
    steps.forEach((stepId, index) => {
        firstLoad.sandbox.testBeginStartupProgressStep(stepId);
        if (index === 0) {
            firstLoad.setNow(250);
            firstLoad.tick();
            assert.equal(firstLoad.label.textContent, '0%', 'non-basemap steps should not affect the percentage');
        }
        if (index === 2) {
            firstLoad.setNow(elapsedMs + 500);
            for (let tick = 0; tick < 25; tick++) firstLoad.tick();
            assert.equal(firstLoad.label.textContent, '25%', 'basemap progress should advance in 1% increments');
        }
        elapsedMs += durations[index];
        firstLoad.setNow(elapsedMs);
        firstLoad.sandbox.testCompleteStartupProgressStep(stepId);
        assert.equal(firstLoad.attributes['aria-valuenow'], String(expectedPercents[index]));
        assert.equal(firstLoad.fill.style.width, `${expectedPercents[index]}%`);
        assert.equal(firstLoad.label.textContent, `${expectedPercents[index]}%`);
    });

    const storedTimings = JSON.parse(firstLoad.storage['mapbible-startup-step-timings-v1']);
    assert.equal(storedTimings.vendor.averageMs, 500);
    assert.equal(storedTimings.appMap.averageMs, 1500);
    assert.equal(storedTimings.basemap.averageMs, 2000);

    const nextLoad = createProgressHarness(storedTimings);
    nextLoad.sandbox.testBeginStartupProgressStep('vendor');
    nextLoad.setNow(1000);
    nextLoad.sandbox.testCompleteStartupProgressStep('vendor');
    assert.equal(nextLoad.attributes['aria-valuenow'], '0', 'vendor timing should not affect basemap progress');
    nextLoad.sandbox.testBeginStartupProgressStep('appMap');
    nextLoad.setNow(2000);
    nextLoad.sandbox.testCompleteStartupProgressStep('appMap');
    assert.equal(nextLoad.attributes['aria-valuenow'], '0', 'app/map timing should not affect basemap progress');
    nextLoad.sandbox.testBeginStartupProgressStep('basemap');
    nextLoad.setNow(2500);
    for (let tick = 0; tick < 25; tick++) nextLoad.tick();
    assert.equal(nextLoad.attributes['aria-valuenow'], '25', 'the saved basemap average should estimate progress');
});

test('startup loader waits for slow loads and only reloads when requested', () => {
    const main = readProjectFile('src/main.js');
    const functionStart = main.indexOf('function clearStartupTimeout()');
    const functionEnd = main.indexOf('\nstartupTimeoutTimer = window.setTimeout', functionStart);
    assert.ok(functionStart >= 0 && functionEnd > functionStart, 'startup timeout functions should be present');

    let reloadCount = 0;
    let timeoutCallback;
    let timeoutDelay;
    const loader = {
        classList: { contains: () => false },
        setAttribute() {}
    };
    const spinner = { classList: { add() {} } };
    const message = { textContent: '' };
    const retryButton = {
        classList: { remove() {} },
        onclick: null
    };
    const sandbox = {
        STARTUP_TIMEOUT_DELAY_MS: 15000,
        startupTimeoutTimer: null,
        window: {
            clearTimeout() {},
            setTimeout(callback, delay) {
                timeoutCallback = callback;
                timeoutDelay = delay;
                return 1;
            },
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
        globalThis.testHandleStartupTimeout = handleStartupTimeout;
        startupTimeoutTimer = window.setTimeout(handleStartupTimeout, STARTUP_TIMEOUT_DELAY_MS);`,
        sandbox
    );

    assert.equal(timeoutDelay, 15000, 'the slow-load notice should allow a reasonable startup window');
    assert.equal(typeof timeoutCallback, 'function');
    timeoutCallback();
    assert.equal(reloadCount, 0, 'a slow startup should not automatically reload');
    assert.match(message.textContent, /仍在嘗試載入/);
    assert.equal(typeof retryButton.onclick, 'function');

    sandbox.testHandleStartupTimeout();
    assert.equal(reloadCount, 0, 'the timeout handler should never reload by itself');
    retryButton.onclick();
    assert.equal(reloadCount, 1, 'the user can still manually retry');
});

test('startup waits for the reading-progress module readiness event', async () => {
    const main = readProjectFile('src/main.js');
    const progress = readProjectFile('src/reading-progress.js');
    const functionStart = main.indexOf('function waitForMapBibleProgressReady()');
    const functionEnd = main.indexOf('\n// ======================', functionStart);
    assert.ok(functionStart >= 0 && functionEnd > functionStart, 'the startup readiness wait should exist');

    const listeners = new Map();
    const window = {
        mapBibleProgress: null,
        addEventListener(type, callback) {
            listeners.set(type, callback);
        },
        removeEventListener(type, callback) {
            if (listeners.get(type) === callback) listeners.delete(type);
        }
    };
    const sandbox = { window, Promise, Error };
    vm.createContext(sandbox);
    vm.runInContext(
        `${main.slice(functionStart, functionEnd)}
        globalThis.testWaitForMapBibleProgressReady = waitForMapBibleProgressReady;`,
        sandbox
    );

    const readiness = sandbox.testWaitForMapBibleProgressReady();
    await Promise.resolve();
    assert.equal(listeners.has('mapbible:reading-progress-ready'), true);
    const progressApi = {};
    window.mapBibleProgress = progressApi;
    listeners.get('mapbible:reading-progress-ready')();
    assert.equal(await readiness, progressApi);

    const apiAssignment = progress.indexOf('window.mapBibleProgress = {');
    const readyEvent = progress.indexOf("window.dispatchEvent(new Event('mapbible:reading-progress-ready'))");
    const apiEnd = progress.indexOf('\n};', apiAssignment);
    assert.ok(apiAssignment >= 0 && apiEnd < readyEvent, 'the module should signal readiness after exposing its API');
    assert.match(main, /await waitForMapBibleProgressReady\(\);/);
});

test('startup character preload prioritizes unlocked and in-progress figures', () => {
    const source = readProjectFile('src/reading-progress.js');
    const functionStart = source.indexOf('function getStartupFigurePreloadOrder(');
    const functionEnd = source.indexOf('\nfunction upgradeLandmark(', functionStart);
    assert.ok(functionStart >= 0 && functionEnd > functionStart, 'figure preload priority helper should be present');

    const sandbox = {
        BIBLE_BOOKS: [
            { name: '創世記' },
            { name: '出埃及記' },
            { name: '利未記' },
            { name: '民數記' },
            { name: '約書亞記' },
            { name: '路得記' },
            { name: '撒母耳記上' }
        ]
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${source.slice(functionStart, functionEnd)}
        globalThis.testGetStartupFigurePreloadOrder = getStartupFigurePreloadOrder;`,
        sandbox
    );

    const figures = [
        { id: 'abraham', book: '創世記', currentCount: 0, requiredCount: 5, unlocked: false },
        { id: 'adam', book: '利未記', currentCount: 6, requiredCount: 8, unlocked: false },
        { id: 'eve', book: '民數記', currentCount: 0, requiredCount: 6, unlocked: false },
        { id: 'noah', book: '約書亞記', currentCount: 0, requiredCount: 9, unlocked: false },
        { id: 'sarah', book: '路得記', currentCount: 3, requiredCount: 4, unlocked: false },
        { id: 'isaac', book: '撒母耳記上', currentCount: 5, requiredCount: 6, unlocked: false }
    ];
    const freshFigures = figures.map(figure => ({ ...figure, currentCount: 0, unlocked: false }));
    assert.deepEqual(
        sandbox.testGetStartupFigurePreloadOrder(freshFigures).slice(0, 5),
        ['abraham', 'adam', 'eve', 'noah', 'sarah'],
        'a new reader should preload figures in Bible-book order'
    );

    figures[3].unlocked = true;
    assert.deepEqual(
        sandbox.testGetStartupFigurePreloadOrder(figures).slice(0, 5),
        ['noah', 'sarah', 'isaac', 'adam', 'abraham'],
        'unlocked figures and books nearest to their threshold should move forward'
    );
});

test('optional offline cache waits for idle and cancels when a preference changes', () => {
    const main = readProjectFile('src/main.js');
    const functionStart = main.indexOf('function cancelScheduledOfflineAccessPreference()');
    const functionEnd = main.indexOf('\nwindow.setOfflineAccess', functionStart);
    assert.ok(functionStart >= 0 && functionEnd > functionStart, 'offline cache scheduler should be present');
    const schedulerSource = main.slice(functionStart, functionEnd);

    function createSchedulerHarness({ supportsIdleCallback = true } = {}) {
        const sentPreferences = [];
        let idleCallback = null;
        let timeoutCallback = null;
        let timeoutDelay = null;
        const sandbox = {
            offlineAccessIdleCallbackId: null,
            offlineAccessFallbackTimerId: null,
            offlineAccessPreferenceGeneration: 0,
            offlineAccessPreferenceSent: false,
            offlineAccessPreferenceLastSent: null,
            sendOfflineAccessPreference(enabled) {
                sentPreferences.push(enabled);
            },
            window: {
                cancelIdleCallback() {},
                clearTimeout() {},
                requestIdleCallback: supportsIdleCallback
                    ? (callback, options) => {
                        idleCallback = callback;
                        sandbox.idleTimeout = options.timeout;
                        return 1;
                    }
                    : undefined,
                setTimeout(callback, delay) {
                    timeoutCallback = callback;
                    timeoutDelay = delay;
                    return 2;
                }
            }
        };
        vm.createContext(sandbox);
        vm.runInContext(
            `${schedulerSource}
            globalThis.testScheduleOfflineAccessPreference = scheduleOfflineAccessPreference;
            globalThis.testCancelScheduledOfflineAccessPreference = cancelScheduledOfflineAccessPreference;`,
            sandbox
        );
        return {
            sandbox,
            sentPreferences,
            getIdleCallback: () => idleCallback,
            getTimeoutCallback: () => timeoutCallback,
            getTimeoutDelay: () => timeoutDelay
        };
    }

    const idleHarness = createSchedulerHarness();
    idleHarness.sandbox.testScheduleOfflineAccessPreference(true);
    assert.deepEqual(idleHarness.sentPreferences, [], 'automatic preparation should wait for idle');
    assert.equal(idleHarness.sandbox.idleTimeout, 5000);
    const staleIdleCallback = idleHarness.getIdleCallback();
    idleHarness.sandbox.testCancelScheduledOfflineAccessPreference();
    staleIdleCallback();
    assert.deepEqual(idleHarness.sentPreferences, [], 'a cancelled idle callback must not re-enable caching');

    idleHarness.sandbox.testScheduleOfflineAccessPreference(true);
    idleHarness.getIdleCallback()();
    idleHarness.sandbox.testScheduleOfflineAccessPreference(true);
    assert.deepEqual(idleHarness.sentPreferences, [true], 'a repeated startup-ready signal must not restart caching');
    idleHarness.sandbox.testScheduleOfflineAccessPreference(false);
    assert.deepEqual(idleHarness.sentPreferences, [true, false], 'disabling remains immediate');

    const fallbackHarness = createSchedulerHarness({ supportsIdleCallback: false });
    fallbackHarness.sandbox.testScheduleOfflineAccessPreference(true);
    assert.equal(fallbackHarness.getTimeoutDelay(), 3000);
    assert.deepEqual(fallbackHarness.sentPreferences, []);
    fallbackHarness.getTimeoutCallback()();
    assert.deepEqual(fallbackHarness.sentPreferences, [true]);
});

test('map tiles and offline detail layers follow map visibility', () => {
    const main = readProjectFile('src/main.js');
    const functionStart = main.indexOf('function setMapLayersVisible(visible)');
    const functionEnd = main.indexOf('\nfunction getOfflineAccessEnabled', functionStart);
    const typeLayerStart = main.indexOf('function getMapTypeLayer(type)');
    const typeLayerEnd = main.indexOf('\nfunction selectMapType', typeLayerStart);
    assert.ok(functionStart >= 0 && functionEnd > functionStart, 'map layer visibility helper should be present');
    assert.ok(typeLayerStart >= 0 && typeLayerEnd > typeLayerStart, 'map type layer helper should be present');

    let invalidateCount = 0;
    let offlineBasemapLoads = 0;
    let scheduledBasemapLoads = 0;
    let detailUpdates = 0;
    const visibleLayers = new Set();
    const map = {
        hasLayer(layer) { return visibleLayers.has(layer); },
        removeLayer(layer) { visibleLayers.delete(layer); },
        invalidateSize() { invalidateCount += 1; }
    };
    const mapTypeLayers = Object.fromEntries(
        ['street', 'satellite'].map(type => [type, {
            addTo(targetMap) {
                visibleLayers.add(this);
                assert.equal(targetMap, map);
            }
        }])
    );
    const sandbox = {
        map,
        mapTypeLayers,
        selectedMapType: 'terrain',
        offlineRegionalTerrainLayer: null,
        offlineRegionalTerrainVisible: false,
        offlineRegionalCountriesLayer: null,
        offlineRegionalDetailsLayer: null,
        navigator: { onLine: false },
        loadOfflineBasemap() { offlineBasemapLoads += 1; },
        scheduleOfflineBasemapLoad() { scheduledBasemapLoads += 1; },
        updateOfflineBasemapDetail() { detailUpdates += 1; }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${main.slice(typeLayerStart, typeLayerEnd)}
        ${main.slice(functionStart, functionEnd)}
        globalThis.testSetMapLayersVisible = setMapLayersVisible;`,
        sandbox
    );

    sandbox.testSetMapLayersVisible(false);
    assert.equal(visibleLayers.size, 0, 'hidden modes remove all online tile layers');
    assert.equal(invalidateCount, 0);

    sandbox.testSetMapLayersVisible(true);
    assert.equal(visibleLayers.size, 0, 'the terrain option does not add online tiles');
    assert.equal(invalidateCount, 1);
    assert.equal(offlineBasemapLoads, 1, 'the terrain option loads when shown offline');
    assert.equal(detailUpdates, 1);

    sandbox.navigator.onLine = true;
    sandbox.selectedMapType = 'satellite';
    sandbox.testSetMapLayersVisible(false);
    sandbox.testSetMapLayersVisible(true);
    assert.ok(visibleLayers.has(mapTypeLayers.satellite), 'satellite mode should display its online imagery tiles');
    assert.equal(scheduledBasemapLoads, 1, 'online base data is scheduled only after showing the map');
    assert.equal(detailUpdates, 2);

    assert.ok(main.includes('setMapLayersVisible(cfg.showMap)'));
    assert.ok(main.includes('initApp(initialLandingMode)'));
    assert.match(
        main,
        /\(selectedMapType === 'terrain' \|\| navigator\.onLine === false\)\s*&& MODE_SETTINGS\[initialLandingMode\]\?\.showMap/
    );
    assert.match(main, /maxZoom:\s*19/);
    assert.match(main, /satellite:[\s\S]*?maxNativeZoom:\s*17/);
});

test('default map starts at its final view to avoid intermediate satellite tile requests', () => {
    const main = readProjectFile('src/main.js');
    const initStart = main.indexOf('function initApp(initialLandingMode)');
    const mapSetupEnd = main.indexOf('map.attributionControl.setPrefix(false)', initStart);
    const mapSetup = main.slice(initStart, mapSetupEnd);

    assert.ok(initStart >= 0 && mapSetupEnd > initStart, 'map initialization should be present');
    assert.match(mapSetup, /const defaultLanding = initialLandingMode === 'default';/);
    assert.match(mapSetup, /\.setView\(defaultLanding \? \[31\.7, 35\.2\] : \[31\.5, 35\], defaultLanding \? 7 : 5\)/);
    assert.match(main, /map\.getZoom\(\) !== 7 \|\| !map\.getCenter\(\)\.equals\(\[31\.7, 35\.2\]\)/);
});

test('clicking a populated search input toggles and refreshes results in every search mode', () => {
    const main = readProjectFile('src/main.js');
    const helperStart = main.indexOf('function handleSearchInputClick(');
    const helperEnd = main.indexOf('\n}', helperStart) + 2;
    assert.ok(helperStart >= 0 && helperEnd > helperStart, 'search click helper should exist');

    const sandbox = {};
    vm.createContext(sandbox);
    vm.runInContext(
        `${main.slice(helperStart, helperEnd)}
        globalThis.testHandleSearchInputClick = handleSearchInputClick;`,
        sandbox
    );

    for (const mode of ['bible', 'family', 'bio', 'default', 'journey', 'geo']) {
        let refreshes = 0;
        let cleared = 0;
        const input = { value: 'sample query' };
        const resultBox = { style: { display: 'none' } };
        const refresh = () => { refreshes += 1; };
        const clearPending = () => { cleared += 1; };

        sandbox.testHandleSearchInputClick(mode, input, resultBox, refresh, clearPending);
        assert.equal(refreshes, 1, `${mode} should refresh a hidden result panel`);
        assert.equal(resultBox.style.display, 'none');

        resultBox.style.display = 'block';
        sandbox.testHandleSearchInputClick(mode, input, resultBox, refresh, clearPending);
        assert.equal(resultBox.style.display, 'none', `${mode} should close a visible result panel`);
        assert.equal(cleared, 1, `${mode} should cancel a pending search when closing results`);
        assert.equal(refreshes, 1);
    }

    let refreshes = 0;
    const emptyInput = { value: '  ' };
    const resultBox = { style: { display: 'none' } };
    sandbox.testHandleSearchInputClick('family', emptyInput, resultBox, () => { refreshes += 1; }, () => {});
    assert.equal(refreshes, 0, 'empty non-Bible searches should keep the existing recommendation behavior');
});

test('map type control disables unavailable sources and starts collapsed in the bottom-left', () => {
    const main = readProjectFile('src/main.js');
    const html = readProjectFile('index.html');
    const styles = readProjectFile('src/styles/main.css');
    const functionStart = main.indexOf('function isMapTypeAvailable(type)');
    const functionEnd = main.indexOf('\nfunction updateMapTypeControl', functionStart);
    assert.ok(functionStart >= 0 && functionEnd > functionStart, 'map type availability helper should be present');

    const sandbox = {
        navigator: { onLine: true },
        offlineBasemapUnavailable: false
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${main.slice(functionStart, functionEnd)}
        globalThis.testIsMapTypeAvailable = isMapTypeAvailable;`,
        sandbox
    );
    for (const type of ['street', 'satellite']) {
        assert.equal(sandbox.testIsMapTypeAvailable(type), true);
    }
    for (const type of ['offline', 'dark']) {
        assert.equal(sandbox.testIsMapTypeAvailable(type), false);
    }
    assert.equal(sandbox.testIsMapTypeAvailable('terrain'), true);
    sandbox.navigator.onLine = false;
    assert.equal(sandbox.testIsMapTypeAvailable('street'), false);
    assert.equal(sandbox.testIsMapTypeAvailable('satellite'), true);
    assert.equal(sandbox.testIsMapTypeAvailable('terrain'), true);
    sandbox.offlineBasemapUnavailable = true;
    assert.equal(sandbox.testIsMapTypeAvailable('terrain'), false);

    assert.match(main, /L\.control\(\{ position: 'bottomleft' \}\)/);
    assert.match(main, /panel\.hidden = true/);
    assert.match(main, /option\.button\.disabled = !available/);
    assert.match(main, /classList\.toggle\('is-unavailable', !available\)/);
    assert.match(main, /selectedMapType = 'satellite'/);
    assert.match(main, /mapTypeControlOptions = \['satellite', 'terrain', 'street'\]/);
    assert.match(main, /terrain: 'Terrain map'[\s\S]*satellite: 'Satellite map'/);
    assert.match(main, /terrain: '地形地圖'[\s\S]*satellite: '衛星地圖'/);
    assert.match(main, /let mapStoryCharactersEnabled = false;/);
    assert.match(main, /storyCharacters: 'Story characters'/);
    assert.match(main, /storyCharacters: '故事人物'/);
    assert.match(main, /map-type-control__story-toggle/);
    assert.match(main, /storyCharactersToggle\.setAttribute\('aria-pressed', 'false'\)/);
    assert.match(main, /setMapStoryCharactersEnabled\(!mapStoryCharactersEnabled\)/);
    assert.match(main, /mode !== 'default' \|\| !mapStoryCharactersEnabled/);
    assert.match(main, /tile\.openstreetmap\.org/);
    assert.doesNotMatch(main, /tile\.opentopomap\.org|basemaps\.cartocdn\.com/);
    assert.match(main, /attributionControl: true/);
    assert.match(main, /map\.attributionControl\.setPrefix\(false\)/);
    assert.match(html, /<a href="https:\/\/leafletjs\.com\/"[^>]*>Leaflet<\/a> 採 BSD-2-Clause/);
    assert.match(html, /Esri World Imagery/);
    assert.match(styles, /\.map-type-control__option\.is-unavailable/);
    assert.match(styles, /\.map-type-control__toggle\s*\{[^}]*font-size:\s*2rem;/);
    assert.match(styles, /#map \.leaflet-bottom\.leaflet-left\s*\{[^}]*z-index:\s*1101;/s);
    assert.match(styles, /\.map-enter-zion-btn\s*\{[^}]*z-index:\s*1101;/s);
    const mobileStyles = styles.slice(styles.indexOf('@media (max-width: 767px)'));
    assert.match(mobileStyles, /\.leaflet-control-attribution\s*\{[^}]*font-size:\s*8px;[^}]*white-space:\s*nowrap;/s);
    assert.match(mobileStyles, /\.map-type-control\s*\{[^}]*margin-bottom:\s*calc\(0\.65rem \+ 1\.875dvh \+ env\(safe-area-inset-bottom\)\)\s*!important;/s);
    assert.match(mobileStyles, /\.map-type-control__toggle\s*\{[^}]*width:\s*3\.5rem;[^}]*height:\s*3\.5rem;[^}]*border-radius:\s*50%;/s);

    const selectStart = main.indexOf('function getMapTypeLayer(type)');
    const selectEnd = main.indexOf('\nfunction handleMapConnectivityChange', selectStart);
    assert.ok(selectStart >= 0 && selectEnd > selectStart, 'map type selection helper should be present');
    const visibleLayers = new Set();
    const mapTypeLayers = Object.fromEntries(
        ['street', 'satellite', 'satelliteOffline'].map(type => [type, {
            addTo(targetMap) {
                assert.equal(targetMap, map);
                visibleLayers.add(this);
            }
        }])
    );
    const map = {
        hasLayer(layer) { return visibleLayers.has(layer); },
        removeLayer(layer) { visibleLayers.delete(layer); },
        invalidateSize() {}
    };
    const selectionCalls = [];
    const selectSandbox = {
        map,
        mapTypeLayers,
        navigator: { onLine: true },
        selectedMapType: 'terrain',
        isMapTypeAvailable(type) { return ['terrain', 'street', 'satellite'].includes(type); },
        loadOfflineBasemap() { selectionCalls.push('offline'); },
        updateOfflineBasemapDetail() {},
        updateMapTypeControl() { selectionCalls.push('updated'); }
    };
    vm.createContext(selectSandbox);
    vm.runInContext(
        `${main.slice(selectStart, selectEnd)}
        globalThis.testSelectMapType = selectMapType;`,
        selectSandbox
    );
    selectSandbox.testSelectMapType('satellite');
    assert.ok(visibleLayers.has(mapTypeLayers.satellite));
    selectSandbox.testSelectMapType('street');
    assert.ok(!visibleLayers.has(mapTypeLayers.satellite));
    assert.ok(visibleLayers.has(mapTypeLayers.street));
    selectSandbox.navigator.onLine = false;
    selectSandbox.testSelectMapType('satellite');
    assert.ok(!visibleLayers.has(mapTypeLayers.street));
    assert.ok(visibleLayers.has(mapTypeLayers.satelliteOffline));
    assert.ok(!visibleLayers.has(mapTypeLayers.satellite));
    selectSandbox.navigator.onLine = true;
    selectSandbox.testSelectMapType('satellite');
    assert.ok(visibleLayers.has(mapTypeLayers.satellite));
    assert.ok(!visibleLayers.has(mapTypeLayers.satelliteOffline));
    selectSandbox.testSelectMapType('terrain');
    assert.ok(!visibleLayers.has(mapTypeLayers.street));
    assert.deepEqual(selectionCalls, ['updated', 'updated', 'updated', 'updated', 'offline', 'updated']);

    const connectivityStart = main.indexOf('function handleMapConnectivityChange()');
    const connectivityEnd = main.indexOf('\nfunction createMapTypeControl', connectivityStart);
    const connectivityCalls = [];
    const connectivitySandbox = {
        navigator: { onLine: false },
        selectedMapType: 'satellite',
        offlineBasemapUnavailable: false,
        updateMapTypeControl() {},
        selectMapType(type) { connectivityCalls.push(type); }
    };
    vm.createContext(connectivitySandbox);
    vm.runInContext(
        `${main.slice(connectivityStart, connectivityEnd)}
        globalThis.testHandleMapConnectivityChange = handleMapConnectivityChange;`,
        connectivitySandbox
    );
    connectivitySandbox.testHandleMapConnectivityChange();
    connectivitySandbox.navigator.onLine = true;
    connectivitySandbox.testHandleMapConnectivityChange();
    connectivitySandbox.navigator.onLine = false;
    connectivitySandbox.selectedMapType = 'street';
    connectivitySandbox.testHandleMapConnectivityChange();
    assert.deepEqual(connectivityCalls, ['satellite', 'satellite', 'satellite']);
});

test('map story character introductions start hidden and can be toggled independently', () => {
    const main = readProjectFile('src/main.js');
    const renderStart = main.indexOf('function renderUnlockedFiguresOnMap()');
    const renderEnd = main.indexOf('\nfunction initMarkers()', renderStart);
    const toggleStart = main.indexOf('function setMapStoryCharactersEnabled(enabled)');
    const toggleEnd = main.indexOf('\nfunction createMapTypeControl()', toggleStart);
    assert.ok(renderStart >= 0 && renderEnd > renderStart, 'map story character renderer should be present');
    assert.ok(toggleStart >= 0 && toggleEnd > toggleStart, 'map story character toggle should be present');

    const visibleLayers = new Set();
    const characterLayer = {
        markers: [],
        clearLayers() { this.markers = []; },
        addLayer(marker) { this.markers.push(marker); }
    };
    const character = {
        id: 'moses',
        icon: '👤',
        name: '摩西',
        title: '先知',
        mapPlace: '西奈山',
        quote: '帶領百姓',
        book: '出埃及記',
        chapter: 1,
        bioPersonId: 'moses',
        mapPos: [28, 34],
        unlocked: true
    };
    const sandbox = {
        mode: 'default',
        map: {
            hasLayer(layer) { return visibleLayers.has(layer); },
            addLayer(layer) { visibleLayers.add(layer); },
            removeLayer(layer) { visibleLayers.delete(layer); }
        },
        unlockedFiguresLayer: null,
        unlockedFigureMarkers: new Map(),
        window: { mapBibleProgress: { getBiblicalFigures: () => [character] } },
        document: {
            createElement() {
                return {
                    className: '',
                    textContent: '',
                    outerHTML: '<div></div>',
                    addEventListener() {},
                    append() {}
                };
            }
        },
        L: {
            layerGroup: () => characterLayer,
            divIcon: options => options,
            marker: () => ({
                bindTooltip() { return this; },
                bindPopup() { return this; }
            })
        }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `let mapStoryCharactersEnabled = false;
        function updateMapTypeControl() {}
        ${main.slice(renderStart, renderEnd)}
        ${main.slice(toggleStart, toggleEnd)}
        globalThis.testRenderStoryCharacters = renderUnlockedFiguresOnMap;
        globalThis.testSetStoryCharactersEnabled = setMapStoryCharactersEnabled;`,
        sandbox
    );

    sandbox.testRenderStoryCharacters();
    assert.equal(visibleLayers.has(characterLayer), false);
    assert.equal(characterLayer.markers.length, 0);

    sandbox.testSetStoryCharactersEnabled(true);
    assert.equal(visibleLayers.has(characterLayer), true);
    assert.equal(characterLayer.markers.length, 1);

    sandbox.testSetStoryCharactersEnabled(false);
    assert.equal(visibleLayers.has(characterLayer), false);
    assert.equal(characterLayer.markers.length, 0);
});

test('default map always offers the Holy City 3D button regardless of zoom', () => {
    const main = readProjectFile('src/main.js');
    const html = readProjectFile('index.html');
    const styles = readProjectFile('src/styles/main.css');
    const functionStart = main.indexOf('window.updateMapEnterZionButton = () => {');
    const functionEnd = main.indexOf('\n                };', functionStart) + '\n                };'.length;
    assert.ok(functionStart >= 0 && functionEnd > functionStart, 'map entry visibility updater should be present');

    const enterButton = { hidden: true };
    const sandbox = {
        window: { _zionEntering3D: false },
        document: { getElementById: () => enterButton },
        map: {},
        mode: 'default'
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${main.slice(functionStart, functionEnd)}
        globalThis.testUpdateMapEnterZionButton = window.updateMapEnterZionButton;`,
        sandbox
    );

    sandbox.testUpdateMapEnterZionButton();
    assert.equal(enterButton.hidden, false, 'default map mode keeps the entry visible at any zoom');
    sandbox.mode = 'journey';
    sandbox.testUpdateMapEnterZionButton();
    assert.equal(enterButton.hidden, true, 'other map modes hide the entry');
    sandbox.mode = 'default';
    sandbox.window._zionEntering3D = true;
    sandbox.testUpdateMapEnterZionButton();
    assert.equal(enterButton.hidden, true, 'the entry hides while transitioning into 3D');

    assert.match(html, /data-i18n="menu\.zion">聖城 3D<\/span>/);
    assert.match(html, /id="mapEnterZion3DBtn"[^>]*><span aria-hidden="true">🏰<\/span><span data-i18n="menu\.zion">聖城 3D<\/span><\/button>/);
    assert.match(html, /aria-label="聖城 3D"/);
    assert.match(styles, /\.map-enter-zion-btn\s*\{[^}]*position:\s*fixed;[^}]*bottom:\s*24px;/s);
});

test('main startup begins after Leaflet is ready and does not wait for the full page load', () => {
    const main = readProjectFile('src/main.js');
    const vendor = readProjectFile('src/vendor.js');
    const html = readProjectFile('index.html');
    assert.equal((main.match(/window\.addEventListener\(['"]load['"]/g) || []).length, 2);
    assert.doesNotMatch(main, /window\.addEventListener\(['"]load['"],\s*async/);
    assert.ok(main.includes("window.addEventListener('mapbible:vendor-ready', initializeMapBibleApp"));
    assert.doesNotMatch(main, /prefetchOtherVersions/);
    assert.ok(vendor.includes("import 'leaflet.markercluster'"));
    assert.ok(vendor.includes("window.dispatchEvent(new Event('mapbible:vendor-ready'))"));
    assert.ok(main.includes('await window.MAPBIBLE_VENDOR_READY'));
    assert.ok(main.includes("typeof window.L?.markerClusterGroup !== 'function'"));
    assert.ok(main.includes('async function loadLocalLocationSnapshot()'));
    assert.ok(main.includes('function scheduleStartupFigurePreload()'));
    assert.match(
        main.slice(main.indexOf('function hideStartupLoader()'), main.indexOf('\nfunction showStartupError')),
        /scheduleStartupFigurePreload\(\);/
    );
    const initializeStart = main.indexOf('async function initializeMapBibleApp()');
    const startupModes = main.slice(initializeStart, main.indexOf('if (initialLandingMode === \'progress\')', initializeStart));
    assert.doesNotMatch(startupModes, /await preloadStartupFigureModels/);
    const progressStartupStart = main.indexOf('if (initialLandingMode === \'progress\')', initializeStart);
    const progressSceneStart = main.indexOf('if (typeof window.loadZion3DScene', progressStartupStart);
    assert.match(main.slice(progressStartupStart, progressSceneStart),
        /await preloadStartupFigureModels/);
    assert.doesNotMatch(main, /await window\.OFFLINE_BASEMAP_READY/);
    assert.ok(html.includes('id="startupLoader"'));
    assert.match(main, /function showStartupError\(/);
    assert.ok(main.includes('const STARTUP_TIMEOUT_DELAY_MS = 15000;'));
    assert.doesNotMatch(main, /STARTUP_RETRY_STORAGE_KEY|mapbible-startup-retried/);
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
    assert.ok(html.includes('id="zionPanelBibleQuiz"'), 'Zion Bible Quiz panel must exist');
    assert.ok(html.includes('id="zionPanelFigures"'), 'Zion figures modal must exist');
    assert.ok(html.includes('id="zionPanelAchievements"'), 'Zion achievements modal must exist');
});

test('mobile journey menu scrolls within the main menu panel and reopens at the main list', () => {
    const main = readProjectFile('src/main.js');
    const styles = readProjectFile('src/styles/main.css');
    const mobileStyles = styles.slice(styles.indexOf('@media (max-width: 767px)'));
    const baseMenuStyles = styles.slice(0, styles.indexOf('@media (max-width: 767px)'));

    assert.match(main, /if \(menuDropdown\.classList\.contains\('hidden'\)\) resetMenu\(\);/);
    assert.match(baseMenuStyles, /#menuDropdown:not\(\.hidden\)\s*\{[^}]*height:\s*min\(80vh,\s*37rem\);/s);
    assert.match(mobileStyles, /#menuDropdown:not\(\.hidden\)\s*\{[^}]*height:\s*min\(80dvh,\s*37rem\);/s);
    assert.match(baseMenuStyles, /#menuContent\s*\{[^}]*min-height:\s*0;[^}]*overflow:\s*hidden;/s);
    assert.match(baseMenuStyles, /#journeySubList:not\(\.hidden\)\s*\{[^}]*overflow-y:\s*auto;[^}]*overscroll-behavior:\s*contain;/s);
});

test('mobile biography and Bible controls share responsive styling', () => {
    const html = readProjectFile('index.html');
    const main = readProjectFile('src/main.js');
    const styles = readProjectFile('src/styles/main.css');
    const mobileStyles = styles.slice(styles.indexOf('@media (max-width: 767px)'));

    assert.match(html, /bio-mode-link-toggles/);
    assert.match(main, /'bio':\s*\{[^\n]*bodyClass:\s*'bio-active'/);
    assert.match(
        mobileStyles,
        /body\.bio-active #searchContainer,\s*body\.bible-active:not\(\.bible-information-active\) #searchContainer\s*\{\s*width:\s*min\(55vw,\s*calc\(100vw - 200px\)\)\s*!important;/
    );
    assert.match(
        mobileStyles,
        /body\.bio-active #bibleLinkModeGroup,\s*body\.bible-active:not\(\.bible-information-active\) #bibleLinkModeGroup\s*\{[^}]*top:\s*1rem;[^}]*right:\s*0\.75rem;[^}]*height:\s*6\.25dvh;[^}]*display:\s*flex;/s
    );
    assert.match(
        mobileStyles,
        /#bioModeContainer \.bio-mode-link-toggles\s*\{\s*display:\s*none\s*!important;/
    );
    assert.doesNotMatch(mobileStyles, /body\.family-active #bibleLinkModeGroup/);
});

test('mobile Zion panels and System settings use the dock-clearing window layout', () => {
    const html = readProjectFile('index.html');
    const styles = readProjectFile('src/styles/main.css');
    const mobileStyles = styles.slice(styles.indexOf('@media (max-width: 760px)'));
    const storyPanelMarkup = html.slice(
        html.indexOf('id="zionPanelMinigames"'),
        html.indexOf('id="zionPanelBibleQuiz"')
    );
    const quizPanelMarkup = html.slice(
        html.indexOf('id="zionPanelBibleQuiz"'),
        html.indexOf('id="zionPanelFigures"')
    );

    assert.match(storyPanelMarkup, /<h2 id="progressMiniGamesTitle">📜 故事模式<\/h2>/);
    assert.match(storyPanelMarkup, /id="zionStoryMode"[^>]*>[\s\S]*?id="zionCampaignLaunch"/);
    assert.match(quizPanelMarkup, /<h2 id="progressBibleQuizTitle">📖 聖經問答<\/h2>/);
    assert.match(quizPanelMarkup, /id="zionBibleQuiz"[^>]*>[\s\S]*?id="miniGamePrompt"/);
    assert.match(quizPanelMarkup, /data-game-mode="scripture"[^>]*>📖 經文<\/button>/);
    assert.match(quizPanelMarkup, /data-game-mode="geo"[^>]*>🗺️ 地理<\/button>/);
    assert.match(quizPanelMarkup, /data-game-mode="figure"[^>]*>👤 人物<\/button>/);
    assert.ok(mobileStyles.includes('#readingProgressContainer:has(#zionPanelBibleQuiz:not([hidden]))'));
    assert.ok(mobileStyles.includes('#readingProgressContainer:has(#zionPanelBibleQuiz:not([hidden])) .zion-side-dock'));
    assert.match(mobileStyles, /#readingProgressContainer:has\(#zionPanelFigures:not\(\[hidden\]\)\),[\s\S]*?#readingProgressContainer:has\(#zionPanelAchievements:not\(\[hidden\]\)\)\s*\{[^}]*z-index:\s*5002;/);
    assert.match(mobileStyles, /#readingProgressContainer:has\(#zionPanelFigures:not\(\[hidden\]\)\) \.zion-side-dock,[\s\S]*?#readingProgressContainer:has\(#zionPanelAchievements:not\(\[hidden\]\)\) \.zion-side-dock\s*\{[^}]*z-index:\s*29;/);
    assert.match(mobileStyles, /#zionPanelFigures,\s*#zionPanelMinigames,\s*#zionPanelBibleQuiz,\s*#zionPanelAchievements\s*\{[^}]*top:\s*calc\(0\.5rem \+ env\(safe-area-inset-top\)\);[^}]*bottom:\s*calc\(4\.25rem \+ env\(safe-area-inset-bottom\)\);[^}]*left:\s*0\.5rem;[^}]*width:\s*auto;[^}]*transform:\s*none;/s);
    assert.match(mobileStyles, /\.bible-chat-panel\s*\{[^}]*position:\s*fixed;[^}]*top:\s*calc\(0\.5rem \+ env\(safe-area-inset-top\)\);[^}]*bottom:\s*max\([^}]*var\(--chat-keyboard-inset,\s*0px\)[^}]*\);[^}]*left:\s*0\.5rem;[^}]*width:\s*auto;[^}]*height:\s*auto;/s);
    assert.match(mobileStyles, /\.app-settings-dialog\s*\{[^}]*position:\s*fixed;[^}]*top:\s*calc\(5\.5rem \+ env\(safe-area-inset-top\)\);[^}]*bottom:\s*calc\(0\.5rem \+ env\(safe-area-inset-bottom\)\);[^}]*left:\s*0\.5rem;[^}]*max-height:\s*none;[^}]*overflow-y:\s*auto;/s);
    assert.match(mobileStyles, /body\.progress-active \.app-settings-dialog\s*\{[^}]*top:\s*calc\(0\.5rem \+ env\(safe-area-inset-top\)\);[^}]*bottom:\s*calc\(4\.25rem \+ env\(safe-area-inset-bottom\)\);/s);
    assert.match(mobileStyles, /#zionPanelBibleQuiz \.progress-minigame-tabs\s*\{[^}]*flex-wrap:\s*nowrap;[^}]*margin:\s*0\.45rem 0;/s);
    assert.match(mobileStyles, /#zionPanelBibleQuiz \.zion-panel-body\s*\{[^}]*gap:\s*0\.6rem;[^}]*padding:\s*0\.65rem 0\.8rem;/s);
});

test('Story Mode offers two Exodus campaigns and five locked illustrated previews', () => {
    const styles = readProjectFile('src/styles/main.css');
    const previewPath = path.join(projectRoot, 'public', 'assets', 'maps', 'story-preview-atlas.webp');
    assert.ok(fs.existsSync(previewPath), 'the story preview image atlas should be published');
    const exodus2PreviewPath = path.join(projectRoot, 'public', 'assets', 'maps', 'exodus_2_preview.jpg');
    assert.ok(fs.existsSync(exodus2PreviewPath), 'the chapter 2 preview image should be published');

    {
        const html = readProjectFile('index.html');
        const start = html.indexOf('<div id="zionStoryMode">');
        const end = html.indexOf('<section id="zionExodusCampaign"', start);
        assert.ok(start >= 0 && end > start, 'index.html should contain the Story Mode selector');
        const story = html.slice(start, end);
        const stages = [...story.matchAll(/data-story-stage="([^"]+)"/g)].map(match => match[1]);
        assert.deepEqual(stages, ['exodus', 'exodus-long', 'jericho', 'david-goliath', 'jonah', 'daniel', 'calming-storm']);
        assert.equal((story.match(/class="zion-story-card is-locked"/g) || []).length, 6);
        assert.equal((story.match(/class="zion-story-card is-unlocked"/g) || []).length, 1);
        assert.equal((story.match(/<button[^>]*disabled[^>]*>尚未開放<\/button>/g) || []).length, 6);
        assert.match(story, /id="zionCampaignLaunch"[^>]*>進入戰役<\/button>/);
        assert.doesNotMatch(story, /data-campaign-battle-id="exodus_long"/);
        assert.match(story, /aria-label="第二章 出埃及記，尚未開放"/);
        assert.match(story, /金牛犢、磐石出水/);
        assert.doesNotMatch(story, /data-campaign-battle-id="exodus_2"|出埃及記：瑪拉/);
        assert.match(story, /經瑪拉與訊曠野一路帶領百姓前往西奈山/);
        assert.equal((story.match(/class="zion-story-preview(?: has-custom-art)?"/g) || []).length, 7);
        assert.match(story, /background-image:\s*url\('\/assets\/maps\/exodus_2_preview\.jpg'\)/);
        const starPreviews = [...story.matchAll(/<details class="zion-story-star-preview">([\s\S]*?)<\/details>/g)];
        assert.equal(starPreviews.length, 7, 'every story chapter should preview its three star missions');
        assert.ok(starPreviews.every(([, missions]) => (missions.match(/<li>/g) || []).length === 3));
    }

    assert.match(styles, /\.zion-story-preview\s*\{[^}]*background-image:\s*url\('\/assets\/maps\/story-preview-atlas\.webp'\);[^}]*background-size:\s*300% 200%;/s);
    assert.match(styles, /\.zion-story-preview\.has-custom-art\s*\{[^}]*background-position:\s*center;[^}]*background-size:\s*cover;/s);
    assert.match(styles, /\.zion-story-grid\s*\{\s*display:\s*grid;[^}]*grid-template-columns:\s*repeat\(3, minmax\(0, 1fr\)\);/s);
});

test('Story Mode fills the screen while keeping the original sidebar tabs', () => {
    const html = readProjectFile('index.html');
    const settings = readProjectFile('src/app-settings.js');
    const game = readProjectFile('src/exodus/Campaign.tsx');
    const styles = readProjectFile('src/styles/main.css');

    const dockStart = html.indexOf('<nav class="zion-side-dock"');
    const dockEnd = html.indexOf('</nav>', dockStart);
    assert.ok(dockStart >= 0 && dockEnd > dockStart, 'the existing sidebar should remain present');
    const dock = html.slice(dockStart, dockEnd);
    assert.match(dock, /id="zionMissionObjectivesBtn"[^>]*aria-controls="zionMissionObjectives"/);
    assert.match(html, /id="zionMissionObjectives"[^>]*aria-labelledby="zionMissionObjectivesTitle"/);
    assert.match(html, /id="zionObjectiveSplitSea"/);
    assert.match(html, /id="zionObjectiveReachSinai"/);
    assert.match(html, /id="zionObjectiveFinish"/);

    assert.match(settings, /panel\.classList\.toggle\('is-story-mode-active', panelKey === 'minigames'\)/);
    assert.match(settings, /backdrop\.hidden = panelKey === 'build' \|\| panelKey === 'minigames'/);
    assert.match(settings, /window\.closeZionPanels = closeZionPanels/);
    assert.match(styles, /#zionPanelMinigames\.is-story-mode-active\s*\{[^}]*inset:\s*0;[^}]*width:\s*auto;[^}]*height:\s*100%;[^}]*z-index:\s*20;/s);
    assert.doesNotMatch(styles, /#readingProgressContainer:has\(#zionPanelMinigames\.is-story-mode-active\) \.zion-dock-btn\[data-zion-panel="quiz"\]/);
    assert.doesNotMatch(styles, /#readingProgressContainer:has\(#zionPanelMinigames\.is-story-mode-active\) \.zion-dock-btn\[data-zion-panel="achievements"\]/);
    assert.doesNotMatch(styles, /#readingProgressContainer:has\(#zionPanelMinigames\.is-story-mode-active\) #zionMissionObjectivesBtn/);
    assert.doesNotMatch(styles, /#readingProgressContainer:has\(#zionPanelMinigames\.is-story-mode-active\) \.zion-side-dock\s*\{[^}]*grid-template-columns/);
    assert.match(styles, /\.zion-mission-objectives\s*\{[^}]*pointer-events:\s*none;/s);
    assert.match(styles, /\.zion-mission-objectives-header button\s*\{[^}]*pointer-events:\s*auto;/s);
    assert.match(game, /getZionMissionObjectiveProgress\(state\)/);
});

test('Zion battle code is loaded only after the user requests the campaign', () => {
    const html = readProjectFile('index.html');
    assert.doesNotMatch(html, /<script[^>]+src="\/src\/turnbased-game\.js"/);
    assert.match(html, /<script type="module" src="\/src\/turnbased-game-loader\.js"><\/script>/);
    assert.match(html, /id="zionCampaignLoadStatus"[^>]*role="status"/);

    const lazyLoader = readProjectFile('src/turnbased-game-loader.js');
    assert.match(lazyLoader, /launchButton\.addEventListener\('click'/);
    assert.match(lazyLoader, /await import\('\.\/turnbased-game\.js'\)/);
    assert.match(lazyLoader, /launchButton\.textContent = '加載戰場中'/);
    assert.match(lazyLoader, /await launchZionBattle\(battleId,\s*\{\s*resumeSave\s*\}\)/);

    const battle = readProjectFile('src/turnbased-game.js');
    assert.match(battle, /export async function launchZionBattle\(battleId = 'exodus_1', options = \{\}\)/);
    assert.match(battle, /await loadBattleScript\(battleId\)/);
    assert.match(battle, /campaignSession\+\+/);
    assert.match(readProjectFile('src/exodus/Campaign.tsx'), /key=\{`\$\{definition\.rules\.battleId\}-\$\{session\}`\}/);
    assert.doesNotMatch(battle, /DOMContentLoaded/);
    assert.doesNotMatch(readProjectFile('src/exodus/Campaign.tsx'), /exodus-loading|正在載入戰役資料/);

    const main = readProjectFile('src/main.js');
    const startup = main.slice(
        main.indexOf('async function initializeMapBibleApp()'),
        main.indexOf('\nfunction startMapBibleApp()')
    );
    assert.doesNotMatch(startup, /await Promise\.allSettled\(tasks/);
    assert.doesNotMatch(startup, /setTimeout\(\(\) => \{\s*if \(typeof initSearchLogic/);
});

test('Story Mode scripture citations link directly to the Bible reader', () => {
    const hud = readProjectFile('src/exodus/HUD.tsx');
    assert.match(hud, /const openReference = \(\) => \{\s*if \(scene\?\.reference && readVerse\(scene\.reference\) !== false\) choose\(\);\s*\};/);
    assert.match(hud, /<a\s+href="#"[\s\S]*?className="exodus-reference-link"[\s\S]*?onClick=\{\(event\) => \{\s*event\.preventDefault\(\);\s*openReference\(\);\s*\}\}[\s\S]*?>\s*\{scene\.reference\}\s*<\/a>/);
    assert.match(hud, /<button\s+type="button"\s+onClick=\{openReference\}>\s*閱讀經文\s*<\/button>/);
});

test('HUD compass replaces the reset-view button and stays clickable', () => {
    const html = readProjectFile('index.html');
    const sceneStart = html.indexOf('id="progressVillageScene"');
    const hudActionsStart = html.indexOf('class="zion-hud-actions"');
    const compassIndex = html.indexOf('id="zionCompass"');
    const hudTopStart = html.indexOf('<header class="zion-hud-top">');
    const sceneMarkup = html.slice(sceneStart, hudTopStart);
    const scene = readProjectFile('src/zion-3d-scene.js');
    const styles = readProjectFile('src/styles/main.css');

    assert.ok(compassIndex > hudTopStart && compassIndex < hudActionsStart);
    assert.match(scene, /const DEFAULT_CAMERA_POS = new THREE\.Vector3\(-130\.382, 173\.145, 209\.100\);/);
    assert.match(html, /id="zionAtmosphereToggle"[^>]*>🌤️ 自動天氣<\/button>/);
    assert.doesNotMatch(sceneMarkup, /id="zionCompass"/);
    assert.doesNotMatch(html, /id="zionResetCamera"/);
    assert.ok(scene.includes("document.getElementById('zionCompass')"));
    assert.ok(scene.includes('this.compassNeedle.style.transform'));
    assert.match(html, /<span class="zion-compass-label">N<\/span>/);
    assert.match(html, /class="zion-compass-needle-north"/);
    assert.match(html, /class="zion-compass-needle-south"/);
    assert.match(styles, /\.zion-compass\s*\{[^}]*pointer-events:\s*auto;/s);
    assert.match(styles, /\.zion-hud-top\s*\{[^}]*top:\s*1rem;[^}]*min-height:\s*3\.5rem;[^}]*align-items:\s*center;/s);
    assert.match(styles, /\.zion-hud-top > #zionCompass\s*\{[^}]*margin-left:\s*auto;/s);
    assert.match(styles, /\.zion-compass-needle\s*\{[^}]*transform-origin:\s*center;/s);
    assert.match(styles, /\.zion-compass-needle\s*\{[^}]*width:\s*0\.45rem;/s);
    assert.match(styles, /\.zion-compass-label\s*\{[^}]*top:\s*0\.08rem;/s);
});

test('mobile Zion HUD aligns resources and compass above Bible actions', () => {
    const html = readProjectFile('index.html');
    const styles = readProjectFile('src/styles/main.css');
    const mobileStyles = styles.slice(styles.indexOf('@media (max-width: 760px)'));
    const resourceIndex = html.indexOf('class="zion-resource-bar"');
    const actionsIndex = html.indexOf('class="zion-hud-actions"');
    const resourceRates = Array.from(
        html.slice(resourceIndex, actionsIndex).matchAll(/data-resource-rate="([^"]+)"/g),
        match => match[1]
    );

    assert.ok(resourceIndex > 0 && actionsIndex > resourceIndex);
    assert.deepEqual(resourceRates, ['food', 'water', 'wood', 'silver', 'stone', 'gold']);
    assert.match(mobileStyles, /\.zion-hud-top\s*\{[^}]*top:\s*calc\(1rem \+ env\(safe-area-inset-top\)\);[^}]*left:\s*5\.25rem;[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+2\.25rem;[^}]*"resources compass"/s);
    assert.match(mobileStyles, /\.zion-hud-title-pill\s*\{[^}]*grid-area:\s*title;[^}]*justify-self:\s*end;[^}]*width:\s*max-content;/s);
    assert.match(mobileStyles, /\.zion-resource-bar\s*\{[^}]*grid-area:\s*resources;[^}]*grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\);/s);
    assert.match(mobileStyles, /\.zion-res-chip\[data-resource-rate="stone"\]\s*\{[^}]*grid-column:\s*1;[^}]*grid-row:\s*2;/s);
    assert.match(mobileStyles, /\.zion-res-chip\[data-resource-rate="silver"\]\s*\{[^}]*grid-column:\s*2;[^}]*grid-row:\s*2;/s);
    assert.match(mobileStyles, /\.zion-res-chip\[data-resource-rate="gold"\]\s*\{[^}]*grid-column:\s*3;[^}]*grid-row:\s*2;/s);
    assert.match(mobileStyles, /\.zion-villager-count\s*\{[^}]*grid-column:\s*4;[^}]*grid-row:\s*1 \/ span 2;[^}]*grid-template-rows:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\);[^}]*align-self:\s*stretch;/s);
    assert.match(mobileStyles, /\.zion-villager-count\s*\{[^}]*display:\s*grid;/s);
    assert.match(mobileStyles, /\.zion-hud-actions\s*\{[^}]*grid-area:\s*actions;[^}]*grid-template-columns:\s*2\.25rem minmax\(0,\s*1fr\);/s);
    assert.match(mobileStyles, /\.zion-hud-actions \.progress-cloud-button\s*\{[^}]*display:\s*none;/s);
    assert.match(mobileStyles, /\.zion-hud-top > #zionCompass\s*\{[^}]*grid-area:\s*compass;[^}]*margin-left:\s*0;/s);
    assert.match(mobileStyles, /\.zion-hud-actions #zionContinueReadingBtn\s*\{[^}]*grid-column:\s*2;/s);
    assert.match(html, /<span id="progressVillagerCount" class="zion-villager-count">\s*<span>村民<\/span>\s*<strong id="progressVillagerValue">1 \/ 8<\/strong>/);
});

test('mobile progress percentage is visible and the river material has no reflections', () => {
    const styles = readProjectFile('src/styles/main.css');
    const mobileStyles = styles.slice(styles.indexOf('@media (max-width: 760px)'));
    const scene = readProjectFile('src/zion-3d-scene.js');

    assert.doesNotMatch(mobileStyles, /\.zion-hud-percent\s*\{[^}]*display:\s*none;/s);
    assert.match(scene, /this\.riverSurfaceMaterial\.roughness = 1;/);
    assert.match(scene, /this\.riverSurfaceMaterial\.envMapIntensity = 0;/);
    assert.match(scene, /this\.riverSurfaceMaterial\.reflectivity = 0;/);
    assert.match(scene, /this\.riverSurfaceMaterial\.specularIntensity = 0;/);
});

test('mobile dock hides Build and adds AI immediately before Settings', () => {
    const html = readProjectFile('index.html');
    const navStart = html.indexOf('<nav class="zion-side-dock"');
    const nav = html.slice(navStart, html.indexOf('</nav>', navStart));
    const styles = readProjectFile('src/styles/main.css');
    const mobileStyles = styles.slice(styles.indexOf('@media (max-width: 760px)'));
    const settings = readProjectFile('src/app-settings.js');

    assert.doesNotMatch(nav, /data-zion-panel="build"|dock\.build/);
    assert.match(nav, /data-zion-panel="quiz"[^>]*aria-controls="zionPanelBibleQuiz"/);
    assert.ok(nav.indexOf('data-zion-panel="figures"') < nav.indexOf('data-zion-panel="minigames"'));
    assert.ok(nav.indexOf('data-zion-panel="minigames"') < nav.indexOf('data-zion-panel="quiz"'));
    assert.ok(nav.indexOf('data-zion-panel="quiz"') < nav.indexOf('data-zion-panel="achievements"'));
    assert.ok(nav.indexOf('id="zionHudAiBtn"') < nav.indexOf('id="zionHudSettingsBtn"'));
    assert.match(nav, /class="zion-dock-ai-icon" src="\/asset\/chatbot-icon\.png"/);
    assert.match(mobileStyles, /grid-template-columns:\s*repeat\(7,\s*minmax\(0,\s*1fr\)\);/);
    assert.match(html, /id="bibleChatToggle"[\s\S]*?src="\/asset\/bible-chatbot-icon\.png"/);
    assert.match(styles, /\.zion-dock-ai-btn\s*\{\s*display:\s*none;/);
    assert.match(mobileStyles, /\.zion-dock-ai-btn\s*\{\s*display:\s*flex;/);
    assert.match(mobileStyles, /\.zion-dock-ai-icon\s*\{\s*width:\s*1\.05rem;\s*height:\s*1\.05rem;/);
    assert.match(settings, /quiz:\s*'zionPanelBibleQuiz'/);
    assert.match(mobileStyles, /body\.progress-active #bibleChatToggle\s*\{[^}]*visibility:\s*hidden;[^}]*pointer-events:\s*none;/s);
    assert.match(settings, /document\.getElementById\('bibleChatToggle'\)\?\.click\(\)/);
});

test('facility upgrades use a bottom card without a dimmed backdrop or title bar', () => {
    const html = readProjectFile('index.html');
    const scene = readProjectFile('src/zion-3d-scene.js');
    const styles = readProjectFile('src/styles/main.css');
    const settings = readProjectFile('src/app-settings.js');

    assert.match(html, /<dialog id="zionLandmarkDialog"/);
    assert.doesNotMatch(html, /id="progressLandmarksCard"/);
    assert.match(scene, /card\.hidden = !selected;/);
    assert.match(scene, /if \(facilityId !== 'sanctuary'\) \{\s*window\.mapBibleSettings\?\.closeZionPanels\?\.\(\);\s*\}/);
    assert.match(settings, /backdrop\.hidden = panelKey === 'build' \|\| panelKey === 'minigames'/);
    assert.match(styles, /#zionPanelBuild\s*\{[^}]*background:\s*transparent;/s);
    assert.match(styles, /#zionPanelBuild\s*\{[^}]*bottom:\s*1rem;/s);
    assert.match(styles, /\.zion-landmark-dialog::backdrop\s*\{[^}]*background:\s*transparent;/s);
    assert.match(styles, /\.zion-landmark-dialog\s*\{[^}]*top:\s*auto;[^}]*bottom:\s*1rem;/s);
    assert.match(styles, /bottom:\s*calc\(4rem \+ env\(safe-area-inset-bottom\)\)/);
    assert.match(styles, /\.zion-landmark-dialog \.progress-landmark-card\s*\{[^}]*border-color:\s*#d49b32;/s);
});

test('villager count stays at the end of the resource bar and removes the foundation badge', () => {
    const html = readProjectFile('index.html');
    const resourceStart = html.indexOf('class="zion-resource-bar"');
    const resourceEnd = html.indexOf('</div>', resourceStart);
    const villagerCount = html.indexOf('id="progressVillagerCount"');

    assert.ok(villagerCount > resourceStart && villagerCount < resourceEnd);
    assert.doesNotMatch(html, /progress-foundation-label|磐石根基/);
    assert.match(readProjectFile('src/styles/main.css'), /\.zion-villager-count\s*\{[^}]*white-space:\s*nowrap;/s);
});

test('Bible chat launcher can be dragged, clamped to the viewport, and persisted', () => {
    const chatbot = readProjectFile('src/bible-chatbot.js');
    const functionStart = chatbot.indexOf('function clampChatTogglePosition(');
    const functionEnd = chatbot.indexOf('\nfunction applyChatTogglePosition', functionStart);
    assert.ok(functionStart >= 0 && functionEnd > functionStart);

    const sandbox = { window: { innerWidth: 320, innerHeight: 480 } };
    vm.createContext(sandbox);
    vm.runInContext(
        `${chatbot.slice(functionStart, functionEnd)}
        globalThis.testClampChatTogglePosition = clampChatTogglePosition;`,
        sandbox
    );
    assert.deepEqual(
        JSON.parse(JSON.stringify(sandbox.testClampChatTogglePosition(500, -100, 56, 56))),
        { left: 256, top: 8 }
    );
    assert.deepEqual(
        JSON.parse(JSON.stringify(sandbox.testClampChatTogglePosition(-200, 999, 56, 56))),
        { left: 8, top: 416 }
    );
    assert.deepEqual(
        JSON.parse(JSON.stringify(sandbox.testClampChatTogglePosition(80, 120, 56, 56))),
        { left: 8, top: 120 }
    );
    assert.deepEqual(
        JSON.parse(JSON.stringify(sandbox.testClampChatTogglePosition(200, 120, 56, 56))),
        { left: 256, top: 120 }
    );
    assert.match(chatbot, /widget\.classList\.remove\('is-positioned'\)/);
    assert.match(chatbot, /toggle\.style\.left = ''/);
    assert.match(chatbot, /toggle\.style\.top = ''/);
    assert.match(chatbot, /localStorage\.setItem\(getChatTogglePositionKey\(\)/);
    assert.match(chatbot, /CHAT_TOGGLE_POSITION_KEY_PREFIX = 'mapbible-chat-toggle-position'/);
    assert.match(chatbot, /window\.matchMedia\('\(max-width: 760px\)'\)\.matches \? 'mobile' : 'desktop'/);
    assert.match(chatbot, /panel\.style\.top\s*=/);
    const keyFunctionStart = chatbot.indexOf('function getChatTogglePositionKey(');
    const keyFunctionEnd = chatbot.indexOf('\n}', keyFunctionStart) + 2;
    const keySandbox = {
        CHAT_TOGGLE_POSITION_KEY_PREFIX: 'mapbible-chat-toggle-position',
        window: { matchMedia: () => ({ matches: false }) }
    };
    vm.createContext(keySandbox);
    vm.runInContext(
        `${chatbot.slice(keyFunctionStart, keyFunctionEnd)}
        globalThis.testGetChatTogglePositionKey = getChatTogglePositionKey;`,
        keySandbox
    );
    assert.equal(keySandbox.testGetChatTogglePositionKey(), 'mapbible-chat-toggle-position-desktop');
    keySandbox.window.matchMedia = () => ({ matches: true });
    assert.equal(keySandbox.testGetChatTogglePositionKey(), 'mapbible-chat-toggle-position-mobile');

    const styles = readProjectFile('src/styles/main.css');
    assert.match(styles, /\.bible-chat-widget\s*\{[^}]*right:\s*1rem;[^}]*bottom:\s*calc\(1rem \+ env\(safe-area-inset-bottom\)\);/s);
    assert.match(styles, /\.bible-chat-toggle\s*\{[^}]*touch-action:\s*none;/s);
    assert.match(styles, /\.bible-chat-panel,\s*\.bible-chat-panel\[hidden\]\s*\{[^}]*height:\s*90vh;/s);
    assert.match(styles, /@media \(min-width:\s*481px\)\s*\{[^}]*\.bible-chat-widget:not\(\.is-panel-left\) \.bible-chat-panel\s*\{[^}]*right:\s*calc\(100% \+ 0\.5rem\);/s);
    assert.match(styles, /@media \(min-width:\s*481px\)\s*\{[\s\S]*?\.bible-chat-widget\.is-panel-left \.bible-chat-panel\s*\{[^}]*left:\s*calc\(100% \+ 0\.5rem\);/s);
    assert.match(styles, /@media \(min-width:\s*761px\)\s*\{[^}]*\.bible-chat-panel,\s*\.bible-chat-panel\[hidden\]\s*\{[^}]*width:\s*min\(31\.2rem,\s*calc\(100vw - 6rem\)\);/s);
    assert.match(styles, /@media \(max-width:\s*760px\) \{[\s\S]*?\.bible-chat-widget\s*\{[^}]*right:\s*0\.65rem;[^}]*bottom:\s*calc\(0\.65rem \+ 1\.875dvh \+ env\(safe-area-inset-bottom\)\);[\s\S]*?body\.progress-active \.bible-chat-widget\s*\{[^}]*bottom:\s*calc\(4\.25rem \+ env\(safe-area-inset-bottom\)\);/s);

    const positionStart = chatbot.indexOf('function positionChatPanel(');
    const positionEnd = chatbot.indexOf('\nfunction initializeBibleChatbot', positionStart);
    const removedStyles = [];
    const removedClasses = [];
    const mobilePositionSandbox = {
        window: { matchMedia: () => ({ matches: true }) },
        removedStyles,
        removedClasses
    };
    vm.createContext(mobilePositionSandbox);
    vm.runInContext(
        `${chatbot.slice(positionStart, positionEnd)}
        globalThis.testPositionChatPanel = positionChatPanel;`,
        mobilePositionSandbox
    );
    mobilePositionSandbox.testPositionChatPanel(
        { classList: { remove: name => removedClasses.push(name) } },
        {},
        { style: { removeProperty: name => removedStyles.push(name) } }
    );
    assert.deepEqual(removedClasses, ['is-panel-left']);
    assert.deepEqual(removedStyles, ['top', 'bottom']);
});

test('app-settings defaults to map-first landing page, zh-TW, and audio preferences', () => {
    const settingsSrc = readProjectFile('src/app-settings.js');
    assert.match(settingsSrc, /landingMode:\s*'default'/);
    assert.match(settingsSrc, /graphicsQuality:\s*'auto'/);
    assert.match(settingsSrc, /language:\s*'zh-TW'/);
    assert.match(settingsSrc, /sfxEnabled:\s*true/);
    assert.match(settingsSrc, /bgmEnabled:\s*false/);
});

test('settings title and tabs share a compact header with localized labels', () => {
    const html = readProjectFile('index.html');
    const settingsSrc = readProjectFile('src/app-settings.js');
    const styles = readProjectFile('src/styles/main.css');

    assert.match(html, /class="app-settings-header"[\s\S]*?data-i18n="settings\.title">⚙️ 系統<\/h2>[\s\S]*?data-settings-tab="general"[^>]*data-i18n="settings\.generalTab">設定<\/button>[\s\S]*?data-settings-tab="interface"[^>]*data-i18n="settings\.interfaceTab">介面與畫質<\/button>[\s\S]*?data-settings-tab="acknowledgements"[^>]*data-i18n="settings\.acknowledgementsTab">鳴謝<\/button>[\s\S]*?id="settingsHeaderCloseBtn"[^>]*data-i18n-aria-label="settings\.closeLabel"/);
    const interfacePanelStart = html.indexOf('data-settings-panel="interface"');
    const acknowledgementsPanelStart = html.indexOf('data-settings-panel="acknowledgements"');
    const interfacePanel = html.slice(interfacePanelStart, acknowledgementsPanelStart);
    const generalPanel = html.slice(
        html.indexOf('data-settings-panel="general"'),
        interfacePanelStart
    );
    assert.ok(interfacePanelStart > 0 && acknowledgementsPanelStart > interfacePanelStart);
    assert.match(interfacePanel, /id="settingLanguage"/);
    assert.match(interfacePanel, /id="settingLandingMode"/);
    assert.match(interfacePanel, /id="settingGraphicsQuality"/);
    assert.match(interfacePanel, /id="settingGraphicsFps"/);
    assert.doesNotMatch(generalPanel, /id="setting(?:Language|LandingMode|GraphicsQuality|GraphicsFps)"/);
    assert.match(settingsSrc, /'settings\.generalTab': '設定'/);
    assert.match(settingsSrc, /'settings\.interfaceTab': '介面與畫質'/);
    assert.match(settingsSrc, /'settings\.acknowledgementsTab': '鳴謝'/);
    assert.match(settingsSrc, /'settings\.interfaceTab': 'Interface & Graphics'/);
    assert.match(settingsSrc, /'settings\.interfaceTitle': '介面與畫質'/);
    assert.match(settingsSrc, /'settings\.interfaceTitle': 'Interface & Graphics'/);
    assert.match(settingsSrc, /data-i18n-aria-label[\s\S]*?setAttribute\('aria-label'/);
    assert.match(settingsSrc, /settingsHeaderCloseBtn[\s\S]*?closeSettingsDialog/);
    assert.match(settingsSrc, /settingsDialog\?\.addEventListener\('click'[\s\S]*?event\.target !== settingsDialog[\s\S]*?event\.clientY > bounds\.bottom[\s\S]*?closeSettingsDialog\(\)/);
    assert.match(styles, /\.app-settings-header\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*minmax\(0, 1fr\) auto 2\.1rem;/s);
    assert.match(styles, /\.app-settings-header-close\s*\{[^}]*width:\s*2\.1rem;[^}]*height:\s*2\.1rem;/s);
    assert.match(styles, /\.app-settings-header\s*\{[^}]*grid-template-areas:[\s\S]*?"title close"[\s\S]*?"tabs tabs";/s);
    assert.match(styles, /\.app-settings-dialog\[open\]:has\(\.app-settings-ack:not\(\[hidden\]\)\)\s*\{[^}]*display:\s*flex;[^}]*overflow:\s*hidden;/s);
    assert.match(styles, /\.app-settings-dialog\[open\]:has\(\.app-settings-ack:not\(\[hidden\]\)\) \.app-settings-ack\s*\{[^}]*flex:\s*1;[^}]*min-height:\s*0;[^}]*max-height:\s*none;/s);
    assert.match(styles, /\.app-settings-dialog\s*\{[^}]*top:\s*calc\(5\.5rem \+ env\(safe-area-inset-top\)\);[^}]*bottom:\s*calc\(0\.5rem \+ env\(safe-area-inset-bottom\)\);/s);
    assert.match(styles, /body\.progress-active \.app-settings-dialog\s*\{[^}]*top:\s*calc\(0\.5rem \+ env\(safe-area-inset-top\)\);[^}]*bottom:\s*calc\(4\.25rem \+ env\(safe-area-inset-bottom\)\);/s);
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

test('gate notices stay brief, persist while pressed, and use distinct pale stone colors', async () => {
    const scene = readProjectFile('src/zion-3d-scene.js');
    const html = readProjectFile('index.html');
    const styles = readProjectFile('src/styles/main.css');

    assert.match(scene, /rebuildFacilities\(sanctuaryLevel, landmarks\) \{[\s\S]*?this\.facilityHitboxes = this\.facilityHitboxes\.filter\(hitbox => !hitbox\.userData\.facilityId\);/);
    assert.match(scene, /showGateNotice\(target\.gateInfo\)/);
    assert.match(scene, /finishGateNoticePress/);
    assert.match(scene, /scheduleGateNoticeDismiss/);
    assert.match(scene, /}, 5000\);/);
    assert.match(html, /id="zionGateTitle"[\s\S]*?id="zionGateDesc"/);
    assert.doesNotMatch(html, /id="zionGateMeta"/);
    assert.match(styles, /\.zion-gate-dialog h3\s*\{[^}]*-webkit-line-clamp:\s*1/);
    assert.match(styles, /\.zion-gate-dialog p\s*\{[^}]*-webkit-line-clamp:\s*2/);
    assert.match(styles, /\.zion-gate-dialog h3\s*\{[^}]*\n\s*line-clamp:\s*1/);
    assert.match(styles, /\.zion-gate-dialog p\s*\{[^}]*\n\s*line-clamp:\s*2/);
    assert.match(styles, /\.progress-achievement-outline\s*\{[^}]*\n\s*line-clamp:\s*3/);
    assert.match(styles, /\.progress-achievement-outline\.is-detailed\s*\{[^}]*\n\s*line-clamp:\s*unset/);
});

test('automatic rain has a 7-in-365 chance per simulated day', () => {
    const scene = readProjectFile('src/zion-3d-scene.js');
    const scheduleFunction = scene.match(/export function getAutoRainSchedule\(random = Math\.random\) \{[\s\S]*?\n\}/);
    assert.ok(scheduleFunction, 'getAutoRainSchedule should be declared in src/zion-3d-scene.js');
    assert.match(scene, /const AUTO_RAIN_CHANCE = 7 \/ 365;/);

    const sandbox = {
        AUTO_RAIN_CHANCE: 7 / 365,
        AUTO_DAY_CYCLE_SECONDS: 160
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${scheduleFunction[0].replace('export ', '')}
        globalThis.testGetAutoRainSchedule = getAutoRainSchedule;`,
        sandbox
    );

    assert.deepEqual(
        { ...sandbox.testGetAutoRainSchedule(() => 0) },
        { shouldRain: true, duration: 18, interval: 160 }
    );
    assert.equal(sandbox.testGetAutoRainSchedule(() => 7 / 365).shouldRain, false);
});

test('terrain placement keeps structures clear of the river and bounds camera panning before the horizon', async () => {
    const hadWindow = Object.hasOwn(globalThis, 'window');
    const hadDocument = Object.hasOwn(globalThis, 'document');
    const previousWindow = globalThis.window;
    const previousDocument = globalThis.document;
    globalThis.window = {};
    globalThis.document = { readyState: 'loading', addEventListener() {} };

    try {
        const {
            CITY_SECTION_POLYGONS_XZ,
            CITY_WALL_PATHS_XZ,
            FACILITY_COORDS,
            alignToTerrainNormal,
            clampCameraPan,
            focusCameraOnFacility,
            getFacilityPlacementCoord,
            getCompassRotation,
            getWallSpanIntervals,
            isFacilityUpgradeReady,
            getKidronCenterX,
            getKidronRiverHalfWidth,
            getKidronWaterBankBounds,
            getKidronWaterSurfaceHeight,
            getTerrainElevationColor,
            getTerrainSurfaceHeight,
            getTerrainNormal,
            latLngToZionXZ,
            getPastureAnimalPlacements,
            getDefaultZionView,
            getCameraMaxDistance,
            getZionTouchGestureAction,
            shouldReleaseZionFocus,
            getAutoRainSchedule,
            getAutoDayCycleTime,
            getNextMurmurDelay,
            isNearKidronRiver,
            selectMurmurSpeakers
        } = await import('../src/zion-3d-scene.js');
        const THREE = await import('three');
        const debugInfo = globalThis.window.mapBibleZion3D.getDebugInfo();
        assert.equal(debugInfo.atmosphereMode, 'auto');
        const gestureCanvasRect = { top: 100, height: 600 };
        assert.equal(getZionTouchGestureAction(459, gestureCanvasRect), 'pan');
        assert.equal(getZionTouchGestureAction(460, gestureCanvasRect), 'rotate');
        assert.equal(getZionTouchGestureAction(600, gestureCanvasRect), 'rotate');
        assert.equal(getZionTouchGestureAction(400, gestureCanvasRect), 'pan');
        assert.equal(shouldReleaseZionFocus(48, 100), true);
        assert.equal(shouldReleaseZionFocus(47, 100), false);
        assert.equal(shouldReleaseZionFocus(48, 200), false);
        assert.deepEqual(
            getAutoRainSchedule(() => 0),
            { shouldRain: true, duration: 18, interval: 160 }
        );
        const longRainSchedule = getAutoRainSchedule(() => 0.999);
        assert.ok(longRainSchedule.duration < 30);
        assert.equal(longRainSchedule.shouldRain, false);
        assert.equal(longRainSchedule.interval, 160);
        assert.deepEqual(
            [0, 40, 80, 120, 160].map(getAutoDayCycleTime),
            [0.24, 0.48, 0.76, 0.96, 0.24]
        );
        assert.deepEqual(FACILITY_COORDS.village, latLngToZionXZ(31.7789, 35.2298));
        const pastureAnimals = getPastureAnimalPlacements();
        assert.equal(pastureAnimals.length, 16);
        assert.equal(pastureAnimals.filter(animal => animal.kind === 'cow').length, 6);
        assert.equal(pastureAnimals.filter(animal => animal.kind === 'sheep').length, 10);
        const isInsidePolygon = (x, z, polygon) => {
            let inside = false;
            for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
                const a = polygon[i];
                const b = polygon[j];
                if ((a.z > z) !== (b.z > z) &&
                    x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) {
                    inside = !inside;
                }
            }
            return inside;
        };
        const cityWallPolygons = [
            CITY_SECTION_POLYGONS_XZ.wholeCity,
            CITY_SECTION_POLYGONS_XZ.davidCity,
            CITY_SECTION_POLYGONS_XZ.oldCity
        ];
        const oldCityGates = debugInfo.gates.filter(gate => gate.wallId === 'oldCity');
        const getGate = id => oldCityGates.find(gate => gate.id === id);
        const gateColors = debugInfo.gates.map(gate => gate.stoneColor);
        assert.deepEqual(getWallSpanIntervals(20, [5, 15], 2.5), [
            [0, 2.5],
            [7.5, 12.5],
            [17.5, 20]
        ]);
        assert.deepEqual(getWallSpanIntervals(20, [6, 8], 2), [
            [0, 4],
            [10, 20]
        ]);
        const distanceToWall = (point, wall) => Math.min(...wall.map((start, index) => {
            const end = wall[(index + 1) % wall.length];
            const dx = end.x - start.x;
            const dz = end.z - start.z;
            const projection = Math.max(0, Math.min(1,
                ((point.x - start.x) * dx + (point.z - start.z) * dz) /
                (dx * dx + dz * dz)
            ));
            return Math.hypot(
                point.x - (start.x + dx * projection),
                point.z - (start.z + dz * projection)
            );
        }));
        assert.equal(oldCityGates.length, 8);
        const { wholeCity, ...internalWalls } = CITY_WALL_PATHS_XZ;
        assert.equal(wholeCity.closed, true);
        assert.deepEqual(Object.keys(internalWalls), ['oldCityNorth', 'oldCitySouth', 'davidCity']);
        for (const [id, { points, closed }] of Object.entries(internalWalls)) {
            assert.equal(closed, false);
            const junctionWall = id === 'oldCitySouth'
                ? CITY_SECTION_POLYGONS_XZ.templeMount.slice(2)
                : wholeCity.points;
            assert.ok(distanceToWall(points[0], junctionWall) < 1e-6);
            if (id === 'oldCitySouth') {
                assert.ok(distanceToWall(points[0], wholeCity.points) > 0.95);
                assert.ok(points[0].z < points[1].z);
            }
            assert.ok(distanceToWall(points.at(-1), wholeCity.points) < 1e-6);
            assert.ok(points.slice(1, -1).every(point =>
                distanceToWall(point, wholeCity.points) > 0.95
            ));
        }
        assert.equal(new Set(gateColors).size, debugInfo.gates.length);
        assert.ok(gateColors.every(color =>
            [16, 8, 0].every(shift => ((color >> shift) & 0xff) >= 150)
        ));
        const waterGate = debugInfo.gates.find(gate => gate.id === 'water');
        const newGate = getGate('new');
        assert.equal(waterGate.wallPathId, 'wholeCity');
        assert.equal(newGate.wallPathId, 'oldCityNorth');
        assert.ok(newGate.wallDistance < 15);
        assert.ok(waterGate.wallDistance > 10);
        assert.ok(waterGate.z > CITY_SECTION_POLYGONS_XZ.templeMount[2].z);
        assert.ok([...oldCityGates, waterGate].every(gate => {
            const { points, closed } = CITY_WALL_PATHS_XZ[gate.wallPathId];
            assert.ok(gate.wallEdgeIndex < points.length - (closed ? 0 : 1));
            const start = points[gate.wallEdgeIndex];
            const end = points[(gate.wallEdgeIndex + 1) % points.length];
            const edgeLength = Math.hypot(end.x - start.x, end.z - start.z);
            assert.ok(gate.wallDistance >= 2.25 && edgeLength - gate.wallDistance >= 2.25 - 1e-6);
            const t = gate.wallDistance / edgeLength;
            return Math.hypot(
                gate.x - (start.x + (end.x - start.x) * t),
                gate.z - (start.z + (end.z - start.z) * t)
            ) < 1e-6;
        }));
        assert.deepEqual(
            oldCityGates.filter(gate => gate.wallPathId === 'wholeCity').map(gate => gate.id),
            ['lions', 'golden', 'jaffa']
        );
        assert.ok(getGate('new').x < getGate('damascus').x);
        assert.ok(getGate('damascus').x < getGate('herod').x);
        assert.ok(getGate('lions').z < getGate('golden').z);
        assert.ok(getGate('dung').x > getGate('zion').x);
        assert.equal(getGate('dung').wallEdgeIndex, 2);
        assert.ok(Math.abs(getGate('dung').wallDistance - 12.832129520476455) < 1e-6);
        assert.ok(pastureAnimals.every(animal =>
            !isNearKidronRiver(animal.x, animal.z, 10) &&
            !cityWallPolygons.some(polygon => isInsidePolygon(animal.x, animal.z, polygon))
        ));
        const desktopView = getDefaultZionView(true);
        const mobileView = getDefaultZionView(false);
        assert.equal(getCameraMaxDistance(true), 135);
        assert.equal(getCameraMaxDistance(false), 300);
        globalThis.window.innerWidth = 390;
        assert.equal(getCameraMaxDistance(), 300);
        globalThis.window.innerWidth = 1024;
        assert.equal(getCameraMaxDistance(), 135);
        assert.deepEqual(desktopView.cameraPosition.toArray(), [8, 91, 93]);
        assert.deepEqual(desktopView.target.toArray(), [8, 6, -6]);
        assert.deepEqual(mobileView.cameraPosition.toArray(), [-130.382, 173.145, 209.1]);
        assert.deepEqual(mobileView.target.toArray(), [-14.914, 8.796, -13.738]);
        assert.equal(getNextMurmurDelay(() => 0), 5);
        assert.ok(getNextMurmurDelay(() => 0.999) < 7);
        assert.equal(getNextMurmurDelay(() => 0, true), 2.5);
        assert.ok(getNextMurmurDelay(() => 0.999, true) < 4);
        const focusedSpeaker = { bubbleEl: {}, murmurs: ['focused'] };
        const nearbySpeaker = { bubbleEl: {}, murmurs: ['nearby'] };
        assert.equal(
            selectMurmurSpeakers([
                focusedSpeaker,
                nearbySpeaker,
                { bubbleEl: {}, murmurs: ['three'] },
                { bubbleEl: null, murmurs: ['ineligible'] }
            ], () => 0).length,
            2
        );
        assert.deepEqual(
            selectMurmurSpeakers([focusedSpeaker, nearbySpeaker], () => 0, focusedSpeaker),
            [focusedSpeaker, nearbySpeaker]
        );
        assert.deepEqual(
            selectMurmurSpeakers([focusedSpeaker], () => 0, focusedSpeaker),
            [focusedSpeaker]
        );
        assert.equal(Object.keys(CITY_SECTION_POLYGONS_XZ).length, 4);
        for (const [section, polygon] of Object.entries(CITY_SECTION_POLYGONS_XZ)) {
            assert.ok(polygon.length >= 4, `${section} boundary should be a closed polygon`);
            assert.ok(
                polygon.every(point => Math.abs(point.x) < 100 && Math.abs(point.z) < 100),
                `${section} boundary should map near Jerusalem, not far off the terrain`
            );
        }
        assert.ok(Math.abs(getCompassRotation(new THREE.Vector3(0, 0, -1))) < 1e-8);
        assert.equal(getCompassRotation(new THREE.Vector3(1, 0, 0)), -90);
        assert.equal(getCompassRotation(new THREE.Vector3(0, 0, 1)), -180);
        assert.equal(getCompassRotation(new THREE.Vector3(-1, 0, 0)), 90);
        assert.equal(
            isFacilityUpgradeReady({ id: 'garden', affordable: true, nextStageName: '庭院' }),
            true
        );
        assert.equal(
            isFacilityUpgradeReady({ id: 'garden', affordable: false, nextStageName: '庭院' }),
            false
        );
        assert.equal(
            isFacilityUpgradeReady({ id: 'garden', affordable: true, nextStageName: null }),
            false
        );
        assert.equal(
            isFacilityUpgradeReady({
                id: 'sanctuary',
                affordable: true,
                meetsMilestone: false,
                nextStageName: '石屋'
            }),
            false
        );
        const garden = getFacilityPlacementCoord(FACILITY_COORDS.garden);
        const structure = new THREE.Group();
        alignToTerrainNormal(structure, garden.x, garden.z, Math.PI / 4);
        const structureUp = new THREE.Vector3(0, 1, 0).applyQuaternion(structure.quaternion);
        const cameraPosition = new THREE.Vector3(15010, 20, -14020);
        const panTarget = new THREE.Vector3(15000, 7, -14000);
        const cameraOffset = cameraPosition.clone().sub(panTarget);
        clampCameraPan(cameraPosition, panTarget);
        const focusCameraPosition = new THREE.Vector3(4, 46, 56);
        const focusTarget = new THREE.Vector3(4, 7, -4);
        const initialCameraOffset = focusCameraPosition.clone().sub(focusTarget);
        const facilityFocus = new THREE.Vector3(-18, 5, 24);
        focusCameraOnFacility(focusCameraPosition, focusTarget, facilityFocus);
        const lowValleyColor = getTerrainElevationColor(640);
        const hillsideColor = getTerrainElevationColor(730);
        const waterBounds = getKidronWaterBankBounds(20);
        const northernRiverBounds = getKidronWaterBankBounds(-88);
        const southernRiverBounds = getKidronWaterBankBounds(140);

        assert.ok(getKidronRiverHalfWidth(78) * 2 > 4, 'the southern river should be visibly wider');
        assert.ok(
            getKidronWaterSurfaceHeight(-88) > getKidronWaterSurfaceHeight(140),
            'the extended river should continue downhill beyond the original endpoints'
        );
        for (const [bounds, z] of [[northernRiverBounds, -88], [southernRiverBounds, 140]]) {
            assert.ok(bounds.left < bounds.right, 'the extended river should keep valid banks');
            assert.ok(
                Math.abs(getTerrainSurfaceHeight(bounds.left, z) - bounds.surfaceY) < 0.001,
                'the extended river should meet the terrain at its banks'
            );
        }
        assert.ok(
            getKidronWaterSurfaceHeight(-28) > getKidronWaterSurfaceHeight(78),
            'the northern water source should be higher than the southern outlet'
        );
        assert.ok(
            getKidronWaterSurfaceHeight(20) - getTerrainSurfaceHeight(getKidronCenterX(20), 20) > 0.7,
            'the raised waterline should remain above the rendered terrain trough'
        );
        assert.ok(waterBounds.left < getKidronCenterX(20));
        assert.ok(waterBounds.right > getKidronCenterX(20));
        assert.ok(waterBounds.right - waterBounds.left > getKidronRiverHalfWidth(20) * 2);
        assert.ok(Math.abs(getTerrainSurfaceHeight(waterBounds.left, 20) - waterBounds.surfaceY) < 0.001);
        assert.ok(Math.abs(getTerrainSurfaceHeight(waterBounds.right, 20) - waterBounds.surfaceY) < 0.001);
        assert.ok(garden.x <= FACILITY_COORDS.garden.x, 'the garden should stay at or west of its coordinate, away from the river');
        const shiftedRiverside = getFacilityPlacementCoord({ x: waterBounds.left, z: 20 });
        assert.ok(shiftedRiverside.x <= waterBounds.left - 7, 'a riverside facility coordinate should be shifted west, away from the river');
        const gardenWaterBounds = getKidronWaterBankBounds(garden.z);
        assert.ok(
            garden.x <= gardenWaterBounds.left - 7 || garden.x >= gardenWaterBounds.right + 7,
            'facilities should stay outside the terrain-filled water body'
        );
        assert.ok(
            lowValleyColor.r < hillsideColor.r &&
                lowValleyColor.g < hillsideColor.g &&
                lowValleyColor.b < hillsideColor.b,
            'low valleys should use the same darker palette on the horizon skirt as on the core terrain'
        );
        assert.ok(debugInfo.terrainSkirtSize / 2 > debugInfo.cameraFarPlane);
        assert.ok(
            debugInfo.cameraDefaultElevation > 35,
            'the default camera should look down far enough to avoid the foreground terrain underside'
        );
        assert.ok(
            Math.abs(debugInfo.cameraMaxPolarAngle - Math.PI * 0.36) < 1e-8,
            'camera orbit should use the requested maximum tilt without exposing the terrain edge'
        );
        assert.ok(
            debugInfo.cameraPanTargetLimit + debugInfo.cameraFarPlane + debugInfo.cameraMaxDistance <
                debugInfo.terrainSkirtSize / 2
        );
        assert.equal(panTarget.x, debugInfo.cameraPanTargetLimit);
        assert.equal(panTarget.z, -debugInfo.cameraPanTargetLimit);
        assert.deepEqual(cameraPosition.clone().sub(panTarget).toArray(), cameraOffset.toArray());
        assert.deepEqual(focusTarget.toArray(), facilityFocus.toArray());
        assert.ok(Math.abs(focusCameraPosition.distanceTo(focusTarget) - initialCameraOffset.length() * 0.9) < 1e-8);
        assert.ok(
            focusCameraPosition.clone().sub(focusTarget).normalize()
                .distanceTo(initialCameraOffset.normalize()) < 1e-8,
            'facility focus should preserve the current camera angle while only slightly zooming in'
        );
        assert.ok(Math.exp(-((debugInfo.fogDensity * 1000) ** 2)) < 0.05);
        assert.ok(structureUp.distanceTo(getTerrainNormal(garden.x, garden.z)) < 1e-6);
        assert.equal(isNearKidronRiver(getKidronCenterX(20), 20, 4), true);
        assert.equal(isNearKidronRiver(waterBounds.right + 4.1, 20, 4), false);
    } finally {
        if (hadWindow) globalThis.window = previousWindow;
        else Reflect.deleteProperty(globalThis, 'window');
        if (hadDocument) globalThis.document = previousDocument;
        else Reflect.deleteProperty(globalThis, 'document');
    }
});

test('device tiers keep adaptive graphics quality while defaulting to 2D Map', () => {
    const { settings: lowMobile } = createAppSettingsSandbox(null, {
        userAgent: 'Mozilla/5.0 (Linux; Android 12; Moto G) AppleWebKit/537.36 Mobile',
        hardwareConcurrency: 4,
        deviceMemory: 3
    });
    assert.equal(lowMobile.detectDeviceTier(), 'constrained');
    assert.equal(lowMobile.getInitialLandingMode(), 'default');
    assert.equal(lowMobile.getEffectiveGraphicsQuality(), 'low');
    assert.equal(lowMobile.getRecommendedOfflineAccess(), false);

    const { settings: midDesktop } = createAppSettingsSandbox(null, {
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        hardwareConcurrency: 4,
        deviceMemory: 4
    });
    assert.equal(midDesktop.detectDeviceTier(), 'standard');
    assert.equal(midDesktop.getInitialLandingMode(), 'default');
    assert.equal(midDesktop.getEffectiveGraphicsQuality(), 'medium');

    const { settings: highDesktop } = createAppSettingsSandbox(null, {
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        hardwareConcurrency: 8,
        deviceMemory: 8
    });
    assert.equal(highDesktop.detectDeviceTier(), 'high');
    assert.equal(highDesktop.getInitialLandingMode(), 'default');
    assert.equal(highDesktop.getEffectiveGraphicsQuality(), 'high');
    assert.equal(highDesktop.getRecommendedOfflineAccess(), true);

    const savedAuto = createAppSettingsSandbox({ landingMode: 'auto' }).settings;
    assert.equal(savedAuto.getInitialLandingMode(), 'default');
    const explicitZion = createAppSettingsSandbox({ landingMode: 'progress' }).settings;
    assert.equal(explicitZion.getInitialLandingMode(), 'progress');
});

test('map-first startup delays Zion preload until idle and schedules hidden-scene teardown', async () => {
    const main = readProjectFile('src/main.js');
    const functionStart = main.indexOf('function scheduleZion3DPreload()');
    const functionEnd = main.indexOf('\nfunction hideStartupLoader()', functionStart);
    assert.ok(functionStart >= 0 && functionEnd > functionStart, 'Zion preload scheduler should be present');
    const schedulerSource = main.slice(functionStart, functionEnd);
    assert.match(
        main.slice(main.indexOf('function hideStartupLoader()'), main.indexOf('\nfunction showStartupError')),
        /if \(mode === 'default'\) scheduleZion3DPreload\(\);/
    );

    let delayCallback = null;
    let idleCallback = null;
    let delayMs = null;
    let timeoutCount = 0;
    let idleTimeoutMs = null;
    let preloadCount = 0;
    let visibilityListener = null;
    const dispatchedEvents = [];
    const sandbox = {
        mode: 'default',
        zion3DPreloadScheduled: false,
        zion3DPreloadTimerId: null,
        ZION_3D_PRELOAD_DELAY_MS: 4000,
        ZION_3D_PRELOAD_IDLE_TIMEOUT_MS: 8000,
        document: {
            visibilityState: 'visible',
            addEventListener(type, listener) {
                if (type === 'visibilitychange') visibilityListener = listener;
            },
            removeEventListener(type, listener) {
                if (type === 'visibilitychange' && visibilityListener === listener) {
                    visibilityListener = null;
                }
            }
        },
        CustomEvent: class {
            constructor(type) { this.type = type; }
        },
        window: {
            setTimeout(callback, delay) {
                delayCallback = callback;
                delayMs = delay;
                timeoutCount++;
                return 1;
            },
            requestIdleCallback(callback, options) {
                idleCallback = callback;
                idleTimeoutMs = options.timeout;
                return 2;
            },
            loadZion3DScene() {
                preloadCount++;
                return Promise.resolve();
            },
            dispatchEvent(event) {
                dispatchedEvents.push(event.type);
            }
        },
        console: { warn() {} }
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${schedulerSource}
        globalThis.testScheduleZion3DPreload = scheduleZion3DPreload;`,
        sandbox
    );

    sandbox.testScheduleZion3DPreload();
    assert.equal(delayMs, 4000);
    assert.equal(preloadCount, 0, 'preload should wait until the map has been visible for a while');
    delayCallback();
    assert.equal(idleTimeoutMs, 8000);
    assert.equal(preloadCount, 0, 'preload should wait for browser idle');
    idleCallback();
    await Promise.resolve();
    assert.equal(preloadCount, 1);
    assert.deepEqual(dispatchedEvents, ['mapbible:progress-mode-closed']);

    sandbox.mode = 'default';
    sandbox.document.visibilityState = 'hidden';
    sandbox.zion3DPreloadScheduled = false;
    sandbox.testScheduleZion3DPreload();
    delayCallback();
    idleCallback();
    assert.equal(preloadCount, 1, 'hidden tabs should defer the preload');
    assert.equal(typeof visibilityListener, 'function');
    sandbox.document.visibilityState = 'visible';
    visibilityListener();
    assert.equal(timeoutCount, 3, 'preload should be rescheduled when the tab becomes visible');

    const timerCountBeforeNonMap = timeoutCount;
    sandbox.mode = 'progress';
    sandbox.zion3DPreloadScheduled = false;
    sandbox.testScheduleZion3DPreload();
    assert.equal(timeoutCount, timerCountBeforeNonMap, 'non-map modes should not start a preload timer');
});

test('lazy 3D loader, draw-call batching, instancing, and WebGL disposal follow performance SOP', () => {
    const html = readProjectFile('index.html');
    const scene = readProjectFile('src/zion-3d-scene.js');
    const loader = readProjectFile('src/zion-3d-loader.js');

    assert.ok(html.includes('src="/src/zion-3d-loader.js"'));
    assert.ok(!html.includes('src="/src/zion-3d-scene.js"'));
    assert.match(loader, /import\(['"]\.\/zion-3d-scene\.js['"]\)/);
    assert.doesNotMatch(scene, /document\.addEventListener\('DOMContentLoaded',\s*ensureZion3DScene\)/);
    assert.match(scene, /const TERRAIN_SKIRT_SEGMENTS = 64;/);
    assert.match(scene, /mergeGeometries/);
    assert.match(scene, /new THREE\.InstancedMesh/);
    assert.match(scene, /ensureCharacterModelsLoaded/);
    assert.match(scene, /webglcontextlost/);
    assert.match(scene, /dispose\(\)\s*\{/);
});

test('static UI icons, 3D textures, and Meshopt GLBs stay within mobile asset budgets', () => {
    const chatbotIconBytes = fs.statSync(path.join(projectRoot, 'public/asset/chatbot-icon.png')).size;
    const bibleChatIconBytes = fs.statSync(path.join(projectRoot, 'public/asset/bible-chatbot-icon.png')).size;
    assert.ok(chatbotIconBytes <= 30 * 1024, `chatbot-icon.png too large: ${chatbotIconBytes}`);
    assert.ok(bibleChatIconBytes <= 30 * 1024, `bible-chatbot-icon.png too large: ${bibleChatIconBytes}`);

    const texDir = path.join(projectRoot, 'public/asset/zion3d/textures');
    for (const file of fs.readdirSync(texDir).filter(f => f.endsWith('.jpg'))) {
        const bytes = fs.statSync(path.join(texDir, file)).size;
        assert.ok(bytes <= 100 * 1024, `Texture ${file} exceeds 100 KB budget (${bytes} bytes)`);
    }

    const charDir = path.join(projectRoot, 'public/asset/zion3d/characters');
    for (const file of fs.readdirSync(charDir).filter(f => f.endsWith('.glb'))) {
        const bytes = fs.statSync(path.join(charDir, file)).size;
        assert.ok(bytes <= 650 * 1024, `Character GLB ${file} exceeds 650 KB budget (${bytes} bytes)`);
    }

    for (const directory of ['characters', 'props', 'nature']) {
        const modelDir = path.join(projectRoot, 'public/asset/zion3d', directory);
        for (const file of fs.readdirSync(modelDir).filter(f => f.endsWith('.glb'))) {
            const bytes = fs.readFileSync(path.join(modelDir, file));
            const jsonLength = bytes.readUInt32LE(12);
            const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
            assert.ok(
                gltf.extensionsUsed?.includes('EXT_meshopt_compression'),
                `${directory}/${file} must use Meshopt compression`
            );
        }
    }
});

test('family tree builder and recursive traversals guard against shared-parent main-line siblings and cycles', () => {
    const createMockEl = () => ({
        id: '',
        innerHTML: '',
        style: { setProperty() {} },
        dataset: {},
        children: [],
        childNodes: [],
        attributes: {},
        classList: { contains: () => false, add() {}, remove() {} },
        addEventListener() {},
        querySelector: () => null,
        querySelectorAll: () => [],
        setAttribute(k, v) { this.attributes[k] = v; },
        appendChild(child) {
            this.children.push(child);
            this.childNodes.push(child);
            return child;
        },
        removeChild(child) {
            this.childNodes = this.childNodes.filter(c => c !== child);
        },
        getBoundingClientRect: () => ({ left: 0, top: 0, bottom: 40, width: 120, height: 40 })
    });
    const svgEl = createMockEl();
    const contentEl = createMockEl();
    const sandbox = {
        window: { addEventListener() {}, innerWidth: 1024, escapeHTML: s => String(s ?? '') },
        document: {
            addEventListener() {},
            querySelector: () => null,
            querySelectorAll: () => [],
            getElementById: (id) => {
                if (id === 'treeSvgCanvas') return svgEl;
                if (id === 'treeContent') return contentEl;
                if (id && id.startsWith('node-')) return createMockEl();
                return null;
            },
            createElement: () => createMockEl(),
            createElementNS: () => createMockEl()
        },
        setTimeout,
        clearTimeout,
        getComputedStyle: () => ({ transform: 'none' }),
        DOMMatrix: class { constructor() { this.a = 1; this.e = 0; this.f = 0; } },
        console
    };
    vm.createContext(sandbox);
    vm.runInContext(
        `${readProjectFile('src/family.js')}
        globalThis.testDrawAllConnections = drawAllConnections;
        globalThis.testRenderTree = renderTree;`,
        sandbox
    );

    const rows = [
        { PersonID: 'Melea001', Name: '米利亞', Generation: '38', ParentID: '', Main: 'Y', SourceView: 'Luke' },
        { PersonID: 'Eliakim003', Name: '以利亞敬', Generation: '39', ParentID: 'Melea001', Main: 'Y', SourceView: 'Luke' },
        { PersonID: 'Jonan001', Name: '約南', Generation: '40', ParentID: 'Melea001', Main: 'Y', SourceView: 'Luke' },
        { PersonID: 'CycleA', Name: '甲', Generation: '41', ParentID: 'CycleB', Main: 'N', SourceView: 'Luke' },
        { PersonID: 'CycleB', Name: '乙', Generation: '42', ParentID: 'CycleA', Main: 'N', SourceView: 'Luke' },
        { PersonID: 'SelfC', Name: '丙', Generation: '43', ParentID: 'SelfC', Main: 'N', SourceView: 'Luke' }
    ];

    const tree = sandbox.window.buildFamilyDataMap(rows, 'luke');
    assert.equal(tree.length, 3);
    const eliakim = tree.find(n => n.personID === 'Eliakim003');
    const jonan = tree.find(n => n.personID === 'Jonan001');
    assert.equal(eliakim.olderSiblings.length + eliakim.youngerSiblings.length, 0);
    assert.equal(jonan.olderSiblings.length + jonan.youngerSiblings.length, 0);

    assert.doesNotThrow(() => sandbox.testDrawAllConnections());
    assert.doesNotThrow(() => sandbox.window.toggleBranch('Eliakim003'));
    assert.doesNotThrow(() => sandbox.window.toggleBranch('NonExistent'));
});

test('standardized 4-button entity action popup enforces family.csv rules and wires Bio, Chatbot, and Timeline', () => {
    const bibleSource = readProjectFile('src/bible.js');
    const fnStart = bibleSource.indexOf('function findFamilyRowByPersonId(');
    const fnEnd = bibleSource.indexOf('function bindBibleLinkEvents(', fnStart);
    assert.ok(fnStart >= 0 && fnEnd > fnStart, 'entity action availability helpers must exist in src/bible.js');

    const sandbox = {
        window: {
            familyDataRows: [
                {
                    PersonID: 'David001',
                    Main: 'Y',
                    Biography: '大衛生平',
                    Birth_Year: '-1040',
                    Death_Year: '-970'
                },
                {
                    PersonID: 'NonMain001',
                    Main: 'O',
                    Biography: '   ',
                    Birth_Year: '-1000',
                    Death_Year: ''
                },
                {
                    PersonID: 'SideBranch001',
                    Main: 'N',
                    ParentID: 'David001',
                    Biography: '',
                    Birth_Year: '10',
                    Death_Year: '80'
                },
                {
                    PersonID: 'Haggai001',
                    Main: 'N',
                    ParentID: '',
                    Biography: '哈該生平',
                    Birth_Year: '-650',
                    Death_Year: '-590'
                },
                {
                    PersonID: 'OrphanChild001',
                    Main: 'N',
                    ParentID: 'Haggai001',
                    Biography: '',
                    Birth_Year: '',
                    Death_Year: ''
                }
            ]
        },
        bibleFamilyTree: []
    };
    vm.createContext(sandbox);
    vm.runInContext(bibleSource.slice(fnStart, fnEnd), sandbox);

    assert.deepEqual(
        { ...sandbox.window.resolveEntityActionAvailability('David001', '耶路撒冷') },
        { hasFamily: true, hasBio: true, hasTimeline: true, hasLocation: true }
    );
    assert.deepEqual(
        { ...sandbox.window.resolveEntityActionAvailability('NonMain001', null) },
        { hasFamily: false, hasBio: false, hasTimeline: false, hasLocation: false }
    );
    assert.deepEqual(
        { ...sandbox.window.resolveEntityActionAvailability('SideBranch001', '') },
        { hasFamily: true, hasBio: false, hasTimeline: true, hasLocation: false }
    );
    assert.deepEqual(
        { ...sandbox.window.resolveEntityActionAvailability('Haggai001', null) },
        { hasFamily: false, hasBio: true, hasTimeline: true, hasLocation: false }
    );
    assert.deepEqual(
        { ...sandbox.window.resolveEntityActionAvailability('OrphanChild001', '') },
        { hasFamily: false, hasBio: false, hasTimeline: false, hasLocation: false }
    );
    assert.deepEqual(
        { ...sandbox.window.resolveEntityActionAvailability('UnknownPerson', '伊甸') },
        { hasFamily: false, hasBio: false, hasTimeline: false, hasLocation: true }
    );

    const popupMatch = bibleSource.match(/dualPopup\.innerHTML\s*=\s*`([\s\S]*?)`;/);
    assert.ok(popupMatch, 'dualPopup template must exist in src/bible.js');
    const popupHtml = popupMatch[1];
    const familyBtnIdx = popupHtml.indexOf('id="btnDualPerson"');
    const bioBtnIdx = popupHtml.indexOf('id="btnDualBio"');
    const timelineBtnIdx = popupHtml.indexOf('id="btnDualTimeline"');
    const locationBtnIdx = popupHtml.indexOf('id="btnDualLocation"');
    assert.ok(familyBtnIdx >= 0 && bioBtnIdx > familyBtnIdx && timelineBtnIdx > bioBtnIdx && locationBtnIdx > timelineBtnIdx);
    assert.match(popupHtml, /btnDualPerson[\s\S]*?族譜/);
    assert.match(popupHtml, /btnDualBio[\s\S]*?生平/);
    assert.match(popupHtml, /btnDualTimeline[\s\S]*?時間軸/);
    assert.match(popupHtml, /btnDualLocation[\s\S]*?地點/);

    const familySource = readProjectFile('src/family.js');
    assert.match(familySource, /window\.focusTimelinePerson\s*=\s*focusTimelinePerson;/);

    const bioSource = readProjectFile('src/Bio.js');
    assert.match(bioSource, /window\.linkBibleEntitiesInElement\(details\)/);

    const chatbotSource = readProjectFile('src/bible-chatbot.js');
    const appendChatStart = chatbotSource.indexOf('function appendChatMessage(');
    const appendAiChatStart = chatbotSource.indexOf('function appendFormattedAiChatMessage(');
    assert.ok(appendChatStart >= 0 && appendAiChatStart > appendChatStart);
    assert.match(chatbotSource.slice(appendChatStart, appendAiChatStart), /window\.linkBibleEntitiesInElement\(message, closeChatPanelForLink\)/);
    assert.match(chatbotSource.slice(appendAiChatStart), /window\.linkBibleEntitiesInElement\(message, closeChatPanelForLink\)/);
    assert.match(bibleSource, /function bindBibleLinkEvents\(root = document, beforeLinkAction\)/);
    assert.match(bibleSource, /bindBibleLinkEvents\(containerEl,\s*beforeLinkAction\);/);
});

test('voice recognition helpers provide iPhone guidance and rebuild transcripts without duplicating iOS interim results', () => {
    const chatbotSource = readProjectFile('src/bible-chatbot.js');
    const fnStart = chatbotSource.indexOf('function normalizeSpeechRecognitionLanguage(');
    const fnEnd = chatbotSource.indexOf('function initializeBibleChatbot(', fnStart);
    assert.ok(fnStart >= 0 && fnEnd > fnStart, 'voice recognition helpers must exist in src/bible-chatbot.js');

    const sandbox = {};
    vm.createContext(sandbox);
    vm.runInContext(
        `${chatbotSource.slice(fnStart, fnEnd)}
        globalThis.testNormalizeSpeechLanguage = normalizeSpeechRecognitionLanguage;
        globalThis.testFormatVoiceError = formatVoiceRecognitionError;
        globalThis.testExtractTranscript = extractSpeechRecognitionTranscript;`,
        sandbox
    );

    assert.equal(sandbox.testNormalizeSpeechLanguage('zh-TW'), 'zh-TW');
    assert.equal(sandbox.testNormalizeSpeechLanguage('zh-HK'), 'zh-HK');
    assert.equal(sandbox.testNormalizeSpeechLanguage('en-US'), 'en-US');
    assert.equal(sandbox.testNormalizeSpeechLanguage(''), 'zh-HK');
    assert.equal(sandbox.testNormalizeSpeechLanguage('unsupported'), 'zh-HK');
    assert.match(chatbotSource, /recognition\.lang = normalizeSpeechRecognitionLanguage\(voiceLanguage\?\.value\)/);
    const chatbotHtml = readProjectFile('index.html');
    assert.match(chatbotHtml, /id="bibleChatVoiceLanguage"/);
    assert.match(chatbotHtml, /<option value="zh-HK" selected>廣東話<\/option>/);
    assert.match(chatbotHtml, /<option value="zh-TW">普通話<\/option>/);

    const iosDenied = sandbox.testFormatVoiceError('service-not-allowed', { isIOS: true, isSecureContext: true });
    assert.match(iosDenied, /Safari/);
    assert.match(iosDenied, /啟用聽寫/);

    const desktopDenied = sandbox.testFormatVoiceError('not-allowed', { isIOS: false, isSecureContext: true });
    assert.match(desktopDenied, /麥克風權限/);

    const insecureMsg = sandbox.testFormatVoiceError('not-allowed', { isIOS: true, isSecureContext: false });
    assert.match(insecureMsg, /HTTPS/);

    const noSpeechMsg = sandbox.testFormatVoiceError('no-speech', { isIOS: true, isSecureContext: true });
    assert.match(noSpeechMsg, /沒有偵測到語音/);

    assert.equal(
        sandbox.testExtractTranscript([
            { isFinal: true, 0: { transcript: '請問' } },
            { isFinal: false, 0: { transcript: '亞當是誰' } }
        ]),
        '請問亞當是誰'
    );
    assert.equal(
        sandbox.testExtractTranscript([
            { isFinal: true, 0: { transcript: '請問' } },
            { isFinal: true, 0: { transcript: '亞當是誰' } }
        ]),
        '請問亞當是誰'
    );
});

test('startup and 3D loader keep loading overlay visible until Zion 3D is ready', () => {
    const html = readProjectFile('index.html');
    const main = readProjectFile('src/main.js');
    const loader = readProjectFile('src/zion-3d-loader.js');
    const css = readProjectFile('src/styles/main.css');
    const scene = readProjectFile('src/zion-3d-scene.js');

    assert.ok(html.includes('id="zion3DLoadingOverlay"'));
    assert.match(
        main,
        /if \(initialLandingMode === 'progress'\) \{[\s\S]*typeof window\.loadZion3DScene !== 'function'[\s\S]*await window\.loadZion3DScene\(\);[\s\S]*is-3d-ready[\s\S]*showStartupError\([\s\S]*return;[\s\S]*hideStartupLoader\(\);/
    );
    assert.match(loader, /loaded\.ensure\(\) !== true/);
    assert.match(loader, /setZion3DLoadingState\(!sceneReady\)/);
    assert.ok(
        scene.indexOf('this.renderer.render(this.scene, this.camera);') <
            scene.indexOf("this.sceneEl.classList.add('is-3d-ready')"),
        'the ready state should only be set after the first scene frame renders'
    );
    assert.ok(loader.includes('is-loading-3d'));
    assert.ok(loader.includes('zion3DLoadingOverlay'));
    assert.ok(css.includes('.progress-village-scene.is-loading-3d'));
    assert.ok(css.includes('.zion-3d-loading-overlay'));
    assert.ok(scene.includes("this.sceneEl?.classList.remove('has-zion-3d', 'is-3d-ready')"));
});

test('auto weather celestial orbit moves continuously across the sky without horizon snaps', async () => {
    const previousWindow = globalThis.window;
    const previousDocument = globalThis.document;
    globalThis.window = { innerWidth: 1024, addEventListener() {}, removeEventListener() {} };
    globalThis.document = { addEventListener() {}, removeEventListener() {} };
    try {
        const { getAutoDayCycleTime, getCelestialState } = await import('../src/zion-3d-scene.js');

        const dawn = getCelestialState(0.1);
        const noon = getCelestialState(0.5);
        const sunset = getCelestialState(0.9);
        const midnight = getCelestialState(0.0);

        assert.ok(dawn.sunDir.x > 0.99 && Math.abs(dawn.elevationDeg) < 1e-6);
        assert.ok(noon.sunDir.y > 0.85 && noon.elevationDeg > 60);
        assert.ok(sunset.sunDir.x < -0.99 && Math.abs(sunset.elevationDeg) < 1e-6);
        assert.ok(midnight.sunDir.y < -0.85 && midnight.elevationDeg < -60);
        assert.ok(dawn.sunWeight < 1e-12);
        assert.ok(dawn.moonWeight < 1e-12);
        assert.ok(sunset.sunWeight < 1e-12);
        assert.ok(sunset.moonWeight < 1e-12);

        const nightSamples = 1600;
        let nightCount = 0;
        for (let i = 0; i < nightSamples; i += 1) {
            const elapsed = (i / nightSamples) * 160;
            if (getCelestialState(getAutoDayCycleTime(elapsed)).elevationDeg < 0) nightCount += 1;
        }
        const nightFraction = nightCount / nightSamples;
        assert.ok(
            Math.abs(nightFraction - 0.2) < 0.005,
            `expected ~20% night duration, got ${(nightFraction * 100).toFixed(2)}%`
        );

        const steps = 2000;
        let prev = getCelestialState(0);
        for (let i = 1; i <= steps; i += 1) {
            const cur = getCelestialState(i / steps);
            const sunDelta = Math.hypot(
                cur.sunDir.x - prev.sunDir.x,
                cur.sunDir.y - prev.sunDir.y,
                cur.sunDir.z - prev.sunDir.z
            );
            assert.ok(sunDelta < 0.03, `sun direction jumped at step ${i}: ${sunDelta}`);
            assert.ok(Math.abs(cur.turbidityBoost - prev.turbidityBoost) < 0.15);
            assert.ok(Math.abs(cur.sunWeight - prev.sunWeight) < 0.05);
            assert.ok(Math.abs(cur.moonWeight - prev.moonWeight) < 0.05);
            prev = cur;
        }
    } finally {
        globalThis.window = previousWindow;
        globalThis.document = previousDocument;
    }
});

test('person hyperlink rules cover unique-candidate bypass, guards, word boundaries, ethnic links, longest match, and middle-dot/case normalization', async () => {
    const rows = [];
    const textSpans = [];
    const sandbox = {
        console: { warn() {}, error() {} },
        setTimeout,
        clearTimeout,
        navigator: {},
        window: { addEventListener() {} },
        document: {
            readyState: 'loading',
            body: { appendChild() {} },
            addEventListener() {},
            getElementById() { return null; },
            querySelectorAll(selector) {
                if (selector === '.verse-row') return rows;
                if (selector === '.bible-hyperlink') return [];
                return [];
            },
            createDocumentFragment() {
                return {
                    children: [],
                    appendChild(child) { this.children.push(child); }
                };
            },
            createElement() {
                const classes = new Set();
                return {
                    dataset: {},
                    classList: {
                        add(...names) { names.forEach(name => classes.add(name)); },
                        contains(name) { return classes.has(name); }
                    },
                    addEventListener() {}
                };
            },
            createTextNode(textContent) { return { nodeType: 3, textContent }; }
        }
    };
    const testVerses = [
        // 0: Problem 1 unique bypass (Paul001 shares 掃羅 with Saul001)
        { book: '使徒行傳', id: 'acts', ch: 13, v: 13, text: '保羅和他的同人從帕弗開船' },
        // 1: Problem 1 unique bypass (Barnabas001 shares 約瑟)
        { book: '使徒行傳', id: 'acts', ch: 11, v: 22, text: '就打發巴拿巴出去，走到安提阿為止。' },
        // 2: Problem 1 guard: verse_confirm === '無' (Jesus001) -> Jesus002
        { book: '馬太福音', id: 'mt', ch: 1, v: 16, text: '那稱為基督的耶穌是從馬利亞生的。' },
        // 3: Problem 1 guard: single-Han '安' out of whitelist
        { book: '腓立比書', id: 'ph', ch: 4, v: 7, text: '神所賜、出人意外的平安必在基督耶穌裡' },
        // 4: Problem 1 guard: standalone common-noun whitelist (黑馬 Hermes001 vc=羅16:14)
        { book: '啟示錄', id: 're', ch: 6, v: 5, text: '我就觀看，見有一匹黑馬' },
        // 5: Problem 1 guard: 約西 vs 約西亞
        { book: '馬太福音', id: 'mt', ch: 13, v: 55, text: '他的弟兄不是叫雅各、約西、西門、猶大嗎？' },
        // 6: Problem 1 guard: 約西亞 does NOT link Joses001
        { book: '列王紀下', id: '2kgs', ch: 22, v: 1, text: '約西亞登基的時候年八歲' },
        // 7: Problem 2: Han people next to Han chars
        { book: '啟示錄', id: 're', ch: 22, v: 8, text: '這些事是我約翰所聽見、所看見的。' },
        // 8: Problem 2: 腓力
        { book: '馬太福音', id: 'mt', ch: 14, v: 3, text: '為他兄弟腓力的妻子希羅底的緣故' },
        // 9: Problem 2 & 4: 撒瑪利亞 (location) > 利亞 (person) + exclusions
        { book: '使徒行傳', id: 'acts', ch: 8, v: 5, text: '腓利下撒瑪利亞城去，宣講基督。' },
        // 10: Problem 2 & 4: 阿拉法 exclusions on 拉法
        { book: '啟示錄', id: 're', ch: 1, v: 8, text: '主神說：我是阿拉法，我是俄梅戛' },
        // 11: Problem 3: 創32:28 以色列 -> person
        { book: '創世記', id: 'gn', ch: 32, v: 28, text: '你的名不要再叫雅各，要叫以色列' },
        // 12: Problem 3: 出14:30 以色列人 -> ethnic
        { book: '出埃及記', id: 'ex', ch: 14, v: 30, text: '當日，耶和華這樣拯救以色列人脫離埃及人的手' },
        // 13: Problem 5: 以伯•米勒 middle-dot normalization
        { book: '耶利米書', id: 'jr', ch: 38, v: 7, text: '王宮的太監古實人以伯•米勒聽見他們將耶利米下了牢獄' }
    ];

    vm.createContext(sandbox);
    sandbox.__rows = rows;
    sandbox.__textSpans = textSpans;
    vm.runInContext(
        `${readProjectFile('src/bible.js')}
        bibleFamilyTree = [
            { personID: 'Paul001', name: '保羅', en: 'Paul', Name_also: '掃羅', verse_confirm: '使徒行傳7:58', OT_NT: 'NT', children: [] },
            { personID: 'Saul001', name: '掃羅', en: 'Saul', Name_also: '', verse_confirm: '', OT_NT: 'OT', children: [] },
            { personID: 'Barnabas001', name: '巴拿巴', en: 'Barnabas', Name_also: '約瑟', verse_confirm: '使徒行傳4:36', OT_NT: 'NT', children: [] },
            { personID: 'Joseph001', name: '約瑟', en: 'Joseph', verse_confirm: '', OT_NT: 'OT', children: [] },
            { personID: 'Baanah001', name: '巴拿', en: 'Baanah', exclusions: '巴拿巴', verse_confirm: '', OT_NT: 'OT', children: [] },
            { personID: 'Jesus001', name: '耶穌', en: 'Jesus', verse_confirm: '無', OT_NT: 'NT', children: [] },
            { personID: 'Jesus002', name: '耶穌', en: 'Jesus', Main: 'Y', verse_confirm: '', OT_NT: 'NT', children: [] },
            { personID: 'On001', name: '安', en: 'On', exclusions: '平安', verse_confirm: '民數記16:1', OT_NT: 'OT', children: [] },
            { personID: 'Hermes001', name: '黑馬', en: 'Hermes', verse_confirm: '羅馬書16:14', OT_NT: 'NT', children: [] },
            { personID: 'Joses001', name: '約西', en: 'Joses', exclusions: '約西亞', verse_confirm: '馬太福音13:55', OT_NT: 'NT', children: [] },
            { personID: 'Josias001', name: '約西亞', en: 'Josias', verse_confirm: '', OT_NT: 'OT', children: [] },
            { personID: 'John001', name: '約翰', en: 'John', Main: 'Y', verse_confirm: '', OT_NT: 'NT', children: [] },
            { personID: 'HerodPhilip001', name: '腓力', en: 'Philip', verse_confirm: '馬太福音14:3', OT_NT: 'NT', children: [] },
            { personID: 'Leah001', name: '利亞', en: 'Leah', exclusions: '撒瑪利亞', verse_confirm: '', OT_NT: 'OT', children: [] },
            { personID: 'Rapha001', name: '拉法', en: 'Rapha', exclusions: '阿拉法', verse_confirm: '', OT_NT: 'OT', children: [] },
            { personID: 'Jacob001', name: '雅各', en: 'Jacob', Name_also: '以色列', Main: 'Y', verse_confirm: '創世記32:28', OT_NT: 'OT', children: [] },
            { personID: 'Ebedmelech001', name: '以伯米勒', en: 'Ebed-melech', verse_confirm: '', OT_NT: 'OT', children: [] }
        ];
        bibleLocations = [
            { id: 1, name: '撒瑪利亞', en: 'Samaria' }
        ];
        bibleHighlightModes = new Set(['people', 'locations']);
        globalThis.testProcessBibleLinks = processBibleLinks;
        globalThis.testSetRows = (v) => {
            __rows.length = 0;
            __textSpans.length = 0;
            const span = { textContent: v.text, children: [], querySelector() { return null; }, replaceChildren(f) { this.children = f.children; } };
            __textSpans.push(span);
            __rows.push({
                className: 'verse-row verse-line-' + v.v,
                parentElement: { querySelectorAll: () => __rows },
                querySelector(sel) { return sel === '.text-stone-800' ? span : null; }
            });
            bibleState.CNname = v.book;
            bibleState.currentBook = v.id;
            bibleState.currentChapter = v.ch;
        };
        globalThis.testCreateNameAliasRegex = createNameAliasRegex;`,
        sandbox
    );

    const runVerse = async (v) => {
        sandbox.testSetRows(v);
        await sandbox.testProcessBibleLinks();
        return textSpans[0].children.filter(c => c.classList?.contains('bible-hyperlink'));
    };

    const r0 = await runVerse(testVerses[0]);
    assert.equal(r0[0].dataset.value, 'Paul001');
    const r1 = await runVerse(testVerses[1]);
    assert.equal(r1[0].dataset.value, 'Barnabas001');
    const r2 = await runVerse(testVerses[2]);
    assert.equal(r2.find(l => l.textContent === '耶穌').dataset.value, 'Jesus002');
    const r3 = await runVerse(testVerses[3]);
    assert.equal(r3.some(l => l.textContent === '安'), false);
    const r4 = await runVerse(testVerses[4]);
    assert.equal(r4.some(l => l.textContent === '黑馬'), false);
    const r5 = await runVerse(testVerses[5]);
    assert.equal(r5.find(l => l.textContent === '約西').dataset.value, 'Joses001');
    const r6 = await runVerse(testVerses[6]);
    assert.equal(r6.find(l => l.textContent === '約西亞').dataset.value, 'Josias001');
    const r7 = await runVerse(testVerses[7]);
    assert.equal(r7.find(l => l.textContent === '約翰').dataset.value, 'John001');
    const r8 = await runVerse(testVerses[8]);
    assert.equal(r8.find(l => l.textContent === '腓力').dataset.value, 'HerodPhilip001');
    const r9 = await runVerse(testVerses[9]);
    assert.equal(r9.some(l => l.dataset.value === 'Leah001'), false);
    assert.equal(r9.some(l => l.dataset.value === '撒瑪利亞'), true);
    const r10 = await runVerse(testVerses[10]);
    assert.equal(r10.some(l => l.dataset.value === 'Rapha001'), false);
    const r11 = await runVerse(testVerses[11]);
    assert.equal(r11.find(l => l.textContent === '以色列').dataset.ethnic, undefined);
    const r12 = await runVerse(testVerses[12]);
    const israelEthnic = r12.find(l => l.textContent === '以色列');
    assert.equal(israelEthnic.dataset.value, 'Jacob001');
    assert.equal(israelEthnic.dataset.ethnic, 'true');
    assert.equal(israelEthnic.classList.contains('ethnic-link'), true);
    const r13 = await runVerse(testVerses[13]);
    assert.equal(r13.find(l => l.textContent === '以伯•米勒').dataset.value, 'Ebedmelech001');

    // Problem 5: case-sensitive short English confirmation
    const onRegex = sandbox.testCreateNameAliasRegex('On', true);
    assert.equal(onRegex.test('on the earth'), false);
    onRegex.lastIndex = 0;
    assert.equal(onRegex.test('On the son of Peleth'), true);
});




test('Item 1: person verse_exclusion, Gen49/Num26 dualEthnic, Gen14:2 比拉, 有古卷 exclusion, and 1Sam17:4 迦特', async () => {
    const rows = [];
    const textSpans = [];
    const colEl = { querySelectorAll: () => rows };
    const sandbox = {
        console: { warn() {}, error() {}, log() {} },
        setTimeout,
        clearTimeout,
        navigator: {},
        window: {
            familyDataRows: [
                { PersonID: 'Jonathan001', Name: '約拿單', en: 'Jonathan', OT_NT: 'OT', verse_exclusion: '以斯拉記8:6' },
                { PersonID: 'Dan001', Name: '但', en: 'Dan', OT_NT: 'OT', verse_confirm: '創世記49:16,創世記49:17,民數記26:42' },
                { PersonID: 'Judah001', Name: '猶大', en: 'Judah', OT_NT: 'OT', verse_confirm: '創世記49:8' },
                { PersonID: 'Jacob001', Name: '雅各', Name_also: '以色列', en: 'Jacob', Main: 'Y', OT_NT: 'OT', verse_confirm: '創世記32:28' },
                { PersonID: 'Bera001', Name: '比拉', en: 'Bera', OT_NT: 'OT', verse_confirm: '創世記14:2,創世記14:8' },
                { PersonID: 'Joses001', Name: '約西', en: 'Joses', exclusions: '約西亞', OT_NT: 'NT', verse_confirm: '馬太福音13:55' },
                { PersonID: 'Joseph001', Name: '約瑟', en: 'Joseph', OT_NT: 'OT' },
                { PersonID: 'Philip002', Name: '腓利', en: 'Philip', OT_NT: 'NT' },
                { PersonID: 'Jesus002', Name: '耶穌', en: 'Jesus', Main: 'Y', OT_NT: 'NT' },
                { PersonID: 'Goliath001', Name: '歌利亞', en: 'Goliath', OT_NT: 'OT' }
            ],
            addEventListener() {}
        },
        document: {
            readyState: 'loading',
            body: { appendChild() {} },
            addEventListener() {},
            getElementById() { return null; },
            querySelectorAll(sel) { return sel === '.verse-row' ? rows : []; },
            createDocumentFragment() { return { children: [], appendChild(c) { this.children.push(c); } }; },
            createElement() {
                const classes = new Set();
                return {
                    dataset: {},
                    classList: {
                        add(...n) { n.forEach(x => classes.add(x)); },
                        contains(n) { return classes.has(n); }
                    },
                    addEventListener() {}
                };
            },
            createTextNode(textContent) { return { nodeType: 3, textContent }; }
        }
    };
    vm.createContext(sandbox);
    sandbox.__rows = rows;
    sandbox.__textSpans = textSpans;
    sandbox.__colEl = colEl;
    vm.runInContext(
        `${readProjectFile('src/bible.js')}
        bibleFamilyTree = [];
        bibleLocations = [
            { id: 52, name: '瑣珥', name_also: '比拉', en: 'Zoar', verse_confirm: '創世記14:2,創世記14:8' },
            { id: 235, name: '迦特', en: 'Gath' },
            { id: 86, name: '非利士', en: 'Philistines' },
            { id: 426, name: '但', en: 'Dan', verse_confirm: '創世記49:16,創世記49:17' }
        ];
        bibleCache['cuv'] = [
            { id: 'ezr', chapters: { 7: { 5: '屬亞丁的子孫有約拿單的兒子以別' } } },
            { id: 'gn', chapters: {
                13: { 1: '他們都攻打所多瑪王比拉、蛾摩拉王比沙、押瑪王示納、洗扁王善以別，和比拉王；比拉就是瑣珥。' },
                31: { 27: '你的名不要再叫雅各，要叫以色列' },
                48: { 7: '猶大阿，你弟兄們必讚美你', 15: '但必判斷他的民，作以色列支派之一。' }
            } },
            { id: '1sm', chapters: { 16: { 3: '從非利士營中出來一個討戰的人，名叫歌利亞，是迦特人' } } },
            { id: 'mt', chapters: { 12: { 54: '他弟兄們不是叫雅各、約西（有古卷：約瑟）、西門、猶大麼？' } } },
            { id: 'lk', chapters: { 7: { 44: '眾人擁擁擠擠緊靠著你。（有古卷在此有：你還問摸我的是誰麼？', 45: '耶穌說：總有人摸我' } } },
            { id: 'act', chapters: { 7: { 35: '我信耶穌有甚麼妨礙呢？（有古卷在此有：', 36: '腓利說：你若是一心相信，就可以。他回答說：我信耶穌基督是神的兒子。）' } } }
        ];
        bibleCache['kjv'] = [
            { id: 'gn', chapters: { 48: { 15: 'Dan shall judge his people, as one of the tribes of Israel.' } } }
        ];
        // Convert sparse chapter objects to arrays
        for (const ver of ['cuv', 'kjv']) {
            for (const b of bibleCache[ver]) {
                const maxCh = Math.max(...Object.keys(b.chapters).map(Number));
                const chArr = Array.from({ length: maxCh + 1 }, () => []);
                for (const [ci, vObj] of Object.entries(b.chapters)) {
                    const maxV = Math.max(...Object.keys(vObj).map(Number));
                    chArr[ci] = Array.from({ length: maxV + 1 }, (_, vi) => vObj[vi] || '');
                }
                b.chapters = chArr;
            }
        }
        bibleHighlightModes = new Set(['people', 'locations']);
        globalThis.runChapter = async (book, id, ch, verses) => {
            __rows.length = 0;
            __textSpans.length = 0;
            const colEl = { querySelectorAll: () => Array.from({ length: bibleCache['cuv'].find(b => b.id === id)?.chapters?.[ch - 1]?.length || verses.length }) };
            verses.forEach(item => {
                const span = { textContent: item.text, children: [], querySelector() { return null; }, replaceChildren(f) { this.children = f.children; } };
                __textSpans.push(span);
                __rows.push({
                    className: 'verse-row verse-line-' + item.v,
                    parentElement: colEl,
                    querySelector(sel) { return sel === '.text-stone-800' ? span : null; }
                });
            });
            bibleState.CNname = book;
            bibleState.currentBook = id;
            bibleState.currentChapter = ch;
            await processBibleLinks();
            return __textSpans.map(sp => sp.children.filter(c => c.classList?.contains('bible-hyperlink')));
        };`,
        sandbox
    );

    const [ezr8] = await sandbox.runChapter('以斯拉記', 'ezr', 8, [{ v: 6, text: '屬亞丁的子孫有約拿單的兒子以別' }]);
    assert.equal(ezr8.some(l => l.textContent === '約拿單'), false);

    const [gn14] = await sandbox.runChapter('創世記', 'gn', 14, [{ v: 2, text: '他們都攻打所多瑪王比拉、蛾摩拉王比沙、押瑪王示納、洗扁王善以別，和比拉王；比拉就是瑣珥。' }]);
    const beraLinks = gn14.filter(l => l.textContent === '比拉');
    assert.equal(beraLinks.length, 3);
    assert.equal(beraLinks[0].dataset.value, 'Bera001');
    assert.equal(beraLinks[1].dataset.value, '瑣珥');
    assert.equal(beraLinks[2].dataset.value, '瑣珥');

    const [gn49_8, gn49_16] = await sandbox.runChapter('創世記', 'gn', 49, [
        { v: 8, text: '猶大阿，你弟兄們必讚美你' },
        { v: 16, text: '但必判斷他的民，作以色列支派之一。' }
    ]);
    assert.equal(gn49_8.find(l => l.textContent === '猶大').dataset.dualEthnic, 'true');
    const danLink = gn49_16.find(l => l.textContent === '但');
    assert.equal(danLink.dataset.person, 'Dan001');
    assert.equal(danLink.dataset.location, '但');
    assert.equal(danLink.dataset.dualEthnic, 'true');

    const [gn32] = await sandbox.runChapter('創世記', 'gn', 32, [{ v: 28, text: '你的名不要再叫雅各，要叫以色列' }]);
    assert.equal(gn32.find(l => l.textContent === '以色列').dataset.dualEthnic, undefined);

    const [mt13] = await sandbox.runChapter('馬太福音', 'mt', 13, [{ v: 55, text: '他弟兄們不是叫雅各、約西（有古卷：約瑟）、西門、猶大麼？' }]);
    assert.equal(mt13.find(l => l.textContent === '約西').dataset.value, 'Joses001');
    assert.equal(mt13.some(l => l.textContent === '約瑟'), false);

    const [, act37] = await sandbox.runChapter('使徒行傳', 'act', 8, [
        { v: 36, text: '我信耶穌有甚麼妨礙呢？（有古卷在此有：' },
        { v: 37, text: '腓利說：你若是一心相信，就可以。他回答說：我信耶穌基督是神的兒子。）' }
    ]);
    assert.equal(act37.length, 0);

    const [, lk46] = await sandbox.runChapter('路加福音', 'lk', 8, [
        { v: 45, text: '眾人擁擁擠擠緊靠著你。（有古卷在此有：你還問摸我的是誰麼？' },
        { v: 46, text: '耶穌說：總有人摸我' }
    ]);
    assert.equal(lk46.find(l => l.textContent === '耶穌').dataset.value, 'Jesus002');

    const [sm17] = await sandbox.runChapter('撒母耳記上', '1sm', 17, [{ v: 4, text: '從非利士營中出來一個討戰的人，名叫歌利亞，是迦特人' }]);
    assert.equal(sm17.find(l => l.textContent === '非利士').classList.contains('ethnic-link'), true);
    const gath = sm17.find(l => l.textContent === '迦特');
    assert.equal(gath.classList.contains('location-link'), true);
    assert.equal(gath.classList.contains('ethnic-link'), false);
});

test('Item 3: Strongs translation.json has 16,274 translated entries with exact lexicon gloss parity', () => {
    const lex = JSON.parse(readProjectFile('json/strongs-lexicon.json'));
    const tr = JSON.parse(readProjectFile('json/translation.json'));
    const lexEntries = lex.entries || lex;
    const trEntries = tr.entries || tr;
    const lexKeys = Object.keys(lexEntries);
    assert.equal(lexKeys.length, 16274);
    assert.equal(Object.keys(trEntries).length, 16274);
    for (const k of lexKeys) {
        assert.ok(trEntries[k], `Missing Strongs key ${k}`);
        assert.equal(trEntries[k].status, 'translated');
        assert.ok(String(trEntries[k].zhHant || '').trim().length > 0, `Empty zhHant for ${k}`);
        assert.equal(trEntries[k].gloss, lexEntries[k].gloss, `Gloss mismatch for ${k}`);
    }
});

test('Item 4: openBibleWithVerse switches to scripture with skipBibleReload, executePersonLink picks Matthew, and Bio SamePersonID links', () => {
    const bibleSrc = readProjectFile('src/bible.js');
    assert.match(bibleSrc, /let bibleContentLoadRevision = 0;/);
    assert.match(bibleSrc, /changeMode\('bible',\s*undefined,\s*\{\s*skipBibleReload:\s*true\s*\}\)/);
    assert.match(bibleSrc, /const genealogy = String\(row\?\.SourceView \|\| ''\)\.trim\(\)\.toLowerCase\(\) === 'matthew' \? 'matthew' : 'luke';/);
    const bioSrc = readProjectFile('src/Bio.js');
    assert.match(bioSrc, /data-same-person-id=/);
    assert.match(bioSrc, /selectBioPerson\(sameBtn\.dataset\.samePersonId\)/);
});
