export const FIGURE_SHARE_URL = 'https://mapbible.netlify.app/';

const SHARE_WIDTH = 720;
const SHARE_HEIGHT = 1280;
const SHARE_SCALE = 1.5;
const EXPORT_WIDTH = SHARE_WIDTH * SHARE_SCALE;
const EXPORT_HEIGHT = SHARE_HEIGHT * SHARE_SCALE;
const VIDEO_FPS = 24;
const VIDEO_DURATION_MS = 5000;
const SHARE_POSE_TIMEOUT_MS = 4000;
const CARD = { x: 48, y: 180, width: 624, height: 832, radius: 28 };
const FAVICON_URL = new URL('../asset/favicon.png', import.meta.url).href;
const shareImagePromises = new Map();

function roundedRect(context, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    context.beginPath();
    context.moveTo(x + r, y);
    context.lineTo(x + width - r, y);
    context.quadraticCurveTo(x + width, y, x + width, y + r);
    context.lineTo(x + width, y + height - r);
    context.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    context.lineTo(x + r, y + height);
    context.quadraticCurveTo(x, y + height, x, y + height - r);
    context.lineTo(x, y + r);
    context.quadraticCurveTo(x, y, x + r, y);
    context.closePath();
}

function drawCover(context, image, x, y, width, height) {
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const sourceWidth = width / scale;
    const sourceHeight = height / scale;
    const sourceX = (image.naturalWidth - sourceWidth) / 2;
    const sourceY = (image.naturalHeight - sourceHeight) / 2;
    context.drawImage(
        image,
        sourceX,
        sourceY,
        sourceWidth,
        sourceHeight,
        x,
        y,
        width,
        height
    );
}

function loadImage(src) {
    const cached = shareImagePromises.get(src);
    if (cached) return cached;
    const imagePromise = new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error(`Unable to load share card artwork: ${src}`));
        image.src = src;
    });
    shareImagePromises.set(src, imagePromise);
    imagePromise.catch(() => {
        shareImagePromises.delete(src);
    });
    return imagePromise;
}

export function preloadFigureShareAssets(figureId) {
    return Promise.all([
        loadImage(`/asset/zion3d/cards/${encodeURIComponent(figureId)}.jpg`),
        loadImage(FAVICON_URL)
    ]).then(() => undefined);
}

function drawWrappedText(context, text, x, y, maxWidth, lineHeight, maxLines) {
    const lines = [];
    let line = '';
    for (const character of text) {
        const candidate = line + character;
        if (line && context.measureText(candidate).width > maxWidth) {
            lines.push(line);
            line = character;
        } else {
            line = candidate;
        }
    }
    if (line) lines.push(line);
    const visibleLines = lines.slice(0, maxLines);
    if (lines.length > maxLines) {
        let lastLine = visibleLines[maxLines - 1];
        while (lastLine && context.measureText(`${lastLine}…`).width > maxWidth) {
            lastLine = lastLine.slice(0, -1);
        }
        visibleLines[maxLines - 1] = `${lastLine}…`;
    }
    visibleLines.forEach((value, index) => {
        context.fillText(value, x, y + index * lineHeight);
    });
}

function drawFavicon(context, favicon) {
    const x = 70;
    const y = 1073;
    context.save();
    roundedRect(context, x, y, 132, 132, 16);
    context.clip();
    context.drawImage(favicon, x, y, 132, 132);
    context.restore();

    context.save();
    roundedRect(context, x, y, 132, 132, 16);
    context.strokeStyle = '#76552a';
    context.lineWidth = 5;
    context.stroke();
    context.restore();
}

