const launchButton = document.getElementById('zionCampaignLaunch');
const status = document.getElementById('zionCampaignLoadStatus');

if (launchButton) {
    launchButton.addEventListener('click', async () => {
        const originalLabel = launchButton.textContent;
        launchButton.disabled = true;
        launchButton.textContent = '加載戰場中';
        if (status) {
            status.hidden = true;
            status.textContent = '';
        }

        try {
            const { launchZionBattle } = await import('./turnbased-game.js');
            await launchZionBattle();
            launchButton.disabled = false;
            launchButton.textContent = originalLabel;
        } catch (error) {
            console.error('Unable to load the Zion battle.', error);
            if (status) {
                status.textContent = '戰役載入失敗，請檢查網路後重試。';
                status.hidden = false;
            }
            launchButton.textContent = originalLabel || '重試進入戰役';
            launchButton.disabled = false;
        }
    });
}
