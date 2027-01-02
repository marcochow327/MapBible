import { timingSafeEqual } from 'node:crypto';
import Papa from 'papaparse';

const MAX_BODY_BYTES = 40_000;
const FAQ_CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?gid=357936782&single=true&output=csv';
const FAQ_HEADERS = ['created_at', 'question', 'keywords', 'answer', 'model'];

function jsonResponse(status, body) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
    });
}

function sheetText(value) {
    return /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value;
}

function isAuthorized(request, expectedToken) {
    const header = request.headers.get('authorization');
    if (!header || !header.startsWith('Bearer ')) return false;
    const provided = Buffer.from(header.slice('Bearer '.length), 'utf8');
    const expected = Buffer.from(expectedToken, 'utf8');
    return provided.length === expected.length && timingSafeEqual(provided, expected);
}

async function readFirstCsvLine(response, maxBytes = 4096) {
    if (!response.body || typeof response.body.getReader !== 'function') {
        const text = await response.text();
        const nl = text.search(/\r?\n/);
        return nl >= 0 ? text.slice(0, nl) : text.slice(0, maxBytes);
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let text = '';
    let bytesRead = 0;
    try {
        while (bytesRead < maxBytes) {
            const { done, value } = await reader.read();
            if (done) break;
            bytesRead += value.byteLength;
            text += decoder.decode(value, { stream: true });
            const nl = text.search(/\r?\n/);
            if (nl >= 0) {
                return text.slice(0, nl);
            }
        }
        text += decoder.decode();
        const nl = text.search(/\r?\n/);
        return nl >= 0 ? text.slice(0, nl) : text;
    } finally {
        await reader.cancel().catch(() => {});
    }
}

export default async function handler(request) {
    if (request.method !== 'POST') return jsonResponse(405, { error: 'Method not allowed' });
    const adminToken = process.env.MAPBIBLE_FAQ_SUBMIT_TOKEN;
    if (!adminToken || adminToken.length < 16) {
        return jsonResponse(503, { error: 'FAQ publishing is not configured' });
    }
    if (!isAuthorized(request, adminToken)) {
        return jsonResponse(401, { error: 'Unauthorized' });
    }
    const body = await request.text();
    if (new TextEncoder().encode(body).length > MAX_BODY_BYTES) {
        return jsonResponse(413, { error: 'Request too large' });
    }
    let payload;
    try {
        payload = JSON.parse(body);
    } catch {
        return jsonResponse(400, { error: 'Invalid JSON' });
    }
    if (!payload || typeof payload !== 'object' ||
        typeof payload.question !== 'string' || !payload.question.trim() || payload.question.length > 2000 ||
        typeof payload.answer !== 'string' || !payload.answer.trim() || payload.answer.length > 8000 ||
        typeof payload.keywords !== 'string' || payload.keywords.length > 1000 ||
        typeof payload.model !== 'string' || !/^(?:gemini-|deepseek\/|qwen\/|minimax\/|moonshotai\/|z-ai\/|xiaomi\/|local-)[a-z0-9._/-]{1,100}$/i.test(payload.model)) {
        return jsonResponse(400, { error: 'Invalid FAQ entry' });
    }

    const endpoint = process.env.MAPBIBLE_SHEETS_SCRIPT_URL;
    const token = process.env.MAPBIBLE_SHEETS_TOKEN;
    if (!endpoint || !token) return jsonResponse(503, { error: 'FAQ publishing is not configured' });
    let url;
    try {
        url = new URL(endpoint);
    } catch {
        return jsonResponse(503, { error: 'FAQ publishing is not configured' });
    }
    if (url.protocol !== 'https:' || url.hostname !== 'script.google.com' ||
        !/^\/macros\/s\/[^/]+\/exec$/.test(url.pathname) || url.search || url.hash) {
        return jsonResponse(503, { error: 'FAQ publishing is not configured' });
    }

    const row = [
        new Date().toISOString(),
        payload.question.trim(),
        payload.keywords.trim(),
        payload.answer.trim(),
        payload.model
    ].map(sheetText);
    try {
        const csvResponse = await fetch(FAQ_CSV_URL, {
            headers: { Range: 'bytes=0-1023' },
            signal: AbortSignal.timeout(15000)
        });
        if (!csvResponse.ok) throw new Error('Unable to verify FAQ headers');
        const headerLine = await readFirstCsvLine(csvResponse);
        const parsed = Papa.parse(headerLine, { preview: 1 });
        if (parsed.errors.length || JSON.stringify(parsed.data[0]) !== JSON.stringify(FAQ_HEADERS)) {
            return jsonResponse(503, { error: 'FAQ sheet headers are not configured' });
        }
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token, sheetName: 'FAQ', mode: 'append', rows: [row] }),
            signal: AbortSignal.timeout(15000)
        });
        if (!response.ok) throw new Error(`Apps Script returned HTTP ${response.status}`);
        const result = await response.json();
        if (result?.ok !== true) throw new Error('Apps Script rejected the FAQ entry');
        return jsonResponse(200, { ok: true });
    } catch (error) {
        console.error('FAQ publishing failed:', error instanceof Error ? error.message : 'Unknown error');
        return jsonResponse(502, { error: 'FAQ publishing failed' });
    }
}
