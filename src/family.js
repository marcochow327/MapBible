let bibleFamilyTree = [];
let nodePosCache = new Map();
let familyDataRows = [];
let activeFamilyGenealogy = 'luke';

const TREE_CONFIG = {
    mainNodeWidth: 280,      // 主軸格仔闊度 (px)
    verticalSpacing: 50,    // 代與代之間的垂直距離 (px)
    sideSpacing: 40,         // 主軸與支軸之間的水平間距 (px)
    siblingGap: 30           // 支軸與支軸之間的間距 (px)
};

// 在 TREE_CONFIG 下方增加一個動態高度函數
function getVerticalGap(node) {
    // 如果該節點的兄弟姊妹超過 5 個，增加垂直距離，避免線條與文字重疊
    const siblingCount = (node.olderSiblings?.length || 0) + (node.youngerSiblings?.length || 0);
    return TREE_CONFIG.verticalSpacing + (siblingCount * 10); 
}

// ==================== 1. 資料處理：確保 Desc 與 ID 完整 ====================
function updateFamilyGenealogySelect(rows = familyDataRows, genealogy = activeFamilyGenealogy) {
    if (typeof document.querySelectorAll !== 'function') return;

    const select = document.getElementById('familyGenealogySelect');
    const options = document.querySelectorAll('option[data-family-genealogy]');
    options.forEach(option => {
        const optionGenealogy = option.dataset.familyGenealogy;
        if (optionGenealogy === 'timeline') {
            option.disabled = !rows.some(row => String(row.Birth_Year || '').trim() || String(row.Death_Year || '').trim());
            return;
        }
        const hasMainLine = rows.some(row => {
            const mainValue = optionGenealogy === 'matthew' ? row.Main_Matthew : row.Main;
            return String(mainValue || '').trim().toUpperCase() === 'Y';
        });
        option.disabled = !hasMainLine;
    });
    if (select) select.value = genealogy;
}

function buildFamilyDataMap(csvRows, genealogy = 'luke') {
    if (!['luke', 'matthew'].includes(genealogy)) {
        throw new Error(`Unknown family genealogy view: ${genealogy}`);
    }

    familyDataRows = csvRows;
    activeFamilyGenealogy = genealogy;
    const nodeMap = new Map();
    const childrenByParent = new Map();

    csvRows.forEach(row => {
        const sourceView = String(row.SourceView || '').trim().toLowerCase();
        if (sourceView && sourceView !== genealogy) return;

        const id = (row.PersonID || '').trim();
        if (!id) return;
        
        const isMain = genealogy === 'matthew'
            ? String(row.Main_Matthew || '').trim().toUpperCase() === 'Y'
            : String(row.Main || '').trim().toUpperCase() === 'Y';
        nodeMap.set(id, {
            ...row,
            name: (row.Name || row.en || '').trim(),
            gender: String(row.Gender || '').trim().toUpperCase(),
            personID: id,
            parentID: (row.ParentID || '').trim(),
            // 🌟 確保 Desc 被正確讀取
            desc: (row.Desc || row.desc || row.Description || '').trim(), 
            isMain,
            motherName: (row.MotherName || row.Mother || '').trim(),
            journeyID: (row.JourneyID || row.journeyID || '').trim(),
            isExpanded: false,
            children: [],
            olderSiblings: [], 
            youngerSiblings: [] 
        });
    });

    nodeMap.forEach(node => {
        if (node.parentID) {
            if (!childrenByParent.has(node.parentID)) childrenByParent.set(node.parentID, []);
            childrenByParent.get(node.parentID).push(node);
        }
    });

    function fillChildren(parentNode) {
        const kids = childrenByParent.get(parentNode.personID) || [];
        parentNode.children = kids.map(k => {
            fillChildren(k);
            return k;
        });
    }

    const mainNodes = Array.from(nodeMap.values())
        .filter(n => n.isMain)
        .sort((a, b) => (parseInt(a.Generation) || 0) - (parseInt(b.Generation) || 0));

    updateFamilyGenealogySelect(csvRows, genealogy);

    bibleFamilyTree = mainNodes.map(person => {
        const pID = person.parentID;
        if (pID && childrenByParent.has(pID)) {
            const siblings = childrenByParent.get(pID);
            const mainIdx = siblings.findIndex(s => s.personID === person.personID);
            siblings.forEach((s, idx) => {
                if (s.isMain && s.personID === person.personID) return;
                fillChildren(s);
                if (idx < mainIdx) person.olderSiblings.push(s);
                else person.youngerSiblings.push(s);
            });
        }
        return person;
    });

    return bibleFamilyTree;
}

function setFamilyGenealogy(genealogy) {
    if (!familyDataRows.length) {
        throw new Error('Family data is not loaded yet.');
    }

    if (genealogy === 'timeline') {
        activeFamilyGenealogy = 'timeline';
        updateFamilyGenealogySelect(familyDataRows, 'timeline');
        renderTimelineView(familyDataRows);
        return [];
    }

    const mainColumn = genealogy === 'matthew' ? 'Main_Matthew' : 'Main';
    if (!familyDataRows.some(row => String(row[mainColumn] || '').trim().toUpperCase() === 'Y')) {
        throw new Error(`Family data has no main line for ${genealogy}.`);
    }

    const timelineEl = document.getElementById('familyTimelineView');
    if (timelineEl) timelineEl.remove();

    const tree = buildFamilyDataMap(familyDataRows, genealogy);
    window.bibleFamilyTree = tree;
    renderTree();
    resetToAdam(tree[0]?.personID || null);
    if (typeof initSearchLogic === 'function') initSearchLogic();
    return tree;
}

function parseTimelineYear(rawYear, otNt) {
    const str = String(rawYear || '').trim();
    if (!str) return null;
    const num = parseInt(str, 10);
    if (Number.isNaN(num)) return null;
    if (num < 0) return num;
    return String(otNt || '').trim().toUpperCase() === 'NT' ? num : -num;
}

function formatTimelineYear(signedYear) {
    if (signedYear === null || signedYear === undefined) return '';
    return signedYear < 0 ? `主前 ${Math.abs(signedYear)} 年` : `主後 ${signedYear} 年`;
}

