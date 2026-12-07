const STORAGE_PREFIX = 'mapbible-page-tour-seen:';
const PROGRESS_ONBOARDING_KEY = 'mapbible-progress-onboarding-seen';
const MAP_STEPS = [
    {
        target: '#menuBtn',
        'zh-TW': ['主選單', '從這裡切換全地圖、旅程、歷史勢力、族譜、人物生平和聖經研讀，也能開啟系統設定。'],
        en: ['Main menu', 'Use this menu to switch between the map, journeys, historical empires, genealogy, biographies and the Bible reader, or open settings.']
    },
    {
        target: '#searchInputShell',
        'zh-TW': ['搜尋聖經地點', '輸入地名並選取結果，即可在地圖上定位。點選地圖標記可查看背景與相關經文。'],
        en: ['Find biblical places', 'Enter a place name and select a result to locate it on the map. Select a map marker for background and related verses.']
    },
    {
        target: '.map-type-control__toggle',
        'zh-TW': ['切換地圖圖層', '可在衛星、地形與街道地圖之間切換。街道地圖需要網路連線。'],
        en: ['Switch map layers', 'Choose between satellite, terrain and street maps. The street map requires an internet connection.']
    },
    {
        target: '#mapEnterZion3DBtn',
        'zh-TW': ['聖城 3D', '進入互動聖城。完成讀經章節可獲得資源，用來升級建築。'],
        en: ['Holy City 3D', 'Enter the interactive Holy City. Complete Bible chapters to earn resources for building upgrades.']
    },
    {
        target: '#bibleChatToggle',
        'zh-TW': ['聖經小幫手', '點選浮動按鈕即可提問、查找經文或探索相關章節。'],
        en: ['Bible assistant', 'Select this floating button to ask a question, look up verses or explore related chapters.']
    }
];

const FAMILY_STEPS = [
    {
        target: '#familyGenealogySelect',
        'zh-TW': ['選擇族譜檢視', '切換路加、馬太家譜，或用時間軸查看世代關係與人物壽命。'],
        en: ['Choose a genealogy view', 'Switch between Luke and Matthew, or use the timeline to compare generations and lifespans.']
    },
    {
        target: '#searchInputShell',
        'zh-TW': ['搜尋家譜人物', '輸入人名即可查找。點選人物可查看詳情，並從詳情開啟生平或相關經文。'],
        en: ['Find people in the genealogy', 'Search by name. Select a person to see details and find their biography or related verses.']
    }
];

