// geo.js - 聖經歷史勢力範圍數據

window.geoTimer = null;
let currentGeoIndex = 0;
let isGeoPlaying = true; 

// --- 1. 定義樣式 (確保 renderGeoStage 讀得到) ---
const factionStyles = {
    israel: { color: '#3B82F6', fillColor: '#93C5FD', fillOpacity: 0.6, weight: 3 }, // 藍色
    enemy:  { color: '#EF4444', fillColor: '#FCA5A5', fillOpacity: 0.4, weight: 2 }, // 紅色 (通用)
    enemy2: { color: '#F59E0B', fillColor: '#FDE68A', fillOpacity: 0.4, weight: 2 }, // 橘色 (亞蘭)
    enemy3: { color: '#10B981', fillColor: '#A7F3D0', fillOpacity: 0.4, weight: 2 }, // 綠色 (埃及)
    enemy4: { color: '#8B5CF6', fillColor: '#C4B5FD', fillOpacity: 0.4, weight: 2 }, // 紫色 (巴比倫)
    enemy5: { color: '#EC4899', fillColor: '#FBCFE8', fillOpacity: 0.4, weight: 2 }, // 粉色 (非利士)
    enemy6: { color: '#06B6D4', fillColor: '#A5F3FC', fillOpacity: 0.4, weight: 2 }, // 青色 (腓尼基)
    enemy7: { color: '#78350F', fillColor: '#D97706', fillOpacity: 0.3, weight: 2 }, // 棕色 (以東)
    enemy8: { color: '#4B5563', fillColor: '#9CA3AF', fillOpacity: 0.4, weight: 2 }, // 灰色 (亞述)
    enemy9: { color: '#6366F1', fillColor: '#818CF8', fillOpacity: 0.4, weight: 2 }, // 靛藍 (波斯)
    enemy10:{ color: '#ADFF2F', fillColor: '#EAFFB7', fillOpacity: 0.4, weight: 2 }  // 黃綠 (希臘)
};

// 初始化模式
function initGeoMode() {
    currentGeoIndex = 0;
    isGeoPlaying = true;
    updatePlayPauseUI();
    renderGeoStage(currentGeoIndex);
    startGeoTimer();
}

// 啟動計時器
function startGeoTimer() {
    if (window.geoTimer) clearInterval(window.geoTimer);
    window.geoTimer = setInterval(() => {
        if (isGeoPlaying) {
            currentGeoIndex = (currentGeoIndex + 1) % forcesTimeline.length;
            renderGeoStage(currentGeoIndex);
        }
    }, 5000);
}

function toggleGeoPlay() {
    isGeoPlaying = !isGeoPlaying;
    updatePlayPauseUI();
    if (isGeoPlaying) startGeoTimer();
}

function prevGeoStage() {
    isGeoPlaying = false;
    updatePlayPauseUI();
    currentGeoIndex = (currentGeoIndex - 1 + forcesTimeline.length) % forcesTimeline.length;
    renderGeoStage(currentGeoIndex);
}

function nextGeoStage() {
    isGeoPlaying = false;
    updatePlayPauseUI();
    currentGeoIndex = (currentGeoIndex + 1) % forcesTimeline.length;
    renderGeoStage(currentGeoIndex);
}

// 更新播放按鈕圖示
function updatePlayPauseUI() {
    const playIcon = document.getElementById('playIcon');
    const pauseIcon = document.getElementById('pauseIcon');
    const progress = document.getElementById('timelineProgress');

    if (isGeoPlaying) {
        playIcon.classList.add('hidden');
        pauseIcon.classList.remove('hidden');
        if (progress) progress.style.transition = "width 5s linear";
    } else {
        playIcon.classList.remove('hidden');
        pauseIcon.classList.add('hidden');
        if (progress) progress.style.transition = "width 0.3s ease"; // 暫停時縮短動畫感
    }
}

// 格式化年份顯示
function formatYear(year) {
    if (year < 0) return `BC ${Math.abs(year)}`;
    return `AD ${year}`;
}