function getKingdomRole(person) {
    const name = String(person.Name || '').trim();
    const desc = String(person.Desc || '').trim();
    const unitedKings = new Set(['掃羅', '大衛', '所羅門']);
    const judahKings = new Set([
        '羅波安', '亞比雅', '亞比央', '亞撒', '約沙法', '約蘭', '亞哈謝', '亞他利雅',
        '約阿施', '亞瑪謝', '烏西雅', '亞撒利雅', '約坦', '亞哈斯', '希西家',
        '瑪拿西', '亞們', '約西亞', '約哈斯', '約雅敬', '約雅斤', '耶哥尼雅', '西底家'
    ]);
    const israelKings = new Set([
        '耶羅波安', '耶羅波安一世', '拿答', '巴沙', '以拉', '心利', '暗利', '亞哈',
        '耶戶', '耶羅波安二世', '撒迦利雅', '沙龍', '米拿現', '比加轄', '比加', '何細亞'
    ]);

    if (unitedKings.has(name) && /王/.test(desc)) {
        return { label: '👑 統一王國君王', badgeClass: 'bg-amber-100 text-amber-800 border-amber-300', cardClass: 'border-l-4 border-l-amber-500 bg-amber-50/40', type: 'united' };
    }
    if (desc.includes('猶大王') || desc.includes('南國') || (judahKings.has(name) && /王/.test(desc))) {
        return { label: '🦁 南國猶大王', badgeClass: 'bg-sky-100 text-sky-800 border-sky-300', cardClass: 'border-l-4 border-l-sky-600 bg-sky-50/40', type: 'judah' };
    }
    if (desc.includes('以色列王') || desc.includes('北國') || (israelKings.has(name) && /王/.test(desc))) {
        return { label: '⚔️ 北國以色列王', badgeClass: 'bg-rose-100 text-rose-800 border-rose-300', cardClass: 'border-l-4 border-l-rose-600 bg-rose-50/40', type: 'israel' };
    }
    return null;
}

function renderTimelineView(rows = familyDataRows) {
    const container = document.getElementById('familyTreeContainer');
    if (!container) return;

    const svg = document.getElementById('treeSvg');
    const nodesLayer = document.getElementById('treeNodesLayer');
    if (svg) svg.innerHTML = '';
    if (nodesLayer) nodesLayer.innerHTML = '';

    let timelineEl = document.getElementById('familyTimelineView');
    if (!timelineEl) {
        timelineEl = document.createElement('div');
        timelineEl.id = 'familyTimelineView';
        container.appendChild(timelineEl);
    }

    const entries = rows
        .map(row => {
            const birth = parseTimelineYear(row.Birth_Year, row.OT_NT);
            const death = parseTimelineYear(row.Death_Year, row.OT_NT);
            if (birth === null && death === null) return null;
            const sortYear = birth !== null ? birth : death;
            return {
                ...row,
                personID: String(row.PersonID || '').trim(),
                name: String(row.Name || row.en || '').trim(),
                desc: String(row.Desc || '').trim(),
                birth,
                death,
                sortYear,
                kingdom: getKingdomRole(row)
            };
        })
        .filter(Boolean)
        .sort((a, b) => a.sortYear - b.sortYear);

    const judahCount = entries.filter(e => e.kingdom?.type === 'judah').length;
    const israelCount = entries.filter(e => e.kingdom?.type === 'israel').length;

    const timelineItemsHtml = entries.map(item => {
        const yearText = item.birth !== null && item.death !== null
            ? `${formatTimelineYear(item.birth)} － ${formatTimelineYear(item.death)}`
            : formatTimelineYear(item.sortYear);
        const kingdomBadge = item.kingdom
            ? `<span class="inline-block text-xs font-bold px-2 py-0.5 rounded-full border ${item.kingdom.badgeClass}">${item.kingdom.label}</span>`
            : '';
        const cardHighlight = item.kingdom ? item.kingdom.cardClass : 'border-l-4 border-l-stone-300 bg-white';
        const hasBio = Boolean(String(item.Biography || '').trim());

        return `
            <div class="relative pl-6 pb-5 border-l-2 border-stone-300 last:border-l-0">
                <span class="absolute -left-[9px] top-1.5 w-4 h-4 rounded-full ${item.kingdom?.type === 'judah' ? 'bg-sky-600' : item.kingdom?.type === 'israel' ? 'bg-rose-600' : item.kingdom?.type === 'united' ? 'bg-amber-500' : 'bg-stone-500'} ring-4 ring-stone-50"></span>
                <div class="rounded-lg border border-stone-200 shadow-sm p-3.5 ${cardHighlight}">
                    <div class="flex flex-wrap items-center justify-between gap-2 mb-1">
                        <span class="text-xs font-semibold text-stone-500">${yearText}</span>
                        ${kingdomBadge}
                    </div>
                    <div class="flex items-center justify-between gap-2">
                        <h4 class="text-base font-bold text-stone-800">${item.name}${item.en ? ` <span class="text-xs font-normal text-stone-500">${item.en}</span>` : ''}</h4>
                        ${hasBio ? `<button type="button" class="timeline-bio-btn text-xs px-2.5 py-1 rounded bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100" data-person-id="${item.personID}">📜 生平</button>` : ''}
                    </div>
                    ${item.desc ? `<p class="text-xs text-stone-600 mt-1.5 leading-relaxed">${item.desc}</p>` : ''}
                </div>
            </div>
        `;
    }).join('');

    timelineEl.className = 'absolute inset-0 overflow-y-auto bg-stone-50 p-4 md:p-6 z-20';
    timelineEl.innerHTML = `
        <div class="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div class="lg:col-span-2">
                <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <div>
                        <h3 class="text-lg font-bold text-stone-800">⏳ 聖經人物歷史時間軸</h3>
                        <p class="text-xs text-stone-500">由最古舊（主前）至最近代排序，共 ${entries.length} 位有年份紀錄人物</p>
                    </div>
                    <div class="flex flex-wrap gap-2 text-xs">
                        <span class="px-2.5 py-1 rounded-full bg-sky-100 text-sky-800 border border-sky-300 font-semibold">🦁 南國猶大王 (${judahCount})</span>
                        <span class="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 border border-rose-300 font-semibold">⚔️ 北國以色列王 (${israelCount})</span>
                    </div>
                </div>
                <div class="mt-2">${timelineItemsHtml}</div>
            </div>
            <aside class="space-y-4">
                <div class="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
                    <h4 class="text-sm font-bold text-stone-800 mb-2">📊 聖經歷史時代 Infographic</h4>
                    <div class="space-y-2 text-xs text-stone-600">
                        <div class="p-2 rounded bg-stone-100"><strong class="text-stone-800">1. 創造與洪水時期</strong><br>亞當至挪亞（主前 ~4004–2348 年），人類早期壽命長達數百年。</div>
                        <div class="p-2 rounded bg-amber-50"><strong class="text-amber-900">2. 列祖時期（主前 ~2000–1800 年）</strong><br>亞伯拉罕、以撒、雅各、約瑟，神與列祖立約並進入埃及。</div>
                        <div class="p-2 rounded bg-emerald-50"><strong class="text-emerald-900">3. 出埃及與士師時期（主前 ~1446–1050 年）</strong><br>摩西領以色列人出埃及、頒布律法，約書亞入迦南。</div>
                        <div class="p-2 rounded bg-yellow-50"><strong class="text-yellow-900">4. 統一王國（主前 ~1050–930 年）</strong><br>掃羅、大衛、所羅門三代君王，耶路撒冷成為敬拜中心。</div>
                        <div class="p-2 rounded bg-sky-50 border border-sky-200"><strong class="text-sky-900">5. 南北國分裂（主前 930–586 年）</strong><br>北國以色列（19 位王，主前 722 年亡於亞述）；南國猶大（20 位王，主前 586 年亡於巴比倫）。</div>
                        <div class="p-2 rounded bg-purple-50"><strong class="text-purple-900">6. 被擄歸回與新約（主前 538 年–主後 1 世紀）</strong><br>所羅巴伯、以斯拉重建聖殿，直至耶穌基督降生。</div>
                    </div>
                </div>
                <div class="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
                    <h4 class="text-sm font-bold text-stone-800 mb-2">💡 重要聖經知識</h4>
                    <ul class="space-y-2 text-xs text-stone-600 list-disc pl-4">
                        <li><strong>南北國差異</strong>：北國以色列共 19 王、歷經 9 個朝代，聖經評價皆為「行耶和華眼中看為惡的事」；南國猶大皆為大衛家室後裔，其中希西家、約西亞等為敬虔好王。</li>
                        <li><strong>先知書背景</strong>：以賽亞、彌迦主要向南國發預言；阿摩司、何西阿主要向北國發預言；耶利米、以西結見證南國被擄。</li>
                        <li><strong>年份換算</strong>：舊約「主前（BCE）」數字越大代表越古舊，因此時間軸由上往下數字遞減至主後（CE）。</li>
                    </ul>
                </div>
            </aside>
        </div>
    `;

    timelineEl.querySelectorAll('.timeline-bio-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const pid = btn.dataset.personId;
            if (typeof changeMode === 'function') changeMode('bio');
            setTimeout(() => {
                if (typeof window.selectBioPerson === 'function') window.selectBioPerson(pid);
            }, 300);
        });
    });
}

