import { timingSafeEqual } from 'node:crypto';

const DEFAULT_MODEL = 'nvidia/nemotron-3.5-lightning:free';
const FALLBACK_MODEL = 'z-ai/glm-5.3:free';
const OPENROUTER_CHAT_URL = 'https://openrouter.ai/api/v1/chat/completions';

const SYSTEM_PROMPT =
  '你是「聖經地理全集」的繁體中文聖經小幫手。請以準確、簡潔、溫和的臺灣繁體中文回答聖經經文、人物、地理與歷史背景問題，禁止使用簡體字或中國大陸用語，必要時附上經卷章節出處。預設回答不得超過 100 字（含標點），先給直接答案，最多補充 3 個重點；只有使用者明確要求完整名單、詳細說明或表格時才可超過 100 字，且不可遺漏要求的內容。使用 Markdown 表格時，必須輸出完整的表頭、分隔列及所有資料列。';

const MAX_BODY_BYTES = 8_192;
const MAX_MESSAGES = 6;
const MAX_MESSAGE_CHARS = 1_000;
const MAX_TOTAL_CHARS = 3_000;
const MAX_CONCISE_COMPLETION_TOKENS = 1_024;
const MAX_COMPLETION_TOKENS = 1_400;
const MAX_CONCISE_REPLY_CHARS = 100;
const UPSTREAM_TIMEOUT_MS = 20_000;
const DEFAULT_RATE_LIMIT_MAX = 12;
const DEFAULT_RATE_LIMIT_WINDOW_MS = 60_000;
const MAX_RATE_LIMIT_BUCKETS = 1_000;

const rateLimitBuckets = new Map();
let traditionalChineseConverterPromise;

async function convertToTraditionalChinese(text) {
  if (!traditionalChineseConverterPromise) {
    traditionalChineseConverterPromise = import('opencc-js')
      .then(({ default: OpenCC }) => OpenCC.Converter({ from: 'cn', to: 'twp' }))
      .catch((error) => {
        traditionalChineseConverterPromise = null;
        throw error;
      });
  }
  const convert = await traditionalChineseConverterPromise;
  return convert(text);
}

function allowsExtendedReply(messages) {
  const lastUserMessage = [...messages].reverse().find((message) => message.role === 'user');
  return /列出|名單|清單|完整|詳細|詳盡|所有|全部|逐項|逐一|表格|比較表|\blist\b|\ball\b|\bevery\b|\bcomplete\b|\bfull\b|\bdetailed\b|\btable\b|\bcompare\b/i.test(
    lastUserMessage?.content || ''
  );
}

function limitReplyLength(reply, maxChars = MAX_CONCISE_REPLY_CHARS) {
  const characters = Array.from(String(reply || '').trim());
  if (characters.length <= maxChars) return characters.join('');

  const prefix = characters.slice(0, maxChars).join('');
  const sentenceEnd = Math.max(
    ...['。', '！', '？', '!', '?'].map((punctuation) => prefix.lastIndexOf(punctuation))
  );
  if (sentenceEnd >= Math.floor(maxChars * 0.6)) {
    return Array.from(prefix).slice(0, sentenceEnd + 1).join('').trimEnd();
  }
  return `${characters.slice(0, maxChars - 1).join('').trimEnd()}…`;
}

function extractReplyText(data) {
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content.trim();
  if (!Array.isArray(content)) return '';
  return content
    .filter((part) => part && typeof part.text === 'string')
    .map((part) => part.text)
    .join('')
    .trim();
}

export function resetRateLimitForTests() {
  rateLimitBuckets.clear();
}

function jsonResponse(status, body, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

function isLoopbackHost(hostname) {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
}

function parseOrigin(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed;
  } catch {
    return null;
  }
}

