let activeJourneyData = [];
let categoryOrder = [];
let currentPointIndex = 0;
if (typeof window.journeyLayers === 'undefined') {window.journeyLayers = [];}

function parseJourneyYear(period, history, journeyId) {
    const eraMatch = String(history || '').match(
        /\b(BC|BCE|AD|CE)\s*(-?\d+)\b|\b(-?\d+)\s*(BC|BCE|AD|CE)\b/i
    );
    if (eraMatch) {
        const era = (eraMatch[1] || eraMatch[4]).toUpperCase();
        const year = Math.abs(Number.parseInt(eraMatch[2] || eraMatch[3], 10));
        if (Number.isFinite(year) && year !== 0) {
            return era === 'BC' || era === 'BCE' ? -year : year;
        }
    }

    const periodYear = Number.parseInt(period, 10);
    if (!Number.isFinite(periodYear) || periodYear === 0) return null;
    return journeyId === 'adam' ? -Math.abs(periodYear) : periodYear;
}

function buildJourneyDataMap(csvRows) {
    journeyDataMap = {};
    categoryOrder = []; // 每次解析前清空，確保順序從 CSV 第一列開始計算

    csvRows.forEach(row => {
        const id = (row.names || row.id || '').trim().toLowerCase();
        if (!id) return;

        // --- 關鍵：填充 categoryOrder ---
        const cat = row.category || '其他';
        if (!categoryOrder.includes(cat)) {
            categoryOrder.push(cat); 
        }
        // ------------------------------

        if (!journeyDataMap[id]) {
            journeyDataMap[id] = {
                id: id,
                title: row.name || '未命名旅程',
                emoji: row.emoji || '🚶',
                category: cat,
                points: []
            };
        }

        // 4. 解析座標並加入防呆
        const lat = parseFloat(row.lat);
        const lng = parseFloat(row.lng);

        // 如果經緯度任一項解析出來不是數字 (NaN)，就跳過這個點
        if (isNaN(lat) || isNaN(lng)) {
            return;
        }

        const point = {
            name: row.locations || row.name || '未知地點',
            en: row.en || '',
            year: parseJourneyYear(row.period, row.history, id),
            pos: [lat, lng], // 確保這裡一定有值
            history: row.history || '',
            verse: {
                text: row.verse_text || '',
                ref: row.verse_ref || ''
            }
        };

        // 最後確認 point.pos 存在且有值才 push
        if (point.pos && !isNaN(point.pos[0])) {
            journeyDataMap[id].points.push(point);
        }
    });
}

// 取代原本所有 getXXXData() 的統一取資料函數
function getJourneyData(id) {
    if (!id) return null;
    const key = id.toString().toLowerCase().trim(); // 強制轉字串並去空白
    return journeyDataMap[key] || null;
}

/**
 * @param {string} id - 旅程 ID
 * @param {object} mapInstance - Leaflet 地圖實例
 * @param {array} layersFromApp - 圖層陣列
 * @param {number} startIndex - (新增) 從第幾個點開始，預設為 0
 */