function drawShareBase(context, artwork, favicon, siteUrl) {
    const background = context.createLinearGradient(0, 0, SHARE_WIDTH, SHARE_HEIGHT);
    background.addColorStop(0, '#17150f');
    background.addColorStop(0.52, '#3a2b17');
    background.addColorStop(1, '#17130d');
    context.fillStyle = background;
    context.fillRect(0, 0, SHARE_WIDTH, SHARE_HEIGHT);

    for (let index = 0; index < 36; index += 1) {
        const x = (index * 167 + 41) % SHARE_WIDTH;
        const y = (index * 239 + 97) % SHARE_HEIGHT;
        context.beginPath();
        context.arc(x, y, index % 4 === 0 ? 2 : 1, 0, Math.PI * 2);
        context.fillStyle = index % 3 === 0
            ? 'rgba(255, 227, 151, 0.8)'
            : 'rgba(255, 244, 208, 0.45)';
        context.fill();
    }

    context.save();
    roundedRect(context, 38, 42, 644, 92, 20);
    context.fillStyle = 'rgba(255, 250, 232, 0.96)';
    context.fill();
    context.fillStyle = '#332719';
    context.font = '700 29px system-ui, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('太好了！我獲得了新的聖經角色。', SHARE_WIDTH / 2, 88);
    context.restore();

    context.save();
    context.shadowColor = 'rgba(0, 0, 0, 0.55)';
    context.shadowBlur = 28;
    context.shadowOffsetY = 12;
    roundedRect(context, CARD.x, CARD.y, CARD.width, CARD.height, CARD.radius);
    context.fillStyle = '#17120b';
    context.fill();
    context.restore();

    context.save();
    roundedRect(context, CARD.x, CARD.y, CARD.width, CARD.height, CARD.radius);
    context.clip();
    drawCover(context, artwork, CARD.x, CARD.y, CARD.width, CARD.height);
    context.restore();

    context.save();
    roundedRect(context, CARD.x, CARD.y, CARD.width, CARD.height, CARD.radius);
    context.strokeStyle = '#f5d477';
    context.lineWidth = 8;
    context.stroke();
    context.restore();

    context.save();
    roundedRect(context, 38, 1038, 644, 202, 20);
    context.fillStyle = '#f7f0df';
    context.fill();
    context.strokeStyle = '#c9a96b';
    context.lineWidth = 2;
    context.stroke();
    context.restore();
    drawFavicon(context, favicon);

    context.save();
    context.textAlign = 'left';
    context.textBaseline = 'alphabetic';
    context.fillStyle = '#352410';
    context.font = '900 33px system-ui, sans-serif';
    context.fillText('聖經地理全集', 226, 1104);
    context.fillStyle = '#5c4a31';
    context.font = '500 16px system-ui, sans-serif';
    drawWrappedText(
        context,
        'MapBible · 探索聖經世界，追蹤先祖與使徒的蹤跡。',
        226,
        1138,
        420,
        23,
        2
    );
    roundedRect(context, 226, 1163, 420, 42, 21);
    context.fillStyle = '#55371c';
    context.fill();
    context.fillStyle = '#fff1cb';
    context.font = '700 17px system-ui, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(siteUrl, 436, 1184);
    context.restore();
}

function drawCardDetails(context, figure) {
    context.save();
    roundedRect(context, CARD.x, CARD.y, CARD.width, CARD.height, CARD.radius);
    context.clip();
    const details = context.createLinearGradient(0, CARD.y + 560, 0, CARD.y + CARD.height);
    details.addColorStop(0, 'rgba(28, 19, 9, 0)');
    details.addColorStop(0.38, 'rgba(28, 19, 9, 0.76)');
    details.addColorStop(1, 'rgba(28, 19, 9, 0.97)');
    context.fillStyle = details;
    context.fillRect(CARD.x, CARD.y + 550, CARD.width, CARD.height - 550);

    roundedRect(context, SHARE_WIDTH / 2 - 92, CARD.y + 38, 184, 44, 22);
    context.fillStyle = 'rgba(239, 195, 87, 0.94)';
    context.fill();
    context.fillStyle = '#4d330d';
    context.font = '800 18px system-ui, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('✨ 新角色解鎖', SHARE_WIDTH / 2, CARD.y + 60);

    context.fillStyle = '#fff6db';
    context.shadowColor = 'rgba(0, 0, 0, 0.7)';
    context.shadowBlur = 5;
    context.textAlign = 'center';
    context.textBaseline = 'alphabetic';
    context.font = '900 39px system-ui, sans-serif';
    context.fillText(`${figure.icon || '👤'} ${figure.name}`, SHARE_WIDTH / 2, CARD.y + 699);
    context.font = '700 22px system-ui, sans-serif';
    context.fillText(figure.title, SHARE_WIDTH / 2, CARD.y + 734);
    context.font = '600 17px system-ui, sans-serif';
    drawWrappedText(context, `「${figure.quote}」`, SHARE_WIDTH / 2, CARD.y + 770, 550, 23, 2);
    context.restore();
}