const PAGE_STEPS = {
    default: MAP_STEPS,
    progress: [
        {
            target: '#zionResourceBar',
            'zh-TW': ['聖城資源', '完成讀經章節可收集資源。點選資源圖示可查看每小時產量。'],
            en: ['City resources', 'Complete Bible chapters to earn resources. Select a resource to see its hourly production.']
        },
        {
            target: '.zion-side-dock [data-zion-panel="minigames"]',
            'zh-TW': ['聖城功能列', '從這裡開啟故事模式，或用同一列的按鈕查看人物、任務、問答和成就，也能返回地圖。'],
            en: ['Holy City toolbar', 'Open Story Mode here. Nearby buttons show figures, objectives, quizzes and achievements, or return you to the map.']
        }
    ],
    journey: [
        {
            target: '#menuDropdown:not(.hidden) #menuTitle, #journeyNav:not(.hidden)',
            'zh-TW': ['探索聖經旅程', '從旅程清單選一條路線。地圖會標示沿途站點；可點選標記或用上一站、下一站查看。'],
            en: ['Explore biblical journeys', 'Choose a journey from the list. Select a map marker or use the previous and next stop buttons to follow the route.']
        }
    ],
    geo: [
        {
            target: '#historyTimeline',
            'zh-TW': ['歷史時間軸', '查看目前年代；地圖上的色塊顯示該時期的勢力與疆域。'],
            en: ['Historical timeline', 'See the current period. The colored areas on the map show its territories and powers.']
        },
        {
            target: '#geoControls',
            'zh-TW': ['播放與切換時期', '可播放或暫停，也可用左右箭頭切換時期。'],
            en: ['Play or change periods', 'Play or pause the timeline, or use the arrows to change periods.']
        }
    ],
    family: [
        ...FAMILY_STEPS,
        {
            target: () => findVisibleTarget('zoomWrapper', '.toggle-arrow[data-toggle-branch]'),
            'zh-TW': ['展開或收起後代', '點選有後代的人物卡片下方的小箭頭，即可展開支系。再點一次可收起；若看不到箭頭，可放大或拖曳至有支系的人物。'],
            en: ['Expand or collapse descendants', 'Select the small arrow beneath a person’s card to expand their branch, then select it again to collapse it. If no arrow is visible, zoom in or pan to someone with descendants.']
        }
    ],
    'family-timeline': [
        ...FAMILY_STEPS,
        {
            target: '#lifespanLegendFilter',
            'zh-TW': ['用圖例篩選人物', '在圖例面板點選一個或多個「時代」，再選「群組」，例如君王或先知。若面板已收合，點選圖示即可展開。'],
            en: ['Filter people with the legend', 'Choose one or more eras and a group such as kings or prophets. If the panel is collapsed, select the filter icon to expand it.']
        },
        {
            target: () => findVisibleTarget('familyTimelineView', '.lifespan-bar-item', 'lifespanLegendFilter'),
            'zh-TW': ['點選人物長條', '長條表示人物的在世年份。點一下長條或姓名即可查看詳情，並開啟生平或首次出現的經文。若看不到長條，可調整篩選條件。'],
            en: ['Select a person’s timeline bar', 'The bar shows when the person lived. Select it or the name to view details, a biography or the first Scripture reference. If no bars are visible, adjust the filters.']
        }
    ],
    bio: [
        {
            target: '#bioPersonSelect',
            'zh-TW': ['選擇人物', '從選單選擇人物，查看生平、資料來源和相關經文。'],
            en: ['Choose a person', 'Select a person to read their biography, sources and related passages.']
        },
        {
            target: '#bioTogglePeople',
            'zh-TW': ['切換人物與地點標示', '用「人物」和「地點」按鈕切換文中的連結標示，方便查找相關人物與地圖位置。'],
            en: ['Toggle people and places', 'Use the people and places buttons to show or hide links in the biography.']
        }
    ],
    bible: [
        {
            target: '#bibleSelectorGroup',
            'zh-TW': ['選擇書卷與章節', '切換新約、舊約，再選擇要閱讀的書卷和章節。'],
            en: ['Choose a book and chapter', 'Switch between the Old and New Testaments, then select a book and chapter.']
        },
        {
            target: '#bibleViewModeGroup',
            'zh-TW': ['切換經文與資料', '在「經文」閱讀不同譯本，或到「資料」查看書卷背景、章節摘要及大綱。'],
            en: ['Switch between Scripture and information', 'Read translations in Scripture, or open Information for book background, chapter summaries and outlines.']
        },
        {
            target: '#btnSelectChapter',
            'zh-TW': ['練習：開啟創世記 2:11', '按「開始練習」後，用書卷和章節選單開啟創世記第 2 章。若畫面詢問節數，請選第 11 節，稍後會用這節示範超連結。'],
            en: ['Practice: open Genesis 2:11', 'Start the practice, then use the book and chapter menus to open Genesis 2. If asked for a verse, choose 11 for the hyperlink example.']
        }
    ]
};

const dialog = document.getElementById('mapTour');
const spotlight = dialog.querySelector('.map-tour-spotlight');
const previous = document.getElementById('mapTourPrevious');
const next = document.getElementById('mapTourNext');
const skip = document.getElementById('mapTourSkip');
const practice = document.getElementById('bibleTourPractice');
const practiceMessage = document.getElementById('bibleTourPracticeMessage');
const practiceDismiss = document.getElementById('bibleTourPracticeDismiss');
let currentPage = 'default';
let activePage;
let stepIndex = 0;
let openedBibleChapter;
let progressOnboarding;
let bibleExampleLink;
let bibleExampleOpened = false;

const isEnglish = () => document.documentElement.lang === 'en';

function findVisibleTarget(containerId, selector, obstructionId) {
    const container = document.getElementById(containerId);
    if (!container) return null;
    const viewport = container.getBoundingClientRect();
    const obstruction = obstructionId && document.getElementById(obstructionId)?.getBoundingClientRect();
    const { clientWidth, clientHeight } = document.documentElement;
    return Array.from(container.querySelectorAll(selector)).find(element => {
        const bounds = element.getBoundingClientRect();
        return bounds.width > 0 && bounds.height > 0
            && bounds.left >= Math.max(viewport.left, 0)
            && bounds.right <= Math.min(viewport.right, clientWidth)
            && bounds.top >= Math.max(viewport.top, 0)
            && bounds.bottom <= Math.min(viewport.bottom, clientHeight)
            && (!obstruction || bounds.right <= obstruction.left || bounds.left >= obstruction.right
                || bounds.bottom <= obstruction.top || bounds.top >= obstruction.bottom);
    });
}

function getTourPage(page) {
    return page === 'family' && document.getElementById('lifespanLegendFilter')
        ? 'family-timeline'
        : page;
}