function initFamilyGenealogySelect() {
    const select = document.getElementById('familyGenealogySelect');
    if (!select) return;

    select.addEventListener('change', () => {
        if (select.value !== activeFamilyGenealogy) setFamilyGenealogy(select.value);
    });
}

// ==================== 主軸節點 ====================
function getGenderNodeClass(person) {
    return person.gender === 'F' ? 'female-node' : '';
}

async function openFirstPersonAppearance(person) {
    try {
        const reference = await window.findFirstPersonBibleReference(person);
        if (!reference) {
            window.alert(`找不到「${person.name}」在聖經中的名稱。`);
            return;
        }
        window.openBibleWithVerse(reference);
    } catch (error) {
        if (error?.code === 'DUPLICATE_PERSON_NAME') {
            window.alert(`「${person.name}」有重複名稱，請在 Family 資料中為 ${person.personID} 設定 first_appearance_ref。`);
            return;
        }
        console.error(`Unable to find the first Bible appearance for ${person.personID}`, error);
        window.alert('搜尋聖經經文時發生錯誤，請稍後再試。');
    }
}

function bindFamilyNodeActions(node, person, onClick) {
    let touchStart = null;
    let lastTapAt = 0;
    let ignoreClickUntil = 0;
    let ignoreDoubleClickUntil = 0;
    const isNestedControl = target => target?.closest?.('.journey-trigger, .toggle-arrow');

    node.addEventListener('touchstart', event => {
        if (event.touches.length !== 1 || isNestedControl(event.target)) {
            touchStart = null;
            lastTapAt = 0;
            return;
        }

        const touch = event.touches[0];
        touchStart = { x: touch.clientX, y: touch.clientY };
    }, { passive: true });

    node.addEventListener('touchend', event => {
        const touch = event.changedTouches[0];
        if (!touchStart || !touch || isNestedControl(event.target) ||
            Math.hypot(touch.clientX - touchStart.x, touch.clientY - touchStart.y) > 12) {
            touchStart = null;
            lastTapAt = 0;
            return;
        }

        touchStart = null;
        const now = Date.now();
        if (lastTapAt && now - lastTapAt <= 400) {
            event.preventDefault();
            lastTapAt = 0;
            ignoreClickUntil = now + 500;
            ignoreDoubleClickUntil = now + 500;
            return openFirstPersonAppearance(person);
        }

        lastTapAt = now;
    }, { passive: false });

    node.onclick = event => {
        if (Date.now() <= ignoreClickUntil) {
            event.preventDefault();
            event.stopPropagation();
            return;
        }
        onClick(event);
    };
    node.ondblclick = event => {
        event.preventDefault();
        event.stopPropagation();
        if (Date.now() <= ignoreDoubleClickUntil) return;
        return openFirstPersonAppearance(person);
    };
}

function createMainNode(person, gen) {
    const node = document.createElement('div');
    node.className = ['main-axis-node', getGenderNodeClass(person)].filter(Boolean).join(' ');
    node.id = `node-${person.personID}`;
    
    // 確保節點是定位基準
    node.style.position = 'relative';

    const descText = person.Desc || person.desc || '';
    const jID = (person.JourneyID || person.journeyID || '').trim();

    // 🌟 母親名字標籤 (加上 hide-on-zoom)
    const motherHTML = person.motherName ? 
        `<div class="hide-on-zoom" style="position:absolute; top:6px; right:6px; border:1px solid #ff69b4; 
                     background-color:#fff0f5; color:#d87093; font-size:1rem; 
                     padding:1px 4px; border-radius:4px; font-weight:bold; 
                     box-shadow: 0 1px 2px rgba(0,0,0,0.1); z-index:10; line-height:1.2;">
            母: ${window.escapeHTML(person.motherName)}
         </div>` : '';

    // 🌟 旅程按鈕 (加上 hide-on-zoom)
    const journeyHTML = jID ? `
        <div class="journey-trigger hide-on-zoom mt-2 py-1.5 px-2 text-[10px] bg-amber-700 text-white rounded flex items-center justify-center gap-1 cursor-pointer hover:bg-amber-600 transition-all active:scale-95 shadow-sm"
             data-journey-id="${window.escapeHTML(jID)}">
            <span class="animate-pulse">📍</span> 啟動「${window.escapeHTML(person.name)}」的旅程
        </div>
    ` : '';

    node.innerHTML = `
        ${motherHTML}
        <div class="hide-on-zoom" style="opacity:0.6; font-size:0.8rem;">第 ${gen} 代</div>
        
        <div class="name-container">
            <div class="person-name-text" style="font-weight: bold;">
                ${window.escapeHTML(person.name)}
            </div>
        </div>
        
        <div class="hide-on-zoom">
            ${person.Spouse ? `<div style="color:#8b5a2b; font-size:0.85rem;">配偶: ${window.escapeHTML(person.Spouse)}</div>` : ''}
            <div style="font-size:0.8rem; margin-top:4px; color:#666; line-height:1.4;">${window.escapeHTML(descText)}</div>
            ${journeyHTML}
        </div>
    `;

    bindFamilyNodeActions(node, person, () => handleNodeClick(person, node, true));

    const journeyTrigger = node.querySelector('.journey-trigger');
    if (journeyTrigger) {
        journeyTrigger.addEventListener('click', event => {
            event.stopPropagation();
            startPersonJourney(jID);
        });
    }
    
    return node;
}