function hasValidBearerToken(request, expectedToken) {
  if (!expectedToken || expectedToken.length < 16) return false;
  const header = request.headers.get('authorization');
  if (!header || !header.startsWith('Bearer ')) return false;
  const provided = Buffer.from(header.slice('Bearer '.length), 'utf8');
  const expected = Buffer.from(expectedToken, 'utf8');
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

function isRequestOriginAllowed(request) {
  const configuredToken = process.env.INFERWAY_AUTH_TOKEN;
  if (configuredToken && hasValidBearerToken(request, configuredToken)) {
    return true;
  }

  let requestUrl;
  try {
    requestUrl = new URL(request.url);
  } catch {
    return false;
  }

  const allowedOrigins = new Set([requestUrl.origin]);
  const extraOrigins = String(process.env.INFERWAY_ALLOWED_ORIGINS || '')
    .split(',')
    .map((entry) => parseOrigin(entry)?.origin)
    .filter(Boolean);
  for (const origin of extraOrigins) {
    allowedOrigins.add(origin);
  }

  const originHeader = request.headers.get('origin');
  const refererHeader = request.headers.get('referer');
  const parsedOrigin = parseOrigin(originHeader) || parseOrigin(refererHeader);

  if (parsedOrigin) {
    if (allowedOrigins.has(parsedOrigin.origin)) return true;
    if (isLoopbackHost(requestUrl.hostname) && isLoopbackHost(parsedOrigin.hostname)) {
      return true;
    }
    return false;
  }

  if (isLoopbackHost(requestUrl.hostname)) {
    return true;
  }

  const fetchSite = (request.headers.get('sec-fetch-site') || '').toLowerCase();
  return fetchSite === 'same-origin';
}

function getClientIp(request) {
  const netlifyIp = request.headers.get('x-nf-client-connection-ip');
  if (netlifyIp && netlifyIp.trim()) return netlifyIp.trim().slice(0, 128);

  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded && forwarded.trim()) {
    return forwarded.split(',')[0].trim().slice(0, 128);
  }

  const realIp = request.headers.get('x-real-ip');
  if (realIp && realIp.trim()) return realIp.trim().slice(0, 128);

  return 'unknown';
}

function checkRateLimit(clientKey, now = Date.now()) {
  const maxRequests = Math.max(
    1,
    Number.parseInt(process.env.INFERWAY_RATE_LIMIT_MAX || String(DEFAULT_RATE_LIMIT_MAX), 10) ||
      DEFAULT_RATE_LIMIT_MAX
  );
  const windowMs = Math.max(
    1_000,
    Number.parseInt(
      process.env.INFERWAY_RATE_LIMIT_WINDOW_MS || String(DEFAULT_RATE_LIMIT_WINDOW_MS),
      10
    ) || DEFAULT_RATE_LIMIT_WINDOW_MS
  );

  const cutoff = now - windowMs;
  const existing = rateLimitBuckets.get(clientKey);
  const recent = existing ? existing.filter((ts) => ts > cutoff) : [];

  if (recent.length >= maxRequests) {
    rateLimitBuckets.set(clientKey, recent);
    const retryAfterSec = Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000));
    return { allowed: false, retryAfterSec };
  }

  recent.push(now);
  if (rateLimitBuckets.size >= MAX_RATE_LIMIT_BUCKETS && !rateLimitBuckets.has(clientKey)) {
    const oldestKey = rateLimitBuckets.keys().next().value;
    if (oldestKey !== undefined) rateLimitBuckets.delete(oldestKey);
  }
  rateLimitBuckets.set(clientKey, recent);
  return { allowed: true, retryAfterSec: 0 };
}

function normalizeClientMessages(body) {
  if (!body || typeof body !== 'object') {
    return { error: 'Invalid request payload' };
  }

  let rawMessages;
  if (typeof body.question === 'string') {
    rawMessages = [{ role: 'user', content: body.question }];
  } else if (Array.isArray(body.messages)) {
    rawMessages = body.messages;
  } else {
    return { error: 'Missing question or messages' };
  }

  const sanitized = [];
  let totalChars = 0;

  for (const entry of rawMessages) {
    if (!entry || typeof entry !== 'object') {
      return { error: 'Invalid message entry' };
    }
    const role = typeof entry.role === 'string' ? entry.role.trim().toLowerCase() : '';
    if (role === 'system' || role === 'developer') {
      // Never accept client-supplied system/developer prompts.
      continue;
    }
    if (role !== 'user' && role !== 'assistant') {
      return { error: 'Unsupported message role' };
    }
    if (typeof entry.content !== 'string') {
      return { error: 'Message content must be a string' };
    }
    const content = entry.content.trim();
    if (!content) {
      return { error: 'Message content cannot be empty' };
    }
    if (content.length > MAX_MESSAGE_CHARS) {
      return { error: `Message exceeds ${MAX_MESSAGE_CHARS} characters` };
    }
    totalChars += content.length;
    if (totalChars > MAX_TOTAL_CHARS) {
      return { error: `Conversation exceeds ${MAX_TOTAL_CHARS} characters` };
    }
    sanitized.push({ role, content });
  }

  if (!sanitized.length) {
    return { error: 'Missing user message' };
  }
  if (sanitized.length > MAX_MESSAGES) {
    return { error: `Too many messages (max ${MAX_MESSAGES})` };
  }
  if (sanitized[sanitized.length - 1].role !== 'user') {
    return { error: 'Last message must come from user' };
  }

  return {
    messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...sanitized],
  };
}