function positionSpotlight() {
    if (!dialog.open) return;
    const { target: anchor } = PAGE_STEPS[activePage][stepIndex];
    const target = typeof anchor === 'function' ? anchor() : document.querySelector(anchor);
    const width = document.documentElement.clientWidth;
    const height = document.documentElement.clientHeight;
    const bounds = target?.getBoundingClientRect();
    spotlight.hidden = !bounds || !bounds.width || !bounds.height
        || getComputedStyle(target).visibility !== 'visible' || target.closest('.opacity-0')
        || bounds.right <= 0 || bounds.bottom <= 0 || bounds.left >= width || bounds.top >= height;
    if (spotlight.hidden) {
        dialog.removeAttribute('data-card-position');
        return;
    }

    const left = Math.max(0, bounds.left - 4);
    const top = Math.max(0, bounds.top - 4);
    Object.assign(spotlight.style, {
        left: `${left}px`,
        top: `${top}px`,
        width: `${Math.min(width, bounds.right + 4) - left}px`,
        height: `${Math.min(height, bounds.bottom + 4) - top}px`
    });
    dialog.dataset.cardPosition = bounds.top + bounds.height / 2 < height / 2 ? 'bottom' : 'top';
}

function showStep(index) {
    stepIndex = index;
    const steps = PAGE_STEPS[activePage];
    const english = isEnglish();
    const [title, description] = steps[index][english ? 'en' : 'zh-TW'];
    document.getElementById('mapTourTitle').textContent = title;
    document.getElementById('mapTourDescription').textContent = description;
    document.getElementById('mapTourProgress').textContent = english
        ? `Step ${index + 1} of ${steps.length}`
        : `步驟 ${index + 1} / ${steps.length}`;
    skip.textContent = english ? 'Skip tour' : '跳過導覽';
    previous.textContent = english ? 'Previous' : '上一步';
    next.textContent = index === steps.length - 1
        ? (activePage === 'bible'
            ? (english ? 'Start practice' : '開始練習')
            : (english ? 'Finish' : '完成導覽'))
        : (english ? 'Next' : '下一步');
    if (index === 0 && document.activeElement === previous) next.focus();
    previous.disabled = index === 0;
    positionSpotlight();
}

function startTour(page) {
    if (dialog.open) return;
    closeBiblePractice();
    activePage = page;
    showStep(0);
    const fallbackFocus = page === 'progress' ? 'zionHudSettingsBtn' : 'menuBtn';
    if (document.activeElement === document.body) {
        document.getElementById(fallbackFocus).focus({ preventScroll: true });
    }
    dialog.showModal();
    positionSpotlight();
}

function rememberTour(page) {
    try {
        localStorage.setItem(STORAGE_PREFIX + page, '1');
    } catch (error) {
        console.warn('Unable to save page tour status.', error);
    }
}

function finishTour() {
    rememberTour(activePage);
    dialog.close();
}

function clearBibleExampleLink() {
    bibleExampleLink?.classList.remove('bible-tour-example-link');
    bibleExampleLink?.removeAttribute('tabindex');
    bibleExampleLink?.removeAttribute('role');
    bibleExampleLink = null;
}

function closeBiblePractice() {
    practice.hidden = true;
    bibleExampleOpened = false;
    clearBibleExampleLink();
}

function checkBiblePractice() {
    if (practice.hidden || bibleExampleOpened || currentPage !== 'bible'
        || !document.body.classList.contains('bible-active')) return;
    clearBibleExampleLink();
    if (openedBibleChapter?.book !== 'gn' || openedBibleChapter.chapter !== 2) {
        practiceMessage.textContent = isEnglish()
            ? 'Open Genesis chapter 2. If asked for a verse, choose verse 11.'
            : '請開啟創世記第 2 章。若畫面詢問節數，請選第 11 節。';
        return;
    }

    if (openedBibleChapter.view === 'information') {
        window.jumpToBible('創世記', 2, 11);
        return;
    }

    const example = document.querySelector('#bibleReadingArea .verse-line-11 .dual-link[data-location="哈腓拉"]');
    if (!example) {
        practiceMessage.textContent = isEnglish()
            ? 'In Genesis 2:11, Havilah can link to a person and a place. Turn on both People and Places to try the link.'
            : '創世記 2:11 的「哈腓拉」可同時連到人物與地點。請開啟上方「人物」和「地點」標示後試點。';
        return;
    }

    bibleExampleLink = example;
    example.classList.add('bible-tour-example-link');
    example.tabIndex = 0;
    example.setAttribute('role', 'button');
    example.scrollIntoView({ behavior: 'instant', block: 'center', inline: 'nearest' });
    example.focus({ preventScroll: true });
    practiceMessage.textContent = isEnglish()
        ? 'Select the highlighted Havilah link in Genesis 2:11 to see its available actions.'
        : '請點創世記 2:11 中標出的「哈腓拉」超連結，看看可開啟哪些功能。';
}

