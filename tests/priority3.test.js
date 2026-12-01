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
        assert.equal(fs.existsSync(path.join(projectRoot, scriptPath)), true, `${scriptPath} must exist`);
    }

    const rootJavaScript = fs.readdirSync(projectRoot)
        .filter(file => file.endsWith('.js') && file !== 'eslint.config.js');
    assert.deepEqual(rootJavaScript, []);
    assert.ok(html.includes('href="asset/favicon.ico"'));
    assert.ok(html.includes('href="asset/favicon.png"'));
    assert.ok(html.includes('/asset/og-image.jpg'));
    assert.ok(html.includes("register('/service-worker.js', { scope: '/' })"));
    assert.equal(fs.existsSync(path.join(projectRoot, 'public', 'service-worker.js')), true);
    assert.equal(fs.existsSync(path.join(projectRoot, 'src', 'service-worker.js')), false);
    assert.equal(fs.existsSync(path.join(projectRoot, 'src', 'sw', 'service-worker.ts')), false);
});

test('the production service worker precaches the shell, CUV, and KJV', () => {
    const worker = readProjectFile('public/service-worker.js');
    const requiredAssetsDeclaration = worker.match(/const REQUIRED_ASSETS = \[([\s\S]*?)\];/);
    assert.ok(requiredAssetsDeclaration, 'REQUIRED_ASSETS should be declared');
    const preCachedTranslationsDeclaration = worker.match(/const PRE_CACHED_TRANSLATIONS = \[([\s\S]*?)\];/);
    assert.ok(preCachedTranslationsDeclaration, 'PRE_CACHED_TRANSLATIONS should be declared');

    const preCachedTranslations = Array.from(
        preCachedTranslationsDeclaration[1].matchAll(/["']([^"']+)["']/g),
        match => match[1]
    );
    const requiredAssets = [
        ...Array.from(requiredAssetsDeclaration[1].matchAll(/["']([^"']+)["']/g), match => match[1]),
        ...preCachedTranslations
    ];
    for (const asset of requiredAssets) {
        const relativePath = asset === '/' ? 'index.html' : asset.replace(/^\/+/, '');
        const existsInProject = fs.existsSync(path.join(projectRoot, relativePath));
        const existsInPublic = fs.existsSync(path.join(projectRoot, 'public', relativePath));
        assert.ok(existsInProject || existsInPublic, `${asset} must exist in the build inputs`);
    }

    assert.deepEqual(preCachedTranslations, ['/json/cuv.json', '/json/kjv.json']);
    assert.ok(!requiredAssets.includes('/json/bbe.json'));
    assert.ok(!requiredAssets.includes('/json/ncv.json'));
    assert.ok(worker.includes('PRE_CACHED_TRANSLATIONS.includes(asset) ? dataCache : appCache'));
    assert.ok(worker.includes('tile\\.openstreetmap'));
    assert.ok(worker.includes("const APP_CACHE = `${CACHE_PREFIX}app-v1`;"));
    assert.ok(worker.includes("const DATA_CACHE = `${CACHE_PREFIX}data-v1`;"));
});

test('all packaged Bible translations parse and contain 66 books', () => {
    for (const version of ['bbe', 'cuv', 'kjv', 'ncv']) {
        const books = JSON.parse(readProjectFile(`json/${version}.json`).replace(/^\uFEFF/, ''));
        assert.equal(books.length, 66, `${version} should contain 66 books`);
        assert.ok(books.every(book => Array.isArray(book.chapters)), `${version} chapters should be arrays`);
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
