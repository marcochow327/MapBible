import { mountCampaign } from './exodus/Campaign.tsx';
import { loadCampaignSave, loadDifficulty } from './exodus/campaignMeta.ts';
import { loadBattleScript } from './exodus/scriptLoader.ts';

let campaignRender;
let campaignRefresh = () => {};
let isInitialized = false;
let activeCampaignDefinition;
let activeCampaignOptions;
let campaignSession = 0;
const campaignDefinitions = new Map();

function initializeZionBattle() {
    const launch = document.getElementById('zionCampaignLaunch');
    const story = document.getElementById('zionStoryMode');
    const campaign = document.getElementById('zionExodusCampaign');
    const panel = document.getElementById('zionPanelMinigames');
    if (!launch || !story || !campaign || !panel) {
        throw new Error('Zion battle interface is unavailable.');
    }
    if (isInitialized) return { launch, story, campaign, panel };
    isInitialized = true;

    const objectivesButton = document.getElementById('zionMissionObjectivesBtn');
    const objectivesPanel = document.getElementById('zionMissionObjectives');
    function setObjectivesVisibility(visible) {
        if (!objectivesButton || !objectivesPanel) return;
        objectivesPanel.hidden = !visible;
        objectivesButton.classList.toggle('is-active', visible);
        objectivesButton.setAttribute('aria-expanded', String(visible));
    }
    objectivesButton?.addEventListener('click', () => {
        if (objectivesPanel) setObjectivesVisibility(objectivesPanel.hidden);
    });
    document.getElementById('zionMissionObjectivesClose')?.addEventListener('click', () => setObjectivesVisibility(false));

    campaignRefresh = () =>
        campaignRender?.(
            !campaign.hidden && !panel.hidden,
            activeCampaignDefinition,
            campaignSession,
            activeCampaignOptions
        );
    new MutationObserver(campaignRefresh).observe(panel, { attributeFilter: ['hidden'] });
    return { launch, story, campaign, panel };
}

export async function launchZionBattle(battleId = 'exodus_1', options = {}) {
    const { story, campaign, panel } = initializeZionBattle();
    let definition = campaignDefinitions.get(battleId);
    if (!definition) {
        definition = await loadBattleScript(battleId);
        campaignDefinitions.set(battleId, definition);
    }
    const saveResult = options.resumeSave ? loadCampaignSave(battleId) : { status: 'none' };
    activeCampaignOptions = {
        initialSave: saveResult.status === 'ok' ? saveResult.payload : null,
        initialDifficulty: loadDifficulty(),
        saveNotice: saveResult.status === 'incompatible' ? '舊版戰役存檔不相容，已安全重設。' : undefined,
    };
    campaignSession++;
    activeCampaignDefinition = definition;
    story.hidden = true;
    campaign.hidden = false;
    panel.classList.add('is-campaign-active');
    campaignRender ??= mountCampaign(campaign, {
        back() {
            campaign.hidden = true;
            story.hidden = false;
            panel.classList.remove('is-campaign-active');
            window.dispatchEvent(new CustomEvent('mapbible:story-save-updated'));
            campaignRefresh();
        },
        readVerse(reference) {
            if (typeof window.openBibleWithVerse !== 'function') {
                console.error('無法開啟經文：聖經閱讀器未就緒。', reference);
                return false;
            }
            window.setBibleReturnContext?.({
                label: '↩ 返回戰役',
                onReturn: () => {
                    window.changeMode?.('progress');
                    const minigamesBtn = document.querySelector('[data-zion-panel="minigames"]');
                    if (panel.hidden) minigamesBtn?.click();
                    story.hidden = true;
                    campaign.hidden = false;
                    panel.classList.add('is-campaign-active');
                    campaignRefresh();
                }
            });
            window.closeZionPanels?.();
            window.openBibleWithVerse(reference);
            return true;
        }
    });
    campaignRefresh();
}
