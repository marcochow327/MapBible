import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { createMeshoptGLTFLoader } from './meshopt-gltf-loader.js';
import {
    ANIMATED_BONE_NAMES,
    animateCharacterInstance,
    createCharacterAnimationState,
    createCharacterHandRig
} from './character-animation.js';
import {
    HAND_PROP_SPECS,
    PROP_HANDS,
    PROP_REFERENCE_CHARACTER_HEIGHT
} from './props.js';

const CANVAS_W = 320;
const CANVAS_H = 240;
const CHARACTER_PREVIEW_HEIGHT = 1.65;
const CARD_CAMERA_DISTANCE = 3.35;
const UNLOCK_CAMERA_DISTANCE = 4.4;
const CARD_PROP_SCALE = CHARACTER_PREVIEW_HEIGHT / PROP_REFERENCE_CHARACTER_HEIGHT;
const CARD_ROTATION_DRAG_THRESHOLD = 4;
const CARD_ROTATION_RADIANS_PER_WIDTH = Math.PI * 2;

let sharedRenderer = null;
let sharedScene = null;
let sharedCamera = null;
let loader = null;
const templateCache = new Map();
const loadingPromises = new Map();
const propTemplateCache = new Map();
const propLoadingPromises = new Map();
const activeSlots = new Map();
let rafId = 0;
let observer = null;
let lastFrameMs = 0;
let cardPropsEnabled = true;
let propAttachmentHelpersPromise = null;
let updateAttachedPropTransforms = null;

function ensureStage() {
    if (sharedRenderer) return;
    sharedRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    sharedRenderer.setSize(CANVAS_W, CANVAS_H, false);
    sharedRenderer.outputColorSpace = THREE.SRGBColorSpace;
    sharedRenderer.setClearColor(0x000000, 0);

    sharedScene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight(0xeaf4ff, 0x726958, 1.0);
    const ambient = new THREE.AmbientLight(0xfff1df, 0.28 * 15);
    const key = new THREE.DirectionalLight(0xfff1d8, 1.25);
    key.position.set(1.8, 3.2, 2.6);
    const fill = new THREE.DirectionalLight(0xdce9f5, 0.32);
    fill.position.set(-2.1, 1.8, 2.3);
    const rim = new THREE.DirectionalLight(0xffead1, 0.22);
    rim.position.set(-2.0, 2.0, -2.0);
    sharedScene.add(hemi, ambient, key, fill, rim);

    sharedCamera = new THREE.PerspectiveCamera(30, CANVAS_W / CANVAS_H, 0.1, 20);
    sharedCamera.position.set(0, 1.02, CARD_CAMERA_DISTANCE);
    sharedCamera.lookAt(0, 0.92, 0);

    loader = createMeshoptGLTFLoader();
}

function loadCharacterTemplate(figureId) {
    if (templateCache.has(figureId)) return Promise.resolve(templateCache.get(figureId));
    if (loadingPromises.has(figureId)) return loadingPromises.get(figureId);

    ensureStage();
    const promise = new Promise((resolve) => {
        loader.load(
            `/asset/zion3d/characters/${figureId}.glb`,
            (gltf) => {
                templateCache.set(figureId, gltf);
                loadingPromises.delete(figureId);
                resolve(gltf);
            },
            undefined,
            (error) => {
                loadingPromises.delete(figureId);
                console.warn(`Unable to load card model "${figureId}".`, error);
                resolve(null);
            }
        );
    });
    loadingPromises.set(figureId, promise);
    return promise;
}

export async function preloadTcgGlbCharacterAssets(figureIds, onProgress = () => {}, concurrency = 4) {
    if (!Array.isArray(figureIds) || figureIds.length === 0 ||
        figureIds.some(figureId => typeof figureId !== 'string' || !figureId)) {
        throw new Error('A non-empty list of character IDs is required for preload.');
    }
    if (!Number.isInteger(concurrency) || concurrency < 1) {
        throw new Error('Character preload concurrency must be a positive integer.');
    }

    const uniqueFigureIds = [...new Set(figureIds)];
    const failures = [];
    let nextIndex = 0;
    let completed = 0;
    const loadNext = async () => {
        while (nextIndex < uniqueFigureIds.length) {
            const figureId = uniqueFigureIds[nextIndex];
            nextIndex += 1;
            const gltf = await loadCharacterTemplate(figureId);
            if (!gltf || !gltf.parser?.json?.images?.length) {
                failures.push(figureId);
            }
            completed += 1;
            onProgress(completed, uniqueFigureIds.length);
        }
    };

    const workerCount = Math.min(concurrency, uniqueFigureIds.length);
    await Promise.all(Array.from({ length: workerCount }, loadNext));
    if (failures.length > 0) {
        throw new Error(`Character GLB or embedded texture preload failed: ${failures.join(', ')}`);
    }
}