function waitForSharePose(characterCanvas, pose, signal) {
    return new Promise((resolve, reject) => {
        const view = characterCanvas.ownerDocument.defaultView;
        const Observer = view?.MutationObserver;
        if (!Observer) {
            reject(new Error('Unable to observe the character animation pose.'));
            return;
        }
        if (signal?.aborted) {
            reject(new DOMException('Share capture was cancelled.', 'AbortError'));
            return;
        }

        let timeoutId = 0;
        let observer = null;
        let settled = false;
        const cleanup = () => {
            observer?.disconnect();
            view.clearTimeout(timeoutId);
            signal?.removeEventListener('abort', handleAbort);
        };
        const finish = (error) => {
            if (settled) return;
            settled = true;
            cleanup();
            if (error) reject(error);
            else resolve();
        };
        const checkPose = () => {
            const progress = Number(characterCanvas.dataset.animationProgress);
            if (
                characterCanvas.dataset.animationAction === pose &&
                progress >= 0.25 &&
                progress <= 0.75
            ) {
                finish();
            }
        };
        const handleAbort = () => {
            finish(new DOMException('Share capture was cancelled.', 'AbortError'));
        };

        observer = new Observer(checkPose);
        observer.observe(characterCanvas, {
            attributes: true,
            attributeFilter: ['data-animation-action', 'data-animation-progress']
        });
        timeoutId = view.setTimeout(
            () => finish(),
            SHARE_POSE_TIMEOUT_MS
        );
        signal?.addEventListener('abort', handleAbort, { once: true });
        checkPose();
    });
}

export async function createFigureShareRenderer(figure, characterCanvas, signal) {
    const artworkUrl = `/asset/zion3d/cards/${encodeURIComponent(figure.id)}.jpg`;
    const [artwork, favicon] = await Promise.all([loadImage(artworkUrl), loadImage(FAVICON_URL)]);
    const baseCanvas = document.createElement('canvas');
    baseCanvas.width = EXPORT_WIDTH;
    baseCanvas.height = EXPORT_HEIGHT;
    const baseContext = baseCanvas.getContext('2d');
    if (!baseContext) throw new Error('Unable to create the share card background.');
    baseContext.scale(SHARE_SCALE, SHARE_SCALE);
    drawShareBase(baseContext, artwork, favicon, FIGURE_SHARE_URL);
    shareImagePromises.delete(artworkUrl);

    const canvas = document.createElement('canvas');
    canvas.width = EXPORT_WIDTH;
    canvas.height = EXPORT_HEIGHT;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Unable to create the share card canvas.');

    const renderFrame = () => {
        context.setTransform(1, 0, 0, 1, 0, 0);
        context.clearRect(0, 0, EXPORT_WIDTH, EXPORT_HEIGHT);
        context.drawImage(baseCanvas, 0, 0);
        context.save();
        context.scale(SHARE_SCALE, SHARE_SCALE);
        roundedRect(context, CARD.x, CARD.y, CARD.width, CARD.height, CARD.radius);
        context.clip();
        if (characterCanvas?.width && characterCanvas?.height) {
            context.drawImage(characterCanvas, CARD.x + 14, CARD.y + 300, CARD.width - 28, 500);
        }
        context.restore();
        context.save();
        context.scale(SHARE_SCALE, SHARE_SCALE);
        drawCardDetails(context, figure);
        context.restore();
    };
    await new Promise(resolve => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
    });
    let posterPose = null;
    if (characterCanvas) {
        if (signal?.aborted) throw new DOMException('Share capture was cancelled.', 'AbortError');
        posterPose = figure.props?.length ? 'propLook' : 'wave';
        characterCanvas.dataset.sharePoseRequested = posterPose;
        await waitForSharePose(characterCanvas, posterPose, signal);
    }
    renderFrame();
    const posterBlob = await new Promise((resolve, reject) => {
        canvas.toBlob(blob => {
            if (blob) resolve(blob);
            else reject(new Error('Unable to encode the share card image.'));
        }, 'image/png');
    });
    return { canvas, renderFrame, posterBlob, posterPose };
}

