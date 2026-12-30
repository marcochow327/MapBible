export const CHAT_SEMANTIC_MODEL_ID = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';

const MAX_EMBEDDING_CACHE_SIZE = 2500;
const TONE_ANCHORS = Object.freeze({
    comfort: '憂慮恐懼、苦難傷痛、孤單無助、心裡沉重疲乏時渴望安慰與平安 | anxiety, grief, suffering, fear, loneliness, seeking comfort and peace',
    grace: '犯罪跌倒、罪疚掙扎、悔改赦免、饒恕原諒與人性軟弱 | sin, moral failure, guilt, repentance, forgiveness, mercy',
    warm: '日常禱告、信心成長、彼此相愛、家庭人際、尋求生活方向與智慧 | daily prayer, faith, love, hope, wisdom, practical Christian living',
    steady: '聖經歷史背景、地理考古、先知預言、律法制度、書卷結構與神學釋經 | biblical history, geography, prophecy, covenant law, book context and theology'
});

let extractorPromise = null;
let toneVectorsPromise = null;
let modelStatus = 'idle';
const embeddingCache = new Map();

function rememberEmbedding(text, vector) {
    if (embeddingCache.size >= MAX_EMBEDDING_CACHE_SIZE) {
        const oldestKey = embeddingCache.keys().next().value;
        if (oldestKey !== undefined) embeddingCache.delete(oldestKey);
    }
    embeddingCache.set(text, vector);
}

export function cosineSimilarity(vecA, vecB) {
    if (!vecA || !vecB || vecA.length !== vecB.length || vecA.length === 0) return 0;
    let dot = 0;
    for (let i = 0; i < vecA.length; i++) {
        dot += vecA[i] * vecB[i];
    }
    return dot;
}

function isMobileOrConstrainedDevice() {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
    const ua = String(navigator.userAgent || '');
    const isMobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
    const isCoarsePointer = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    const isNarrowViewport = typeof window.innerWidth === 'number' && window.innerWidth > 0 && window.innerWidth <= 768;
    const lowMemory = typeof navigator.deviceMemory === 'number' && navigator.deviceMemory <= 4;
    const lowCores = typeof navigator.hardwareConcurrency === 'number'
        && navigator.hardwareConcurrency > 0
        && navigator.hardwareConcurrency <= 4;
    const saveData = Boolean(navigator.connection?.saveData);
    return isMobileUa || isCoarsePointer || isNarrowViewport || lowMemory || lowCores || saveData;
}

async function getExtractor() {
    if (isMobileOrConstrainedDevice()) {
        modelStatus = 'unavailable';
        return null;
    }
    if (!extractorPromise) {
        modelStatus = 'loading';
        extractorPromise = (async () => {
            const { pipeline, env } = await import('@huggingface/transformers');
            env.allowLocalModels = false;
            if (env.backends?.onnx?.wasm) {
                env.backends.onnx.wasm.proxy = true;
                const ortVersion = env.backends.onnx.versions?.web;
                if (!env.backends.onnx.wasm.wasmPaths && ortVersion) {
                    env.backends.onnx.wasm.wasmPaths =
                        `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ortVersion}/dist/`;
                }
            }
            const extractor = await pipeline('feature-extraction', CHAT_SEMANTIC_MODEL_ID, {
                dtype: 'q8'
            });
            modelStatus = 'ready';
            return extractor;
        })().catch(error => {
            modelStatus = 'unavailable';
            extractorPromise = null;
            console.error(`無法載入語意模型 ${CHAT_SEMANTIC_MODEL_ID}：`, error);
            throw error;
        });
    }
    return extractorPromise;
}

async function computeEmbeddings(texts) {
    const cleanTexts = texts.map(text => String(text || '').trim().slice(0, 512));
    const missing = [];
    const missingSet = new Set();

    for (const text of cleanTexts) {
        if (text && !embeddingCache.has(text) && !missingSet.has(text)) {
            missing.push(text);
            missingSet.add(text);
        }
    }

    if (missing.length > 0) {
        const extractor = await getExtractor();
        if (!extractor) return cleanTexts.map(() => null);
        const output = await extractor(missing, { pooling: 'mean', normalize: true });
        const dims = output.dims || [];
        const hiddenSize = dims[dims.length - 1] || 384;
        const data = output.data;

        for (let index = 0; index < missing.length; index++) {
            const start = index * hiddenSize;
            const slice = Float32Array.from(data.subarray(start, start + hiddenSize));
            rememberEmbedding(missing[index], slice);
        }
    }

    return cleanTexts.map(text => (text ? embeddingCache.get(text) || null : null));
}

export async function embedTexts(texts, { timeoutMs = 3200 } = {}) {
    if (!Array.isArray(texts) || texts.length === 0) return [];
    const task = computeEmbeddings(texts);
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
        return task.catch(() => null);
    }

    let timer = null;
    try {
        return await Promise.race([
            task,
            new Promise(resolve => {
                timer = setTimeout(() => resolve(null), timeoutMs);
            })
        ]);
    } catch {
        return null;
    } finally {
        if (timer) clearTimeout(timer);
    }
}

async function getToneAnchorVectors(timeoutMs = 2000) {
    if (!toneVectorsPromise) {
        const entries = Object.entries(TONE_ANCHORS);
        toneVectorsPromise = embedTexts(
            entries.map(([, text]) => text),
            { timeoutMs }
        ).then(vectors => {
            if (!vectors || vectors.some(vec => !vec)) {
                toneVectorsPromise = null;
                return null;
            }
            return Object.fromEntries(entries.map(([key], idx) => [key, vectors[idx]]));
        }).catch(() => {
            toneVectorsPromise = null;
            return null;
        });
    }
    return toneVectorsPromise;
}

export async function classifyTone(question, { timeoutMs = 1800 } = {}) {
    const trimmed = String(question || '').trim();
    if (!trimmed) return null;
    const [anchors, queryVectors] = await Promise.all([
        getToneAnchorVectors(timeoutMs),
        embedTexts([trimmed], { timeoutMs })
    ]);
    const queryVec = queryVectors?.[0];
    if (!anchors || !queryVec) return null;

    let bestTone = 'steady';
    let bestScore = -Infinity;
    const scores = {};
    for (const [tone, anchorVec] of Object.entries(anchors)) {
        const sim = cosineSimilarity(queryVec, anchorVec);
        scores[tone] = sim;
        if (sim > bestScore) {
            bestScore = sim;
            bestTone = tone;
        }
    }
    return { tone: bestTone, score: bestScore, scores };
}

export function warmup() {
    getToneAnchorVectors(30_000).catch(() => {});
}

export function getStatus() {
    return modelStatus;
}

const semanticApi = Object.freeze({
    modelId: CHAT_SEMANTIC_MODEL_ID,
    warmup,
    embedTexts,
    classifyTone,
    cosineSimilarity,
    getStatus
});

globalThis.__MAPBIBLE_CHAT_SEMANTIC__ = semanticApi;

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('mapbible:chat-opened', () => {
        setTimeout(warmup, 0);
    }, { once: true });
}