// 渲染地理勢力階段
function renderGeoStage(index) {
    const stage = forcesTimeline[index];
    if (!stage) return;
	
	// 使用數據中的年份，如果沒有則給予預設值防止 undefined
    const sYear = stage.startYear || 0;
    const eYear = stage.endYear || sYear;
    
    // --- 1. 時間軸常數 ---
    const HISTORICAL_START = -4004;
    const HISTORICAL_END = 2026;
    const TOTAL_SPAN = HISTORICAL_END - HISTORICAL_START;

    const calculatePercent = (year) => {
        return ((year - HISTORICAL_START) / TOTAL_SPAN) * 100;
    };

    // 計算該時期的起點與終點百分比
    const startPercent = calculatePercent(sYear);
    const endPercent = calculatePercent(eYear);
    const durationPercent = Math.max(endPercent - startPercent, 0.5); // 至少顯示 0.5% 寬度
	
    // --- 2. 更新 UI ---
    const progress = document.getElementById('timelineProgress');
    const indicator = document.getElementById('timelineIndicator');
    
    if (progress) {
        // 優化：讓橙色條「跳」到該時期的位置，並只顯示該時期的長度
        progress.style.transition = "all 0.8s cubic-bezier(0.4, 0, 0.2, 1)";
        progress.style.left = `${startPercent}%`;     // 設置起點
        progress.style.width = `${durationPercent}%`; // 設置寬度
    }

    if (indicator) {
        // A. 瞬間回到該時期的起點
        indicator.style.transition = "none";
        indicator.style.left = `${startPercent}%`;

        // B. 強制瀏覽器重繪，確保 transition: none 先生效
        void indicator.offsetWidth; 

        // C. 開啟 5 秒線性動畫滑向終點
        const playDuration = 5000; 
        indicator.style.transition = `left ${playDuration}ms linear`;
        indicator.style.left = `${endPercent}%`;
    }

    // 更新文字 - 合併時期與年份顯示
    const yearLabel = document.getElementById('timeline-year');
    if (yearLabel) {
        const yearRange = `${formatYear(stage.startYear)} – ${formatYear(stage.endYear)}`;
        const periodText = stage.period || "";
        yearLabel.innerHTML = `
            <div class="flex items-center space-x-2 whitespace-nowrap text-sm sm:text-base">
                <span class="text-amber-500 font-bold">${window.escapeHTML(periodText)}</span>
                <span class="text-white">|</span>
                <span class="text-white font-bold">${yearRange}</span>
            </div>
        `;
    }

    // --- 3. 地圖圖層渲染 (保持原邏輯並優化效能) ---
    if (window.geoLayerGroup) {
        geoLayerGroup.clearLayers();
    } else {
        window.geoLayerGroup = L.featureGroup().addTo(map);
    }

    stage.factions.forEach(f => {
		// 【解決報錯】自動檢查 coordinates 或 coords，若都沒有則跳過
		const p = f.coordinates || f.coords;
		if (!p || p.length < 3) return; 

		const style = factionStyles[f.type] || factionStyles.enemy;
		
		L.polygon(p, style)
			.addTo(geoLayerGroup)
			.bindTooltip(`<div class="font-bold">${f.name}</div>`, { 
				permanent: true, direction: "center", className: "geo-label" 
			});
	});

    // 自動縮放至勢力範圍
    if (geoLayerGroup.getLayers().length > 0) {
		map.flyToBounds(geoLayerGroup.getBounds(), { 
			padding: [40, 40],   // 稍微縮減 padding 讓目標更明確
			duration: 0.3,       // 從 1.5 降到 0.7，速度快一倍以上
			easeLinearity: 0.1,  // 越小越快達到最高速，感覺更乾脆
			animate: true
		});
	}		
}


