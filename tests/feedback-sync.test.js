import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import handler from '../netlify/functions/submission-created.mjs';

const token = 'test-only-feedback-key-not-for-deployments';
const endpoint = 'https://script.google.com/macros/s/test-deployment/exec';
const headers = ['created_at', 'message', 'photo_url', 'category', 'submission_id'];
const script = readFileSync(new URL('../scripts/feedback-sheet.gs', import.meta.url), 'utf8');

function sheetFixture(initialRows = [headers]) {
    const rows = initialRows.map(row => [...row]);
    let locked = false;
    const sheet = {
        getLastRow: () => rows.length,
        appendRow: row => {
            assert.equal(locked, true);
            rows.push([...row]);
        },
        getRange: (start, column, length) => start === 'A1:E1'
            ? {
                getValues: () => [rows[0] ?? Array(headers.length).fill('')],
                setValues: values => { rows[0] = [...values[0]]; },
            }
            : typeof start === 'number' && column === 1
                ? { setValues: values => { rows[start - 1] = [...values[0]]; } }
                : {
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
        MAPBIBLE_NETLIFY_FORMS_TOKEN: 'test-only-forms-token',
    })) {
        const previous = process.env[key];
        process.env[key] = value;
        t.after(() => {
            if (previous === undefined) delete process.env[key];
            else process.env[key] = previous;
        });
    }
    const sheet = sheetFixture();
    const photo = 'https://example.cloudfront.net/uploads/example.png';
    const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
        if (url === 'https://api.netlify.com/api/v1/submissions/test-photo-filename') {
            assert.equal(options.headers.Authorization, 'Bearer test-only-forms-token');
            return Response.json([{ id: 'test-photo-filename', data: { photo: { url: photo } } }]);
        }
        if (url === 'https://api.netlify.com/api/v1/submissions/test-missing-photo-url') {
            return Response.json({ id: 'test-missing-photo-url', data: { photo: 'example.png' } });
        }
        assert.equal(url, endpoint);
        assert.equal(options.method, 'POST');
        assert.equal(options.headers.Authorization, undefined);
        return new Response(sheet.post(options.body));
    });

    assert.equal((await handler(request({ form_name: 'unrelated' }))).status, 204);
    await assert.rejects(
        handler(request({ data: { message: '  ' } })),
        /Invalid Netlify feedback submission \(message\)/
    );
    assert.equal(fetch.mock.callCount(), 0);

    for (let i = 0; i < 2; i++) assert.equal((await handler(request())).status, 204);
    assert.equal((await handler(request({
        id: 'test-with-photo',
        data: { message: '地圖建議', photo, category: 'map' },
    }))).status, 204);
    assert.equal(fetch.mock.callCount(), 3);
    assert.equal((await handler(request({
        id: 'test-photo-filename',
        data: { message: 'Attachment', photo: 'example.png' },
    }))).status, 204);
    await assert.rejects(handler(request({
        id: 'test-missing-photo-url',
        data: { message: 'Attachment', photo: 'example.png' },
    })), /did not return an HTTPS upload URL/);
    assert.deepEqual(JSON.parse(JSON.stringify(sheet.rows.slice(1))), [
        ['2026-12-08T03:00:00Z', "'=1+1", '', '', 'test-submission'],
        ['2026-12-08T03:00:00Z', '地圖建議', photo, 'map', 'test-with-photo'],
        ['2026-12-08T03:00:00Z', 'Attachment', photo, '', 'test-photo-filename'],
    ]);

    process.env.MAPBIBLE_FEEDBACK_TOKEN = `${token}-incorrect`;
    await assert.rejects(handler(request({ id: 'not-written' })), /rejected the write/);
    assert.equal(sheet.rows.length, 4);
});

test('initializes column headers on a new empty Feedback tab before appending', async t => {
    const previousUrl = process.env.MAPBIBLE_FEEDBACK_SCRIPT_URL;
    const previousToken = process.env.MAPBIBLE_FEEDBACK_TOKEN;
    process.env.MAPBIBLE_FEEDBACK_SCRIPT_URL = endpoint;
    process.env.MAPBIBLE_FEEDBACK_TOKEN = token;
    t.after(() => {
        if (previousUrl === undefined) delete process.env.MAPBIBLE_FEEDBACK_SCRIPT_URL;
        else process.env.MAPBIBLE_FEEDBACK_SCRIPT_URL = previousUrl;
        if (previousToken === undefined) delete process.env.MAPBIBLE_FEEDBACK_TOKEN;
        else process.env.MAPBIBLE_FEEDBACK_TOKEN = previousToken;
    });

    const sheet = sheetFixture([]);
    t.mock.method(globalThis, 'fetch', async (_url, options) => new Response(sheet.post(options.body)));
    assert.equal((await handler(request())).status, 204);
    assert.deepEqual(JSON.parse(JSON.stringify(sheet.rows)), [
        headers,
        ['2026-12-08T03:00:00Z', "'=1+1", '', '', 'test-submission'],
    ]);
});