function startJourney(id, mapInstance, layersFromApp, startIndex = 0) {
    // 1. 強制清理舊有殘留 (計時器、標記等)
    if (typeof clearJourney === 'function') {
        clearJourney();
    } else {
        (layersFromApp || window.journeyLayers || []).forEach(l => {
            if (mapInstance && mapInstance.hasLayer(l)) mapInstance.removeLayer(l);
        });
        window.journeyLayers = [];
    }
	  
    // 2. 獲取數據
    const journeyPackage = getJourneyData(id);
    if (!journeyPackage || !journeyPackage.points || journeyPackage.points.length === 0) {
        console.error(`旅程 ID "${id}" 找不到資料或點位清單為空`);
        return; 
    }
    
    // --- 更新全域變數 ---
    activeJourneyData = journeyPackage.points;
    const requestedIndex = Number.parseInt(startIndex, 10);
    currentPointIndex = Number.isInteger(requestedIndex) && requestedIndex >= 0 && requestedIndex < activeJourneyData.length
        ? requestedIndex
        : 0;
    currentJourneyId = id; 
    mode = 'journey';

    const pathData = activeJourneyData;
    const journeyName = journeyPackage.title; 

    // 獲取目前目標站點的數據
    const loc = activeJourneyData[currentPointIndex];

    if (!loc) {
        console.error("無法獲取當前站點資料");
        return;
    }

    // --- 核心修改 2：同步 UI 計數器 (顯示 5 / 14) ---
    const counterEl = document.getElementById('journeyCounter');
    if (counterEl) {
        counterEl.innerText = `${currentPointIndex + 1} / ${pathData.length}`;
    }

    // 3. 更新 Timeline 背景與指標位置
    if (typeof updateTimeline === 'function') {
        updateTimeline(pathData, journeyName, loc.year, currentPointIndex); 
    }
    
    // 4. 執行地圖路徑渲染
    renderJourney(mapInstance, window.journeyLayers, pathData);

    // 5. 建立小人標記：直接定點在 loc.pos (目前選定的站點)
    const walker = L.marker(loc.pos, { 
        icon: L.divIcon({ 
            className: 'walking-person', 
            html: `<div class="walker-container"><div class="walker-body" style="font-size: 30px;">🚶</div></div>`, 
            iconSize: [30, 30], iconAnchor: [15, 30] 
        }),
        zIndexOffset: 1000 
    }).addTo(mapInstance);
    
    if (Array.isArray(layersFromApp)) {
        layersFromApp.push(walker);
    } else {
        window.journeyLayers.push(walker);
    }
    window.currentWalker = walker;

    // 6. 地圖視角縮放：縮放到包含路徑的範圍
    mapInstance.fitBounds(L.polyline(pathData.map(p => p.pos)).getBounds(), { 
        padding: [50, 50], animate: true 
    });

    // --- 核心修改 3：立即顯示該站點資訊 ---
    if (window.walkTimeout) clearTimeout(window.walkTimeout);

    setTimeout(() => {
        // 使用你要求的邏輯：更新小人狀態與 Popup
        if (typeof showInfo === 'function') {
            showInfo(loc); 
        }
        
        const sidebar = document.getElementById('sidebar');
        if (sidebar) sidebar.classList.add('open');

        // 啟動行走動畫（從目前站點開始，如果是最後一站則自動停止）
        moveWalkerConstantSpeed(currentPointIndex, pathData, walker, mapInstance);
    }, 800);

    // 7. UI 控制
    if (typeof toggleMenu === 'function') toggleMenu(false);
    const nav = document.getElementById('journeyNav');
    if (nav) {
        nav.classList.remove('hidden');
        nav.style.display = 'flex';
    }
}


/**
 * 渲染旅程：管理線條與點
 */
function renderJourney(mapInstance, targetLayers, pathData) {
    if (!pathData || pathData.length === 0) return;

    const latlngs = pathData.map(p => p.pos);

    // A. 繪製路徑線與箭頭
    const mainPolyline = drawJourneyPath(mapInstance, latlngs, targetLayers);

    // B. 繪製圓點標記
    drawJourneyMarkers(mapInstance, pathData, targetLayers);

    // C. 自動縮放視野
    if (mainPolyline) {
        mapInstance.fitBounds(mainPolyline.getBounds(), { padding: [50, 50], maxZoom: 10 });
    }
}

function drawJourneyPath(map, latlngs, layers) {
    const target = layers || window.journeyLayers;

    // 1. 繪製虛線
    const polyline = L.polyline(latlngs, { 
        color: '#92400e', weight: 3, dashArray: '8, 12', opacity: 0.6 
    }).addTo(map);
    target.push(polyline); // 掛鉤

    // 2. 繪製箭頭
    for (let i = 0; i < latlngs.length - 1; i++) {
        const midPoint = [(latlngs[i][0] + latlngs[i+1][0]) / 2, (latlngs[i][1] + latlngs[i+1][1]) / 2];
        const angle = getAngle(latlngs[i], latlngs[i+1]);
        const arrow = L.marker(midPoint, {
            icon: L.divIcon({
                className: 'arrow-icon',
                html: `<div style="transform: rotate(${angle}deg); color: #b45309; font-size: 10px;">➤</div>`,
                iconSize: [20, 20], iconAnchor: [10, 10]
            }),
            interactive: false
        }).addTo(map);
        target.push(arrow); // 掛鉤
    }
    return polyline;
}

function drawJourneyMarkers(map, pathData, layers) {
    const target = layers || window.journeyLayers;

    pathData.forEach((p, index) => {
        const markerRadius = (index === 0) ? 6 : 4.5;
        const dot = L.circleMarker(p.pos, { 
            radius: markerRadius, color: '#78350f', fillColor: '#fff', 
            fillOpacity: 1, weight: 2, className: 'journey-dot' 
        }).addTo(map);

        const label = document.createElement('span');
        label.textContent = p.name;
        dot.bindTooltip(label, { 
            permanent: true, direction: 'bottom', className: 'main-loc-label', 
            offset: [0, 10], opacity: 0.9 
        });

        dot.on('click', (e) => { 
			L.DomEvent.stopPropagation(e); 
			
			// --- 新增：更新全域的當前索引 ---
			if (typeof window.cancelWalkerAnimation === 'function') window.cancelWalkerAnimation();
			currentPointIndex = index; 
			if (window.currentWalker) window.currentWalker.setLatLng(p.pos);
			// ----------------------------

			if (typeof focusLocation === 'function') {
				focusLocation(p);
			} else {
				map.flyTo(p.pos, 10);
			}

			showInfo(p);
			updateNavUI(); // 此時 updateNavUI 會讀取到最新的 currentPointIndex
		});

        target.push(dot); // 掛鉤
    });
}

