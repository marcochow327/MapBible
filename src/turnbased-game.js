import { mountCampaign } from './exodus/Campaign.tsx';

function initializeZionBattle() {
    const launch = document.getElementById('zionCampaignLaunch');
    const story = document.getElementById('zionStoryMode');
    const campaign = document.getElementById('zionExodusCampaign');
    const panel = document.getElementById('zionPanelMinigames');
    if (!launch || !story || !campaign || !panel) return;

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

    let render;
    const refresh = () => render?.(!campaign.hidden && !panel.hidden);
    new MutationObserver(refresh).observe(panel, { attributeFilter: ['hidden'] });
    launch.addEventListener('click', () => {
        story.hidden = true;
        campaign.hidden = false;
        panel.classList.add('is-campaign-active');
        render ??= mountCampaign(campaign, {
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
                refresh();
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
        });
        refresh();
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeZionBattle, { once: true });
} else {
    initializeZionBattle();
}
