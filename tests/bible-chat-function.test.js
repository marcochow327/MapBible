import assert from 'node:assert/strict';
import { test } from 'node:test';
import bibleChatHandler from '../netlify/functions/bible-chat.mjs';

function createRequest(body, { method = 'POST', origin = 'https://mapbible.example' } = {}) {
    return new Request('https://mapbible.example/.netlify/functions/bible-chat', {
        method,
        headers: {
            'Content-Type': 'application/json',
            Origin: origin
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
}

function restoreEnvironment(t, originalKey, originalFetch) {
    t.after(() => {
        if (originalKey === undefined) delete process.env.OPENROUTER_API_KEY;
        else process.env.OPENROUTER_API_KEY = originalKey;
        globalThis.fetch = originalFetch;
    });
}

test('Bible chat function validates method, origin, content type, and question', async () => {
    const getResponse = await bibleChatHandler(createRequest(undefined, { method: 'GET' }));
    assert.equal(getResponse.status, 405);

    const crossOriginResponse = await bibleChatHandler(createRequest(
        { question: 'Who was Joseph?' },
        { origin: 'https://attacker.example' }
    ));
    assert.equal(crossOriginResponse.status, 403);

    const wrongContentTypeResponse = await bibleChatHandler(new Request(
        'https://mapbible.example/.netlify/functions/bible-chat',
        { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: 'question' }
    ));
    assert.equal(wrongContentTypeResponse.status, 415);

    const invalidQuestionResponse = await bibleChatHandler(createRequest({ question: '   ' }));
    assert.equal(invalidQuestionResponse.status, 400);
    const invalidContextResponse = await bibleChatHandler(createRequest({
        question: 'Summarize this.',
        context: [{ book: 'Genesis', chapter: 0, excerpt: 'Invalid chapter.' }]
    }));
    assert.equal(invalidContextResponse.status, 400);
});

test('Bible chat function reports missing server-side credentials', async t => {
    const originalKey = process.env.OPENROUTER_API_KEY;
    const originalFetch = globalThis.fetch;
    delete process.env.OPENROUTER_API_KEY;
    restoreEnvironment(t, originalKey, originalFetch);

    const response = await bibleChatHandler(
        createRequest({ question: 'How does Joseph forgive his brothers?' }),
        { ip: 'missing-key-test' }
    );
    assert.equal(response.status, 503);
});

test('Bible chat function sends grounded context to the pinned free model', async t => {
    const originalKey = process.env.OPENROUTER_API_KEY;
    const originalFetch = globalThis.fetch;
    process.env.OPENROUTER_API_KEY = 'server-only-test-key';
    let upstreamRequest;
    globalThis.fetch = async (url, options) => {
        upstreamRequest = { url, options };
        return new Response(JSON.stringify({
            model: 'test/free-model:free',
            choices: [{ message: { content: 'Joseph chose forgiveness.' } }]
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    restoreEnvironment(t, originalKey, originalFetch);

    const response = await bibleChatHandler(
        createRequest({
            question: 'How does Joseph forgive his brothers?',
            model: 'paid/model-name',
            context: [{
                book: '創世記',
                chapter: 45,
                excerpt: '約瑟安慰兄弟，並說明神使這事帶來保全生命的結果。'
            }],
            history: [{ role: 'user', content: 'Tell me about Joseph.' }]
        }),
        { ip: 'free-router-test' }
    );

    assert.equal(response.status, 200);
    assert.equal(upstreamRequest.url, 'https://openrouter.ai/api/v1/chat/completions');
    assert.equal(upstreamRequest.options.headers.Authorization, 'Bearer server-only-test-key');
    const requestBody = JSON.parse(upstreamRequest.options.body);
    assert.equal(requestBody.model, 'nvidia/nemotron-3-ultra-550b-a55b:free');
    assert.equal(requestBody.max_tokens, 1_600);
    assert.equal(requestBody.messages[1].content, 'Tell me about Joseph.');
    assert.match(requestBody.messages.at(-1).content, /創世記 第 45 章摘要/);
    assert.match(requestBody.messages[0].content, /major Christian theological traditions/);
    assert.match(requestBody.messages[0].content, /Never claim personal faith/);
    assert.match(requestBody.messages[0].content, /distinguish claims supported by supplied summaries/);
    assert.match(requestBody.messages[0].content, /full canonical Bible book names/);

    const responseBody = await response.json();
    assert.equal(responseBody.answer, 'Joseph chose forgiveness.');
    assert.equal(responseBody.model, 'test/free-model:free');
    assert.doesNotMatch(JSON.stringify(responseBody), /server-only-test-key/);
});

test('Bible chat function rejects excessive request rates per client IP', async t => {
    const originalKey = process.env.OPENROUTER_API_KEY;
    const originalFetch = globalThis.fetch;
    process.env.OPENROUTER_API_KEY = 'server-only-test-key';
    globalThis.fetch = async () => new Response(JSON.stringify({
        choices: [{ message: { content: 'Answer.' } }]
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    restoreEnvironment(t, originalKey, originalFetch);

    let response;
    for (let request = 0; request < 16; request++) {
        response = await bibleChatHandler(
            createRequest({ question: 'Explain this summary.' }),
            { ip: 'rate-limit-test' }
        );
    }
    assert.equal(response.status, 429);
});