// 全域變數，用來記錄動畫狀態，方便取消
let animationId = null;
let walkerPlayback = null;
let journeyIsPlaying = false;
const WALKER_SEGMENT_DURATION_MS = 5600;

function updateJourneyPlaybackUI() {
    const button = document.getElementById('journeyPlayPauseBtn');
    const nav = document.getElementById('journeyNav');
    if (button) {
        button.textContent = journeyIsPlaying ? 'Ⅱ' : '▶';
        button.setAttribute('aria-label', journeyIsPlaying ? '暫停步行人物' : '播放步行人物');
        button.setAttribute('aria-pressed', String(journeyIsPlaying));
    }
    if (nav) nav.classList.toggle('is-playing', journeyIsPlaying);
}

function setJourneyPlaying(playing) {
    journeyIsPlaying = playing;
    if (!playing && animationId !== null) {
        cancelAnimationFrame(animationId);
        animationId = null;
    }
    if (!playing && walkerPlayback) walkerPlayback.lastFrameTime = null;
    updateJourneyPlaybackUI();
}

window.cancelWalkerAnimation = function() {
    if (animationId !== null) {
        cancelAnimationFrame(animationId);
        animationId = null;
    }
    walkerPlayback = null;
    journeyIsPlaying = false;
    updateJourneyPlaybackUI();
};

function prepareWalkerSegment(playback) {
    const start = playback.pathData[playback.index].pos;
    const end = playback.pathData[playback.index + 1].pos;
    playback.startLatLng = L.latLng(start);
    playback.endLatLng = L.latLng(end);
    const walkerBody = playback.walker.getElement()?.querySelector('.walker-body');
    if (walkerBody) {
        walkerBody.style.transform = playback.endLatLng.lng > playback.startLatLng.lng
            ? 'scaleX(1)'
            : 'scaleX(-1)';
    }
}

function animateWalkerFrame(timestamp) {
    const playback = walkerPlayback;
    if (!journeyIsPlaying || !playback) return;

    if (playback.lastFrameTime === null) {
        playback.lastFrameTime = timestamp;
    } else {
        playback.progress += (timestamp - playback.lastFrameTime) / WALKER_SEGMENT_DURATION_MS;
        playback.lastFrameTime = timestamp;
    }

    if (playback.progress >= 1) {
        playback.walker.setLatLng(playback.endLatLng);
        currentPointIndex = playback.index + 1;
        const loc = playback.pathData[currentPointIndex];
        showInfo(loc);
        updateNavUI();

        if (currentPointIndex >= playback.pathData.length - 1) {
            walkerPlayback = null;
            setJourneyPlaying(false);
            updateNavUI();
            return;
        }

        playback.index = currentPointIndex;
        playback.progress = 0;
        playback.lastFrameTime = null;
        prepareWalkerSegment(playback);
    } else {
        const lat = playback.startLatLng.lat +
            (playback.endLatLng.lat - playback.startLatLng.lat) * playback.progress;
        const lng = playback.startLatLng.lng +
            (playback.endLatLng.lng - playback.startLatLng.lng) * playback.progress;
        playback.walker.setLatLng([lat, lng]);
    }

    animationId = requestAnimationFrame(animateWalkerFrame);
}

function moveWalkerConstantSpeed(index, pathData, walker) {
    window.cancelWalkerAnimation();
    if (index >= pathData.length - 1) {
        updateNavUI();
        return;
    }

    walkerPlayback = { index, pathData, walker, progress: 0, lastFrameTime: null };
    prepareWalkerSegment(walkerPlayback);
    setJourneyPlaying(true);
    animationId = requestAnimationFrame(animateWalkerFrame);
}

function toggleJourneyPlayback() {
    if (journeyIsPlaying) {
        setJourneyPlaying(false);
        return;
    }

    if (!walkerPlayback) {
        const walker = window.currentWalker;
        if (!walker || currentPointIndex >= activeJourneyData.length - 1) return;
        walkerPlayback = {
            index: currentPointIndex,
            pathData: activeJourneyData,
            walker,
            progress: 0,
            lastFrameTime: null
        };
        prepareWalkerSegment(walkerPlayback);
    }

    setJourneyPlaying(true);
    animationId = requestAnimationFrame(animateWalkerFrame);
}
window.toggleJourneyPlayback = toggleJourneyPlayback;

function getAngle(start, end) {
    const dy = end[0] - start[0], dx = end[1] - start[1];
    return Math.atan2(dx, dy) * (180 / Math.PI) - 90;
}