function createSiblingBranch(sib) {
    if (renderVisited.has(sib.personID)) return document.createElement('div');
    renderVisited.add(sib.personID);

    const branchWrapper = document.createElement('div');
    branchWrapper.style.cssText = "display:flex; flex-direction:column; align-items:center; position:relative;";

    const node = document.createElement('div');
    node.className = [
        'sibling-node',
        getGenderNodeClass(sib),
        sib.children && sib.children.length > 0 ? 'has-children' : ''
    ].filter(Boolean).join(' ');
    node.id = `node-${sib.personID}`;
    node.style.width = "160px";
    node.style.flexShrink = "0";
    node.style.position = "relative"; 

    // 🌟 母親名字標籤 (加上 hide-on-zoom)
    const motherHTML = sib.motherName ? 
        `<div class="hide-on-zoom" style="position:absolute; top:6px; right:6px; border:1px solid #ff69b4; 
                     background-color:#fff0f5; color:#d87093; font-size:1rem; 
                     padding:1px 4px; border-radius:4px; font-weight:bold; 
                     box-shadow: 0 1px 2px rgba(0,0,0,0.1); z-index:10; line-height:1.2;">
            母: ${window.escapeHTML(sib.motherName)}
         </div>` : '';

    const hasKids = sib.children && sib.children.length > 0;
    
    // 🌟 展開箭頭 (加上 hide-on-zoom)
    const arrowHTML = hasKids ? 
        `<div class="toggle-arrow hide-on-zoom ${sib.isExpanded ? 'open' : ''}" 
                            data-toggle-branch="${window.escapeHTML(sib.personID)}">
            ${sib.isExpanded ? '▲' : '▼'}
        </div>` : '';

    node.innerHTML = `
        ${motherHTML}
        ${arrowHTML}
        <div class="name-container" style="display:flex; align-items:center; justify-content:center; height:30px;">
            <div class="sibling-name-text">
                ${window.escapeHTML(sib.name)}
            </div>
        </div>
        <div class="hide-on-zoom" style="font-size:0.7rem; opacity:0.8; margin-top:4px;">${window.escapeHTML(sib.desc || '')}</div>
    `;

    bindFamilyNodeActions(node, sib, () => handleNodeClick(sib, node, false));

    const toggleArrow = node.querySelector('.toggle-arrow');
    if (toggleArrow) {
        toggleArrow.addEventListener('click', event => {
            event.stopPropagation();
            window.toggleBranch(sib.personID);
        });
    }

    branchWrapper.appendChild(node);

    if (sib.isExpanded && hasKids) {
        const childrenContainer = document.createElement('div');
        childrenContainer.style.cssText = "display:flex; gap:30px; margin-top:70px; position:relative; justify-content:center; width:max-content;";
        
        sib.children.forEach(child => {
            childrenContainer.appendChild(createSiblingBranch(child));
        });
        branchWrapper.appendChild(childrenContainer);
    }
    return branchWrapper;
}

function calculateRequiredWidth(node) {
    if (!node.isExpanded) {
        return { left: 0, right: 0 };
    }

    let leftNeeded = 0;
    let rightNeeded = 0;

    // 處理年長兄弟 (Older Siblings) -> 往左走
    if (node.olderSiblings) {
        node.olderSiblings.forEach(s => {
            const sWidth = calculateRequiredWidth(s);
            leftNeeded += (sWidth.left + sWidth.right + TREE_CONFIG.siblingGap + TREE_CONFIG.mainNodeWidth / 2);
        });
    }

    // 處理年幼兄弟 (Younger Siblings) -> 往右走
    if (node.youngerSiblings) {
        node.youngerSiblings.forEach(s => {
            const sWidth = calculateRequiredWidth(s);
            rightNeeded += (sWidth.left + sWidth.right + TREE_CONFIG.siblingGap + TREE_CONFIG.mainNodeWidth / 2);
        });
    }

    // 處理子代 (Children)
    if (node.children && node.children.length > 0) {
        // 子代的寬度會影響下一代的排版，這裡可以加入垂直衝突的加權
        // 簡單做法是取子代總寬度與兄弟總寬度的最大值
    }

    node.neededLeft = leftNeeded;
    node.neededRight = rightNeeded;
    return { left: leftNeeded, right: rightNeeded };
}

// 在你的 family.js 找到計算座標的地方
function setNodePosition(node, startX, startY) {
    node.x = startX;
    node.y = startY;

    if (!node.isExpanded) return;

    // 計算年長者（左側）
    let currentLeftX = startX - (TREE_CONFIG.mainNodeWidth / 2 + TREE_CONFIG.sideSpacing);
    if (node.olderSiblings) {
        node.olderSiblings.reverse().forEach(s => { // 從最靠近主軸的開始排
            const offset = (s.neededRight || 0) + (TREE_CONFIG.mainNodeWidth / 2);
            setNodePosition(s, currentLeftX - offset, startY + TREE_CONFIG.verticalSpacing);
            currentLeftX -= (s.neededLeft + s.neededRight + TREE_CONFIG.mainNodeWidth + TREE_CONFIG.siblingGap);
        });
    }

    // 計算年幼者（右側）
    let currentRightX = startX + (TREE_CONFIG.mainNodeWidth / 2 + TREE_CONFIG.sideSpacing);
    if (node.youngerSiblings) {
        node.youngerSiblings.forEach(s => {
            const offset = (s.neededLeft || 0) + (TREE_CONFIG.mainNodeWidth / 2);
            setNodePosition(s, currentRightX + offset, startY + TREE_CONFIG.verticalSpacing);
            currentRightX += (s.neededLeft + s.neededRight + TREE_CONFIG.mainNodeWidth + TREE_CONFIG.siblingGap);
        });
    }
}