export default async (request) => {
  if (request.method !== 'POST') {
    return jsonResponse(405, { error: 'Method not allowed' });
  }

  if (!isRequestOriginAllowed(request)) {
    return jsonResponse(403, { error: 'Forbidden origin' });
  }

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return jsonResponse(503, { error: 'OPENROUTER_API_KEY not configured' });
  }

  const rateLimit = checkRateLimit(getClientIp(request));
  if (!rateLimit.allowed) {
    return jsonResponse(
      429,
      { error: 'Too many requests, please try again later' },
      { 'Retry-After': String(rateLimit.retryAfterSec) }
    );
  }

  let rawBody;
  try {
    rawBody = await request.text();
  } catch {
    return jsonResponse(400, { error: 'Unable to read request body' });
  }
  if (new TextEncoder().encode(rawBody).length > MAX_BODY_BYTES) {
    return jsonResponse(413, { error: 'Request too large' });
  }

  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return jsonResponse(400, { error: 'Invalid JSON' });
  }

  const normalized = normalizeClientMessages(body);
  if (normalized.error) {
    return jsonResponse(400, { error: normalized.error });
  }

  const allowExtendedReply = allowsExtendedReply(normalized.messages);
  try {
    const attempts = [
      { models: [DEFAULT_MODEL, FALLBACK_MODEL] },
      { model: FALLBACK_MODEL },
    ];
    const timeoutSignal = AbortSignal.timeout(UPSTREAM_TIMEOUT_MS);

    for (const [index, modelRequest] of attempts.entries()) {
      const upstream = await fetch(OPENROUTER_CHAT_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'HTTP-Referer': new URL(request.url).origin,
          'X-OpenRouter-Title': 'MapBible',
        },
        body: JSON.stringify({
          ...modelRequest,
          messages: normalized.messages,
          provider: { sort: 'latency' },
          reasoning: { effort: 'none' },
          temperature: 0.4,
          max_tokens: allowExtendedReply ? MAX_COMPLETION_TOKENS : MAX_CONCISE_COMPLETION_TOKENS,
        }),
        signal: timeoutSignal,
      });
      const data = await upstream.json().catch(() => null);
      if (!upstream.ok) {
        if (index === 0 && [408, 429, 500, 502, 503, 504, 529].includes(upstream.status)) {
          continue;
        }
        return jsonResponse(upstream.status >= 500 ? 502 : upstream.status, {
          error: 'Upstream chat service unavailable',
          upstreamStatus: upstream.status,
        });
      }

      const reply = extractReplyText(data);
      if (!reply) {
        console.warn('OpenRouter returned an empty chat completion', {
          model: typeof data?.model === 'string' ? data.model : modelRequest.model || DEFAULT_MODEL,
          finishReason: data?.choices?.[0]?.finish_reason || 'unknown',
          hasReasoning: typeof data?.choices?.[0]?.message?.reasoning === 'string',
        });
        if (index === 0) continue;
        return jsonResponse(502, {
          error: 'Upstream chat service returned an empty reply',
          upstreamStatus: 502,
        });
      }

      const traditionalReply = await convertToTraditionalChinese(reply);
      return jsonResponse(200, {
        reply: allowExtendedReply ? traditionalReply : limitReplyLength(traditionalReply),
        model: typeof data?.model === 'string' ? data.model : modelRequest.model || DEFAULT_MODEL,
      });
    }

    return jsonResponse(502, { error: 'Upstream chat service unavailable' });
  } catch (error) {
    console.error('OpenRouter chat request failed', {
      error: error instanceof Error ? error.name : 'UnknownError',
    });
    return jsonResponse(502, { error: 'Upstream chat request failed' });
  }
};