const forcesTimeline = [
    {
		period: "亞伯拉罕進入迦南",
		startYear: -2091, endYear: -1805,
		factions: [
			{ name: "迦南諸城邦", type: "enemy", coords: [[33.5,35.11],[33.4,35.15],[33.25,35.35],[33.1,35.52],[32.95,35.58],[32.8,35.62],[32.65,35.68],[32.45,35.72],[32.2,35.78],[32.0,35.75],[31.85,35.71],[31.65,35.65],[31.45,35.52],[31.2,35.48],[31.05,35.42],[30.9,35.35],[30.82,35.12],[30.78,34.85],[30.82,34.55],[31.0,34.22],[31.18,34.18],[31.35,34.25],[31.6,34.42],[31.9,34.62],[32.2,34.78],[32.5,34.88],[32.8,34.98],[33.1,35.08],[33.4,35.12],[33.5,35.11]] },
			{ name: "亞伯拉罕家", type: "israel", coords: [[31.65,35.05],[31.68,35.12],[31.7,35.18],[31.65,35.25],[31.58,35.32],[31.48,35.38],[31.35,35.42],[31.22,35.38],[31.12,35.32],[31.05,35.22],[31.02,35.12],[31.05,35.02],[31.12,34.92],[31.25,34.88],[31.42,34.92],[31.55,34.98],[31.65,35.05]] },
			{ name: "埃及", type: "enemy3", coords: [[31.45,29.9],[31.82,31.8],[31.45,33.1],[30.45,33.25],[29.75,32.1],[29.85,29.7],[31.45,29.9]] }
		  ]
	},
    {
		period: "埃及歌珊地的以色列人",
		startYear: -1805, endYear: -1446,
		factions: [
			{ name: "埃及帝國", type: "enemy3", coords: [[31.45,29.9],[31.55,30.3],[31.68,30.8],[31.75,31.3],[31.82,31.8],[31.75,32.3],[31.62,32.7],[31.45,33.1],[31.25,33.3],[31.0,33.45],[30.75,33.4],[30.45,33.25],[30.15,32.95],[29.9,32.55],[29.75,32.1],[29.65,31.5],[29.6,30.8],[29.68,30.2],[29.85,29.7],[30.15,29.35],[30.55,29.15],[30.95,29.25],[31.25,29.55],[31.45,29.9]] },
			{ name: "以色列子民(歌珊)", type: "israel", coords: [[30.75,31.85],[30.85,31.95],[30.98,32.12],[31.08,32.35],[31.12,32.58],[31.08,32.82],[30.95,32.98],[30.78,33.05],[30.58,32.98],[30.42,32.82],[30.35,32.58],[30.38,32.32],[30.48,32.08],[30.62,31.92],[30.75,31.85]] }
		]
	},
	{
		period: "征服迦南：約書亞領軍",
		startYear: -1406, endYear: -1375,
		factions: [
			{ name: "以色列征服區", type: "israel", coords: [[33.25,35.58],[33.15,35.65],[32.95,35.72],[32.75,35.68],[32.45,35.62],[32.15,35.55],[31.85,35.52],[31.65,35.48],[31.35,35.45],[31.15,35.42],[31.05,35.32],[31.15,35.42],[31.4,35.55],[31.7,35.65],[31.95,35.72],[32.2,35.78],[32.45,35.82],[32.7,35.85],[32.95,35.82],[33.15,35.75],[33.25,35.58]] },
			{ name: "迦南殘餘", type: "enemy", coords: [[33.55,35.42],[33.4,35.18],[33.2,35.12],[33.0,35.02],[32.8,34.95],[32.5,34.85],[32.2,34.78],[31.9,34.68],[31.6,34.55],[31.3,34.38],[31.1,34.25],[30.9,34.18],[30.8,34.55],[30.95,35.15],[31.15,35.42],[31.35,35.45],[31.65,35.48],[31.9,35.52],[32.2,35.55],[32.5,35.62],[32.8,35.65],[33.0,35.72],[33.25,35.58],[33.55,35.42]] }
		]	
	},
    {
		period: "大衛與所羅門: 以色列巔峰",
		startYear: -1010, endYear: -931,
		factions: [
			{ name: "以色列聯合王國", type: "israel", coords: [[34.85,36.31],[34.65,36.45],[34.42,36.52],[34.15,36.65],[33.85,36.75],[33.5,36.68],[33.15,36.52],[32.85,36.35],[32.55,36.22],[32.25,36.12],[31.95,36.02],[31.65,35.92],[31.35,35.85],[31.05,35.75],[30.75,35.65],[30.35,35.45],[29.95,35.08],[29.72,34.92],[29.65,34.75],[29.85,34.48],[30.15,34.15],[30.65,34.08],[31.25,34.22],[31.65,34.45],[31.95,34.62],[32.35,34.82],[32.75,34.95],[33.15,35.15],[33.45,35.25],[33.85,35.52],[34.35,35.92],[34.85,36.31]] },
			{ name: "腓尼基", type: "enemy6", coords: [[35.1,35.92],[34.8,35.85],[34.4,35.72],[34.0,35.62],[33.6,35.42],[33.25,35.15],[33.5,35.05],[33.9,35.18],[34.4,35.45],[34.8,35.72],[35.1,35.92]] }
		]
	},
    {
		period: "南北分裂：以色列與猶大",
		startYear: -931, endYear: -722,
		factions: [
			{ name: "北國以色列", type: "israel", coords: [[33.42,35.35],[33.35,35.55],[33.15,35.65],[32.95,35.78],[32.75,35.85],[32.45,35.88],[32.22,35.82],[32.12,35.75],[32.05,35.55],[32.02,35.25],[32.05,34.95],[32.25,34.85],[32.55,34.95],[32.85,35.08],[33.15,35.18],[33.42,35.35]] },
			{ name: "南國猶大", type: "israel", coords: [[32.02,34.95],[32.02,35.25],[32.05,35.55],[31.85,35.62],[31.65,35.68],[31.45,35.62],[31.15,35.52],[30.95,35.35],[30.85,35.05],[31.05,34.85],[31.35,34.75],[31.65,34.82],[31.95,34.88],[32.02,34.95]] },
			{ name: "亞蘭(敘利亞)", type: "enemy2", coords: [[33.85,36.15],[34.25,36.42],[34.65,36.85],[34.15,37.15],[33.65,36.95],[33.25,36.55],[33.45,36.22],[33.85,36.15]] },
			{ name: "非利士五城", type: "enemy5", coords: [[31.95,34.62],[31.75,34.45],[31.55,34.35],[31.25,34.25],[31.05,34.18],[31.12,34.45],[31.35,34.62],[31.65,34.78],[31.95,34.85],[31.95,34.62]] }
		]
	},
    {
		period: "亞述與巴比倫擴張",
		startYear: -722, endYear: -538,
		factions: [
			{ name: "亞述帝國", type: "enemy8", coords: [[37.5,38.0],[37.8,39.5],[37.9,41.0],[37.7,42.5],[37.2,43.8],[36.5,44.8],[35.5,45.5],[34.2,45.8],[33.0,45.5],[32.2,44.8],[31.8,43.5],[31.5,42.0],[31.6,40.5],[31.9,39.0],[32.3,37.5],[32.8,36.2],[33.2,35.5],[33.1,35.3],[32.8,35.2],[32.5,35.15],[32.2,35.1],[31.9,34.8],[32.1,34.7],[32.5,34.8],[33.1,35.0],[33.8,35.3],[34.5,35.7],[35.2,36.2],[36.0,36.8],[36.8,37.4],[37.5,38.0]] },
			{ name: "新巴比倫", type: "enemy4", coords: [[34.5,42.0],[35.0,43.5],[35.4,45.0],[35.2,46.5],[34.5,47.8],[33.5,48.5],[32.2,48.8],[31.0,48.5],[30.2,47.5],[29.8,46.0],[29.7,44.5],[30.1,43.0],[30.8,41.5],[31.6,40.2],[32.5,39.2],[33.5,39.8],[34.2,41.0],[34.5,42.0]] },
			{ name: "猶大殘餘", type: "israel", coords: [[31.95,35.05],[31.98,35.12],[31.99,35.18],[31.95,35.25],[31.88,35.32],[31.78,35.38],[31.65,35.42],[31.52,35.43],[31.38,35.41],[31.25,35.35],[31.15,35.28],[31.10,35.18],[31.08,35.08],[31.12,34.98],[31.18,34.90],[31.28,34.82],[31.40,34.78],[31.55,34.75],[31.70,34.78],[31.82,34.85],[31.90,34.95],[31.95,35.05]] }
		]
	},
    {
		period: "波斯時期：歸回重建",
		startYear: -538, endYear: -400,
		factions: [
			{ name: "猶大省(Yehud)", type: "israel", coords: [[31.95,35.05],[31.98,35.15],[31.92,35.25],[31.82,35.32],[31.7,35.38],[31.55,35.42],[31.35,35.38],[31.2,35.32],[31.12,35.2],[31.15,35.05],[31.22,34.92],[31.35,34.82],[31.55,34.78],[31.75,34.85],[31.9,34.95],[31.95,35.05]] },
			{ name: "波斯帝國", type: "enemy9", coords: [[40.0,30.0],[42.5,45.0],[40.0,60.0],[30.0,65.0],[25.0,55.0],[22.0,40.0],[25.0,32.0],[28.5,30.5],[32.0,31.5],[35.0,33.0],[40.0,30.0]] }
		]
	},
	{
		period: "兩約之間",
		startYear: -400, endYear: -5,
		factions: [
			{ name: "哈斯蒙尼王朝", type: "israel", coords: [[32.85,35.12],[33.15,35.25],[33.35,35.55],[32.95,35.65],[32.65,35.62],[32.35,35.55],[32.15,35.52],[31.85,35.48],[31.55,35.45],[31.35,35.42],[31.15,35.35],[31.05,35.15],[31.12,34.85],[31.35,34.72],[31.65,34.65],[31.95,34.75],[32.25,34.85],[32.55,34.95],[32.85,35.12]] },
			{ name: "塞琉古帝國", type: "enemy10", coords: [[35.5,35.5],[36.5,38.0],[37.5,42.0],[36.0,45.0],[33.0,43.0],[31.0,40.0],[34.0,36.0],[35.5,35.5]] }
		]
	},
	{
		period: "基督傳道與羅馬統治",
		startYear: 6, endYear: 70,
		factions: [
			{ name: "猶太地與加利利", type: "israel", coords: [[33.25,35.58],[33.1,35.65],[32.9,35.68],[32.6,35.62],[32.3,35.58],[32.0,35.55],[31.7,35.52],[31.4,35.48],[31.15,35.42],[31.05,35.25],[31.1,35.05],[31.25,34.92],[31.45,34.88],[31.75,34.92],[32.0,35.02],[32.3,35.15],[32.6,35.28],[32.9,35.42],[33.25,35.58]] },
			{ name: "羅馬行省", type: "enemy", coords: [[33.55,35.42],[33.3,35.32],[33.1,35.22],[32.9,35.15],[32.6,35.02],[32.3,34.92],[32.0,34.85],[31.7,34.78],[31.4,34.72],[31.1,34.62],[30.8,34.38],[30.5,34.35],[30.1,34.25],[29.8,34.15],[30.2,34.05],[30.8,34.25],[31.5,34.48],[32.2,34.75],[32.9,35.05],[33.55,35.42]] },
			{ name: "低加波利", type: "enemy2", coords: [[32.85,35.88],[32.95,36.15],[32.75,36.32],[32.45,36.25],[32.15,36.15],[31.95,35.95],[32.05,35.78],[32.35,35.68],[32.65,35.75],[32.85,35.88]] }
		]
	}
];