function startBiblePractice() {
    dialog.close();
    practice.hidden = false;
    practiceDismiss.textContent = isEnglish() ? 'Skip practice' : '跳過練習';
    document.getElementById('btnSelectChapter').focus({ preventScroll: true });
    checkBiblePractice();
}

function saveProgressOnboardingStatus(status) {
    try {
        localStorage.setItem(PROGRESS_ONBOARDING_KEY, status);
    } catch (error) {
        console.warn('Unable to save progress setup status.', error);
    }
}

async function offerFirstVisitProgressSetup() {
    let status;
    try {
        status = localStorage.getItem(PROGRESS_ONBOARDING_KEY);
    } catch (error) {
        console.warn('Unable to read progress setup status.', error);
    }
    if (status === '1') return;
    if (status !== 'checklist-complete') {
        const checklist = document.getElementById('progressChecklistDialog');
        await new Promise(resolve => {
            checklist.addEventListener('close', resolve, { once: true });
            window.mapBibleProgress.openProgressChecklist({ firstVisit: true });
        });
        saveProgressOnboardingStatus('checklist-complete');
    }
    await window.mapBibleCloudSync.showEntryDialog();
    saveProgressOnboardingStatus('1');
}

window.addEventListener('mapbible:page-tour-ready', async ({ detail: page }) => {
    if (!Object.hasOwn(PAGE_STEPS, page)) return;
    if (page !== 'bible') closeBiblePractice();
    currentPage = page;
    progressOnboarding ||= offerFirstVisitProgressSetup();
    await progressOnboarding;
    if (currentPage !== page || (page === 'family' && document.getElementById('family-loading-msg'))) return;
    const tourPage = getTourPage(page);
    try {
        if (localStorage.getItem(STORAGE_PREFIX + tourPage) === '1') return;
    } catch (error) {
        console.warn('Unable to read page tour status.', error);
    }
    startTour(tourPage);
});

document.getElementById('settingsStartPageTour').addEventListener('click', () => {
    document.getElementById('appSettingsDialog').close();
    const journeyTarget = currentPage === 'journey' && document.querySelector(PAGE_STEPS.journey[0].target);
    if (currentPage === 'journey' && !journeyTarget?.getClientRects().length) {
        window.showJourneyList();
    }
    document.getElementById(currentPage === 'progress' ? 'zionHudSettingsBtn' : 'menuBtn')
        .focus({ preventScroll: true });
    startTour(getTourPage(currentPage));
});
skip.addEventListener('click', finishTour);
previous.addEventListener('click', () => showStep(stepIndex - 1));
next.addEventListener('click', () => {
    if (stepIndex < PAGE_STEPS[activePage].length - 1) showStep(stepIndex + 1);
    else if (activePage === 'bible') startBiblePractice();
    else finishTour();
});
dialog.addEventListener('click', event => event.stopPropagation());
dialog.addEventListener('cancel', event => {
    event.preventDefault();
    finishTour();
});
window.addEventListener('mapbible:bible-chapter-opened', ({ detail }) => {
    openedBibleChapter = detail;
    checkBiblePractice();
});
const readingArea = document.getElementById('bibleReadingArea');
readingArea.addEventListener('click', event => {
    if (practice.hidden || bibleExampleOpened || event.target !== bibleExampleLink) return;
    bibleExampleOpened = true;
    practiceMessage.textContent = isEnglish()
        ? 'The menu shows what this link can open, such as genealogy, biography or the map location. Other links may offer different actions.'
        : '選單會列出這個連結可開啟的功能，例如族譜、生平或地圖位置。不同連結提供的選項可能不同。';
    practiceDismiss.textContent = isEnglish() ? 'Finish and return to Genesis 1:1' : '完成並返回創世記 1:1';
}, true);
readingArea.addEventListener('keydown', event => {
    if (event.target !== bibleExampleLink || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    bibleExampleLink.click();
});
practiceDismiss.addEventListener('click', () => {
    const returnToStart = bibleExampleOpened;
    rememberTour('bible');
    closeBiblePractice();
    if (returnToStart) window.jumpToBible('創世記', 1, 1);
    document.getElementById('btnSelectChapter').focus({ preventScroll: true });
});
window.addEventListener('resize', positionSpotlight);
document.getElementById('treeContent').addEventListener('transitionend', event => {
    if (activePage === 'family' && event.target === event.currentTarget && event.propertyName === 'transform') {
        positionSpotlight();
    }
});
