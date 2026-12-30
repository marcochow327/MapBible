const DEFAULT_MODEL = 'qwen/qwen4-35b-a3b';
const ALLOWED_MODELS = new Set([
  'qwen/qwen4-35b-a3b',
  'deepseek/deepseek-v4.1-flash-1017',
]);

export default async (request) => {
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const apiKey = process.env.INFERWAY_API_KEY;
  if (!apiKey) {
    return new Response(JSON.stringify({ error: 'INFERWAY_API_KEY not configured' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const model = ALLOWED_MODELS.has(body?.model) ? body.model : DEFAULT_MODEL;
  const messages = Array.isArray(body?.messages) ? body.messages : [];
  if (!messages.length) {
    return new Response(JSON.stringify({ error: 'Missing messages' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const baseUrl = process.env.INFERWAY_BASE_URL || 'https://api.inferway.ai/v1/chat/completions';
  try {
    const upstream = await fetch(baseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.4,
        max_tokens: 700,
      }),
    });
    const data = await upstream.json();
    if (!upstream.ok) {
      return new Response(JSON.stringify({ error: data?.error?.message || 'Upstream error' }), {
        status: upstream.status,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    const reply = data?.choices?.[0]?.message?.content?.trim() || '';
    return new Response(JSON.stringify({ reply, model }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err?.message || 'Fetch failed' }), {
      status: 502,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