// 假設這是你 family.js 裡的座標計算核心
function calculateNodePositions(nodes, startX, startY) {
    nodes.forEach(node => {
        node.x = startX;
        node.y = startY;

        if (node.isExpanded) {
            // 🌟 關鍵修改：預判下一代是否會佔用中央空間
            // 如果子代（下一代）有展開，我們需要撐開更大的水平距離
            let centerAvoidance = 0;
            if (node.children && node.children.length > 0) {
                // 如果子代中有任何一個是展開的，預留一個安全寬度 (例如 400px)
                // 否則只預留基本距離
                const isNextGenExpanded = node.children.some(c => c.isExpanded);
                centerAvoidance = isNextGenExpanded ? 350 : TREE_CONFIG.sideSpacing;
            } else {
                centerAvoidance = TREE_CONFIG.sideSpacing;
            }

            // 處理年長兄弟 (Older Siblings) - 往左推
            if (node.olderSiblings) {
                let currentX = startX - centerAvoidance; // 從避讓區邊界開始
                node.olderSiblings.forEach(s => {
                    s.x = currentX - (TREE_CONFIG.mainNodeWidth / 2);
                    s.y = startY + 65; // 支線高度偏移
                    currentX = s.x - TREE_CONFIG.siblingGap;
                    // 繼續遞歸計算支線的子孫
                    calculateNodePositions([s], s.x, s.y);
                });
            }

            // 處理年幼兄弟 (Younger Siblings) - 往右推
            if (node.youngerSiblings) {
                let currentX = startX + centerAvoidance; // 從避讓區邊界開始
                node.youngerSiblings.forEach(s => {
                    s.x = currentX + (TREE_CONFIG.mainNodeWidth / 2);
                    s.y = startY + 65;
                    currentX = s.x + TREE_CONFIG.siblingGap;
                    calculateNodePositions([s], s.x, s.y);
                });
            }

            // 處理子代 (Children) - 位置保持在正下方，不變
            if (node.children) {
                // 增加垂直間距確保不會撞到支線
                const nextY = startY + TREE_CONFIG.verticalSpacing + 100; 
                calculateNodePositions(node.children, startX, nextY);
            }
        }
    });
}

/**
 * 計算單一節點（及其展開子孫）的總佔用寬度
 */
function getNodeBranchWidth(node) {
    const NODE_WIDTH = 160; 
    const SIBLING_GAP = 30; 

    // 如果節點沒展開，寬度就是 160
    if (!node.isExpanded || !node.children || node.children.length === 0) {
        return NODE_WIDTH;
    }

    // 如果展開了，寬度是所有子代寬度的總和
    let totalW = 0;
    node.children.forEach((child, idx) => {
        totalW += getNodeBranchWidth(child);
        if (idx > 0) totalW += SIBLING_GAP;
    });

    return Math.max(NODE_WIDTH, totalW);
}

/**
 * 計算某一主軸代數中，左側(年長)與右側(年輕)的總寬度需求
 * @param {Object} person 主軸上的節點對象
 * @returns {Object} { leftTotal: 數字, rightTotal: 數字 }
 */
function calculateSideMetrics(person) {
    let leftTotal = 0;
    let rightTotal = 0;
    const SIBLING_GAP = 30; // 支線間距

    // 計算左側 (Older Siblings)
    if (person.olderSiblings && person.olderSiblings.length > 0) {
        person.olderSiblings.forEach((sib, index) => {
            leftTotal += getNodeBranchWidth(sib);
            if (index > 0) leftTotal += SIBLING_GAP;
        });
    }

    // 計算右側 (Younger Siblings)
    if (person.youngerSiblings && person.youngerSiblings.length > 0) {
        person.youngerSiblings.forEach((sib, index) => {
            rightTotal += getNodeBranchWidth(sib);
            if (index > 0) rightTotal += SIBLING_GAP;
        });
    }

    console.log(`Metrics for ${person.name}: Left = ${leftTotal}px, Right = ${rightTotal}px`);
    
    return {
        leftTotal: leftTotal,
        rightTotal: rightTotal
    };
}

/**
 * 計算主軸旁邊支線需要額外留出的空間（只在展開子孫時才增加 buffer）
 * @param {Object} sibNode 支線節點
 * @returns {{leftBuffer: number, rightBuffer: number}}
 */
function getMainAxisNeighborBuffer(sibNode) {
    let leftBuffer = 0;
    let rightBuffer = 0;

    // === 關鍵修改：只有當這個支線節點「已展開」且「有子代」時，才需要預留空間 ===
    if (!sibNode.isExpanded || !sibNode.children || sibNode.children.length === 0) {
        return { leftBuffer: 0, rightBuffer: 0 };
    }

    // 1. 找到當前支線節點的父親
    const father = bibleFamilyTree.find(p => p.personID === sibNode.parentID);
    if (!father) {
        return { leftBuffer: 0, rightBuffer: 0 };
    }

    // 2. 找到下一代主軸節點（例如：挪亞 → 含 → 亞法撒）
    const targetGen = (parseInt(father.Generation) || 0) + 2;
    const nextMain = bibleFamilyTree.find(p => 
        (parseInt(p.Generation) || 0) === targetGen && p.isMain === true
    );

    if (!nextMain) {
        console.warn(`❌ 無法在第 ${targetGen} 代找到主軸節點`);
        return { leftBuffer: 0, rightBuffer: 0 };
    }

    // 3. 計算下一代主軸左右兄弟的總寬度（這些是可能造成重疊的對象）
    const SIBLING_GAP = TREE_CONFIG.siblingGap || 30;

    nextMain.olderSiblings?.forEach(s => {
        leftBuffer += getNodeBranchWidth(s) + SIBLING_GAP + 20;
    });

    nextMain.youngerSiblings?.forEach(s => {
        rightBuffer += getNodeBranchWidth(s) + SIBLING_GAP + 20;
    });

    // 可選：加上一些安全邊距
    leftBuffer = Math.max(0, leftBuffer);
    rightBuffer = Math.max(0, rightBuffer);

    console.log(`[Buffer] ${sibNode.name} (展開中) → Left: ${leftBuffer}px, Right: ${rightBuffer}px`);

    return { leftBuffer, rightBuffer };
}

// ==================== 2. 渲染邏輯：主軸置中 + 顯示 Desc ====================
let renderVisited = new Set(); // 🌟 核心：防止渲染時無限遞迴
let connectionRedrawTimeout = null;

