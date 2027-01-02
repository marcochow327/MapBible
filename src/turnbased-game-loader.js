import {
    clearCampaignSave,
    loadCampaignSave,
    loadDifficulty,
    saveDifficulty,
} from './exodus/campaignMeta.ts';

function refreshStorySaveControls() {
    const launchBtn = document.getElementById('zionCampaignLaunch');
    if (!launchBtn) return;
    const cardBody = launchBtn.closest('.zion-story-card-body');
    const status = cardBody?.querySelector('[data-campaign-load-status]');
    const saveResult = loadCampaignSave('exodus_1');
    let resumeBtn = document.getElementById('zionCampaignResume');

    if (saveResult.status === 'incompatible') {
        if (status) {
            status.textContent = '舊版戰役存檔不相容，已安全重設。';
            status.hidden = false;
        }
        resumeBtn?.remove();
        return;
    }

    if (saveResult.status === 'ok') {
        if (!resumeBtn) {
            resumeBtn = document.createElement('button');
            resumeBtn.id = 'zionCampaignResume';
            resumeBtn.type = 'button';
            resumeBtn.className = 'progress-minigame-next is-resume';
            launchBtn.parentElement?.insertBefore(resumeBtn, launchBtn);
            resumeBtn.addEventListener('click', () => startBattle(launchBtn, true));
        }
        resumeBtn.textContent = `繼續戰役（第 ${saveResult.payload.state.turn} 回合）`;
        resumeBtn.hidden = false;
    } else {
        resumeBtn?.remove();
    }
}

async function startBattle(launchButton, resumeSave = false) {
    const status = launchButton.closest('.zion-story-card')?.querySelector('[data-campaign-load-status]');
    const originalLabel = launchButton.textContent;
    launchButton.disabled = true;
    launchButton.textContent = '加載戰場中';
    if (status) {
        status.hidden = true;
        status.textContent = '';
    }

    try {
        const { launchZionBattle } = await import('./turnbased-game.js');
        const battleId = launchButton.dataset.campaignBattleId || 'exodus_1';
        if (!resumeSave) clearCampaignSave(battleId);
        await launchZionBattle(battleId, { resumeSave });
        launchButton.disabled = false;
        launchButton.textContent = originalLabel;
        refreshStorySaveControls();
    } catch (error) {
        console.error('Unable to load the Zion battle.', error);
        if (status) {
            status.textContent = '戰役載入失敗，請檢查網路後重試。';
            status.hidden = false;
        }
        launchButton.textContent = originalLabel || '重試進入戰役';
        launchButton.disabled = false;
    }
}

function initStoryModeControls() {
    document.querySelectorAll('[data-campaign-battle-id]').forEach((launchButton) => {
        launchButton.addEventListener('click', () => startBattle(launchButton, false));
    });

    document.querySelectorAll('[data-story-verse-ref]').forEach((verseBtn) => {
        verseBtn.addEventListener('click', () => {
            const ref = verseBtn.getAttribute('data-story-verse-ref');
            if (!ref || typeof window.openBibleWithVerse !== 'function') return;
            window.setBibleReturnContext?.({
                label: '↩ 返回故事模式',
                onReturn: () => {
                    window.changeMode?.('progress');
                    const panel = document.getElementById('zionPanelMinigames');
                    if (panel?.hidden) {
                        document.querySelector('[data-zion-panel="minigames"]')?.click();
                    }
                }
            });
            window.closeZionPanels?.();
            window.openBibleWithVerse(ref);
        });
    });

    const story = document.getElementById('zionStoryMode');
    if (story && !document.getElementById('zionStoryDifficultySelect')) {
        const bar = document.createElement('div');
        bar.className = 'zion-story-difficulty-bar';
        bar.innerHTML =
            '<label for="zionStoryDifficultySelect">難度設定：</label>' +
            '<select id="zionStoryDifficultySelect" aria-label="戰役難度">' +
            '<option value="story">故事（失敗可階段重試）</option>' +
            '<option value="standard">標準（預設）</option>' +
            '<option value="challenge">挑戰</option>' +
            '</select>';
        const select = bar.querySelector('#zionStoryDifficultySelect');
        if (select instanceof HTMLSelectElement) {
            select.value = loadDifficulty();
            select.addEventListener('change', () => {
                saveDifficulty(select.value);
            });
        }
        const heading = story.querySelector('.zion-story-heading');
        if (heading && heading.nextSibling) story.insertBefore(bar, heading.nextSibling);
    }

    refreshStorySaveControls();
    window.addEventListener('mapbible:story-save-updated', refreshStorySaveControls);
}

initStoryModeControls();
