let zion3DModulePromise = null;
let activeZionLoadCount = 0;

function setZion3DLoadingState(isLoading) {
    if (typeof document === 'undefined') return;
    const sceneEl = document.getElementById('progressVillageScene');
    const overlay = document.getElementById('zion3DLoadingOverlay');
    const startupLoader = document.getElementById('startupLoader');
    const startupVisible = Boolean(startupLoader && !startupLoader.classList.contains('hidden'));

    if (sceneEl) {
        sceneEl.classList.toggle('is-loading-3d', Boolean(isLoading));
    }
    if (overlay) {
        overlay.hidden = !isLoading || startupVisible;
    }
}

function waitForNextFrame() {
    if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
        return Promise.resolve();
    }
    return new Promise((resolve) => window.requestAnimationFrame(() => resolve()));
}

export async function loadZion3DScene() {
    const sceneEl = typeof document !== 'undefined' ? document.getElementById('progressVillageScene') : null;
    const needsLoadingUI = Boolean(sceneEl && !sceneEl.classList.contains('is-3d-ready'));
    activeZionLoadCount += 1;
    if (needsLoadingUI) {
        setZion3DLoadingState(true);
    }

    try {
        if (!zion3DModulePromise) {
            zion3DModulePromise = import('./zion-3d-scene.js')
                .then((mod) => {
                    if (typeof mod.ensureZion3DScene !== 'function') {
                        throw new Error('Zion 3D scene initializer is unavailable');
                    }
                    return {
                        api: window.mapBibleZion3D || mod,
                        ensure: mod.ensureZion3DScene
                    };
                })
                .catch((error) => {
                    zion3DModulePromise = null;
                    console.error('無法載入 3D 聖城模組：', error);
                    throw error;
                });
        }
        const loaded = await zion3DModulePromise;
        if (loaded.ensure() !== true) {
            throw new Error('Zion 3D scene initialization did not complete');
        }
        await waitForNextFrame();
        if (sceneEl && !sceneEl.classList.contains('is-3d-ready')) {
            throw new Error('Zion 3D scene has not rendered its first frame');
        }
        return loaded.api;
    } finally {
        activeZionLoadCount = Math.max(0, activeZionLoadCount - 1);
        if (activeZionLoadCount === 0) {
            const sceneReady = Boolean(sceneEl?.classList.contains('is-3d-ready'));
            setZion3DLoadingState(!sceneReady);
        }
    }
}

if (typeof window !== 'undefined') {
    window.loadZion3DScene = loadZion3DScene;
}