function animateMarker(marker, coords) {
    if (window.animationFrame) cancelAnimationFrame(window.animationFrame);
    let step = 0, currentPos = 0;
    const speed = 0.0025;

    function move() {
        if (!marker || currentPos >= coords.length - 1) { currentPos = 0; step = 0; }
        
        const start = coords[currentPos];
        const end = coords[currentPos + 1];

        // [修正] 定義翻轉樣式
        const isHeadingRight = end[1] > start[1];
        const flipStyle = isHeadingRight ? 'scaleX(-1)' : 'scaleX(1)'; // 向右走時翻轉🚶
        
        const iconInner = marker.getElement().querySelector('.walking-icon-inner');
        if (iconInner) {
            iconInner.style.transform = flipStyle;
        }

        marker.setLatLng([
            start[0] + (end[0] - start[0]) * step, 
            start[1] + (end[1] - start[1]) * step
        ]);

        step += speed;
        if (step >= 1) { step = 0; currentPos++; }
        window.animationFrame = requestAnimationFrame(move);
    }
    move();
}

function selectJourney(journeyId, index = 0) {
    console.log(`正在啟動旅程模式: ${journeyId}, 初始站點索引: ${index}`);
    
    // 1. 使用統一的 changeMode 進入旅程模式
    if (typeof changeMode === 'function') {
        changeMode('journey');
    }

    // 2. 呼叫核心啟動函數 (確保 index 被正確傳遞)
    if (typeof startJourney === 'function') {
        startJourney(journeyId, map, window.journeyLayers, parseInt(index));
    } else {
        console.error("找不到 startJourney 函數");
    }
}

window.startRandomBibleJourney = function() {
    if (typeof journeyDataMap === 'undefined' || !journeyDataMap) return null;
    const journeys = Object.values(journeyDataMap).filter(journey =>
        Array.isArray(journey.points) && journey.points.length > 0
    );
    if (journeys.length === 0) return null;

    const journey = journeys[Math.floor(Math.random() * journeys.length)];
    selectJourney(journey.id);
    return journey.title;
};

function nextPoint() {
    if (currentPointIndex < activeJourneyData.length - 1) {
        window.cancelWalkerAnimation();
        currentPointIndex++;
        const loc = activeJourneyData[currentPointIndex];
        if (window.currentWalker) window.currentWalker.setLatLng(loc.pos);
        
        // 1. 更新地圖小人位置與 Popup
        showInfo(loc); 
        
        // 2. 重新獲取旅程名稱以確保顯示正確
        const journeyPackage = getJourneyData(currentJourneyId);
        const journeyTitle = journeyPackage ? journeyPackage.title : "";
        
        // 3. 更新時間軸箭頭位置與文字
        if (typeof updateArrowPosition === 'function') {
            updateArrowPosition(loc.year, journeyTitle);
        }
    }
}

function prevPoint() {
    if (currentPointIndex > 0) {
        window.cancelWalkerAnimation();
        currentPointIndex--;
        const loc = activeJourneyData[currentPointIndex];
        if (window.currentWalker) window.currentWalker.setLatLng(loc.pos);
        
        showInfo(loc);
        
        // 重新獲取旅程名稱
        const journeyPackage = getJourneyData(currentJourneyId);
        const journeyTitle = journeyPackage ? journeyPackage.title : "";
        
        // 更新時間軸箭頭
        if (typeof updateArrowPosition === 'function') {
            updateArrowPosition(loc.year, journeyTitle);
        }
    }
}

// 更新進度顯示 (例如: 2 / 12)
function updateNavUI() {
    const progressEl = document.getElementById('journeyProgress');
    // 如果全域變數沒抓到，嘗試從當前旅程包抓
    const total = (activeJourneyData && activeJourneyData.length > 0) 
                  ? activeJourneyData.length 
                  : 0;

    if (progressEl && total > 0) {
        progressEl.innerText = `${currentPointIndex + 1} / ${total}`;
    }
    const prev = document.getElementById('journeyPrevBtn');
    const next = document.getElementById('journeyNextBtn');
    const play = document.getElementById('journeyPlayPauseBtn');
    if (prev) prev.disabled = currentPointIndex <= 0;
    if (next) next.disabled = currentPointIndex >= total - 1;
    if (play) play.disabled = total < 2 || (currentPointIndex >= total - 1 && !journeyIsPlaying);
    updateJourneyPlaybackUI();
}

window.startPersonJourney = function(jID) {
    if (typeof switchMode === 'function') switchMode('journey');
    
    setTimeout(() => {
        // 使用 window.map 是因為 src/main.js 將 map 作為全域變數
        if (typeof startJourney === 'function') {
            startJourney(jID, window.map, window.journeyLayers, 0);
        }
    }, 500);
};