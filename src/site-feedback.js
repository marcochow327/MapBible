const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MESSAGES = {
    empty: ['請輸入建議內容。', 'Enter your feedback.'],
    photoType: ['請選擇 JPG、PNG 或 WebP 照片。', 'Choose a JPG, PNG, or WebP photo.'],
    photoSize: ['照片不能大於 5 MiB。', 'The photo must be no larger than 5 MiB.'],
    unavailable: ['此版本尚未啟用建議收件，未送出任何資料。', 'Feedback is not enabled on this deployment. Nothing was sent.'],
    sending: ['正在送出…', 'Submitting…'],
    sent: ['已送出建議，謝謝！', 'Feedback submitted. Thank you!'],
    failed: ['未能確認送出。內容仍保留，請檢查網路後再試。', 'Submission could not be confirmed. Your feedback is still here; check your connection and try again.']
};

const dialog = document.getElementById('siteFeedbackDialog');
const form = document.getElementById('siteFeedbackForm');
const category = document.getElementById('siteFeedbackCategory');
const message = document.getElementById('siteFeedbackMessage');
const photo = document.getElementById('siteFeedbackPhoto');
const status = document.getElementById('siteFeedbackStatus');
const send = document.getElementById('siteFeedbackSend');
const close = document.getElementById('siteFeedbackClose');
const menu = document.getElementById('menuBtn');

function showStatus(key, isError = false) {
    status.textContent = key ? MESSAGES[key][document.documentElement.lang === 'en' ? 1 : 0] : '';
    status.classList.toggle('is-error', isError);
}

document.getElementById('siteFeedbackOpen').addEventListener('click', () => {
    document.getElementById('menuDropdown').classList.add('hidden');
    menu.focus({ preventScroll: true });
    showStatus('');
    dialog.showModal();
});
close.addEventListener('click', () => dialog.close());
dialog.addEventListener('cancel', event => {
    if (send.disabled) event.preventDefault();
});

form.addEventListener('submit', async event => {
    event.preventDefault();
    if (send.disabled) return;

    const text = message.value.trim();
    if (!text) {
        showStatus('empty', true);
        message.focus();
        return;
    }
    const file = photo.files[0];
    if (file && (!PHOTO_TYPES.has(file.type) || file.size === 0 || file.size > MAX_PHOTO_BYTES)) {
        showStatus(file.size > MAX_PHOTO_BYTES ? 'photoSize' : 'photoType', true);
        photo.focus();
        return;
    }

    const body = new FormData(form);
    // Netlify injects this field when it registers the form at deploy time.
    if (body.get('form-name') !== form.name) {
        showStatus('unavailable', true);
        return;
    }
    body.set('message', text);
    if (!file) body.delete('photo');
    const controls = [send, close, category, message, photo];
    for (const control of controls) control.disabled = true;
    showStatus('sending');
    try {
        const response = await fetch(form.action, {
            method: 'POST',
            body,
            signal: AbortSignal.timeout(35_000)
        });
        if (!response.ok) throw new Error(`Feedback submission returned HTTP ${response.status}`);
        form.reset();
        showStatus('sent');
    } catch (error) {
        console.warn('Unable to confirm feedback submission.', error);
        showStatus('failed', true);
    } finally {
        for (const control of controls) control.disabled = false;
        close.focus();
    }
});
