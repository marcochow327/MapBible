import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readProjectFile(relativePath) {
    return fs.readFileSync(path.join(projectRoot, relativePath), 'utf8');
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

test('the production service worker precaches the shell, core translations, and reference snapshots', () => {
    const worker = readProjectFile('public/service-worker.js');
    const requiredAssetsDeclaration = worker.match(/const REQUIRED_ASSETS = \[([\s\S]*?)\];/);
    assert.ok(requiredAssetsDeclaration, 'REQUIRED_ASSETS should be declared');
    const preCachedTranslationsDeclaration = worker.match(/const PRE_CACHED_TRANSLATIONS = \[([\s\S]*?)\];/);
    assert.ok(preCachedTranslationsDeclaration, 'PRE_CACHED_TRANSLATIONS should be declared');
    const preCachedReferenceDeclaration = worker.match(/const PRE_CACHED_REFERENCE_DATA = \[([\s\S]*?)\];/);
    assert.ok(preCachedReferenceDeclaration, 'PRE_CACHED_REFERENCE_DATA should be declared');

    const preCachedTranslations = Array.from(
        preCachedTranslationsDeclaration[1].matchAll(/["']([^"']+)["']/g),
        match => match[1]
    );
    const preCachedReferenceData = Array.from(
        preCachedReferenceDeclaration[1].matchAll(/["']([^"']+)["']/g),
        match => match[1]
    );
    const requiredAssets = [
        ...Array.from(requiredAssetsDeclaration[1].matchAll(/["']([^"']+)["']/g), match => match[1]),
        ...preCachedTranslations,
        ...preCachedReferenceData
    ];
    for (const asset of requiredAssets) {
        const relativePath = asset === '/' ? 'index.html' : asset.replace(/^\/+/, '');
        const existsInProject = fs.existsSync(path.join(projectRoot, relativePath));
        const existsInPublic = fs.existsSync(path.join(projectRoot, 'public', relativePath));
        assert.ok(existsInProject || existsInPublic, `${asset} must exist in the build inputs`);
    }

    assert.deepEqual(preCachedTranslations, ['/json/cuv.json', '/json/kjv.json']);
    assert.deepEqual(preCachedReferenceData, ['/data/locations.csv', '/data/journeys.csv', '/data/family.csv']);
    assert.ok(!requiredAssets.includes('/json/bbe.json'));
    assert.ok(!requiredAssets.includes('/json/ncv.json'));
    assert.ok(worker.includes('PRE_CACHED_DATA.includes(asset) ? dataCache : appCache'));
    assert.ok(worker.includes('tile\\.openstreetmap'));
    assert.ok(worker.includes("const BUILD_ID = '__BUILD_ID__';"));
    assert.ok(worker.includes("const APP_CACHE = `${CACHE_PREFIX}app-${BUILD_ID}`;"));
    assert.ok(worker.includes("const DATA_CACHE = `${CACHE_PREFIX}data-${BUILD_ID}`;"));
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

test('production runtime and Bible files stay synchronized from canonical sources', () => {
    for (const file of ['bible.js', 'Geo.js', 'journey.js', 'family.js', 'main.js']) {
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

test('main startup has one load initializer and no eager Bible prefetch', () => {
    const main = readProjectFile('src/main.js');
    assert.equal((main.match(/window\.addEventListener\(['"]load['"]/g) || []).length, 1);
    assert.doesNotMatch(main, /window\.onload\s*=/);
    assert.doesNotMatch(main, /prefetchOtherVersions/);
});