function renderTree() {
    const content = document.getElementById('treeContent');
    if (!content) return;
    
    nodePosCache.clear();
    renderVisited.clear();
    content.innerHTML = '<svg id="treeSvgCanvas" ...></svg>';

    bibleFamilyTree.forEach((person, index) => {
        const levelRow = document.createElement('div');
        levelRow.className = 'tree-level-row';
        levelRow.style.display = 'flex';
        levelRow.style.justifyContent = 'center';

        // ================= 左側 (Older Siblings) =================
        const leftSide = document.createElement('div');
        leftSide.className = 'side-branch-container side-left';
        if (person.olderSiblings && person.olderSiblings.length > 0) {
            
            // 修改點：計算所有年長兄弟中所需的最大 leftBuffer
            let maxLeftBuffer = 0;
            person.olderSiblings.forEach(sib => {
                const neighborBuffer = getMainAxisNeighborBuffer(sib);
                if (neighborBuffer.leftBuffer > maxLeftBuffer) {
                    maxLeftBuffer = neighborBuffer.leftBuffer;
                }
            });
            
            const dynamicSideSpacing = TREE_CONFIG.sideSpacing + maxLeftBuffer;
            leftSide.style.marginRight = `${dynamicSideSpacing}px`;

            person.olderSiblings.forEach(s => leftSide.appendChild(createSiblingBranch(s)));
        }

        const mainContainer = document.createElement('div');
        mainContainer.style.flexShrink = '0';
        mainContainer.appendChild(createMainNode(person, parseInt(person.Generation, 10) || index + 1));

        // ================= 右側 (Younger Siblings) =================
        const rightSide = document.createElement('div');
        rightSide.className = 'side-branch-container side-right';
        if (person.youngerSiblings && person.youngerSiblings.length > 0) {
            
            // 修改點：計算所有年輕兄弟中所需的最大 rightBuffer
            let maxRightBuffer = 0;
            person.youngerSiblings.forEach(sib => {
                const neighborBuffer = getMainAxisNeighborBuffer(sib);
                if (neighborBuffer.rightBuffer > maxRightBuffer) {
                    maxRightBuffer = neighborBuffer.rightBuffer;
                }
            });
            
            const dynamicSideSpacing = TREE_CONFIG.sideSpacing + maxRightBuffer;
            rightSide.style.marginLeft = `${dynamicSideSpacing}px`;

            person.youngerSiblings.forEach(s => rightSide.appendChild(createSiblingBranch(s)));
        }

        levelRow.appendChild(leftSide);
        levelRow.appendChild(mainContainer);
        levelRow.appendChild(rightSide);
        content.appendChild(levelRow);
    });

    drawAllConnections();
}

// 全域變數
function getTreeTransformState(treeContent) {
    const matrix = getComputedStyle(treeContent).transform.match(/^matrix\(([^)]+)\)$/);
    if (!matrix) return { scale: 1, translateX: 0, translateY: 0 };

    const values = matrix[1].split(',').map(Number);
    return {
        scale: Math.hypot(values[0], values[1]) || 1,
        translateX: values[4] || 0,
        translateY: values[5] || 0
    };
}

function updateNodePosCache() {
    const treeContent = document.getElementById('treeContent');
    if (!treeContent) return;
    
    nodePosCache.clear();
    const nodes = treeContent.querySelectorAll('.main-axis-node, .sibling-node');
    const currentScale = getTreeTransformState(treeContent).scale;
    
    // 獲取容器目前的邊界（作為基準）
    const contentRect = treeContent.getBoundingClientRect();
    
    nodes.forEach(node => {
        const id = node.id.replace('node-', '');
        const rect = node.getBoundingClientRect();
        
        // 關鍵：將目前的螢幕位置還原成「未縮放前」相對於 treeContent 左上角的座標
        nodePosCache.set(id, {
            x: (rect.left - contentRect.left) / currentScale + (rect.width / currentScale / 2),
            y: (rect.top - contentRect.top) / currentScale + (rect.height / currentScale / 2)
        });
    });
}
    
// ==================== 3. 連線邏輯：深色線條 + 完整遍歷 ====================
function drawAllConnections() {
    const svg = document.getElementById('treeSvgCanvas');
    if (!svg) return;

    // 1. 建立一個新的群組 (Group) 來存放新線條
    const newGroup = document.createElementNS("http://www.w3.org/2000/svg", "g");
    newGroup.id = "new-connections-group";
    
    const wrapper = document.getElementById('treeContent');
    const wrapRect = wrapper.getBoundingClientRect();
    const currentScale = getTreeTransformState(wrapper).scale;

    function trace(list) {
        if (!list) return;
        list.forEach(p => {
            if (p.parentID) {
                const pEl = document.getElementById(`node-${p.parentID}`);
                const cEl = document.getElementById(`node-${p.personID}`);
                
                if (pEl && cEl) {
                    const pR = pEl.getBoundingClientRect();
                    const cR = cEl.getBoundingClientRect();

                    const x1 = ((pR.left + pR.width / 2) - wrapRect.left) / currentScale;
                    const y1 = (pR.bottom - wrapRect.top) / currentScale;
                    const x2 = ((cR.left + cR.width / 2) - wrapRect.left) / currentScale;
                    const y2 = (cR.top - wrapRect.top) / currentScale;

                    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
                    const midY = (window.innerWidth <= 767) ? y1 + (y2 - y1) * 0.5 : y1 + (y2 - y1) * 0.5;

                    // 保持你的折線設計 (Step Line)
                    const d = `M ${x1} ${y1} L ${x1} ${midY} L ${x2} ${midY} L ${x2} ${y2}`;
                    
                    path.setAttribute("d", d);
                    path.setAttribute("stroke", "#8b5a2b");
                    path.setAttribute("stroke-width", "3");
                    path.setAttribute("fill", "none");
                    path.setAttribute("opacity", "1");
                    path.setAttribute("stroke-linecap", "round");
                    path.setAttribute("stroke-linejoin", "round");
                    
                    // 🌟 修正點：必須加到 newGroup，而不是直接加到 svg
                    newGroup.appendChild(path);
                }
            }
            
            if (p.children && p.children.length > 0) {
                if (p.isMain || p.isExpanded) {
                    trace(p.children);
                }
            }
            
            if (p.olderSiblings) trace(p.olderSiblings);
            if (p.youngerSiblings) trace(p.youngerSiblings);
        });
    }

    // 執行遞迴計算
    trace(bibleFamilyTree);

    // 3. 🌟 執行無縫替換
    svg.appendChild(newGroup);

    // 移除舊的群組或線條
    Array.from(svg.childNodes).forEach(child => {
        if (child !== newGroup) {
            svg.removeChild(child);
        }
    });
}