function loadPropTemplate(propId) {
    if (propTemplateCache.has(propId)) return Promise.resolve(propTemplateCache.get(propId));
    if (propLoadingPromises.has(propId)) return propLoadingPromises.get(propId);

    ensureStage();
    const promise = new Promise((resolve) => {
        loader.load(
            `/asset/zion3d/props/${propId}.glb`,
            (gltf) => {
                propTemplateCache.set(propId, gltf);
                propLoadingPromises.delete(propId);
                resolve(gltf);
            },
            undefined,
            (error) => {
                propLoadingPromises.delete(propId);
                console.warn(`Unable to load card prop "${propId}".`, error);
                resolve(null);
            }
        );
    });
    propLoadingPromises.set(propId, promise);
    return promise;
}

function loadPropAttachmentHelpers() {
    if (!propAttachmentHelpersPromise) {
        propAttachmentHelpersPromise = import('./zion-3d-scene.js')
            .then((scene) => {
                if (typeof scene.attachHandPropModel !== 'function' ||
                    typeof scene.updateHandPropTransform !== 'function') {
                    throw new Error('Character prop attachment helpers are unavailable.');
                }
                updateAttachedPropTransforms = scene.updateHandPropTransform;
                return scene.attachHandPropModel;
            })
            .catch((error) => {
                propAttachmentHelpersPromise = null;
                throw error;
            });
    }
    return propAttachmentHelpersPromise;
}

function prepareCharacterInstance(gltf) {
    const cloned = SkeletonUtils.clone(gltf.scene);
    cloned.traverse((node) => {
        if (node.isMesh) {
            node.boundingBox = null;
            node.boundingSphere = null;
        }
    });
    cloned.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(cloned);
    const h = Math.max(box.max.y - box.min.y, 0.5);
    const scale = CHARACTER_PREVIEW_HEIGHT / h;
    cloned.scale.setScalar(scale);
    cloned.position.y = -box.min.y * scale;
    cloned.updateMatrixWorld(true);

    const bones = {};
    cloned.traverse((node) => {
        if (node.isBone) {
            bones[node.name] = node;
            const dotted = node.name.replace(
                /(UpperArm|LowerArm|UpperLeg|LowerLeg|Hand|Foot|Shoulder|Toes)(L|R)$/,
                '$1.$2'
            );
            if (dotted !== node.name && !bones[dotted]) {
                bones[dotted] = node;
            }
        }
    });

    const root = new THREE.Group();
    root.add(cloned);
    const animationState = createCharacterAnimationState(bones);
    const handRig = createCharacterHandRig(bones);
    return {
        root,
        bones,
        normScale: scale,
        propMounts: [],
        ...animationState,
        ...handRig
    };
}

function animateInstance(slot, nowSec, shareElapsed, shareAction) {
    if (!slot.instance) return;
    return animateCharacterInstance(slot.instance, nowSec, {
        animationMode: slot.animationMode,
        figureId: slot.figureId,
        phase: slot.phase,
        pointerX: slot.pointerX,
        shareElapsed,
        hasProps: slot.props.length > 0 && cardPropsEnabled,
        shareAction
    });
}

function attachCardRotationControls(slot) {
    let gesture = null;
    const { canvas } = slot;

    canvas.addEventListener('pointerdown', (event) => {
        if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
        const rect = canvas.getBoundingClientRect();
        if (rect.width <= 0) return;
        slot.suppressClick = false;
        gesture = {
            pointerId: event.pointerId,
            lastX: event.clientX,
            lastY: event.clientY,
            deltaX: 0,
            deltaY: 0,
            width: rect.width,
            moved: false
        };
        canvas.setPointerCapture?.(event.pointerId);
    });

    canvas.addEventListener('pointermove', (event) => {
        if (!gesture || gesture.pointerId !== event.pointerId) return;
        const deltaX = event.clientX - gesture.lastX;
        const deltaY = event.clientY - gesture.lastY;
        gesture.lastX = event.clientX;
        gesture.lastY = event.clientY;
        gesture.deltaX += deltaX;
        gesture.deltaY += deltaY;
        if (!gesture.moved &&
            Math.hypot(gesture.deltaX, gesture.deltaY) >= CARD_ROTATION_DRAG_THRESHOLD) {
            gesture.moved = true;
            canvas.classList.add('is-dragging');
        }
        if (!gesture.moved) return;

        const fullTurn = Math.PI * 2;
        slot.rotationY = (slot.rotationY +
            deltaX * CARD_ROTATION_RADIANS_PER_WIDTH / gesture.width) % fullTurn;
        if (slot.rotationY < 0) slot.rotationY += fullTurn;
        canvas.dataset.rotationY = slot.rotationY.toFixed(3);
    });

    const finishGesture = (event) => {
        if (!gesture || gesture.pointerId !== event.pointerId) return;
        if (gesture.moved) {
            slot.suppressClick = true;
            requestAnimationFrame(() => {
                slot.suppressClick = false;
            });
        }
        canvas.classList.remove('is-dragging');
        gesture = null;
    };
    canvas.addEventListener('pointerup', finishGesture);
    canvas.addEventListener('pointercancel', finishGesture);
    canvas.addEventListener('click', (event) => {
        if (!slot.suppressClick) return;
        slot.suppressClick = false;
        event.preventDefault();
        event.stopPropagation();
    });
}

