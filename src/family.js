let bibleFamilyTree = [];
let nodePosCache = new Map();
let familyDataRows = [];
let activeFamilyGenealogy = 'luke';
let activeLifespanLegendCorner = 'bottom-left';
let activeLifespanLegendCollapsed = false;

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
        if (optionGenealogy === 'lifespan') {
            option.disabled = !rows.some(row => String(row.Birth_Year || '').trim() && String(row.Death_Year || '').trim());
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

function getPersonGeneration(person) {
    const generation = activeFamilyGenealogy === 'matthew'
        ? person.Matthew_Generation
        : person.Generation;
    return parseInt(generation, 10) || parseInt(person.Generation, 10) || 0;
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

    function fillChildren(parentNode, ancestors = new Set()) {
        const nextAncestors = new Set(ancestors);
        nextAncestors.add(parentNode.personID);
        const kids = childrenByParent.get(parentNode.personID) || [];
        parentNode.children = kids
            .filter(k => !k.isMain && !nextAncestors.has(k.personID))
            .map(k => {
                fillChildren(k, nextAncestors);
                return k;
            });
    }

    const mainNodes = Array.from(nodeMap.values())
        .filter(n => n.isMain)
        .sort((a, b) => getPersonGeneration(a) - getPersonGeneration(b));

    updateFamilyGenealogySelect(csvRows, genealogy);

    bibleFamilyTree = mainNodes.map(person => {
        const pID = person.parentID;
        if (pID && childrenByParent.has(pID)) {
            const siblings = childrenByParent.get(pID);
            const mainIdx = siblings.findIndex(s => s.personID === person.personID);
            siblings.forEach((s, idx) => {
                if (s.isMain || s.personID === person.personID) return;
                fillChildren(s, new Set([person.personID]));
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

    if (genealogy === 'lifespan') {
        activeFamilyGenealogy = 'lifespan';
        updateFamilyGenealogySelect(familyDataRows, 'lifespan');
        renderLifespanTimelineView(familyDataRows);
        if (document.getElementById('familyTreeContainer')?.classList.contains('active')) {
            window.offerPageTour?.('family');
        }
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
    if (document.getElementById('familyTreeContainer')?.classList.contains('active')) {
        window.offerPageTour?.('family');
    }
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

function parseFamilyGroups(rawGroup) {
    return String(rawGroup || '')
        .split(/[,，、;；]+/)
        .map(s => s.trim())
        .filter(Boolean);
}

function getKingdomRole(person) {
    const name = String(person.Name || '').trim();
    const desc = String(person.Desc || '').trim();
    const groupTokens = parseFamilyGroups(person.Group);

    if ('Group' in person) {
        if (groupTokens.length === 0 || !groupTokens.some(t => /君王|猶大王|以色列王/.test(t))) {
            return null;
        }
    }

    const unitedBadge = { label: '👑 統一王國君王', badgeClass: 'bg-amber-100 text-amber-800 border-amber-300', cardClass: 'border-l-4 border-l-amber-500 bg-amber-50/40', type: 'united' };
    const judahBadge = { label: '🦁 南國猶大王', badgeClass: 'bg-sky-100 text-sky-800 border-sky-300', cardClass: 'border-l-4 border-l-sky-600 bg-sky-50/40', type: 'judah' };
    const israelBadge = { label: '⚔️ 北國以色列王', badgeClass: 'bg-rose-100 text-rose-800 border-rose-300', cardClass: 'border-l-4 border-l-rose-600 bg-rose-50/40', type: 'israel' };

    if (groupTokens.some(t => t.includes('統一王國'))) return unitedBadge;
    if (groupTokens.some(t => t.includes('北國') || t.includes('以色列王'))) return israelBadge;
    if (groupTokens.some(t => t.includes('南國') || t.includes('猶大王'))) return judahBadge;

    const unitedKings = new Set(['掃羅', '大衛', '所羅門']);
    const hasKingSignal = /王/.test(desc) || groupTokens.some(t => /君王/.test(t));
    if (unitedKings.has(name) && hasKingSignal) return unitedBadge;

    if ((desc.includes('北國') || desc.includes('以色列王') || desc.includes('耶戶王朝')) && !desc.includes('南國')) {
        return israelBadge;
    }
    if (desc.includes('南國') || desc.includes('猶大王') || desc.includes('猶大國')) {
        return judahBadge;
    }

    const judahKings = new Set([
        '羅波安', '亞比雅', '亞比央', '亞撒', '約沙法', '亞他利雅',
        '亞瑪謝', '烏西雅', '烏西亞', '亞撒利雅', '約坦', '亞哈斯', '希西家',
        '瑪拿西', '亞們', '約西亞', '約雅敬', '約雅斤', '耶哥尼雅', '西底家'
    ]);
    const israelKings = new Set([
        '耶羅波安', '耶羅波安一世', '拿答', '巴沙', '以拉', '心利', '暗利', '亞哈',
        '耶戶', '耶羅波安二世', '沙龍', '米拿現', '比加轄', '比加', '何細亞'
    ]);

    if (judahKings.has(name) && hasKingSignal) return judahBadge;
    if (israelKings.has(name) && hasKingSignal) return israelBadge;
    return null;
}

function ensureLifespanTimelineStyles() {
    if (document.getElementById('lifespanTimelineStyles')) return;
    const styleEl = document.createElement('style');
    styleEl.id = 'lifespanTimelineStyles';
    styleEl.textContent = `
        @keyframes lifespanGoldGlow {
            0%, 100% { box-shadow: 0 0 0 2px rgba(245, 158, 11, 0.9), 0 0 10px 2px rgba(251, 191, 36, 0.75); }
            50% { box-shadow: 0 0 0 3px rgba(251, 191, 36, 1), 0 0 16px 4px rgba(245, 158, 11, 0.95); }
        }
        .lifespan-legend-filter {
            position: fixed;
            z-index: 30;
            width: min(640px, 32vw);
            max-width: calc(100vw - 32px);
        }
        .lifespan-legend-filter[data-corner="bottom-left"] { bottom: 16px; left: 16px; }
        .lifespan-legend-filter[data-corner="bottom-right"] { bottom: 16px; right: 16px; }
        .lifespan-legend-filter[data-collapsed="true"] { width: 42px; }
        .lifespan-legend-filter[data-collapsed="true"] .lifespan-legend-filter-content { display: none; }
        .lifespan-legend-filter[data-collapsed="true"] .lifespan-legend-expand-button { display: flex; }
        .lifespan-legend-expand-button {
            display: none;
            width: 42px;
            height: 42px;
            align-items: center;
            justify-content: center;
            border: 1px solid #d6d3d1;
            border-radius: 9999px;
            background: rgba(255, 255, 255, 0.96);
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.18);
            font-size: 19px;
            cursor: pointer;
        }
        .lifespan-legend-drag-handle { cursor: grab; touch-action: none; user-select: none; }
        .lifespan-legend-drag-handle:active { cursor: grabbing; }
        .lifespan-legend-collapse-button {
            margin-left: auto;
            width: 24px;
            height: 24px;
            border: 1px solid #d6d3d1;
            border-radius: 6px;
            background: #fff;
            color: #57534e;
            font-size: 16px;
            line-height: 1;
            cursor: pointer;
        }
        .lifespan-chart-canvas { cursor: grab; touch-action: none; user-select: none; }
        .lifespan-chart-canvas.is-panning,
        .lifespan-chart-canvas.is-panning * { cursor: grabbing !important; }
        .lifespan-timeline-toolbar {
            position: sticky;
            top: 0;
            left: 0;
            z-index: 40;
            box-sizing: border-box;
            height: 40px;
            background: #f9fafb;
        }
        .lifespan-ruler {
            position: sticky;
            top: 40px;
            z-index: 30;
            height: 48px;
            background: #f9fafb;
        }
        .lifespan-tick-lines {
            position: absolute;
            inset: 0;
            pointer-events: none;
        }
        .lifespan-bar-item:hover,
        .lifespan-bar-item.is-focused {
            border-color: #f59e0b !important;
            animation: lifespanGoldGlow 1.1s ease-in-out infinite;
            z-index: 30;
        }
        @media (max-width: 1279px) {
            .lifespan-legend-filter {
                width: min(640px, 32vw);
                max-height: 44vh;
                overflow-y: auto;
                overscroll-behavior: contain;
            }
            .lifespan-legend-filter[data-corner="bottom-left"] { bottom: 8px; left: 8px; }
            .lifespan-legend-filter[data-corner="bottom-right"] { bottom: 8px; right: 8px; }
            .lifespan-legend-filter-content { padding: 8px; }
            .lifespan-legend-sections { gap: 6px; }
            .lifespan-stage-filters,
            .lifespan-group-filters { display: grid; grid-template-columns: minmax(0, 1fr); gap: 4px; }
            .lifespan-stage-filter { padding: 4px !important; font-size: 10px; line-height: 1.2; }
            .lifespan-stage-desc { display: none; }
            .lifespan-group-filter { padding: 4px !important; font-size: 10px; line-height: 1.2; }
            .lifespan-legend-title { margin-bottom: 5px; font-size: 11px; }
        }
        @media (min-width: 768px) {
            .lifespan-legend-filter[data-corner="bottom-left"],
            .lifespan-legend-filter[data-corner="bottom-right"] { bottom: 40px; }
        }
        @media (max-width: 767px) {
            .lifespan-legend-filter { width: min(250px, calc(100vw - 16px)); }
            .lifespan-legend-filter[data-corner="bottom-left"],
            .lifespan-legend-filter[data-corner="bottom-right"] { bottom: calc(1rem + env(safe-area-inset-bottom)); }
            .lifespan-legend-filter[data-collapsed="true"] { width: 3.5rem; }
            .lifespan-legend-expand-button { width: 3.5rem; height: 3.5rem; font-size: 1.5rem; }
            .lifespan-timeline-viewport {
                padding-top: 0;
                scrollbar-width: none;
                -ms-overflow-style: none;
            }
            .lifespan-timeline-viewport::-webkit-scrollbar { display: none; }
        }
        @media (max-width: 760px) {
            .lifespan-legend-filter[data-corner="bottom-left"],
            .lifespan-legend-filter[data-corner="bottom-right"] { bottom: calc(0.65rem + 15px + env(safe-area-inset-bottom)); }
        }
    `;
    document.head.appendChild(styleEl);
}

function renderTimelineView(rows = familyDataRows) {
    const container = document.getElementById('familyTreeContainer');
    if (!container) return;

    if (getComputedStyle(container).position === 'static') {
        container.style.position = 'relative';
    }
    const svg = document.getElementById('treeSvg');
    const nodesLayer = document.getElementById('treeNodesLayer');
    if (svg) svg.innerHTML = '';
    if (nodesLayer) nodesLayer.innerHTML = '';

    ensureLifespanTimelineStyles();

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
        const age = (item.birth !== null && item.death !== null) ? Math.abs(item.death - item.birth) : null;
        const cleanDesc = item.desc
            .replace(/^(?:(?:BC|AD|主前|主後)\s*\d+\s*(?:[-–—~]?\s*(?:BC|AD|主前|主後)?\s*\d+)?\s*[|｜:：]\s*)/i, '')
            .trim();
        const descWithAge = cleanDesc
            ? `${cleanDesc}${age !== null ? `（${age}歲）` : ''}`
            : (age !== null ? `（${age}歲）` : '');
        const barHeight = age !== null ? Math.max(14, Math.min(96, Math.round(age * 0.08))) : 14;
        const barColor = item.kingdom?.type === 'judah'
            ? 'bg-sky-500'
            : item.kingdom?.type === 'israel'
                ? 'bg-rose-500'
                : item.kingdom?.type === 'united'
                    ? 'bg-amber-500'
                    : (item.sortYear < -2500 ? 'bg-sky-400' : item.sortYear < -1500 ? 'bg-emerald-400' : item.sortYear < -1000 ? 'bg-amber-400' : item.sortYear < -500 ? 'bg-rose-400' : 'bg-indigo-400');
        const esc = (value) => (typeof window.escapeHTML === 'function'
            ? window.escapeHTML(String(value ?? ''))
            : String(value ?? '').replace(/[&<>"']/g, ch => ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;'
            }[ch])));
        const kingdomBadge = item.kingdom
            ? `<span class="inline-block text-xs font-bold px-2 py-0.5 rounded-full border ${esc(item.kingdom.badgeClass)}">${esc(item.kingdom.label)}</span>`
            : '';
        const cardHighlight = item.kingdom ? item.kingdom.cardClass : 'border-l-4 border-l-stone-300 bg-white';
        const hasBio = Boolean(String(item.Biography || '').trim());

        return `
            <div class="relative pl-8 pb-5 border-l-2 border-stone-300 last:border-l-0 flex items-stretch gap-2">
                <span class="absolute -left-[9px] top-2 w-4 h-4 rounded-full ${item.kingdom?.type === 'judah' ? 'bg-sky-600' : item.kingdom?.type === 'israel' ? 'bg-rose-600' : item.kingdom?.type === 'united' ? 'bg-amber-500' : 'bg-stone-500'} ring-4 ring-stone-50"></span>
                <div class="w-1.5 shrink-0 rounded-full ${barColor} mt-1" style="height:${barHeight}px;" title="${esc(age !== null ? `在世 ${age} 年` : yearText)}"></div>
                <div class="flex-1 rounded-lg border border-stone-200 shadow-sm p-3.5 ${esc(cardHighlight)}">
                    <div class="flex flex-wrap items-center justify-between gap-2 mb-1">
                        <span class="text-xs font-semibold text-stone-500">${esc(yearText)}</span>
                        ${kingdomBadge}
                    </div>
                    <div class="flex items-center justify-between gap-2">
                        <h4 class="text-base font-bold text-stone-800">${esc(item.name)}${item.en ? ` <span class="text-xs font-normal text-stone-500">${esc(item.en)}</span>` : ''}</h4>
                        ${hasBio ? `<button type="button" class="timeline-bio-btn text-xs px-2.5 py-1 rounded bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100" data-person-id="${esc(item.personID)}">📜 生平</button>` : ''}
                    </div>
                    ${descWithAge ? `<p class="text-xs text-stone-600 mt-1.5 leading-relaxed">${esc(descWithAge)}</p>` : ''}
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
                <div class="mt-4 pt-3">${timelineItemsHtml}</div>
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

let lifespanZoomMultiplier = 1.0;
let activeLifespanStages = new Set(['s4', 's5']);
let activeLifespanGroup = 'kings';
let lifespanAnimFrameId = null;
let lifespanPanInertiaFrameId = null;
let lifespanViewportState = null;

const LIFESPAN_ROLE_GROUPS = [
    { id: 'all', label: '🌐 全部人物' },
    { id: 'messiah', label: '⭐ 彌賽亞主軸' },
    { id: 'aaron', label: '🕎 亞倫的後裔' },
    { id: 'judges', label: '⚖️ 士師' },
    { id: 'kings', label: '👑 君王' },
    { id: 'prophets', label: '📜 先知' },
    { id: 'disciples', label: '✝️ 門徒 / 使徒' }
];

function getLifespanRoleGroups(row, kingdom, rowById) {
    const groups = new Set();
    const tokens = parseFamilyGroups(row.Group);

    tokens.forEach(token => {
        if (/彌賽亞主軸/.test(token)) groups.add('messiah');
        if (/亞倫的後裔|祭司/.test(token)) groups.add('aaron');
        if (/士師/.test(token)) groups.add('judges');
        if (/君王|猶大王|以色列王/.test(token)) groups.add('kings');
        if (/先知/.test(token)) groups.add('prophets');
        if (/門徒|使徒/.test(token)) groups.add('disciples');
    });

    if ('Group' in row) {
        return groups;
    }

    const desc = String(row.Desc || '');
    const gender = String(row.Gender || '').trim().toUpperCase();
    const otNt = String(row.OT_NT || '').trim().toUpperCase();
    const mainFlag = String(row.Main || '').trim().toUpperCase();

    if (mainFlag === 'Y') groups.add('messiah');
    if (
        kingdom ||
        /(?:猶大|以色列|統一王國|南北分裂).*(?:君王|國王|王)|(?:第一|第二|第三|第四|第五|第六|第七|第八|第九|第十|末代).*君王|智慧之王|以色列.*王|猶大.*王/.test(desc)
    ) {
        groups.add('kings');
    }
    if (/士師/.test(desc)) groups.add('judges');

    let isAaronLine = false;
    let cur = row;
    const visited = new Set();
    while (cur && !visited.has(cur.PersonID)) {
        const pid = String(cur.PersonID || '').trim();
        if (pid === 'Aaron001') {
            isAaronLine = true;
            break;
        }
        visited.add(pid);
        cur = rowById.get(String(cur.ParentID || '').trim());
    }
    if (isAaronLine || (/大祭司|祭司/.test(desc) && gender !== 'F')) {
        groups.add('aaron');
    }

    if (/先知/.test(desc) && !/殺.*先知/.test(desc)) groups.add('prophets');
    if (/使徒|門徒/.test(desc) && otNt === 'NT') groups.add('disciples');

    return groups;
}

function getNiceTickStep(visibleYears, targetIntervals = 10) {
    const rawStep = Math.max(1, visibleYears / Math.max(2, targetIntervals));
    const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const residual = rawStep / magnitude;
    let niceFactor = 1;
    if (residual > 5) niceFactor = 10;
    else if (residual > 2.5) niceFactor = 5;
    else if (residual > 2) niceFactor = 2.5;
    else if (residual > 1) niceFactor = 2;
    return Math.max(1, Math.round(niceFactor * magnitude));
}

const LIFESPAN_STAGES = [
    { id: 's1', title: '1. 創造與洪水時期', desc: '亞當至挪亞（主前 ~4004–2348 年）', start: -4050, end: -2348, barCls: 'bg-emerald-500 border-emerald-700 text-white', bandCls: 'bg-emerald-100/80 text-emerald-900 border-emerald-400', btnCls: 'bg-emerald-100 border-emerald-400 text-emerald-900' },
    { id: 's2', title: '2. 列祖時期', desc: '亞伯拉罕至約瑟（主前 ~2348–1800 年）', start: -2348, end: -1800, barCls: 'bg-amber-500 border-amber-700 text-stone-950', bandCls: 'bg-amber-100/80 text-amber-900 border-amber-400', btnCls: 'bg-amber-100 border-amber-400 text-amber-900' },
    { id: 's3', title: '3. 出埃及與士師時期', desc: '摩西、約書亞與士師（主前 ~1800–1050 年）', start: -1800, end: -1050, barCls: 'bg-teal-500 border-teal-700 text-white', bandCls: 'bg-teal-100/80 text-teal-900 border-teal-400', btnCls: 'bg-teal-100 border-teal-400 text-teal-900' },
    { id: 's4', title: '4. 建國與南國猶大', desc: '統一王國至南國猶大時期（主前 1050–586 年）', start: -1050, end: -586, barCls: 'bg-orange-500 border-orange-700 text-white', bandCls: 'bg-orange-100/80 text-orange-900 border-orange-400', btnCls: 'bg-orange-100 border-orange-400 text-orange-900' },
    { id: 's5', title: '5. 北國以色列', desc: '北國以色列時期（主前 930–722 年）', start: -930, end: -722, barCls: 'bg-sky-500 border-sky-700 text-white', bandCls: 'bg-sky-100/80 text-sky-900 border-sky-400', btnCls: 'bg-sky-100 border-sky-400 text-sky-900' },
    { id: 's6', title: '6. 被擄歸回與新約', desc: '歸回重建至基督降生（主前 586–主後）', start: -586, end: 200, barCls: 'bg-purple-500 border-purple-700 text-white', bandCls: 'bg-purple-100/80 text-purple-900 border-purple-400', btnCls: 'bg-purple-100 border-purple-400 text-purple-900' }
];

function getLifespanStage(startYear, kingdom = null) {
    if (kingdom?.type === 'israel') return LIFESPAN_STAGES[4];
    if (kingdom?.type === 'judah' || kingdom?.type === 'united') return LIFESPAN_STAGES[3];
    return LIFESPAN_STAGES.find(s => startYear >= s.start && startYear < s.end) || LIFESPAN_STAGES[LIFESPAN_STAGES.length - 1];
}

function renderLifespanTimelineView(rows = familyDataRows, options = {}) {
    const animateDurationMs = Number(options.animateDurationMs || 0);
    if (lifespanAnimFrameId) {
        cancelAnimationFrame(lifespanAnimFrameId);
        lifespanAnimFrameId = null;
    }
    if (lifespanPanInertiaFrameId) {
        cancelAnimationFrame(lifespanPanInertiaFrameId);
        lifespanPanInertiaFrameId = null;
    }

    const container = document.getElementById('familyTreeContainer');
    if (!container) return;

    if (getComputedStyle(container).position === 'static') {
        container.style.position = 'relative';
    }

    const svg = document.getElementById('treeSvg');
    const nodesLayer = document.getElementById('treeNodesLayer');
    if (svg) svg.innerHTML = '';
    if (nodesLayer) nodesLayer.innerHTML = '';

    ensureLifespanTimelineStyles();

    let timelineEl = document.getElementById('familyTimelineView');
    if (!timelineEl) {
        timelineEl = document.createElement('div');
        timelineEl.id = 'familyTimelineView';
        container.appendChild(timelineEl);
    }

    const rowById = new Map(rows.map(r => [String(r.PersonID || '').trim(), r]));
    const entries = rows
        .map(row => {
            const birth = parseTimelineYear(row.Birth_Year, row.OT_NT);
            const death = parseTimelineYear(row.Death_Year, row.OT_NT);
            if (birth === null || death === null) return null;
            const start = Math.min(birth, death);
            const end = Math.max(birth, death);
            const kingdom = getKingdomRole(row);
            const stage = getLifespanStage(start, kingdom);
            const groups = getLifespanRoleGroups(row, kingdom, rowById);
            return {
                personID: String(row.PersonID || '').trim(),
                name: String(row.Name || row.en || '').trim(),
                en: String(row.en || '').trim(),
                desc: String(row.Desc || '').trim(),
                hasBio: Boolean(String(row.Biography || '').trim()),
                firstAppearanceRef: String(row.first_appearance_ref || row.verse_ref || '').trim(),
                start,
                end,
                age: end - start,
                stage,
                kingdom,
                groups
            };
        })
        .filter(Boolean)
        .filter(item => activeLifespanStages.has(item.stage.id))
        .filter(item => activeLifespanGroup === 'all' || item.groups.has(activeLifespanGroup))
        .sort((a, b) => a.start - b.start || a.end - b.end);

    const activeStagesList = LIFESPAN_STAGES.filter(s => activeLifespanStages.has(s.id));
    const rawMinYear = entries.length
        ? Math.min(...entries.map(e => e.start))
        : (activeStagesList.length ? Math.min(...activeStagesList.map(s => s.start)) : -4050);
    const rawMaxYear = entries.length
        ? Math.max(...entries.map(e => e.end))
        : (activeStagesList.length ? Math.max(...activeStagesList.map(s => s.end)) : 200);
    const targetMinYear = rawMinYear - 100;
    const targetRulerMaxYear = rawMaxYear + 100;
    const leftPad = 95;
    const rightPad = 100;
    const availableWidth = Math.max(600, (container.clientWidth || window.innerWidth || 1000) - 28);
    const bestFitPxPerYear = (availableWidth - leftPad - rightPad) / Math.max(100, targetRulerMaxYear - targetMinYear);
    const targetPxPerYear = Math.max(0.08, bestFitPxPerYear * lifespanZoomMultiplier);

    const shouldAnimate = animateDurationMs > 0 && lifespanViewportState !== null;
    const startMinYear = shouldAnimate ? lifespanViewportState.minYear : targetMinYear;
    const startPxPerYear = shouldAnimate ? lifespanViewportState.pxPerYear : targetPxPerYear;

    const minYear = startMinYear;
    const pxPerYear = startPxPerYear;
    const rulerMaxYear = targetRulerMaxYear;
    const rowHeight = 20;
    const topRulerHeight = 48;
    const bottomEraHeight = 8;
    const placedEntries = entries.map((entry, idx) => ({ ...entry, rowIndex: idx }));
    const rowEndYears = placedEntries;
    const chartWidth = Math.max(availableWidth, Math.ceil((rulerMaxYear - minYear) * pxPerYear) + leftPad + rightPad);
    const infoBoxTop = topRulerHeight + Math.min(11, rowEndYears.length) * rowHeight + 16;
    const infoBoxWidth = Math.max(320, Math.min(460, Math.round(((-2500) - targetMinYear) * targetPxPerYear) + leftPad - 24));
    const chartHeight = Math.max(
        topRulerHeight + rowEndYears.length * rowHeight + bottomEraHeight + 16,
        infoBoxTop + 420
    );

    const getBarColor = (item) => item.stage.barCls;

    const buildTicksHtml = (curMinYear, curPxPerYear, curChartWidth) => {
        const visibleYears = Math.max(50, (availableWidth - leftPad - rightPad) / curPxPerYear);
        const targetIntervals = Math.max(5, Math.min(14, Math.round(availableWidth / 110)));
        const tickStep = getNiceTickStep(visibleYears, targetIntervals);
        const curMaxYear = curMinYear + Math.max(100, (curChartWidth - leftPad - rightPad) / curPxPerYear);
        const firstTick = Math.ceil(curMinYear / tickStep) * tickStep;
        let labelsHtml = '';
        let linesHtml = '';
        for (let y = firstTick; y <= curMaxYear; y += tickStep) {
            const x = leftPad + (y - curMinYear) * curPxPerYear;
            const bcLabel = y < 0 ? `BC ${Math.abs(y)}` : (y === 0 ? 'AD 1' : `AD ${y}`);
            labelsHtml += `
                <span class="absolute top-0.5 -translate-x-1/2 px-1.5 py-0.5 text-[11px] font-bold text-stone-700 whitespace-nowrap z-20" style="left:${x}px;">${bcLabel}</span>
            `;
            linesHtml += `
                <div class="absolute top-6 bottom-0 border-l border-dashed border-stone-400/70 pointer-events-none z-10" style="left:${x}px;"></div>
            `;
        }
        return { labelsHtml, linesHtml };
    };

    const { labelsHtml: ticksHtml, linesHtml: tickLinesHtml } = buildTicksHtml(minYear, pxPerYear, chartWidth);
    const topYearBarHtml = `
        <div class="absolute top-0 left-0 right-0 h-6 bg-stone-200/80 border-b border-stone-300 z-10 pointer-events-none"></div>
    `;

    const escRow = (value) => (typeof window.escapeHTML === 'function'
        ? window.escapeHTML(String(value ?? ''))
        : String(value ?? '').replace(/[&<>"']/g, ch => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        }[ch])));
    const rowsHtml = placedEntries.map((item) => {
        const top = topRulerHeight + item.rowIndex * rowHeight;
        const left = leftPad + (item.start - minYear) * pxPerYear;
        const width = Math.max(6, (item.end - item.start) * pxPerYear);
        const colorCls = getBarColor(item);
        const title = `${item.name}（${formatTimelineYear(item.start)} － ${formatTimelineYear(item.end)}，享年 ${item.age} 歲）`;

        return `
            <div class="lifespan-row absolute left-0 right-0 flex items-center z-20" data-start="${item.start}" data-end="${item.end}" style="top:${top}px; height:${rowHeight}px;">
                <button type="button" class="lifespan-person-name lifespan-person-trigger absolute text-[11px] font-bold text-stone-800 hover:text-amber-700 hover:underline whitespace-nowrap text-right pr-1.5 cursor-pointer bg-transparent border-0 leading-none pointer-events-auto"
                      data-person-id="${escRow(item.personID)}"
                      style="right:calc(100% - ${left}px);">
                    ${escRow(item.name)}
                </button>
                <div class="lifespan-person-trigger lifespan-bar-item absolute h-3.5 rounded border shadow-sm select-none cursor-pointer pointer-events-auto ${colorCls}"
                     data-person-id="${escRow(item.personID)}"
                     style="left:${left}px; width:${width}px;"
                     title="${escRow(title)}">
                </div>
                <span class="lifespan-person-age absolute text-[10px] text-stone-500 whitespace-nowrap pl-1 leading-none pointer-events-none"
                      style="left:${left + width}px;">
                    ${item.age}歲
                </span>
            </div>
        `;
    }).join('');

    const eras = LIFESPAN_STAGES.filter(s => activeLifespanStages.has(s.id)).map(s => ({ label: s.title, start: s.start, end: s.end, cls: s.bandCls }));

    const erasHtml = eras.map(era => {
        const clampedStart = Math.max(minYear, era.start);
        const clampedEnd = Math.min(rulerMaxYear, era.end);
        if (clampedEnd <= clampedStart) return '';
        const left = leftPad + (clampedStart - minYear) * pxPerYear;
        const width = Math.max(24, (clampedEnd - clampedStart) * pxPerYear);
        return `
            <div class="lifespan-era-band absolute bottom-0 border-x opacity-65 pointer-events-none ${era.cls}"
                 data-start="${era.start}" data-end="${era.end}"
                 style="top:24px; left:${left}px; width:${width}px;">
                <div class="px-1.5 py-1 text-[11px] font-bold text-center truncate border-b border-current/20">${era.label}</div>
            </div>
        `;
    }).join('');

    const headerEl = document.getElementById('familyHeader');
    const headerBottom = headerEl
        ? headerEl.getBoundingClientRect().bottom - container.getBoundingClientRect().top
        : 64;
    timelineEl.className = 'absolute left-0 right-0 bottom-0 overflow-auto bg-stone-50 px-3 py-2 z-20 lifespan-timeline-viewport';
    timelineEl.style.top = `${Math.max(0, headerBottom)}px`;
    timelineEl.innerHTML = `
        <div class="lifespan-timeline-toolbar -mx-3 px-3 flex items-center justify-end gap-1.5 text-xs">
            <button type="button" id="lifespanZoomOut" class="px-2.5 py-1 rounded bg-white border border-stone-300 hover:bg-stone-100 font-semibold">➖ 縮小</button>
            <button type="button" id="lifespanZoomReset" class="px-2.5 py-1 rounded bg-white border border-stone-300 hover:bg-stone-100 font-semibold">${Math.round(lifespanZoomMultiplier * 100)}%</button>
            <button type="button" id="lifespanZoomIn" class="px-2.5 py-1 rounded bg-white border border-stone-300 hover:bg-stone-100 font-semibold">➕ 放大</button>
        </div>
        <div id="lifespanChartCanvas" class="relative bg-stone-50 border-t border-b border-stone-200 lifespan-chart-canvas" style="width:${chartWidth}px; height:${chartHeight}px;">
            <div id="lifespanRuler" class="lifespan-ruler" style="width:${chartWidth}px;">
                ${topYearBarHtml}
                <div id="lifespanTicksLayer" class="pointer-events-none">${ticksHtml}</div>
            </div>
            <div id="lifespanTickLines" class="lifespan-tick-lines">${tickLinesHtml}</div>
            ${erasHtml}
            ${rowsHtml || '<div class="absolute inset-x-0 top-24 text-center text-sm text-stone-500">目前篩選條件下沒有符合的人物，請調整左下角時代或右側群組篩選。</div>'}
        </div>
        <div id="lifespanLegendFilter" class="lifespan-legend-filter" data-corner="${activeLifespanLegendCorner}" data-collapsed="${activeLifespanLegendCollapsed}">
            <button type="button" class="lifespan-legend-expand-button" aria-label="展開篩選面板" title="展開篩選面板">🎚️</button>
            <div class="rounded-xl border border-stone-300 bg-white/95 backdrop-blur-sm p-3 shadow-md lifespan-legend-filter-content">
                <div class="lifespan-legend-drag-handle mb-2 flex items-center gap-1 text-[11px] font-semibold text-stone-500">
                    <span aria-hidden="true">⠿ 拖曳移動篩選面板</span>
                    <button type="button" class="lifespan-legend-collapse-button" aria-label="收起篩選面板" title="收起篩選面板">−</button>
                </div>
                <div class="lifespan-legend-sections flex flex-row gap-2">
                    <div class="flex-1 min-w-0">
                        <h4 class="lifespan-legend-title text-xs font-bold text-stone-800 mb-2">📊 時代</h4>
                        <div class="lifespan-stage-filters text-[11px]">
                            ${LIFESPAN_STAGES.map(s => {
                                const active = activeLifespanStages.has(s.id);
                                return `<button type="button" class="lifespan-stage-filter w-full text-left p-1.5 rounded border transition-opacity ${s.btnCls} ${active ? 'opacity-100 font-semibold' : 'opacity-40 line-through'}" data-stage-id="${s.id}"><strong>${s.title}</strong><span class="lifespan-stage-desc">：${s.desc}</span></button>`;
                            }).join('')}
                        </div>
                    </div>
                    <div class="flex-1 min-w-0 border-l border-stone-200 pl-2">
                        <h4 class="lifespan-legend-title text-xs font-bold text-stone-800 mb-2">🏷️ 群組</h4>
                        <div class="lifespan-group-filters grid grid-cols-1 gap-1 text-[11px]">
                            ${LIFESPAN_ROLE_GROUPS.map(g => {
                                const active = activeLifespanGroup === g.id;
                                return `<button type="button" class="lifespan-group-filter w-full text-left px-2 py-1.5 rounded border transition-colors ${active ? 'bg-amber-100 border-amber-500 text-amber-950 font-semibold' : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'}" data-group-id="${g.id}">${g.label}</button>`;
                            }).join('')}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;

    const legend = document.getElementById('lifespanLegendFilter');
    const dragHandle = legend?.querySelector('.lifespan-legend-drag-handle');
    legend?.querySelector('.lifespan-legend-collapse-button')?.addEventListener('click', () => {
        activeLifespanLegendCollapsed = true;
        legend.dataset.collapsed = 'true';
    });
    legend?.querySelector('.lifespan-legend-expand-button')?.addEventListener('click', () => {
        activeLifespanLegendCollapsed = false;
        legend.dataset.collapsed = 'false';
    });
    dragHandle?.addEventListener('pointerdown', event => {
    if (event.target.closest('button')) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const rect = legend.getBoundingClientRect();
    legend.style.left = `${rect.left}px`;
    legend.style.top = `${rect.top}px`;
    legend.style.right = 'auto';
    legend.style.bottom = 'auto';
    dragHandle.setPointerCapture(event.pointerId);
    const offsetX = event.clientX - rect.left;
    const offsetY = event.clientY - rect.top;

    const onPointerMove = moveEvent => {
        const maxLeft = Math.max(8, window.innerWidth - legend.offsetWidth - 8);
        const maxTop = Math.max(8, window.innerHeight - legend.offsetHeight - 8);
        legend.style.left = `${Math.max(8, Math.min(maxLeft, moveEvent.clientX - offsetX))}px`;
        legend.style.top = `${Math.max(8, Math.min(maxTop, moveEvent.clientY - offsetY))}px`;
    };
    const onPointerUp = upEvent => {
        const horizontal = upEvent.clientX < window.innerWidth / 2 ? 'left' : 'right';
        activeLifespanLegendCorner = `bottom-${horizontal}`;
        legend.dataset.corner = activeLifespanLegendCorner;
        legend.style.left = '';
        legend.style.top = '';
        legend.style.right = '';
        legend.style.bottom = '';
        dragHandle.removeEventListener('pointermove', onPointerMove);
        dragHandle.removeEventListener('pointerup', onPointerUp);
        dragHandle.removeEventListener('pointercancel', onPointerUp);
    };

    dragHandle.addEventListener('pointermove', onPointerMove);
    dragHandle.addEventListener('pointerup', onPointerUp);
    dragHandle.addEventListener('pointercancel', onPointerUp);
    });

    lifespanViewportState = { minYear, pxPerYear };

    const updateViewport = (curMinYear, curPxPerYear) => {
        lifespanViewportState = { minYear: curMinYear, pxPerYear: curPxPerYear };
        const canvasEl = document.getElementById('lifespanChartCanvas');
        const ticksLayer = document.getElementById('lifespanTicksLayer');
        if (!canvasEl) return;

        const curChartWidth = Math.max(availableWidth, Math.ceil((targetRulerMaxYear - curMinYear) * curPxPerYear) + leftPad + rightPad);
        canvasEl.style.width = `${curChartWidth}px`;

        const rulerEl = document.getElementById('lifespanRuler');
        const tickLinesEl = document.getElementById('lifespanTickLines');
        const tickMarkup = buildTicksHtml(curMinYear, curPxPerYear, curChartWidth);
        if (ticksLayer) {
            ticksLayer.innerHTML = tickMarkup.labelsHtml;
        }
        if (rulerEl) rulerEl.style.width = `${curChartWidth}px`;
        if (tickLinesEl) {
            tickLinesEl.innerHTML = tickMarkup.linesHtml;
        }

        canvasEl.querySelectorAll('.lifespan-era-band').forEach(band => {
            const eStart = Number(band.dataset.start);
            const eEnd = Number(band.dataset.end);
            const clampedStart = Math.max(curMinYear, eStart);
            const clampedEnd = Math.min(targetRulerMaxYear, eEnd);
            if (clampedEnd <= clampedStart) {
                band.style.display = 'none';
                return;
            }
            band.style.display = '';
            band.style.left = `${leftPad + (clampedStart - curMinYear) * curPxPerYear}px`;
            band.style.width = `${Math.max(24, (clampedEnd - clampedStart) * curPxPerYear)}px`;
        });

        canvasEl.querySelectorAll('.lifespan-row').forEach(rowEl => {
            const rStart = Number(rowEl.dataset.start);
            const rEnd = Number(rowEl.dataset.end);
            const left = leftPad + (rStart - curMinYear) * curPxPerYear;
            const width = Math.max(6, (rEnd - rStart) * curPxPerYear);
            const nameEl = rowEl.querySelector('.lifespan-person-name');
            const barEl = rowEl.querySelector('.lifespan-bar-item');
            const ageEl = rowEl.querySelector('.lifespan-person-age');
            if (nameEl) nameEl.style.right = `calc(100% - ${left}px)`;
            if (barEl) {
                barEl.style.left = `${left}px`;
                barEl.style.width = `${width}px`;
            }
            if (ageEl) ageEl.style.left = `${left + width}px`;
        });
    };

    if (shouldAnimate && (Math.abs(startMinYear - targetMinYear) > 0.01 || Math.abs(startPxPerYear - targetPxPerYear) > 0.0001)) {
        const animStart = performance.now();
        const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
        const step = (now) => {
            const elapsed = now - animStart;
            const progress = Math.min(1, elapsed / animateDurationMs);
            const eased = easeInOutCubic(progress);
            const curMin = startMinYear + (targetMinYear - startMinYear) * eased;
            const curPx = startPxPerYear + (targetPxPerYear - startPxPerYear) * eased;
            updateViewport(curMin, curPx);
            if (progress < 1) {
                lifespanAnimFrameId = requestAnimationFrame(step);
            } else {
                lifespanAnimFrameId = null;
            }
        };
        lifespanAnimFrameId = requestAnimationFrame(step);
    }

    const rerenderWithZoom = (nextMult, durationMs = 0) => {
        lifespanZoomMultiplier = Math.max(0.5, Math.min(6.0, nextMult));
        renderLifespanTimelineView(rows, { animateDurationMs: durationMs });
    };

    document.getElementById('lifespanZoomOut')?.addEventListener('click', () => rerenderWithZoom(lifespanZoomMultiplier * 0.75, 300));
    document.getElementById('lifespanZoomIn')?.addEventListener('click', () => rerenderWithZoom(lifespanZoomMultiplier * 1.35, 300));
    document.getElementById('lifespanZoomReset')?.addEventListener('click', () => rerenderWithZoom(1.0, 300));
    document.getElementById('lifespanChartCanvas')?.addEventListener('wheel', (e) => {
        e.preventDefault();
        rerenderWithZoom(lifespanZoomMultiplier * (e.deltaY < 0 ? 1.15 : 0.85));
    }, { passive: false });

    let pinchStartDist = null;
    let pinchStartMult = lifespanZoomMultiplier;
    const chartCanvas = document.getElementById('lifespanChartCanvas');
    let chartPanState = null;
    let draggedPersonTrigger = null;
    let chartVelocityX = 0;
    let chartVelocityY = 0;
    const cancelChartInertia = () => {
        if (lifespanPanInertiaFrameId) cancelAnimationFrame(lifespanPanInertiaFrameId);
        lifespanPanInertiaFrameId = null;
        chartVelocityX = 0;
        chartVelocityY = 0;
    };
    const startChartInertia = () => {
        if (Math.hypot(chartVelocityX, chartVelocityY) < 0.025) return;
        let previousTime = performance.now();
        const animate = now => {
            const elapsed = Math.min(now - previousTime, 32);
            previousTime = now;
            const friction = Math.exp(-elapsed / 220);
            chartVelocityX *= friction;
            chartVelocityY *= friction;
            const previousScrollLeft = timelineEl.scrollLeft;
            const previousScrollTop = timelineEl.scrollTop;
            timelineEl.scrollLeft += chartVelocityX * elapsed;
            timelineEl.scrollTop += chartVelocityY * elapsed;
            if (timelineEl.scrollLeft === previousScrollLeft) chartVelocityX = 0;
            if (timelineEl.scrollTop === previousScrollTop) chartVelocityY = 0;

            if (Math.hypot(chartVelocityX, chartVelocityY) < 0.025) {
                lifespanPanInertiaFrameId = null;
                chartVelocityX = 0;
                chartVelocityY = 0;
                return;
            }
            lifespanPanInertiaFrameId = requestAnimationFrame(animate);
        };
        lifespanPanInertiaFrameId = requestAnimationFrame(animate);
    };
    const moveChartPointer = event => {
        if (!chartPanState || event.pointerId !== chartPanState.pointerId) return;
        const deltaX = event.clientX - chartPanState.startX;
        const deltaY = event.clientY - chartPanState.startY;
        const now = performance.now();
        const sampleElapsed = now - chartPanState.lastSample.time;
        if (sampleElapsed > 0 && sampleElapsed <= 100) {
            const sampleX = Math.max(-2, Math.min(2, (chartPanState.lastSample.x - event.clientX) / sampleElapsed));
            const sampleY = Math.max(-2, Math.min(2, (chartPanState.lastSample.y - event.clientY) / sampleElapsed));
            chartVelocityX = chartVelocityX * 0.65 + sampleX * 0.35;
            chartVelocityY = chartVelocityY * 0.65 + sampleY * 0.35;
        } else {
            chartVelocityX = 0;
            chartVelocityY = 0;
        }
        chartPanState.lastSample = { x: event.clientX, y: event.clientY, time: now };
        if (!chartPanState.moved && Math.hypot(deltaX, deltaY) >= 6) {
            chartPanState.moved = true;
            chartCanvas.classList.add('is-panning');
        }
        if (!chartPanState.moved) return;
        event.preventDefault();
        timelineEl.scrollLeft = chartPanState.scrollLeft - deltaX;
        timelineEl.scrollTop = chartPanState.scrollTop - deltaY;
    };
    const finishChartPointer = (event, suppressClick = true) => {
        if (!chartPanState || (event && event.pointerId !== chartPanState.pointerId)) return;
        const state = chartPanState;
        document.removeEventListener('pointermove', moveChartPointer);
        document.removeEventListener('pointerup', finishChartPointer);
        document.removeEventListener('pointercancel', cancelChartPointer);
        chartCanvas.classList.remove('is-panning');
        chartPanState = null;
        if (suppressClick && state.moved) {
            const personTrigger = state.target.closest('.lifespan-person-trigger');
            if (personTrigger) {
                draggedPersonTrigger = personTrigger;
                window.setTimeout(() => {
                    if (draggedPersonTrigger === personTrigger) draggedPersonTrigger = null;
                }, 500);
            }
            startChartInertia();
        } else {
            cancelChartInertia();
        }
    };
    const cancelChartPointer = event => finishChartPointer(event, false);
    chartCanvas?.addEventListener('pointerdown', event => {
        if (event.pointerType === 'touch' && !event.isPrimary) {
            finishChartPointer(null, false);
            return;
        }
        if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
        cancelChartInertia();
        if (event.target.closest('button, a, input, select, textarea')) return;

        chartPanState = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            scrollLeft: timelineEl.scrollLeft,
            scrollTop: timelineEl.scrollTop,
            lastSample: { x: event.clientX, y: event.clientY, time: performance.now() },
            target: event.target,
            moved: false
        };
        document.addEventListener('pointermove', moveChartPointer);
        document.addEventListener('pointerup', finishChartPointer);
        document.addEventListener('pointercancel', cancelChartPointer);
    });
    chartCanvas?.addEventListener('touchstart', (e) => {
        if (e.touches.length === 2) {
            pinchStartDist = Math.hypot(
                e.touches[0].clientX - e.touches[1].clientX,
                e.touches[0].clientY - e.touches[1].clientY
            );
            pinchStartMult = lifespanZoomMultiplier;
        }
    }, { passive: true });
    chartCanvas?.addEventListener('touchmove', (e) => {
        if (e.touches.length === 2 && pinchStartDist) {
            e.preventDefault();
            const dist = Math.hypot(
                e.touches[0].clientX - e.touches[1].clientX,
                e.touches[0].clientY - e.touches[1].clientY
            );
            rerenderWithZoom(pinchStartMult * (dist / pinchStartDist));
        }
    }, { passive: false });
    chartCanvas?.addEventListener('touchend', () => {
        pinchStartDist = null;
    }, { passive: true });

    timelineEl.querySelectorAll('.lifespan-stage-filter').forEach(btn => {
        btn.addEventListener('click', () => {
            const id = btn.dataset.stageId;
            if (activeLifespanStages.has(id)) {
                activeLifespanStages.delete(id);
            } else {
                activeLifespanStages.add(id);
            }
            renderLifespanTimelineView(rows, { animateDurationMs: 1000 });
        });
    });

    timelineEl.querySelectorAll('.lifespan-group-filter').forEach(btn => {
        btn.addEventListener('click', () => {
            const gid = btn.dataset.groupId;
            activeLifespanGroup = (gid === 'all' || activeLifespanGroup === gid) ? 'all' : gid;
            if (activeLifespanStages.size === 0) {
                activeLifespanStages = new Set(LIFESPAN_STAGES.map(s => s.id));
            }
            renderLifespanTimelineView(rows, { animateDurationMs: 1000 });
        });
    });

    const entryById = new Map(placedEntries.map(e => [e.personID, e]));
    document.getElementById('lifespanChartCanvas')?.addEventListener('click', (e) => {
        const el = e.target.closest('.lifespan-person-trigger');
        if (!el) return;
        if (el === draggedPersonTrigger) {
            draggedPersonTrigger = null;
            e.preventDefault();
            return;
        }
        const item = entryById.get(el.dataset.personId);
        if (!item) return;

        let modal = document.getElementById('lifespanPersonModal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'lifespanPersonModal';
            document.body.appendChild(modal);
        }

        const esc = (value) => (typeof window.escapeHTML === 'function'
            ? window.escapeHTML(String(value ?? ''))
            : String(value ?? '').replace(/[&<>"']/g, ch => ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;'
            }[ch])));

        const yearText = `${formatTimelineYear(item.start)} － ${formatTimelineYear(item.end)}`;
        const cleanDesc = item.desc
            .replace(/^(?:(?:BC|AD|主前|主後)\s*\d+\s*(?:[-–—~]?\s*(?:BC|AD|主前|主後)?\s*\d+)?\s*[|｜:：]\s*)/i, '')
            .trim();
        const descWithAge = cleanDesc
            ? `${cleanDesc}（${item.age}歲）`
            : `（${item.age}歲）`;
        const kingdomBadge = item.kingdom
            ? `<span class="inline-block text-xs font-bold px-2 py-0.5 rounded-full border ${esc(item.kingdom.badgeClass)}">${esc(item.kingdom.label)}</span>`
            : '';
        const rawCardHighlight = item.kingdom ? item.kingdom.cardClass : 'border-l-4 border-l-stone-300';
        const cardHighlight = rawCardHighlight.replace(/\bbg-\S+/g, '').trim();

        const rawPersonRow = familyDataRows.find(row => String(row.PersonID || '').trim() === item.personID);
        let sameTarget = null;
        if (rawPersonRow) {
            try {
                sameTarget = getSamePersonLinkTarget(rawPersonRow);
            } catch {
                sameTarget = null;
            }
        }
        const originRect = el.getBoundingClientRect();
        const originCenterX = originRect.left + originRect.width / 2;
        const originCenterY = originRect.top + originRect.height / 2;
        const dx = originCenterX - (window.innerWidth / 2);
        const dy = originCenterY - (window.innerHeight / 2);

        modal.className = 'fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 p-4 transition-opacity duration-250 ease-out opacity-0';
        modal.innerHTML = `
            <div id="lifespanModalCard" class="w-full max-w-lg rounded-xl border border-stone-200 bg-white shadow-2xl p-4 ${esc(cardHighlight)}"
                 style="background-color: #ffffff; transform: translate(${dx}px, ${dy}px) scale(0.25); opacity: 0; transition: transform 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms ease-out;">
                <div class="flex items-center justify-between gap-2 mb-1">
                    <span class="text-xs font-semibold text-stone-500">${esc(yearText)}</span>
                    <div class="flex items-center gap-2">
                        ${kingdomBadge}
                        <button type="button" id="closeLifespanPersonModal" class="text-stone-400 hover:text-stone-700 text-lg leading-none px-1">✕</button>
                    </div>
                </div>
                <div class="flex items-center justify-between gap-2">
                    <h4 class="text-base font-bold text-stone-800">${esc(item.name)}${item.en ? ` <span class="text-xs font-normal text-stone-500">${esc(item.en)}</span>` : ''}</h4>
                    <div class="flex items-center gap-1.5 shrink-0">
                        ${sameTarget ? `<button type="button" id="lifespanSamePersonBtn" class="text-xs px-2.5 py-1 rounded bg-blue-50 text-blue-800 border border-blue-200 hover:bg-blue-100 cursor-pointer" title="${esc(`跳轉到${sameTarget.genealogy === 'matthew' ? '馬太' : '路加'}家譜：${sameTarget.name}`)}">🔗 同一人</button>` : ''}
                        ${item.firstAppearanceRef ? `<button type="button" id="lifespanModalFirstRefBtn" class="text-xs px-2.5 py-1 rounded bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100 cursor-pointer" title="${esc(item.firstAppearanceRef)}">📖 首次出現</button>` : ''}
                        ${item.hasBio ? `<button type="button" id="lifespanModalBioBtn" class="text-xs px-2.5 py-1 rounded bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 cursor-pointer">📜 生平</button>` : ''}
                    </div>
                </div>
                <p class="text-xs text-stone-600 mt-2 leading-relaxed">${esc(descWithAge)}</p>
            </div>
        `;

        requestAnimationFrame(() => {
            modal.classList.remove('opacity-0');
            modal.classList.add('opacity-100');
            const card = document.getElementById('lifespanModalCard');
            if (card) {
                card.style.transform = 'translate(0px, 0px) scale(1)';
                card.style.opacity = '1';
            }
        });

        const closeModal = () => modal.remove();
        modal.addEventListener('click', (ev) => {
            if (ev.target === modal) closeModal();
        });
        document.getElementById('closeLifespanPersonModal')?.addEventListener('click', closeModal);
        document.getElementById('lifespanSamePersonBtn')?.addEventListener('click', () => {
            if (!sameTarget) return;
            closeModal();
            setFamilyGenealogy(sameTarget.genealogy);
            window.requestAnimationFrame(() => resetToAdam(sameTarget.personID));
        });
        document.getElementById('lifespanModalFirstRefBtn')?.addEventListener('click', () => {
            closeModal();
            if (typeof window.openBibleWithVerse === 'function') {
                window.openBibleWithVerse(item.firstAppearanceRef);
            }
        });
        document.getElementById('lifespanModalBioBtn')?.addEventListener('click', () => {
            closeModal();
            if (typeof changeMode === 'function') changeMode('bio');
            setTimeout(() => {
                if (typeof window.selectBioPerson === 'function') window.selectBioPerson(item.personID);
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

function getSamePersonLinkTarget(person) {
    const personID = String(person.PersonID || person.personID || '').trim();
    const targetID = String(person.SamePersonID || '').trim();
    if (!targetID) return null;

    const matchingRows = familyDataRows.filter(row =>
        String(row.PersonID || '').trim() === targetID
    );
    if (matchingRows.length !== 1) {
        throw new Error(`SamePersonID "${targetID}" must resolve to exactly one Family row.`);
    }

    const target = matchingRows[0];
    if (String(target.SamePersonID || '').trim() !== personID) {
        throw new Error(`SamePersonID pair "${personID}" and "${targetID}" must be mutual.`);
    }
    const genealogy = String(target.SourceView || '').trim().toLowerCase();
    if (!['luke', 'matthew'].includes(genealogy)) {
        throw new Error(`SamePersonID target "${targetID}" must specify Luke or Matthew in SourceView.`);
    }

    return {
        personID: targetID,
        genealogy,
        name: String(target.Name || target.en || targetID).trim()
    };
}

function createSamePersonLink(person) {
    const target = getSamePersonLinkTarget(person);
    if (!target) return null;

    const link = document.createElement('button');
    link.type = 'button';
    link.className = 'same-person-link hide-on-zoom';
    link.textContent = '同一人（另一家譜）';
    link.title = `跳轉到${target.genealogy === 'matthew' ? '馬太' : '路加'}家譜：${target.name}`;
    link.setAttribute('aria-label', `${link.textContent}：${target.name}`);
    link.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        setFamilyGenealogy(target.genealogy);
        window.requestAnimationFrame(() => resetToAdam(target.personID));
    });
    return link;
}

function bindFamilyNodeActions(node, person, onClick) {
    let touchStart = null;
    let lastTapAt = 0;
    let ignoreClickUntil = 0;
    let ignoreDoubleClickUntil = 0;
    const isNestedControl = target => target?.closest?.('.journey-trigger, .toggle-arrow, .same-person-link');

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
    const samePersonLink = createSamePersonLink(person);
    if (samePersonLink) node.appendChild(samePersonLink);

    const journeyTrigger = node.querySelector('.journey-trigger');
    if (journeyTrigger) {
        journeyTrigger.addEventListener('click', event => {
            event.stopPropagation();
            startPersonJourney(jID);
        });
    }
    
    return node;
}


function createSiblingBranch(sib, visited = new Set()) {
    if (!sib || visited.has(sib) || renderVisited.has(sib.personID)) return document.createElement('div');
    visited.add(sib);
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
    const samePersonLink = createSamePersonLink(sib);
    if (samePersonLink) node.appendChild(samePersonLink);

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
            childrenContainer.appendChild(createSiblingBranch(child, visited));
        });
        branchWrapper.appendChild(childrenContainer);
    }
    return branchWrapper;
}

function calculateRequiredWidth(node, visited = new Set()) {
    if (!node || !node.isExpanded || visited.has(node)) {
        return { left: 0, right: 0 };
    }
    visited.add(node);

    let leftNeeded = 0;
    let rightNeeded = 0;

    // 處理年長兄弟 (Older Siblings) -> 往左走
    if (node.olderSiblings) {
        node.olderSiblings.forEach(s => {
            const sWidth = calculateRequiredWidth(s, visited);
            leftNeeded += (sWidth.left + sWidth.right + TREE_CONFIG.siblingGap + TREE_CONFIG.mainNodeWidth / 2);
        });
    }

    // 處理年幼兄弟 (Younger Siblings) -> 往右走
    if (node.youngerSiblings) {
        node.youngerSiblings.forEach(s => {
            const sWidth = calculateRequiredWidth(s, visited);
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
function setNodePosition(node, startX, startY, visited = new Set()) {
    if (!node || visited.has(node)) return;
    visited.add(node);
    node.x = startX;
    node.y = startY;

    if (!node.isExpanded) return;

    // 計算年長者（左側）
    let currentLeftX = startX - (TREE_CONFIG.mainNodeWidth / 2 + TREE_CONFIG.sideSpacing);
    if (node.olderSiblings) {
        node.olderSiblings.reverse().forEach(s => { // 從最靠近主軸的開始排
            const offset = (s.neededRight || 0) + (TREE_CONFIG.mainNodeWidth / 2);
            setNodePosition(s, currentLeftX - offset, startY + TREE_CONFIG.verticalSpacing, visited);
            currentLeftX -= (s.neededLeft + s.neededRight + TREE_CONFIG.mainNodeWidth + TREE_CONFIG.siblingGap);
        });
    }

    // 計算年幼者（右側）
    let currentRightX = startX + (TREE_CONFIG.mainNodeWidth / 2 + TREE_CONFIG.sideSpacing);
    if (node.youngerSiblings) {
        node.youngerSiblings.forEach(s => {
            const offset = (s.neededLeft || 0) + (TREE_CONFIG.mainNodeWidth / 2);
            setNodePosition(s, currentRightX + offset, startY + TREE_CONFIG.verticalSpacing, visited);
            currentRightX += (s.neededLeft + s.neededRight + TREE_CONFIG.mainNodeWidth + TREE_CONFIG.siblingGap);
        });
    }
}

// 假設這是你 family.js 裡的座標計算核心
function calculateNodePositions(nodes, startX, startY, visited = new Set()) {
    nodes.forEach(node => {
        if (!node || visited.has(node)) return;
        visited.add(node);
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
                    calculateNodePositions([s], s.x, s.y, visited);
                });
            }

            // 處理年幼兄弟 (Younger Siblings) - 往右推
            if (node.youngerSiblings) {
                let currentX = startX + centerAvoidance; // 從避讓區邊界開始
                node.youngerSiblings.forEach(s => {
                    s.x = currentX + (TREE_CONFIG.mainNodeWidth / 2);
                    s.y = startY + 65;
                    currentX = s.x + TREE_CONFIG.siblingGap;
                    calculateNodePositions([s], s.x, s.y, visited);
                });
            }

            // 處理子代 (Children) - 位置保持在正下方，不變
            if (node.children) {
                // 增加垂直間距確保不會撞到支線
                const nextY = startY + TREE_CONFIG.verticalSpacing + 100; 
                calculateNodePositions(node.children, startX, nextY, visited);
            }
        }
    });
}

/**
 * 計算單一節點（及其展開子孫）的總佔用寬度
 */
function getNodeBranchWidth(node, visited = new Set()) {
    const NODE_WIDTH = 160; 
    const SIBLING_GAP = 30; 

    // 如果節點沒展開，寬度就是 160
    if (!node || !node.isExpanded || !node.children || node.children.length === 0 || visited.has(node)) {
        return NODE_WIDTH;
    }
    visited.add(node);

    // 如果展開了，寬度是所有子代寬度的總和
    let totalW = 0;
    node.children.forEach((child, idx) => {
        totalW += getNodeBranchWidth(child, visited);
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
    const targetGen = getPersonGeneration(father) + 2;
    const nextMain = bibleFamilyTree.find(p => 
        getPersonGeneration(p) === targetGen && p.isMain === true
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
        mainContainer.appendChild(createMainNode(person, getPersonGeneration(person) || index + 1));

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

    const visited = new Set();

    function trace(list) {
        if (!list) return;
        list.forEach(p => {
            if (!p || visited.has(p)) return;
            visited.add(p);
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
    const rootPos = rootPersonID ? nodePosCache.get(rootPersonID) : null;
    if (rootPos) {
        translateX = (wrapper.clientWidth / 2) - (rootPos.x * scale);
        translateY = wrapper.clientHeight - (rootPos.y * scale) - 40;
        treeContent.style.transition = 'none';
        applyTransform(treeContent);
        void treeContent.offsetWidth;
    }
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
    function findAndToggle(list, visited = new Set()) {
        for (let item of list) {
            if (!item || visited.has(item)) continue;
            visited.add(item);
            if (item.personID === personID) {
                item.isExpanded = !item.isExpanded;
                return true;
            }
            if (item.children && findAndToggle(item.children, visited)) return true;
            if (item.olderSiblings && findAndToggle(item.olderSiblings, visited)) return true;
            if (item.youngerSiblings && findAndToggle(item.youngerSiblings, visited)) return true;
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

function focusTimelinePerson(personID) {
    const targetId = String(personID ?? '').trim();
    activeLifespanStages = new Set(LIFESPAN_STAGES.map(s => s.id));
    activeLifespanGroup = 'all';
    setFamilyGenealogy('lifespan');

    if (!targetId || typeof document === 'undefined') return;
    const timelineEl = document.getElementById('familyTimelineView');
    if (!timelineEl) return;

    const targetBar = Array.from(timelineEl.querySelectorAll('.lifespan-bar-item'))
        .find(el => String(el.dataset?.personId ?? '').trim() === targetId);
    if (!targetBar) return;

    if (typeof targetBar.scrollIntoView === 'function') {
        targetBar.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
    }
    targetBar.classList.add('is-focused');
    setTimeout(() => {
        targetBar.classList.remove('is-focused');
    }, 2600);
}

window.renderTree = renderTree;
window.resetToAdam = resetToAdam;
window.buildFamilyDataMap = buildFamilyDataMap;
window.setFamilyGenealogy = setFamilyGenealogy;
window.focusTimelinePerson = focusTimelinePerson;
window.highlightFamilyNode = highlightFamilyNode;
window.handleNodeClick = handleNodeClick;
window.bibleFamilyTree = bibleFamilyTree;
document.addEventListener('DOMContentLoaded', () => {
    initZoomAndPan();
    initFamilyGenealogySelect();
});