// ==================== 以視覺位置平滑置中人物 ====================
function highlightFamilyNode(personID) {
    if (!personID) return;
    const node = document.getElementById(`node-${personID}`);
    const wrapper = document.getElementById('zoomWrapper');
    const treeContent = document.getElementById('treeContent');
    if (!node || !wrapper || !treeContent) return;

    // 如果緩存裡沒這個人，先更新一次（例如剛展開節點）
    if (!nodePosCache.has(personID)) updateNodePosCache();
    
    const pos = nodePosCache.get(personID);
    if (!pos) return;
    const wrapperRect = wrapper.getBoundingClientRect();

    const targetX = wrapperRect.width / 2;
    const targetY = wrapperRect.height * 0.42;

    // 直接使用緩存的純淨座標進行位移
    // 公式：目標螢幕位置 - (原始內容座標 * 縮放)
    translateX = targetX - (pos.x * scale);
    translateY = targetY - (pos.y * scale);

    treeContent.style.transition = 'transform 700ms ease-in-out';
    applyTransform(treeContent);

    // 高亮等 UI 邏輯...
    document.querySelectorAll('.main-axis-node, .sibling-node').forEach(n => n.classList.remove('selected'));
    node.classList.add('selected');
    if (connectionRedrawTimeout) clearTimeout(connectionRedrawTimeout);
    connectionRedrawTimeout = setTimeout(() => {
        connectionRedrawTimeout = null;
        drawAllConnections();
    }, 750);

}

// ==================== 點擊處理：放大 5 秒 + 置中 + 可擴充提示 ====================
let currentSelectedNode = null;

function handleNodeClick(person, nodeEl, isMain) {
    if (!person || !nodeEl) return;

    // 設定目前聚焦的人物（後續滾輪縮放會以此為中心）
    if (person.personID) {
        focusedPersonID = person.personID;
    }

    // 1. 視覺高亮
    nodeEl.classList.add('selected');
    nodeEl.style.transition = 'transform 0.3s cubic-bezier(0.68, -0.55, 0.27, 1.55)';

    if (isMain) {
        nodeEl.style.transform = 'scale(1.25)';
    } else {
        nodeEl.style.transform = 'translateY(0%) scale(1.1)';
    }

    // 2. 置中 + 高亮
    if (person.personID) {
        window.highlightFamilyNode(person.personID);
    }

    // 3. 5 秒後恢復
    setTimeout(() => {
        nodeEl.classList.remove('selected');
        if (isMain) {
            nodeEl.style.transform = 'scale(1.1)';
        } else {
            nodeEl.style.transform = 'translateY(0%) scale(1.0)';
        }
    }, 1500);
}

// ==================== 拖曳 + 滾輪縮放（全新加強版） ====================
let isDragging = false;
let startMouseX = 0;
let startMouseY = 0;
let translateX = 0;
let translateY = 0;
let scale = 0.8;
let focusedPersonID = null;     // ←←← 新增這一行
let zoomTimeout = null;         // ←←← 新增這一行（防止連續 zoom 卡頓）
let cancelFamilyPanInertia = () => {};

function initZoomAndPan() {
    const wrapper = document.getElementById('zoomWrapper');
    const treeContent = document.getElementById('treeContent');
    if (!wrapper || !treeContent) return;

    // 初始設定
    scale = window.innerWidth <= 767 ? 0.72 : 0.82;
    translateX = 0;
    translateY = 0;
    applyTransform(treeContent);

    let lastTouchDistance = 0;
    let velocityX = 0;
    let velocityY = 0;
    let lastPanSample = null;
    let inertiaFrame = 0;

    function cancelInertia() {
        if (inertiaFrame) cancelAnimationFrame(inertiaFrame);
        inertiaFrame = 0;
        velocityX = 0;
        velocityY = 0;
    }

    cancelFamilyPanInertia = cancelInertia;

    function startPan(clientX, clientY) {
        cancelInertia();
        isDragging = true;
        startMouseX = clientX - translateX;
        startMouseY = clientY - translateY;
        lastPanSample = { x: clientX, y: clientY, time: performance.now() };
    }

    function movePan(clientX, clientY) {
        const now = performance.now();
        if (lastPanSample) {
            const elapsed = now - lastPanSample.time;
            if (elapsed > 0 && elapsed <= 100) {
                const sampleX = Math.max(-2, Math.min(2, (clientX - lastPanSample.x) / elapsed));
                const sampleY = Math.max(-2, Math.min(2, (clientY - lastPanSample.y) / elapsed));
                velocityX = velocityX * 0.65 + sampleX * 0.35;
                velocityY = velocityY * 0.65 + sampleY * 0.35;
            } else {
                velocityX = 0;
                velocityY = 0;
            }
        }
        lastPanSample = { x: clientX, y: clientY, time: now };
        translateX = clientX - startMouseX;
        translateY = clientY - startMouseY;
        treeContent.style.transition = 'none';
        applyTransform(treeContent);
    }

    function startInertia() {
        if (Math.hypot(velocityX, velocityY) < 0.025) return;

        let previousTime = performance.now();
        const animate = now => {
            const elapsed = Math.min(now - previousTime, 32);
            previousTime = now;
            const friction = Math.exp(-elapsed / 220);
            velocityX *= friction;
            velocityY *= friction;
            translateX += velocityX * elapsed;
            translateY += velocityY * elapsed;
            applyTransform(treeContent);

            if (Math.hypot(velocityX, velocityY) < 0.025) {
                inertiaFrame = 0;
                velocityX = 0;
                velocityY = 0;
                if (typeof drawAllConnections === 'function') drawAllConnections();
                return;
            }
            inertiaFrame = requestAnimationFrame(animate);
        };
        inertiaFrame = requestAnimationFrame(animate);
    }

    function stopPan(withInertia = false) {
        isDragging = false;
        lastPanSample = null;
        wrapper.style.cursor = 'grab';
        if (withInertia) startInertia();
        else cancelInertia();
    }

    wrapper.style.cursor = 'grab';
    wrapper.addEventListener('mousedown', e => {
        if (e.button !== 0) return;
        startPan(e.clientX, e.clientY);
        wrapper.style.cursor = 'grabbing';
    });

    window.addEventListener('mousemove', e => {
        if (!isDragging) return;
        movePan(e.clientX, e.clientY);
    });

    window.addEventListener('mouseup', () => {
        stopPan(true);
    });

    wrapper.addEventListener('touchstart', e => {
        if (e.touches.length === 1) {
            startPan(e.touches[0].clientX, e.touches[0].clientY);
        } else if (e.touches.length === 2) {
            stopPan();
            lastTouchDistance = Math.hypot(
                e.touches[0].clientX - e.touches[1].clientX,
                e.touches[0].clientY - e.touches[1].clientY
            );
        }
    }, { passive: true });

    wrapper.addEventListener('touchmove', e => {
        if (e.touches.length === 1 && isDragging) {
            e.preventDefault();
            movePan(e.touches[0].clientX, e.touches[0].clientY);
        } else if (e.touches.length === 2) {
            e.preventDefault();
            const wrapperRect = wrapper.getBoundingClientRect();
            const touchCenterX = (e.touches[0].clientX + e.touches[1].clientX) / 2 - wrapperRect.left;
            const touchCenterY = (e.touches[0].clientY + e.touches[1].clientY) / 2 - wrapperRect.top;
            const distance = Math.hypot(
                e.touches[0].clientX - e.touches[1].clientX,
                e.touches[0].clientY - e.touches[1].clientY
            );
            if (!lastTouchDistance) {
                lastTouchDistance = distance;
                return;
            }
            const zoomFactor = distance / lastTouchDistance;
            lastTouchDistance = distance;
            handleZoomLogic(touchCenterX, touchCenterY, zoomFactor);
        }
    }, { passive: false });

    wrapper.addEventListener('touchend', e => {
        if (e.touches.length === 1) {
            startPan(e.touches[0].clientX, e.touches[0].clientY);
            lastTouchDistance = 0;
            return;
        }
        if (e.touches.length === 0) stopPan(true);
        else stopPan();
        lastTouchDistance = e.touches.length === 2
            ? Math.hypot(
                e.touches[0].clientX - e.touches[1].clientX,
                e.touches[0].clientY - e.touches[1].clientY
            )
            : 0;
    });
    wrapper.addEventListener('touchcancel', () => {
        stopPan();
        lastTouchDistance = 0;
    });

    wrapper.addEventListener('wheel', e => {
        e.preventDefault();

        const wrapperRect = wrapper.getBoundingClientRect();
        const mouseX = e.clientX - wrapperRect.left;
        const mouseY = e.clientY - wrapperRect.top;
        const zoomDelta = Math.max(-200, Math.min(200, e.deltaY));
        handleZoomLogic(mouseX, mouseY, Math.exp(-zoomDelta * 0.001));
    }, { passive: false });

    function handleZoomLogic(centerX, centerY, factor) {
        cancelInertia();
        const oldScale = scale;
        let newScale = Math.max(0.3, Math.min(1.5, oldScale * factor));
        if (newScale === oldScale) return;

        const contentX = (centerX - translateX) / oldScale;
        const contentY = (centerY - translateY) / oldScale;
        translateX = centerX - contentX * newScale;
        translateY = centerY - contentY * newScale;
        scale = newScale;

        treeContent.style.transition = 'none';
        applyTransform(treeContent);

        if (zoomTimeout) clearTimeout(zoomTimeout);
        zoomTimeout = setTimeout(() => {
            if (typeof drawAllConnections === 'function') drawAllConnections();
        }, 50);
    }
}