function createPreviewSlot(canvas, idx, animationMode = 'ambient', onReady = null, onError = null) {
    const figureId = canvas.dataset.figureId;
    if (!figureId) return null;
    const props = canvas.dataset.props ? JSON.parse(canvas.dataset.props) : [];
    if (!Array.isArray(props) || props.some(({ prop, hand }) =>
        typeof prop !== 'string' || !PROP_HANDS.includes(hand)
    )) {
        console.error(`Invalid card prop data for "${figureId}".`);
        return null;
    }
    canvas.width = CANVAS_W;
    canvas.height = CANVAS_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
        console.error(`Unable to create a 2D canvas context for "${figureId}".`);
        return null;
    }
    const slot = {
        figureId,
        canvas,
        ctx,
        props,
        propMounts: [],
        propsLoading: false,
        propsLoaded: false,
        instance: null,
        textureCount: 0,
        loading: false,
        visible: false,
        phase: idx * 0.85,
        pointerX: 0,
        rotationY: 0,
        suppressClick: false,
        animationMode,
        shareStartedAt: null,
        onReady,
        onError
    };
    canvas.dataset.propsVisible = String(cardPropsEnabled);
    const frame = canvas.closest('.tcg-art-frame');
    if (frame) {
        frame.addEventListener('pointermove', (event) => {
            const rect = frame.getBoundingClientRect();
            if (rect.width > 0) {
                slot.pointerX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
            }
        });
        frame.addEventListener('pointerleave', () => {
            slot.pointerX = 0;
        });
    }
    attachCardRotationControls(slot);
    activeSlots.set(canvas, slot);
    return slot;
}

async function loadPreviewProps(slot) {
    if (!slot?.instance || !slot.props.length || slot.propsLoading || slot.propsLoaded || !cardPropsEnabled) {
        return;
    }
    slot.propsLoading = true;
    try {
        const attachHandPropModel = await loadPropAttachmentHelpers();
        for (const { prop, hand } of slot.props) {
            const template = await loadPropTemplate(prop);
            if (!template) continue;
            const mount = attachHandPropModel(slot.instance, prop, template, hand, CARD_PROP_SCALE);
            if (!mount) continue;
            mount.visible = cardPropsEnabled;
            slot.propMounts.push(mount);
            slot.instance.holdingProps = slot.instance.holdingProps || [];
            slot.instance.holdingProps.push({ hand, spec: HAND_PROP_SPECS[prop] });
        }
        slot.propsLoaded = true;
        slot.canvas.dataset.propsReady = String(slot.propMounts.length);
    } catch (error) {
        console.error(`Unable to attach card props for "${slot.figureId}".`, error);
    } finally {
        slot.propsLoading = false;
        slot.canvas.dataset.propsVisible = String(cardPropsEnabled);
    }
}

function loadPreviewSlot(slot) {
    if (!slot || slot.loading || slot.instance) return;
    slot.loading = true;
    Promise.resolve()
        .then(async () => {
            const gltf = await loadCharacterTemplate(slot.figureId);
            slot.loading = false;
            if (!gltf || !slot.canvas.isConnected) {
                activeSlots.delete(slot.canvas);
                if (!gltf && slot.canvas.isConnected) {
                    slot.onError?.(new Error(`Unable to load card model "${slot.figureId}".`));
                }
                return;
            }
            slot.textureCount = gltf.parser?.json?.images?.length || 0;
            if (slot.textureCount === 0) {
                throw new Error(`Character model "${slot.figureId}" contains no embedded textures.`);
            }
            slot.instance = prepareCharacterInstance(gltf);
            if (cardPropsEnabled) await loadPreviewProps(slot);
            if (!slot.canvas.isConnected) {
                activeSlots.delete(slot.canvas);
                return;
            }
            if (!rafId) rafId = requestAnimationFrame(tick);
        })
        .catch((error) => {
            slot.loading = false;
            activeSlots.delete(slot.canvas);
            console.error(`Unable to initialize or prepare card model "${slot.figureId}".`, error);
            if (slot.canvas.isConnected) slot.onError?.(error);
        });
}

