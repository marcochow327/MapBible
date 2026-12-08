import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import handler from '../netlify/functions/submission-created.mjs';

const token = 'test-only-feedback-key-not-for-deployments';
const endpoint = 'https://script.google.com/macros/s/test-deployment/exec';
const headers = ['created_at', 'message', 'photo_url', 'category', 'submission_id'];
const script = readFileSync(new URL('../scripts/feedback-sheet.gs', import.meta.url), 'utf8');

function sheetFixture() {
    const rows = [headers];
    let locked = false;
    const sheet = {
        getLastRow: () => rows.length,
        getRange: (start, column, length) => start === 'A1:E1' ? { getValues: () => [rows[0]] } : {
            createTextFinder: id => ({
                matchEntireCell() { return this; },
                matchCase() { return this; },
                findNext: () => rows.slice(start - 1, start - 1 + length)
                    .find(row => row[column - 1] === id),
            }),
        },
    };

    const doPost = runInNewContext(`${script}\ndoPost;`, {
        PropertiesService: { getScriptProperties: () => ({
            getProperty: name => ({ MAPBIBLE_FEEDBACK_TOKEN: token, FEEDBACK_SPREADSHEET_ID: 'test-sheet' })[name],
        }) },
        LockService: { getScriptLock: () => ({
            waitLock() { assert.equal(locked, false); locked = true; },
            releaseLock() { assert.equal(locked, true); locked = false; },
        }) },
        SpreadsheetApp: { openById: () => ({ getSheetByName: name => name === 'Feedback' ? sheet : null }) },
        Sheets: { Spreadsheets: { Values: { append(body, id, range, options) {
            assert.equal(locked, true);
            assert.equal(id, 'test-sheet');
            assert.equal(range, 'Feedback!A:E');
            assert.equal(options.valueInputOption, 'RAW');
            rows.push(...body.values);
        } } } },
        ContentService: { MimeType: { JSON: 'json' }, createTextOutput: body => ({ setMimeType: () => body }) },
    });
    return { rows, post: contents => doPost({ postData: { contents } }) };
}

function request(overrides) {
    return new Request('https://example.netlify.app/.netlify/functions/submission-created', {
        method: 'POST',
        body: JSON.stringify({ payload: {
            form_name: 'site-feedback',
            id: 'test-submission',
            created_at: '2026-12-08T03:00:00Z',
            data: { message: '=1+1' },
            ...overrides,
        } }),
    });
}

test('syncs verified feedback to the dedicated sheet as raw data without duplicates', async t => {
    for (const [key, value] of Object.entries({
        MAPBIBLE_FEEDBACK_TOKEN: token,
        MAPBIBLE_FEEDBACK_SCRIPT_URL: endpoint,
    })) {
        const previous = process.env[key];
        process.env[key] = value;
        t.after(() => {
            if (previous === undefined) delete process.env[key];
            else process.env[key] = previous;
        });
    }
    const sheet = sheetFixture();
    const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
        assert.equal(url, endpoint);
        assert.equal(options.method, 'POST');
        return new Response(sheet.post(options.body));
    });

    assert.equal((await handler(request({ form_name: 'unrelated' }))).status, 204);
    await assert.rejects(handler(request({ data: { message: '  ' } })), /Invalid Netlify feedback/);
    assert.equal(fetch.mock.callCount(), 0);

    for (let i = 0; i < 2; i++) assert.equal((await handler(request())).status, 204);
    const photo = 'https://example.netlify.app/uploads/example.png';
    assert.equal((await handler(request({
        id: 'test-with-photo',
        data: { message: '地圖建議', photo, category: 'map' },
    }))).status, 204);
    assert.deepEqual(JSON.parse(JSON.stringify(sheet.rows.slice(1))), [
        ['2026-12-08T03:00:00Z', '=1+1', '', '', 'test-submission'],
        ['2026-12-08T03:00:00Z', '地圖建議', photo, 'map', 'test-with-photo'],
    ]);

    process.env.MAPBIBLE_FEEDBACK_TOKEN = `${token}-incorrect`;
    await assert.rejects(handler(request({ id: 'not-written' })), /rejected the write/);
    assert.equal(sheet.rows.length, 3);
});