function isAppleMobileDevice() {
    return /iPhone|iPad|iPod/.test(navigator.userAgent)
        || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function canRecordFigureShareVideo() {
    return typeof MediaRecorder === 'function'
        && typeof HTMLCanvasElement !== 'undefined'
        && typeof HTMLCanvasElement.prototype.captureStream === 'function'
        && Boolean(getFigureShareVideoMimeType());
}

export function getFigureShareVideoMimeType() {
    if (typeof MediaRecorder !== 'function') return '';
    const candidates = [
        'video/mp4;codecs="avc1.42E01E"',
        'video/mp4',
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm'
    ];
    const supportedCandidates = isAppleMobileDevice()
        ? candidates.filter(type => type.startsWith('video/mp4'))
        : candidates;
    return supportedCandidates.find(type => MediaRecorder.isTypeSupported(type)) || '';
}

export function recordFigureShareVideo(renderer, signal) {
    if (!canRecordFigureShareVideo()) {
        return Promise.reject(new Error('Video recording is not supported in this browser.'));
    }
    if (signal?.aborted) {
        return Promise.reject(new DOMException('Video recording was cancelled.', 'AbortError'));
    }

    const stream = renderer.canvas.captureStream(VIDEO_FPS);
    const mimeType = getFigureShareVideoMimeType();
    let recorder;
    try {
        recorder = new MediaRecorder(
            stream,
            mimeType ? { mimeType, videoBitsPerSecond: 6_000_000 } : { videoBitsPerSecond: 6_000_000 }
        );
    } catch (error) {
        stream.getTracks().forEach(track => track.stop());
        return Promise.reject(error);
    }

    return new Promise((resolve, reject) => {
        const chunks = [];
        let frameId = 0;
        let stopTimer = 0;
        const cleanup = () => {
            cancelAnimationFrame(frameId);
            window.clearTimeout(stopTimer);
            signal?.removeEventListener('abort', stopRecording);
            stream.getTracks().forEach(track => track.stop());
        };
        const stopRecording = () => {
            if (recorder.state !== 'inactive') recorder.stop();
        };
        const drawFrame = () => {
            if (signal?.aborted || recorder.state !== 'recording') return;
            renderer.renderFrame();
            frameId = requestAnimationFrame(drawFrame);
        };

        recorder.addEventListener('dataavailable', event => {
            if (event.data.size > 0) chunks.push(event.data);
        });
        recorder.addEventListener('error', event => {
            cleanup();
            reject(event.error || new Error('Unable to record the share video.'));
        }, { once: true });
        recorder.addEventListener('stop', () => {
            cleanup();
            if (signal?.aborted) {
                reject(new DOMException('Video recording was cancelled.', 'AbortError'));
                return;
            }
            const type = recorder.mimeType || mimeType || chunks[0]?.type || 'video/webm';
            const blob = new Blob(chunks, { type });
            if (blob.size === 0) {
                reject(new Error('The recorded share video is empty.'));
                return;
            }
            resolve({ blob, mimeType: type });
        }, { once: true });
        signal?.addEventListener('abort', stopRecording, { once: true });

        try {
            recorder.start(250);
            renderer.renderFrame();
            frameId = requestAnimationFrame(drawFrame);
            stopTimer = window.setTimeout(stopRecording, VIDEO_DURATION_MS);
        } catch (error) {
            cleanup();
            reject(error);
        }
    });
}