function tick(nowMs) {
    rafId = requestAnimationFrame(tick);
    if (nowMs - lastFrameMs < 42) return; // ~24 fps
    lastFrameMs = nowMs;

    const nowSec = nowMs * 0.001;
    let anyVisible = false;
    for (const [canvas, slot] of activeSlots) {
        if (!canvas.isConnected) {
            activeSlots.delete(canvas);
            continue;
        }
        const shareAction = canvas.dataset.sharePoseRequested;
        const captureRequested = Boolean(shareAction);
        if (!captureRequested) slot.shareStartedAt = null;
        if ((!slot.visible && !captureRequested) || !slot.instance) continue;
        anyVisible = true;
        if (captureRequested && slot.shareStartedAt === null) slot.shareStartedAt = nowSec;
        const cue = animateInstance(
            slot,
            nowSec,
            captureRequested ? nowSec - slot.shareStartedAt : undefined,
            shareAction
        );
        slot.instance.root.rotation.y += slot.rotationY;
        if (captureRequested) {
            slot.canvas.dataset.animationAction = cue.action;
            slot.canvas.dataset.animationProgress = cue.progress.toFixed(3);
        }
        sharedScene.add(slot.instance.root);
        if (slot.propMounts.length) updateAttachedPropTransforms?.(slot.instance);
        sharedCamera.position.z = slot.animationMode === 'reveal'
            ? UNLOCK_CAMERA_DISTANCE
            : CARD_CAMERA_DISTANCE;
        sharedCamera.lookAt(0, 0.92, 0);
        sharedRenderer.render(sharedScene, sharedCamera);
        sharedScene.remove(slot.instance.root);

        const ctx = slot.ctx;
        if (ctx) {
            ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
            ctx.drawImage(sharedRenderer.domElement, 0, 0, CANVAS_W, CANVAS_H);
        }
        if (!slot.canvas.classList.contains('is-ready')) {
            slot.canvas.dataset.texturesReady = String(slot.textureCount);
            slot.canvas.classList.add('is-ready');
            slot.onReady?.();
        }
    }

    if (!anyVisible && activeSlots.size === 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
    }
}

export function mountTcgGlbPreviews(grid) {
    if (!grid || typeof IntersectionObserver === 'undefined') return;

    for (const [canvas, slot] of activeSlots) {
        if (slot.animationMode !== 'reveal') activeSlots.delete(canvas);
    }
    if (observer) observer.disconnect();

    observer = new IntersectionObserver(
        (entries) => {
            for (const entry of entries) {
                const slot = activeSlots.get(entry.target);
                if (!slot) continue;
                slot.visible = entry.isIntersecting;
                if (slot.visible) {
                    if (slot.instance) {
                        if (cardPropsEnabled) void loadPreviewProps(slot);
                    } else {
                        loadPreviewSlot(slot);
                    }
                }
            }
        },
        { root: grid.closest('.progress-modal-body') || null, rootMargin: '120px' }
    );

    const canvases = grid.querySelectorAll('canvas.tcg-glb-canvas[data-figure-id]');
    canvases.forEach((canvas, idx) => {
        if (!createPreviewSlot(canvas, idx)) return;
        observer.observe(canvas);
    });

    if (!rafId && activeSlots.size > 0) {
        rafId = requestAnimationFrame(tick);
    }
}

export function mountTcgGlbRevealPreview(canvas, onReady, onError) {
    if (!canvas?.dataset?.figureId) {
        throw new Error('A character ID is required to mount the unlock preview.');
    }
    ensureStage();
    const slot = createPreviewSlot(canvas, activeSlots.size, 'reveal', onReady, onError);
    if (!slot) throw new Error(`Unable to mount the unlock preview for "${canvas.dataset.figureId}".`);
    slot.visible = true;
    loadPreviewSlot(slot);
    if (!rafId) rafId = requestAnimationFrame(tick);

    return () => {
        activeSlots.delete(canvas);
        if (activeSlots.size === 0 && rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
        }
    };
}

export function setTcgGlbPropsEnabled(enabled) {
    cardPropsEnabled = Boolean(enabled);
    for (const slot of activeSlots.values()) {
        slot.canvas.dataset.propsVisible = String(cardPropsEnabled);
        slot.propMounts.forEach(mount => {
            mount.visible = cardPropsEnabled;
        });
        if (cardPropsEnabled && slot.visible && slot.instance) {
            void loadPreviewProps(slot);
        }
    }
}
