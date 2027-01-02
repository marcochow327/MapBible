let bioAllPeople = [];
let bioPeople = [];
let selectedBioPersonID = '';
let bioShowPeopleLinks = true;
let bioShowLocationLinks = true;

function filterBioPeople(people, searchTerm) {
    const query = String(searchTerm || '').trim().toLocaleLowerCase();
    if (!query) return people;

    return people.filter(person => [
        person.Name,
        person.en,
        person.PersonID
    ].some(value => String(value || '').toLocaleLowerCase().includes(query)));
}

function mergeFamilyBiographyRows(rows, snapshotRows) {
    const snapshotByID = new Map(snapshotRows.map(person => [person.PersonID, person]));
    return rows.map(person => {
        if (String(person.Biography || '').trim()) return person;
        const snapshotPerson = snapshotByID.get(person.PersonID);
        return snapshotPerson?.Biography
            ? { ...person, Biography: snapshotPerson.Biography }
            : person;
    });
}

function escapeBioHTML(value) {
    return String(value || '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[character]);
}

function getBioReference(person) {
    return String(person.first_appearance_ref || person.verse_ref || '').trim();
}

function parseBiographySections(biography) {
    return String(biography || '').split(/\r?\n/).reduce((sections, line) => {
        const separator = line.indexOf('：');
        if (separator > 0) {
            sections[line.slice(0, separator).trim()] = line.slice(separator + 1).trim();
        }
        return sections;
    }, {});
}

function getBioYearRange(person) {
    const match = String(person.Desc || '').match(/^(BC|AD)\s+(\d+)(?:\s+(BC|AD)\s+(\d+))?/i);
    if (!match) return '';
    const start = `${match[1].toUpperCase()} ${match[2]}`;
    const end = match[4] ? `${match[3].toUpperCase()} ${match[4]}` : '';
    return end ? `${start} - ${end}` : start;
}

const BIO_BOOK_ABBR_MAP = {
    "創": "創世記", "出": "出埃及記", "利": "利未記", "民": "民數記", "申": "申命記", "書": "約書亞記", "士": "士師記", "得": "路得記",
    "撒上": "撒母耳記上", "撒下": "撒母耳記下", "王上": "列王紀上", "王下": "列王紀下", "代上": "歷代志上", "代下": "歷代志下", "拉": "以斯拉記", "尼": "尼希米記",
    "斯": "以斯帖記", "伯": "約伯記", "詩": "詩篇", "箴": "箴言", "傳": "傳道書", "歌": "雅歌", "賽": "以賽亞書", "耶": "耶利米書",
    "哀": "耶利米哀歌", "結": "以西結書", "但": "但以理書", "何": "何西阿書", "珥": "約珥書", "摩": "阿摩司書", "俄": "俄巴底亞書", "拿": "約拿書",
    "彌": "彌迦書", "鴻": "那鴻書", "哈": "哈巴谷書", "番": "西番雅書", "該": "哈該書", "亞": "撒迦利亞書", "瑪": "瑪拉基書", "太": "馬太福音",
    "可": "馬可福音", "路": "路加福音", "約": "約翰福音", "徒": "使徒行傳", "羅": "羅馬書", "林前": "哥林多前書", "林後": "哥林多後書", "加": "加拉太書",
    "弗": "以弗所書", "腓": "腓立比書", "西": "歌羅西書", "帖前": "帖撒羅尼迦前書", "帖後": "帖撒羅尼迦後書", "提前": "提摩太前書", "提後": "提摩太後書", "多": "提多書",
    "門": "腓利門書", "來": "希伯來書", "雅": "雅各書", "彼前": "彼得前書", "彼後": "彼得後書", "約一": "約翰一書", "約二": "約翰二書", "約三": "約翰三書",
    "猶": "猶大書", "啟": "啟示錄"
};

function normalizeBioBookName(bookName) {
    const trimmed = String(bookName || '').trim();
    if (!trimmed) return '';
    if (typeof window !== 'undefined' && typeof window.getFullBookName === 'function') {
        const resolved = window.getFullBookName(trimmed);
        if (resolved && resolved !== trimmed) return resolved;
    }
    return BIO_BOOK_ABBR_MAP[trimmed] || trimmed;
}

function renderBioReferenceIndex(indexText) {
    const text = String(indexText || '');
    const bookNames = [...new Set([
        ...Object.keys(BIO_BOOK_ABBR_MAP),
        ...Object.values(BIO_BOOK_ABBR_MAP)
    ])].sort((a, b) => b.length - a.length);
    const bookPattern = bookNames.map(escapeBioRegex).join('|');
    const referencePattern = new RegExp(
        `(?<!\\p{Script=Han})(${bookPattern})\\s*(\\d+-\\d+章|\\d+:\\d+-\\d+:\\d+|\\d+:\\d+(?:-\\d+)?)|([；;、,，]\\s*|\\s+)(\\d+:\\d+-\\d+:\\d+|\\d+:\\d+(?:-\\d+)?)|([；;、,，]\\s*)(\\d+(?:-\\d+)?)(?!\\s*:)`,
        'gu'
    );
    let html = '';
    let lastIndex = 0;
    let lastBookName = '';
    let lastChapter = '';
    let lastMatchWasReference = false;
    for (const match of text.matchAll(referencePattern)) {
        html += escapeBioHTML(text.slice(lastIndex, match.index));
        if (match[1] && match[2]) {
            lastBookName = normalizeBioBookName(match[1]);
            const chapterRange = match[2].match(/^(\d+)-\d+章$/u);
            const firstVerse = chapterRange ? `${chapterRange[1]}:1` : match[2].split('-')[0];
            lastChapter = firstVerse.split(':')[0];
            const reference = `${lastBookName}${firstVerse}`;
            html += `<button type="button" class="bio-reference-link" data-bio-reference="${escapeBioHTML(reference)}">${escapeBioHTML(match[0])}</button>`;
            lastMatchWasReference = true;
        } else if (match[4] && lastBookName) {
            lastChapter = match[4].split(':')[0];
            const firstVerse = match[4].split('-')[0];
            const reference = `${lastBookName}${firstVerse}`;
            html += escapeBioHTML(match[3]) + `<button type="button" class="bio-reference-link" data-bio-reference="${escapeBioHTML(reference)}">${escapeBioHTML(match[4])}</button>`;
            lastMatchWasReference = true;
        } else if (match[6] && lastBookName && lastChapter &&
            lastMatchWasReference && match.index === lastIndex && /^[,，、]\s*$/u.test(match[5])) {
            const firstVerse = match[6].replace(/-\d+$/, '');
            const reference = `${lastBookName}${lastChapter}:${firstVerse}`;
            html += escapeBioHTML(match[5]) + `<button type="button" class="bio-reference-link" data-bio-reference="${escapeBioHTML(reference)}">${escapeBioHTML(match[6])}</button>`;
            lastMatchWasReference = true;
        } else {
            html += escapeBioHTML(match[0]);
            lastMatchWasReference = false;
        }
        lastIndex = match.index + match[0].length;
    }
    html += escapeBioHTML(text.slice(lastIndex));
    return html.replace(/(^|\n)([^\n\s\-•*\d][^\n]{1,30}：)[ \t]*(?=\n|$)/g, '$1<strong class="bio-subsection-title" style="color: #5c3d2e; font-weight: 700;">$2</strong>');
}

function escapeBioRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renderBioSourceSection(sourceText) {
    const lines = String(sourceText || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const buttons = [];
    const notes = [];
    lines.forEach(line => {
        const parenMatch = line.match(/^(?:\d+[.、]\s*|[-•*]\s*)?(.+?)\s*[（(](https?:\/\/[^)\s）]+)[)）]\s*$/i);
        const urlMatch = parenMatch || line.match(/^(?:\d+[.、]\s*|[-•*]\s*)?(.*?)(https?:\/\/\S+)\s*$/i);
        if (urlMatch) {
            const rawLabel = (urlMatch[1] || '').replace(/[\s:：\-–—/]+$/, '').trim();
            const url = urlMatch[2];
            const label = rawLabel || url;
            buttons.push(`<a class="bio-source-link" href="${escapeBioHTML(url)}" target="_blank" rel="noopener noreferrer">${escapeBioHTML(label)}</a>`);
        } else if (!/^網上來源[：:]?$/.test(line)) {
            notes.push(`<p class="bio-source-note">${escapeBioHTML(line)}</p>`);
        }
    });
    if (!buttons.length) {
        return `<p>${escapeBioHTML(sourceText)}</p>`;
    }
    return `${notes.join('')}<div class="bio-source-list">${buttons.join('')}</div>`;
}

function getBioPersonAtOffset(people, personID, offset) {
    const currentIndex = people.findIndex(person => person.PersonID === personID);
    if (currentIndex < 0) return null;
    return people[currentIndex + offset] || null;
}

function renderBioPersonSelect() {
    const select = document.getElementById('bioPersonSelect');
    if (!select) return;

    select.innerHTML = bioPeople.map(person => {
        const label = [person.Name || person.en, person.en && person.en !== person.Name ? person.en : '']
            .filter(Boolean)
            .join(' — ');
        return `<option value="${escapeBioHTML(person.PersonID)}">${escapeBioHTML(label)}</option>`;
    }).join('');
    select.value = selectedBioPersonID;
}

function renderBioPersonDetails(person) {
    const details = document.getElementById('bioPersonDetails');
    if (!details) return;
    if (!person) {
        details.innerHTML = '<p class="bio-empty-state">選擇人物以查看生平資料。</p>';
        return;
    }

    const samePersonId = String(person.SamePersonID || '').trim();
    const samePersonPartner = samePersonId
        ? bioAllPeople.find(
            candidate =>
                String(candidate.PersonID || '').trim() === samePersonId &&
                String(candidate.SamePersonID || '').trim() === String(person.PersonID || '').trim()
        )
        : null;
    const reference = getBioReference(person);
    const firstRefMatch = reference.match(/^([\u3400-\u9FFF]{1,8})\s*(\d+:\d+)(?:-\d+)?/u);
    const firstAppearanceTarget = firstRefMatch
        ? `${normalizeBioBookName(firstRefMatch[1])}${firstRefMatch[2]}`
        : reference;
    const parent = bioPeople.find(candidate => candidate.PersonID === person.ParentID);
    const biography = String(person.Biography || '').trim();
    const source = String(person.Source || '').trim();
    const biographySections = parseBiographySections(biography);
    const yearRange = getBioYearRange(person);

    details.innerHTML = `
        <article class="bio-person-card">
            <header class="bio-person-heading">
                <div>
                    <h3>${escapeBioHTML(person.Name || person.en || '未命名人物')}</h3>
                    <p>${escapeBioHTML(person.en || '')}</p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                    ${samePersonPartner ? `<button type="button" class="bio-same-person-btn shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold border border-blue-300 bg-blue-50 text-blue-900 hover:bg-blue-100 transition-colors cursor-pointer" data-same-person-id="${escapeBioHTML(samePersonPartner.PersonID)}" title="切換至另一家譜紀錄">🔗 同一人（${escapeBioHTML(samePersonPartner.SourceView === 'Matthew' ? '馬太家譜' : '路加家譜')}）</button>` : ''}
                    ${reference ? `<button type="button" class="bio-first-appearance-btn shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 transition-colors cursor-pointer" data-bio-reference="${escapeBioHTML(firstAppearanceTarget)}" title="前往首次出現經文">📖 首次出現：${escapeBioHTML(reference)}</button>` : ''}
                </div>
            </header>
            <dl class="bio-metadata">
                ${person.Generation ? `<div><dt>世代</dt><dd>第 ${escapeBioHTML(person.Generation)} 代</dd></div>` : ''}
                ${parent ? `<div><dt>家譜上代</dt><dd>${escapeBioHTML(parent.Name || parent.en)}</dd></div>` : ''}
                ${yearRange ? `<div><dt>年份</dt><dd>${escapeBioHTML(yearRange)}</dd></div>` : ''}
            </dl>
            <section class="bio-copy">
                <h4>生平簡介</h4>
                <p>${renderBioReferenceIndex(biographySections['簡介'] || biography || '此人物尚未有已整理的生平資料。')}</p>
            </section>
            ${biographySections['經文索引'] ? `
                <section class="bio-copy">
                    <h4>經文索引</h4>
                    <p>${renderBioReferenceIndex(biographySections['經文索引'])}</p>
                </section>
            ` : ''}
            ${biographySections['網上來源建議'] ? `
                <section class="bio-copy">
                    <h4>網上來源建議</h4>
                    <p>${escapeBioHTML(biographySections['網上來源建議'])}</p>
                </section>
            ` : ''}
            ${source ? `
                <section class="bio-copy">
                    <h4>資料來源</h4>
                    ${renderBioSourceSection(source)}
                </section>
            ` : ''}
        </article>
    `;
    if (typeof window.linkBibleEntitiesInElement === 'function') {
        window.linkBibleEntitiesInElement(details);
        details.querySelectorAll('.bible-hyperlink').forEach(el => {
            if (el.classList.contains('people-link') && !bioShowPeopleLinks) {
                el.classList.add('opacity-60', 'pointer-events-none');
                el.style.textDecoration = 'none';
                el.style.background = 'transparent';
            }
            if (el.classList.contains('location-link') && !bioShowLocationLinks) {
                el.classList.add('opacity-60', 'pointer-events-none');
                el.style.textDecoration = 'none';
                el.style.background = 'transparent';
            }
        });
    }
}

function selectBioPerson(personID) {
    const person = bioPeople.find(candidate => candidate.PersonID === personID);
    if (!person) return;
    selectedBioPersonID = personID;
    renderBioPersonSelect();
    renderBioPersonDetails(person);
    updateBioPersonNavigation();
}

function updateBioPersonNavigation() {
    const currentIndex = bioPeople.findIndex(person => person.PersonID === selectedBioPersonID);
    const previousButton = document.getElementById('bioPersonPrevious');
    const nextButton = document.getElementById('bioPersonNext');
    if (previousButton) previousButton.disabled = currentIndex <= 0;
    if (nextButton) nextButton.disabled = currentIndex < 0 || currentIndex >= bioPeople.length - 1;
}

function navigateBioPerson(offset) {
    const nextPerson = getBioPersonAtOffset(bioPeople, selectedBioPersonID, offset);
    if (nextPerson) selectBioPerson(nextPerson.PersonID);
}

function updateBioLinkToggleButtons(mode, active) {
    const people = mode === 'people';
    const activeClass = people ? 'active-people' : 'active-locations';
    const buttonIds = people
        ? ['bioTogglePeople', 'btnBiblePeople']
        : ['bioToggleLocation', 'btnBibleLocations'];
    buttonIds.forEach(id => {
        const button = document.getElementById(id);
        if (!button) return;
        button.setAttribute('aria-pressed', String(active));
        button.classList.toggle(activeClass, active);
    });
}

function toggleBioLinkHighlight(mode) {
    if (mode === 'people') {
        bioShowPeopleLinks = !bioShowPeopleLinks;
        updateBioLinkToggleButtons(mode, bioShowPeopleLinks);
    } else if (mode === 'locations') {
        bioShowLocationLinks = !bioShowLocationLinks;
        updateBioLinkToggleButtons(mode, bioShowLocationLinks);
    } else {
        return;
    }
    renderBioPersonDetails(bioPeople.find(person => person.PersonID === selectedBioPersonID) || null);
}

function initBioMode(people = window.familyDataRows || []) {
    bioAllPeople = Array.isArray(people) ? people : [];
    bioPeople = bioAllPeople;
    if (!bioPeople.some(person => person.PersonID === selectedBioPersonID)) {
        selectedBioPersonID = bioPeople[0]?.PersonID || '';
    }
    updateBioLinkToggleButtons('people', bioShowPeopleLinks);
    updateBioLinkToggleButtons('locations', bioShowLocationLinks);

    const togglePeopleBtn = document.getElementById('bioTogglePeople');
    if (togglePeopleBtn && !togglePeopleBtn.dataset.bound) {
        togglePeopleBtn.dataset.bound = 'true';
        togglePeopleBtn.addEventListener('click', () => toggleBioLinkHighlight('people'));
    }

    const toggleLocationBtn = document.getElementById('bioToggleLocation');
    if (toggleLocationBtn && !toggleLocationBtn.dataset.bound) {
        toggleLocationBtn.dataset.bound = 'true';
        toggleLocationBtn.addEventListener('click', () => toggleBioLinkHighlight('locations'));
    }

    const select = document.getElementById('bioPersonSelect');
    const details = document.getElementById('bioPersonDetails');
    const content = document.getElementById('bioModeContent');
    if (!select || !details || !content) return;

    const previousButton = document.getElementById('bioPersonPrevious');
    const nextButton = document.getElementById('bioPersonNext');
    if (previousButton) {
        previousButton.onclick = () => navigateBioPerson(-1);
        previousButton.setAttribute('aria-label', '上一位人物');
    }
    if (nextButton) {
        nextButton.onclick = () => navigateBioPerson(1);
        nextButton.setAttribute('aria-label', '下一位人物');
    }
    select.onchange = () => selectBioPerson(select.value);
    details.onclick = event => {
        const sameBtn = event.target.closest('[data-same-person-id]');
        if (sameBtn) {
            selectBioPerson(sameBtn.dataset.samePersonId);
            return;
        }
        const verseButton = event.target.closest('[data-bio-reference]');
        if (verseButton && typeof window.openBibleWithVerse === 'function') {
            window.openBibleWithVerse(verseButton.dataset.bioReference);
        }
    };
    let touchStart = null;
    content.ontouchstart = event => {
        const touch = event.changedTouches[0];
        if (!touch || event.target.closest('button, a, select, input')) {
            touchStart = null;
            return;
        }
        touchStart = { x: touch.screenX, y: touch.screenY };
    };
    content.ontouchend = event => {
        const touch = event.changedTouches[0];
        if (!touch || !touchStart) return;

        const deltaX = touch.screenX - touchStart.x;
        const deltaY = touch.screenY - touchStart.y;
        touchStart = null;
        if (Math.abs(deltaX) < 80 || Math.abs(deltaX) <= Math.abs(deltaY)) return;

        const nextPerson = getBioPersonAtOffset(bioPeople, selectedBioPersonID, deltaX > 0 ? -1 : 1);
        if (!nextPerson) return;
        event.preventDefault();
        selectBioPerson(nextPerson.PersonID);
    };

    renderBioPersonSelect();
    renderBioPersonDetails(bioPeople.find(person => person.PersonID === selectedBioPersonID));
    updateBioPersonNavigation();
}

window.filterBioPeople = filterBioPeople;
window.getBioPersonAtOffset = getBioPersonAtOffset;
window.renderBioReferenceIndex = renderBioReferenceIndex;
window.mergeFamilyBiographyRows = mergeFamilyBiographyRows;
window.initBioMode = initBioMode;
window.selectBioPerson = selectBioPerson;
window.toggleBioLinkHighlight = toggleBioLinkHighlight;
