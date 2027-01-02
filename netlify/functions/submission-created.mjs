function sheetText(value) {
    return /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value;
}

const CATEGORIES = new Set(['', 'zion', 'map', 'journey', 'geo', 'family', 'bio', 'bible']);

function getPhotoUrl(photo) {
    const value = typeof photo === 'string' ? photo : photo?.url;
    if (typeof value !== 'string' || value.length > 4096 || /\s/.test(value) ||
        !/^https:\/\//i.test(value)) return null;
    const url = URL.parse(value);
    return url && !url.username && !url.password && url.pathname !== '/' ? value : null;
}

async function resolvePhotoUrl(id, photo) {
    if (photo == null || photo === '') return '';
    const directUrl = getPhotoUrl(photo);
    if (directUrl) return directUrl;

    const accessToken = process.env.MAPBIBLE_NETLIFY_FORMS_TOKEN;
    if (!accessToken) throw new Error('Feedback photo lookup is not configured (MAPBIBLE_NETLIFY_FORMS_TOKEN)');

    let response;
    try {
        response = await fetch(`https://api.netlify.com/api/v1/submissions/${id}`, {
            headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
            redirect: 'error',
            signal: AbortSignal.timeout(5000)
        });
    } catch {
        throw new Error('Could not reach the Netlify Forms API for feedback photo lookup');
    }
    if (!response.ok) throw new Error(`Netlify feedback photo lookup returned HTTP ${response.status}`);

    let result;
    try {
        result = await response.json();
    } catch {
        throw new Error('Netlify feedback photo lookup did not return JSON');
    }
    const submission = Array.isArray(result) ? result.find(entry => entry?.id === id) : result;
    const photoUrl = submission?.id === id ? getPhotoUrl(submission.data?.photo) : null;
    if (!photoUrl) throw new Error('Netlify feedback photo lookup did not return an HTTPS upload URL');
    return photoUrl;
}

export default async function handler(request) {
    if (request.method !== 'POST') return new Response(null, { status: 405 });

    const { payload } = await request.json();
    if (typeof payload?.form_name !== 'string') throw new Error('Missing Netlify form name');
    if (payload.form_name !== 'site-feedback') return new Response(null, { status: 204 });

    const { id, created_at: createdAt, data } = payload;
    const { message, photo = '', category = '' } = data ?? {};
    const invalidFields = [];
    if (typeof id !== 'string' || !/^[a-z0-9_-]{1,128}$/i.test(id)) invalidFields.push('id');
    if (typeof createdAt !== 'string' || !Number.isFinite(Date.parse(createdAt))) invalidFields.push('created_at');
    if (typeof message !== 'string' || !message.trim() || message.length > 2000) invalidFields.push('message');
    if (!CATEGORIES.has(category)) invalidFields.push('category');
    if (invalidFields.length) {
        throw new Error(`Invalid Netlify feedback submission (${invalidFields.join(', ')})`);
    }

    const endpoint = process.env.MAPBIBLE_FEEDBACK_SCRIPT_URL;
    const token = process.env.MAPBIBLE_FEEDBACK_TOKEN;
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[a-z0-9_-]+\/exec$/i.test(endpoint ?? '') ||
        !token || token.length < 32) {
        throw new Error('Feedback spreadsheet sync is not configured');
    }

    const photoUrl = await resolvePhotoUrl(id, photo);
    let response;
    try {
        response = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token, row: [createdAt, sheetText(message), photoUrl, category, id] }),
            signal: AbortSignal.timeout(15000)
        });
    } catch {
        throw new Error('Could not reach the feedback Apps Script');
    }
    if (!response.ok) throw new Error(`Feedback Apps Script returned HTTP ${response.status}`);

    let result;
    try {
        result = await response.json();
    } catch {
        throw new Error('Feedback Apps Script did not return JSON');
    }
    if (result?.ok !== true) {
        throw new Error(`Feedback Apps Script rejected the write (${result?.error || 'unknown_error'})`);
    }
    return new Response(null, { status: 204 });
}
