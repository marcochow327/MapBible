const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const projectRoot = path.resolve(__dirname, '..');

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

    const rootJavaScript = fs.readdirSync(projectRoot).filter(file => file.endsWith('.js'));
    assert.deepEqual(rootJavaScript, []);
    assert.ok(html.includes('href="asset/favicon.ico"'));
    assert.ok(html.includes('href="asset/favicon.png"'));
    assert.ok(html.includes('/asset/og-image.jpg'));
    assert.ok(html.includes("register('./src/service-worker.js', { scope: './' })"));
});

test('service-worker precache entries exist and only preload the default translation', () => {
    const worker = readProjectFile('src/service-worker.js');
    const shellDeclaration = worker.match(/const APP_SHELL = \[([\s\S]*?)\];/);
    assert.ok(shellDeclaration, 'APP_SHELL should be declared');

    const shellPaths = Array.from(shellDeclaration[1].matchAll(/["']([^"']+)["']/g), match => match[1]);
    for (const shellPath of shellPaths) {
        assert.equal(fs.existsSync(path.resolve(projectRoot, 'src', shellPath)), true, `${shellPath} must exist`);
    }

    assert.ok(shellPaths.includes('../json/cuv.json'));
    assert.ok(!shellPaths.includes('../json/bbe.json'));
    assert.ok(!shellPaths.includes('../json/kjv.json'));
    assert.ok(!shellPaths.includes('../json/ncv.json'));
    assert.ok(worker.includes('tile\\.openstreetmap'));
    assert.match(readProjectFile('_headers'), /\/src\/service-worker\.js\s+Service-Worker-Allowed:\s*\//);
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
    vm.runInNewContext(readProjectFile('src/utils.js'), sandbox);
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
