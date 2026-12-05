let bioPeople = [];
let selectedBioPersonID = '';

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

function renderBioReferenceIndex(indexText) {
    const text = String(indexText || '');
    const referencePattern = /([\u3400-\u9FFF]{2,8}\s*\d+:\d+(?:-\d+)?)/gu;
    let html = '';
    let lastIndex = 0;
    for (const match of text.matchAll(referencePattern)) {
        html += escapeBioHTML(text.slice(lastIndex, match.index));
        const reference = match[1].replace(/\s+/g, '');
        html += `<button type="button" class="bio-reference-link" data-bio-reference="${escapeBioHTML(reference)}">${escapeBioHTML(match[1])}</button>`;
        lastIndex = match.index + match[0].length;
    }
    return html + escapeBioHTML(text.slice(lastIndex));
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

    const reference = getBioReference(person);
    const parent = bioPeople.find(candidate => candidate.PersonID === person.ParentID);
    const biography = String(person.Biography || '').trim();
    const source = String(person.Source || '').trim();
    const biographySections = parseBiographySections(biography);
    const yearRange = getBioYearRange(person);
    const sourceLinks = [
        reference ? `<a class="bio-source-link" href="https://www.biblegateway.com/passage/?search=${encodeURIComponent(reference)}&version=CUVMPT" target="_blank" rel="noopener noreferrer">BibleGateway：${escapeBioHTML(reference)}</a>` : '',
        `<a class="bio-source-link" href="https://www.bibleodyssey.org/" target="_blank" rel="noopener noreferrer">Bible Odyssey：學術聖經背景</a>`,
        `<a class="bio-source-link" href="https://www.britannica.com/search?query=${encodeURIComponent(person.en || person.Name || '')}" target="_blank" rel="noopener noreferrer">Encyclopaedia Britannica：歷史背景</a>`,
        `<a class="bio-source-link" href="https://bibleproject.com/" target="_blank" rel="noopener noreferrer">BibleProject：經文脈絡</a>`
    ].filter(Boolean);

    details.innerHTML = `
        <article class="bio-person-card">
            <header class="bio-person-heading">
                <div>
                    <h3>${escapeBioHTML(person.Name || person.en || '未命名人物')}</h3>
                    <p>${escapeBioHTML(person.en || '')}</p>
                </div>
            </header>
            <dl class="bio-metadata">
                ${person.Generation ? `<div><dt>世代</dt><dd>第 ${escapeBioHTML(person.Generation)} 代</dd></div>` : ''}
                ${parent ? `<div><dt>家譜上代</dt><dd>${escapeBioHTML(parent.Name || parent.en)}</dd></div>` : ''}
                ${yearRange ? `<div><dt>年份</dt><dd>${escapeBioHTML(yearRange)}</dd></div>` : ''}
            </dl>
            <section class="bio-copy">
                <h4>生平簡介</h4>
                <p>${escapeBioHTML(biographySections['簡介'] || biography || '此人物尚未有已整理的生平資料。')}</p>
            </section>
            <section class="bio-copy">
                <h4>可補充方向</h4>
                <p>${escapeBioHTML(biographySections['建議補充'] || '核對主要經歷與時間線、親屬及家譜關係、所處時代與地點，以及人物在經文中的角色和影響；清楚區分經文明載、後世傳統與學術推論。')}</p>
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
                    <p>${escapeBioHTML(source)}</p>
                </section>
            ` : ''}
            <section class="bio-copy">
                <h4>建議研究來源</h4>
                <p class="bio-source-note">先以聖經原文和上下文為依據；再參考學術註釋、歷史資料與背景研究。記錄作者、標題、網址和查閱日期。</p>
                <div class="bio-source-list">${sourceLinks.join('')}</div>
            </section>
        </article>
    `;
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

function initBioMode(people = window.familyDataRows || []) {
    bioPeople = Array.isArray(people) ? people : [];
    if (!bioPeople.some(person => person.PersonID === selectedBioPersonID)) {
        selectedBioPersonID = bioPeople[0]?.PersonID || '';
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