// ==================== 回主軸 ====================
function resetToAdam(targetPersonID = null) {
    const wrapper = document.getElementById('zoomWrapper');
    const treeContent = document.getElementById('treeContent');
    if (!wrapper || !treeContent) return;

    const rootPersonID = targetPersonID || bibleFamilyTree?.[0]?.personID;
    cancelFamilyPanInertia();
    const renderedTransform = getTreeTransformState(treeContent);
    updateNodePosCache();
    const previousScrollLeft = wrapper.scrollLeft;
    const previousScrollTop = wrapper.scrollTop;
    wrapper.scrollTop = 0;
    wrapper.scrollLeft = 0;
    translateX = renderedTransform.translateX - previousScrollLeft;
    translateY = renderedTransform.translateY - previousScrollTop;
    scale = renderedTransform.scale;
    treeContent.style.transition = 'none';
    applyTransform(treeContent);
    void treeContent.offsetWidth;

    scale = (window.innerWidth <= 767) ? 0.72 : 0.82;
    if (rootPersonID) {
        focusedPersonID = rootPersonID;
        highlightFamilyNode(rootPersonID);
    } else {
        treeContent.style.transition = 'transform 700ms ease-in-out';
        applyTransform(treeContent);
    }
}

function applyTransform(treeContent) {
    if (!treeContent) return;
    
    treeContent.style.transformOrigin = '0 0';
    treeContent.style.transform = `translate(${translateX}px, ${translateY}px) scale(${scale})`;

    const THRESHOLD = 0.65; 

    if (scale < THRESHOLD) {
        // 進入縮小模式：此時 CSS 的 absolute 定位會啟動，名字會無視下方 description 置中
        treeContent.classList.add('zoom-out-mode');
        
        let nameScale = (THRESHOLD / scale) * 1.1; 
        const finalScale = Math.min(4, nameScale);
        treeContent.style.setProperty('--name-scale', finalScale);
    } else {
        // 回復正常模式：名字回到原本上半部的位置，下方顯示 description
        treeContent.classList.remove('zoom-out-mode');
        treeContent.style.setProperty('--name-scale', 1);
    }
}

window.addEventListener('load', () => {
    const observer = new MutationObserver(() => {
        if (document.getElementById('familyTreeContainer').classList.contains('active')) {
            setTimeout(() => {
                if (typeof initSearchLogic === 'function') {
                    initSearchLogic();
                }
            }, 800);
        }
    });

    observer.observe(document.getElementById('familyTreeContainer'), {
        attributes: true,
        attributeFilter: ['class']
    });
});

window.toggleBranch = function(personID) {
    function findAndToggle(list) {
        for (let item of list) {
            if (item.personID === personID) {
                item.isExpanded = !item.isExpanded;
                return true;
            }
            if (item.children && findAndToggle(item.children)) return true;
            if (item.olderSiblings && findAndToggle(item.olderSiblings)) return true;
            if (item.youngerSiblings && findAndToggle(item.youngerSiblings)) return true;
        }
        return false;
    }
    
    if (findAndToggle(bibleFamilyTree)) {
        renderTree();
        // 🌟 打開之後自動鎖定該節點，防止頁面跳動
        setTimeout(() => {
            if (typeof window.highlightFamilyNode === 'function') {
                window.highlightFamilyNode(personID);
            }
        }, 100);
    }
    return;
};

window.renderTree = renderTree;
window.resetToAdam = resetToAdam;
window.buildFamilyDataMap = buildFamilyDataMap;
window.setFamilyGenealogy = setFamilyGenealogy;
window.highlightFamilyNode = highlightFamilyNode;
window.handleNodeClick = handleNodeClick;
window.bibleFamilyTree = bibleFamilyTree;
document.addEventListener('DOMContentLoaded', () => {
    initZoomAndPan();
    initFamilyGenealogySelect();
});