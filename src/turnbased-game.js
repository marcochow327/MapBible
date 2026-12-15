import { mountCampaign } from './exodus/Campaign.tsx';
import { loadBattleScript } from './exodus/scriptLoader.ts';

let campaignRender;
let campaignRefresh = () => {};
let isInitialized = false;
let campaignDefinition;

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

    campaignRefresh = () => campaignRender?.(!campaign.hidden && !panel.hidden);
    new MutationObserver(campaignRefresh).observe(panel, { attributeFilter: ['hidden'] });
    return { launch, story, campaign, panel };
}

export async function launchZionBattle() {
    const { story, campaign, panel } = initializeZionBattle();
    campaignDefinition ??= await loadBattleScript('exodus_1');
    story.hidden = true;
    campaign.hidden = false;
    panel.classList.add('is-campaign-active');
    campaignRender ??= mountCampaign(campaign, {
        back() {
            campaign.hidden = true;
            story.hidden = false;
            panel.classList.remove('is-campaign-active');
            window.closeZionPanels?.();
            if (typeof window.mapBibleZion3D?.transitionToMap === 'function') {
                window.mapBibleZion3D.transitionToMap();
            } else {
                window.changeMode?.('default');
            }
            campaignRefresh();
        },
        readVerse(reference) {
            if (typeof window.openBibleWithVerse !== 'function') {
                console.error('無法開啟經文：聖經閱讀器未就緒。', reference);
                return false;
            }
            window.closeZionPanels?.();
            window.openBibleWithVerse(reference);
            return true;
        }
    }, campaignDefinition);
    campaignRefresh();
}
