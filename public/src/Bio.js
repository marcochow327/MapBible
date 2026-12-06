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

function renderBioReferenceIndex(indexText) {
    const text = String(indexText || '');
    const referencePattern = /([\u3400-\u9FFF]{1,8})\s*(\d+:\d+(?:-\d+)?)|(?<=[；;、,，\s])(\d+:\d+(?:-\d+)?)|([；;、,，]\s*)(\d+(?:-\d+)?)/gu;
    let html = '';
    let lastIndex = 0;
    let lastBookName = '';
    let lastChapter = '';
    for (const match of text.matchAll(referencePattern)) {
        html += escapeBioHTML(text.slice(lastIndex, match.index));
        if (match[1] && match[2]) {
            lastBookName = match[1];
            lastChapter = match[2].split(':')[0];
            const firstVerse = match[2].replace(/-\d+$/, '');
            const reference = `${lastBookName}${firstVerse}`;
            html += `<button type="button" class="bio-reference-link" data-bio-reference="${escapeBioHTML(reference)}">${escapeBioHTML(match[0])}</button>`;
        } else if (match[3] && lastBookName) {
            lastChapter = match[3].split(':')[0];
            const firstVerse = match[3].replace(/-\d+$/, '');
            const reference = `${lastBookName}${firstVerse}`;
            html += `<button type="button" class="bio-reference-link" data-bio-reference="${escapeBioHTML(reference)}">${escapeBioHTML(match[3])}</button>`;
        } else if (match[5] && lastBookName && lastChapter) {
            const firstVerse = match[5].replace(/-\d+$/, '');
            const reference = `${lastBookName}${lastChapter}:${firstVerse}`;
            html += escapeBioHTML(match[4]) + `<button type="button" class="bio-reference-link" data-bio-reference="${escapeBioHTML(reference)}">${escapeBioHTML(match[5])}</button>`;
        } else {
            html += escapeBioHTML(match[0]);
        }
        lastIndex = match.index + match[0].length;
    }
    html += escapeBioHTML(text.slice(lastIndex));
    return html.replace(/(^|\n)([^\n\s\-•*\d][^\n]{1,30}：)[ \t]*(?=\n|$)/g, '$1<strong class="bio-subsection-title" style="color: #5c3d2e; font-weight: 700;">$2</strong>');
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

function initBioMode(people = window.familyDataRows || []) {
    bioAllPeople = Array.isArray(people) ? people : [];
    bioPeople = bioAllPeople;
    if (!bioPeople.some(person => person.PersonID === selectedBioPersonID)) {
        selectedBioPersonID = bioPeople[0]?.PersonID || '';
    }

    const togglePeopleBtn = document.getElementById('bioTogglePeople');
    if (togglePeopleBtn && !togglePeopleBtn.dataset.bound) {
        togglePeopleBtn.dataset.bound = 'true';
        togglePeopleBtn.addEventListener('click', () => {
            bioShowPeopleLinks = !bioShowPeopleLinks;
            togglePeopleBtn.setAttribute('aria-pressed', String(bioShowPeopleLinks));
            togglePeopleBtn.classList.toggle('active-people', bioShowPeopleLinks);
            renderBioPersonDetails(bioPeople.find(person => person.PersonID === selectedBioPersonID) || null);
        });
    }

    const toggleLocationBtn = document.getElementById('bioToggleLocation');
    if (toggleLocationBtn && !toggleLocationBtn.dataset.bound) {
        toggleLocationBtn.dataset.bound = 'true';
        toggleLocationBtn.addEventListener('click', () => {
            bioShowLocationLinks = !bioShowLocationLinks;
            toggleLocationBtn.setAttribute('aria-pressed', String(bioShowLocationLinks));
            toggleLocationBtn.classList.toggle('active-locations', bioShowLocationLinks);
            renderBioPersonDetails(bioPeople.find(person => person.PersonID === selectedBioPersonID) || null);
        });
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
