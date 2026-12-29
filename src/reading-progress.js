import { CHARACTER_PROP_MAP, PROP_HANDS } from './props.js';

const READING_PROGRESS_STORAGE_KEY = 'mapbible-reading-progress';
const READING_PROGRESS_VERSION = 5;
let figureCardPropsEnabled = true;
const TOTAL_BIBLE_CHAPTERS = 1189;
const BASE_MAX_VILLAGERS = 8;
const MAX_OFFLINE_CATCHUP_SECONDS = 8 * 3600;
const BASE_FOOD_INTERVAL_SECONDS = 180;
const BASE_WATER_INTERVAL_SECONDS = 360;
const DAILY_MINIGAME_REWARD_CAP = 10;

const HOUSE_STAGES = [
    { name: '風雨棚屋', description: '一處簡陋的遮蔽所，正等待你用讀經成果打下穩固根基。' },
    { name: '磐石木屋', description: '木屋已立在磐石上；每一章都讓聖城家園更堅固。' },
    { name: '石造聖所', description: '石牆與花園環抱磐石山丘，更多旅人開始在此安居。' },
    { name: '錫安會堂', description: '會堂成為聖城敬拜、分享故事與盼望的中心。' },
    { name: '金色聖殿', description: '磐石聖城的終極榮耀：以金色聖殿與生命活水映照讀經旅程。' }
];

const HOUSE_UPGRADE_MILESTONES = [60, 298, 536, 833];

const HOUSE_UPGRADE_COSTS = [
    { wood: 30, stone: 20, silver: 8, gold: 0, tokens: 30 },
    { wood: 70, stone: 50, silver: 25, gold: 2, tokens: 60 },
    { wood: 140, stone: 110, silver: 55, gold: 6, tokens: 120 },
    { wood: 240, stone: 180, silver: 90, gold: 12, tokens: 220 }
];

const CITY_LANDMARKS = [
    {
        id: 'garden',
        icon: '💧',
        resourceKey: 'seeds',
        resourceBadge: '💧 活水設施',
        name: '活水花園與生命溪',
        levels: ['未開鑿', '磐石清泉', '活水小溪', '生命河果園'],
        bonusLabel: '每級 +20% 活水產量',
        costs: [
            { wood: 25, stone: 30, seeds: 8 },
            { wood: 60, stone: 75, silver: 15, seeds: 20 },
            { wood: 120, stone: 150, silver: 40, gold: 5, seeds: 45 }
        ]
    },
    {
        id: 'grove',
        icon: '🫒',
        resourceKey: 'tokens',
        resourceBadge: '🥜 食物設施',
        name: '橄欖園與磨坊梯田',
        levels: ['荒坡', '橄欖幼林', '豐收麥田磨坊', '流奶與蜜梯田'],
        bonusLabel: '每級 +20% 食物產量',
        costs: [
            { wood: 25, tokens: 20, seeds: 6 },
            { wood: 65, stone: 35, tokens: 50, seeds: 15 },
            { wood: 130, stone: 80, silver: 30, gold: 4, tokens: 100 }
        ]
    },
    {
        id: 'lumberyard',
        icon: '🪵',
        resourceKey: 'wood',
        resourceBadge: '🪵 香柏木設施',
        name: '利巴嫩香柏木坊',
        levels: ['原木堆場', '木工棚架', '香柏木作坊', '利巴嫩皇家木殿'],
        bonusLabel: '每級答對小遊戲額外 +2 木材',
        costs: [
            { wood: 30, tokens: 20, seeds: 5 },
            { wood: 75, stone: 40, silver: 15, tokens: 45 },
            { wood: 150, stone: 90, silver: 35, gold: 4, tokens: 90 }
        ]
    },
    {
        id: 'walls',
        icon: '🏰',
        resourceKey: 'stone',
        resourceBadge: '🪨 石材設施',
        name: '磐石採石場與城牆',
        levels: ['採石空地', '圍石短牆', '錫安城門與石坊', '守望高塔與聖城拱門'],
        bonusLabel: '每級 +2 村民上限（最高 14 位）',
        costs: [
            { stone: 40, wood: 20, silver: 10 },
            { stone: 95, wood: 50, silver: 30, gold: 2 },
            { stone: 180, wood: 90, silver: 60, gold: 6 }
        ]
    },
    {
        id: 'plaza',
        icon: '🕎',
        resourceKey: 'silver',
        resourceBadge: '🥈 銀幣設施',
        name: '他連得市集與廣場',
        levels: ['泥土小徑', '石板市集', '金燈臺大道', '聖山慶典廣場'],
        bonusLabel: '每級 +25% 小遊戲資源獎勵',
        costs: [
            { stone: 30, silver: 15, tokens: 25 },
            { stone: 75, wood: 45, silver: 35, gold: 3 },
            { stone: 140, wood: 85, silver: 70, gold: 8, tokens: 90 }
        ]
    },
    {
        id: 'treasury',
        icon: '👑',
        resourceKey: 'gold',
        resourceBadge: '🥇 金幣設施',
        name: '聖殿金庫與燈臺閣',
        levels: ['石砌藏室', '銅飾寶庫', '精金燈臺閣', '榮耀聖殿金庫'],
        bonusLabel: '每級 +10% 食物與活水、小遊戲額外 +1 銀幣',
        costs: [
            { stone: 35, silver: 20, gold: 1 },
            { stone: 85, wood: 55, silver: 45, gold: 4 },
            { stone: 160, wood: 110, silver: 85, gold: 10 }
        ]
    }
];

const BIBLICAL_FIGURE_ORDER = [
    'adam', 'eve', 'noah', 'abraham', 'sarah', 'isaac', 'jacob', 'joseph',
    'moses', 'aaron', 'miriam', 'joshua', 'deborah', 'gideon', 'samson', 'ruth',
    'david', 'samuel', 'solomon', 'elijah', 'elisha', 'jonah', 'isaiah', 'jeremiah',
    'nehemiah', 'ezra', 'esther', 'job', 'ezekiel', 'daniel', 'joseph_carpenter',
    'mary', 'john_baptist', 'peter', 'john', 'matthew', 'mary_magdalene', 'paul',
    'timothy', 'luke'
];
const BIBLICAL_FIGURE_ORDER_INDEX = new Map(
    BIBLICAL_FIGURE_ORDER.map((id, index) => [id, index])
);
const FIGURE_UNLOCK_ASSIGNMENTS = {
    abraham: { book: '創世記', requiredCount: 5 },
    adam: { book: '利未記', requiredCount: 8 },
    eve: { book: '民數記', requiredCount: 6 },
    noah: { book: '約書亞記', requiredCount: 9 },
    sarah: { book: '路得記', requiredCount: 4 },
    isaac: { book: '撒母耳記上', requiredCount: 6 },
    jacob: { book: '列王紀上', requiredCount: 8 },
    joseph: { book: '歷代志上', requiredCount: 8 },
    moses: { book: '歷代志下', requiredCount: 10 },
    aaron: { book: '尼希米記', requiredCount: 8 },
    miriam: { book: '約伯記', requiredCount: 5 },
    joshua: { book: '詩篇', requiredCount: 8 },
    deborah: { book: '傳道書', requiredCount: 6 },
    gideon: { book: '以賽亞書', requiredCount: 6 },
    samson: { book: '耶利米書', requiredCount: 6 },
    ruth: { book: '以西結書', requiredCount: 4 },
    david: { book: '何西阿書', requiredCount: 12 },
    samuel: { book: '約珥書', requiredCount: 3 },
    solomon: { book: '阿摩司書', requiredCount: 9 },
    elijah: { book: '彌迦書', requiredCount: 7 },
    elisha: { book: '那鴻書', requiredCount: 3 },
    jonah: { book: '西番雅書', requiredCount: 3 },
    isaiah: { book: '撒迦利亞書', requiredCount: 12 },
    jeremiah: { book: '瑪拉基書', requiredCount: 4 },
    nehemiah: { book: '馬可福音', requiredCount: 8 },
    ezra: { book: '約翰福音', requiredCount: 8 },
    esther: { book: '使徒行傳', requiredCount: 5 },
    job: { book: '哥林多前書', requiredCount: 8 },
    ezekiel: { book: '加拉太書', requiredCount: 6 },
    daniel: { book: '以弗所書', requiredCount: 6 },
    joseph_carpenter: { book: '歌羅西書', requiredCount: 4 },
    mary: { book: '提摩太後書', requiredCount: 3 },
    john_baptist: { book: '提摩太前書', requiredCount: 6 },
    peter: { book: '提多書', requiredCount: 3 },
    john: { book: '希伯來書', requiredCount: 8 },
    matthew: { book: '雅各書', requiredCount: 5 },
    mary_magdalene: { book: '彼得前書', requiredCount: 5 },
    paul: { book: '彼得後書', requiredCount: 3 },
    timothy: { book: '約翰一書', requiredCount: 5 },
    luke: { book: '啟示錄', requiredCount: 8 }
};
const assignedFigureUnlockBooks = new Set();

const BIBLICAL_FIGURE_BIO_SUMMARIES = {
    adam: '神按自己的形像造亞當，安置他在伊甸園修理看守，並吩咐他不可吃分別善惡樹的果子；他與夏娃違命後被逐出樂園，仍蒙神賜衣並繁衍後代。新約以他說明罪與死進入世界，也以基督帶來生命作對照。這段記述也成為聖經救贖盼望的起點。',
    eve: '夏娃由神創造，成為亞當的配偶與眾生之母；她受蛇引誘吃下禁果，也把果子給亞當。二人因此離開伊甸園，她後來生養該隱、亞伯與塞特；聖經並記下女人後裔勝過蛇的應許。她的故事也開啟人類家庭與救贖盼望的記述。',
    noah: '挪亞在世代敗壞時仍敬畏神，遵命照吩咐建造方舟，使妻子、兒子與媳婦及各類活物在洪水中得保全；他放出烏鴉和鴿子察看水勢，洪水退後築壇敬拜，領受神以彩虹為記號的立約。挪亞一家隨後重新在地上生活，世代由此延續。',
    abraham: '亞伯拉罕原名亞伯蘭，蒙召離開故鄉前往迦南，憑信等候後裔與土地的應許；他曾救回被擄的侄兒羅得，與神立約，年老時得子以撒，並在摩利亞山順服獻子，神預備祭牲並堅定立約。後來他也為所多瑪代求，顯出對公義與親族的關心。',
    sarah: '撒拉原名撒萊，多年不孕，仍隨亞伯拉罕離開吾珥、哈蘭寄居迦南；神應許她年老時生以撒，她曾因不敢相信而笑，後來親身經歷應許成真。撒拉活到一百二十七歲，葬於希伯崙的麥比拉洞，成為信心的見證。',
    isaac: '以撒是亞伯拉罕與撒拉年老所得的應許之子，少年時隨父親上摩利亞山，神預備祭牲使他得保全；成年後娶利百加，為她禱告得雙生子以掃和雅各。他在飢荒中依神吩咐留居基拉耳，重挖水井並與亞比米勒立約。',
    jacob: '雅各與以掃同為以撒的兒子，年輕時離家到哈蘭投靠舅父拉班，在那裡工作、成家並養育兒女；返迦南途中，他在雅博渡口與神摔跤，被改名以色列，後與以掃和好，成為十二支派的先祖。他晚年帶全家下埃及，與約瑟重逢並祝福眾子。',
    joseph: '約瑟是雅各所愛的兒子，因夢境和父親的偏愛遭兄長嫉妒，被賣到埃及；他在波提乏家與監牢中仍忠心，為法老解夢後升任宰相。饑荒時他預備糧食、寬恕兄長，使全家得以遷居埃及並保存性命。他說神能把人的惡意轉為保全性命的安排。',
    moses: '摩西嬰孩時被放在尼羅河蒲草箱中，後在王宮長大，逃到米甸牧羊時於荊棘火焰中蒙神呼召；他藉十災和逾越節帶領百姓出埃及、過紅海，在西奈領受律法，牧養曠野中的以色列人四十年。他臨終前在摩押平原勉勵百姓持守神的約。',
    aaron: '亞倫是摩西的哥哥，受神差遣作他的代言人，與他一同面見法老、帶領以色列人出埃及；他成為以色列首任大祭司，為百姓獻祭並承接祭司職任。亞倫曾在金牛犢事件中失職，後由發芽的杖確認神所揀選的家族。',
    miriam: '米利暗年幼時守望尼羅河中的摩西，並安排母親作奶媽，使弟弟回到家人身邊；出埃及過紅海後，她以女先知身分擊鼓領唱讚美。她曾與亞倫議論摩西而患痲瘋，蒙摩西代求後復原，後隨百姓行至曠野。聖經也記她與摩西、亞倫同被差派領百姓出埃及。',
    joshua: '約書亞曾作摩西的助手，與迦勒一同勸百姓相信神能帶領他們進入迦南；他接續摩西，帶領以色列人渡約旦河、攻取耶利哥並分地給各支派。臨終前，他在示劍召集百姓立約，宣告自己全家必事奉耶和華。',
    deborah: '底波拉作以色列的女先知與士師，在棕樹下為百姓斷案；她傳達神的命令，召巴拉率軍迎戰迦南王耶賓的將軍西西拉。戰勝後她與巴拉作歌讚美神，記念百姓一同爭戰的勇氣，國中太平四十年。她的歌也記下各支派參戰與神施行拯救。',
    gideon: '基甸在酒醡打麥時蒙天使呼召，拆毀父親的巴力壇並求羊毛作印證；神把他的軍隊縮減為三百人，藉火把、瓶子和號角擊退米甸人。他拒絕作王，後來卻製作金以弗得，使百姓轉向偶像崇拜。士師記藉他的經歷呈現神使用軟弱者拯救百姓。',
    samson: '參孫出生前已被分別作拿細耳人，得神賜力成為以色列士師，曾多次與非利士人交戰；他把力量秘密告訴大利拉後被剃髮、擒拿並弄瞎雙眼。臨終時他求神再賜力量，推倒大袞廟柱，與仇敵同歸於盡。他的故事也記錄力量、失敗與悔求。',
    ruth: '路得是摩押女子，喪夫後仍選擇跟隨婆婆拿俄米回伯利恆，並以「你的神就是我的神」表明忠心；她在波阿斯田間拾穗供養兩人。波阿斯按親屬贖業娶她，她成為俄備得的母親、大衛的祖先，也列在耶穌家譜中。',
    david: '大衛在伯利恆牧羊時受撒母耳膏立，靠信心擊敗歌利亞，歷經掃羅追趕後成為以色列王，並定耶路撒冷為都城；他與神立約，也留下多首詩篇。大衛犯下重罪後聽從拿單責備、悔改歸向神，生命中仍有家室紛爭。',
    samuel: '撒母耳是哈拿禱告求得的兒子，自幼在示羅事奉，夜間蒙神呼召後成為先知；他帶領百姓悔改，在米斯巴禱告並見證神助他們擊退非利士人。他按神吩咐膏立掃羅與大衛為王，忠心傳達神的話直到晚年。百姓立王後，他仍提醒眾人不可離棄耶和華。',
    solomon: '所羅門接續大衛作王，向神求智慧而非長壽或財富，並以明辨的判決聞名；他在耶路撒冷建造聖殿，使國勢興盛、聲名遠播。聖經也記載他晚年受外邦妃嬪影響偏離神，先知預告國度將在他死後分裂；他的生平提醒人持守所得的智慧與忠心。',
    elijah: '以利亞在亞哈王時代宣告旱災，曾由烏鴉和撒勒法寡婦供養；他在迦密山挑戰巴力先知，神以火回應禱告。逃避耶洗別追殺時，他在何烈山聽見神微聲，受命膏立接續自己的以利沙，後被旋風接去。神也藉他宣告旱災將止，顯明祂掌管降雨。',
    elisha: '以利沙蒙召時正在耕田，跟隨以利亞並承接他的先知職分，求得雙倍的靈感；他醫治乃縵、使書念婦人的兒子復活，也使斧頭浮起。以利沙多次向以色列王預警亞蘭軍情、照顧百姓需要，直到晚年仍傳達神的信息。',
    jonah: '約拿受命往尼尼微宣告信息，卻搭船逃往他施，途中遇風暴並被拋入海中，由大魚吞下三日；他在魚腹禱告蒙救後前往尼尼微，城中人悔改。約拿因神憐憫敵城而不悅，蓖麻的故事教他學習憐恤眾人。全書也邀請讀者思考神為何眷顧不同族群。',
    isaiah: '以賽亞在聖殿看見主的榮耀異象，承認自己嘴唇不潔後蒙召作先知，服事多位猶大王；他在亞述威脅下勸百姓信靠神，並傳講以馬內利、受苦僕人與復興的盼望，提醒猶大持守公義與敬拜。他的信息也勸君王不要只倚賴強國結盟。',
    jeremiah: '耶利米年少時蒙召作列國先知，長年警告猶大悔改，因預言耶路撒冷將被巴比倫攻陷而遭嘲笑、囚禁；君王曾焚燒他的書卷，他仍重新宣講。城破後他記念百姓苦難，也傳達神所應許的新約與復興。他曾買下田地作記號，表明百姓仍有歸回盼望。',
    nehemiah: '尼希米在波斯王宮任酒政，聽聞耶路撒冷城牆破敗便禁食禱告，獲准返城重建；他一面安排百姓施工、一面派人守望，面對威嚇仍在五十二日完成城牆。他也處理貧困與剝削，帶領百姓重申信仰承諾，並整頓安息日與聖殿服事秩序。',
    ezra: '以斯拉是熟悉律法的祭司與文士，帶領被擄者第二批歸回耶路撒冷；他定志考究、遵行並教導神的律法。百姓聚集時，他公開宣讀律法並解明其中意思，使眾人認罪、敬拜、守節並立約，重新建立信仰生活。',
    esther: '以斯帖原名哈大沙，由堂兄末底改撫養，後成為波斯王后；她一度隱瞞猶太身分，得知哈曼要滅絕猶太人後，禁食並冒生命危險進見王。她設宴揭露陰謀，為同胞求情促成拯救，猶太人因此設立普珥節。末底改提醒她，或許正為這樣的時刻成為王后。',
    job: '約伯在苦難前被稱為完全正直、敬畏神的人；他失去兒女、財產並身受疾病，與朋友長談追問受苦的原因，仍向神傾訴而不放棄尋求。神從旋風中回應他，使他看見受造世界的廣大，並恢復家業與盼望。全書容許人向神坦承疑問，也提醒人未必能明白苦難緣由。',
    ezekiel: '以西結是被擄到巴比倫的祭司，在迦巴魯河邊看見異象而蒙召作先知；他用象徵行動警告耶路撒冷將陷落，並作百姓守望者。城破後他傳講復興，見枯骨復生、新心新靈與新聖殿異象，宣告神仍與百姓同在。',
    daniel: '但以理少年時被擄至巴比倫，與同伴立志不以王膳玷污自己；他靠神解明尼布甲尼撒的夢，在外邦王朝中任高位，仍持續向神禱告。即使被投入獅子坑，他也蒙保守；神藉異象向他啟示列國興衰與末後盼望。',
    joseph_carpenter: '木匠約瑟是大衛後裔，得知馬利亞懷孕後原想暗中退婚，卻按天使指示接納她；他陪家人到伯利恆，為孩子取名耶穌，並在希律追殺時帶家人逃往埃及。危險過後他返鄉定居拿撒勒，悉心養育耶穌；聖經也記他曾與馬利亞在耶路撒冷尋回少年耶穌。',
    mary: '馬利亞住在拿撒勒，領受天使報信後謙卑順服，成為耶穌的母親；她在伯利恆生子、聽見牧羊人的見證，並把所見存在心裡。她陪伴耶穌成長、在迦拿婚宴看見祂行神蹟，也在十字架下守候，後與門徒同心禱告。',
    john_baptist: '施洗約翰是撒迦利亞與以利沙伯的兒子，在曠野穿駱駝毛衣傳道，呼籲百姓悔改、為主預備道路；他在約旦河為耶穌施洗，見證祂是神的羔羊。他勇於責備希律的罪行，最後被囚並遭處死，忠心完成使命。',
    peter: '彼得原名西門，是加利利漁夫，蒙召後跟隨耶穌，曾認信祂是基督，也在危急時三次不認主；復活的耶穌重新託付他牧養群羊。五旬節他勇敢講道，後按異象向外邦人哥尼流傳福音，成為初代教會的重要使徒。',
    john: '約翰是西庇太的兒子，也是耶穌親近的門徒；他在十字架下受託照顧馬利亞，復活清晨與彼得前往空墳墓。他與彼得傳道並牧養教會；傳統將他與拔摩島的啟示錄異象及福音書、書信相連，教導信徒持守真理與彼此相愛。',
    matthew: '馬太原名利未，是在迦百農收稅的稅吏；耶穌呼召他時，他便離開稅關跟從主，成為十二使徒之一，見證耶穌的教導、神蹟、受死與復活。教會傳統將《馬太福音》歸於他，書中引用先知預言，呈現耶穌是應許的彌賽亞。',
    mary_magdalene: '抹大拉的馬利亞曾蒙耶穌醫治，之後忠心跟隨祂，並以自己的財物供應耶穌和門徒；耶穌受難、安葬時她都在場。安息日後清晨她前往墳墓，遇見復活的主並受託報信，成為最早向門徒見證復活的人之一。',
    paul: '保羅原名掃羅，生於大數、曾熱心逼迫教會；前往大馬士革途中遇見復活的耶穌，生命由迫害者轉為使徒。他多次遠行向外邦人傳福音、建立教會，面對監禁和患難仍寫信勉勵信徒，新約收錄多封與他相關的書信。',
    timothy: '提摩太的母親友尼基和外祖母羅以自幼教導他聖經；他在路司得認識保羅，後與保羅同行宣教，成為受信任的同工。保羅託付他照顧以弗所教會，提醒他持守真道、不輕看年輕，並在言語、行為、愛心、信心與清潔上作榜樣。',
    luke: '路加是醫者，也是保羅的同工與旅伴；他細心查考使徒和見證人的記述，按次序寫成福音書，使讀者確知所信，並特別記錄耶穌對弱小者的憐憫。他又記下教會從耶路撒冷到羅馬的宣教歷程；傳統認為他也是《使徒行傳》的作者。'
};

const FIGURE_STYLE_PRESETS = {
    ancestor: { robeColor: '#8b6f47', accentColor: '#ead7a1', headgear: 'keffiyeh', element: 'starlight' },
    prophet: { robeColor: '#365b73', accentColor: '#d8e7e8', headgear: 'wild_mantle', element: 'vision' },
    leader: { robeColor: '#49644d', accentColor: '#e8c97a', headgear: 'sash_cap', element: 'rock' },
    judge: { robeColor: '#7b4737', accentColor: '#e9c46a', headgear: 'sash_cap', element: 'fire' },
    ruler: { robeColor: '#684760', accentColor: '#f2cc8f', headgear: 'crown', element: 'light' },
    scribe: { robeColor: '#4b5c78', accentColor: '#e9dfc2', headgear: 'turban', element: 'light' },
    faithful: { robeColor: '#6c584c', accentColor: '#d9c6a5', headgear: 'traveler', element: 'starlight' },
    apostle: { robeColor: '#356477', accentColor: '#c9e2df', headgear: 'fisherman', element: 'water' },
    witness: { robeColor: '#557164', accentColor: '#e6d9bd', headgear: 'halo_robe', element: 'heaven' }
};

function createAdditionalFigure({
    id, name, title, role, icon, style, homeFacility, stats, requiredCount, books,
    book, chapter, mapPos, mapPlace, bioPersonId, quote, murmurs
}) {
    const presentation = FIGURE_STYLE_PRESETS[style];
    if (!presentation) throw new Error(`Unknown figure style "${style}" for "${id}"`);
    return {
        id, name, title, role, icon,
        ...presentation,
        homeFacility,
        stats: { faith: stats[0], wisdom: stats[1], courage: stats[2], compassion: stats[3] },
        requiredCount,
        books,
        requirementLabel: `閱讀《${books.join('／')}》${requiredCount} 章`,
        book,
        chapter,
        mapPos,
        mapPlace,
        bioName: name,
        bioPersonId,
        quote,
        murmurs
    };
}

const ADDITIONAL_BIBLICAL_FIGURES = [
    createAdditionalFigure({
        id: 'adam', name: '亞當', title: '人類始祖', role: '先祖', icon: '🌱', style: 'ancestor',
        homeFacility: 'garden', stats: [98, 84, 82, 86], requiredCount: 8, books: ['創世記'],
        book: '創世記', chapter: 2, mapPos: [38.8568, 39.9463], mapPlace: '伊甸園', bioPersonId: 'Adam001',
        quote: '神就照著自己的形像造人。',
        murmurs: ['「願你記得自己按著神的形像受造，帶著尊嚴與盼望生活。」', '「園子裡的工作本來不難，直到蛇開始加入意見……」']
    }),
    createAdditionalFigure({
        id: 'eve', name: '夏娃', title: '眾生之母', role: '先祖', icon: '🍎', style: 'ancestor',
        homeFacility: 'grove', stats: [90, 86, 84, 94], requiredCount: 6, books: ['創世記'],
        book: '創世記', chapter: 4, mapPos: [38.8568, 39.9463], mapPlace: '伊甸園', bioPersonId: 'Eve001',
        quote: '我因耶和華得了一個男子。',
        murmurs: ['「神看顧人的生命，也在失敗之後仍為人預備盼望。」', '「園裡的果子好多，偏偏那一棵最惹人注意……」']
    }),
    createAdditionalFigure({
        id: 'sarah', name: '撒拉', title: '應許之母', role: '先祖', icon: '✨', style: 'ancestor',
        homeFacility: 'grove', stats: [94, 86, 88, 92], requiredCount: 5, books: ['創世記'],
        book: '創世記', chapter: 18, mapPos: [31.5326, 35.0998], mapPlace: '希伯崙', bioPersonId: 'Sarah001',
        quote: '耶和華豈有難成的事嗎？',
        murmurs: ['「等候應許的日子雖長，神的信實卻從不遲到。」', '「帳棚裡聽見自己笑出聲，後來真的抱著以撒笑了。」']
    }),
    createAdditionalFigure({
        id: 'isaac', name: '以撒', title: '應許之子', role: '先祖', icon: '🐏', style: 'ancestor',
        homeFacility: 'grove', stats: [91, 86, 84, 90], requiredCount: 6, books: ['創世記'],
        book: '創世記', chapter: 22, mapPos: [31.2518, 34.7915], mapPlace: '別是巴', bioPersonId: 'Isaac001',
        quote: '神必自己預備作燔祭的羊羔。',
        murmurs: ['「在山上經歷供應之後，我更深知道神必預備。」', '「挖井常被人搶走？那就再挖一口，總會有安身之處。」']
    }),
    createAdditionalFigure({
        id: 'jacob', name: '雅各', title: '以色列的先祖', role: '先祖', icon: '🪜', style: 'ancestor',
        homeFacility: 'lumberyard', stats: [90, 92, 88, 86], requiredCount: 8, books: ['創世記'],
        book: '創世記', chapter: 28, mapPos: [31.9300, 35.2400], mapPlace: '伯特利', bioPersonId: 'Jacob001',
        quote: '耶和華真在這裡，我竟不知道！',
        murmurs: ['「神在路上與我相遇，從此我的腳步不再一樣。」', '「拉班的羊群數到眼花，還好神記得每一隻。」']
    }),
    createAdditionalFigure({
        id: 'joseph', name: '約瑟', title: '埃及宰相', role: '先祖', icon: '🌾', style: 'ruler',
        homeFacility: 'treasury', stats: [96, 97, 94, 93], requiredCount: 8, books: ['創世記'],
        book: '創世記', chapter: 50, mapPos: [30.0444, 31.2357], mapPlace: '埃及', bioPersonId: 'Joseph001',
        quote: '神的意思原是好的，要保全許多人的性命。',
        murmurs: ['「饒恕不是忘記苦難，而是相信神能使苦難帶出拯救。」', '「夢解完了，接下來還有七年糧倉要管理，不能偷懶。」']
    }),
    createAdditionalFigure({
        id: 'aaron', name: '亞倫', title: '以色列首任大祭司', role: '祭司', icon: '🕯️', style: 'scribe',
        homeFacility: 'sanctuary', stats: [88, 89, 84, 91], requiredCount: 8,
        books: ['出埃及記', '利未記', '民數記'], book: '出埃及記', chapter: 28,
        mapPos: [28.5392, 33.9750], mapPlace: '西乃山', bioPersonId: 'Aaron001',
        quote: '耶和華的榮光向眾民顯現。',
        murmurs: ['「事奉不是為自己求榮耀，而是忠心帶領百姓親近神。」', '「祭司衣袍的鈴鐺一響，大家就知道我又走到哪裡了。」']
    }),
    createAdditionalFigure({
        id: 'miriam', name: '米利暗', title: '女先知與歌者', role: '先知', icon: '🥁', style: 'prophet',
        homeFacility: 'plaza', stats: [91, 86, 89, 92], requiredCount: 5,
        books: ['出埃及記', '民數記'], book: '出埃及記', chapter: 15,
        mapPos: [28.5392, 33.9750], mapPlace: '西乃山', bioPersonId: 'Miriam001',
        quote: '你們要歌頌耶和華，因他大大戰勝。',
        murmurs: ['「過海之後，我們用歌聲記念神所成就的大事。」', '「手鼓一拿起來，連最安靜的人也想跟著拍兩下。」']
    }),
    createAdditionalFigure({
        id: 'deborah', name: '底波拉', title: '女士師與先知', role: '士師／先知', icon: '🌴', style: 'prophet',
        homeFacility: 'walls', stats: [96, 95, 92, 90], requiredCount: 6, books: ['士師記'],
        book: '士師記', chapter: 4, mapPos: [31.9300, 35.2400], mapPlace: '以法蓮山地', bioPersonId: 'Deborah002',
        quote: '興起！興起！底波拉！興起！興起！唱歌！',
        murmurs: ['「勇敢回應神的呼召，祂必賜人同心前行的力量。」', '「棕樹下的諮詢時間開始了，請大家排好隊，別插隊喔。」']
    }),
    createAdditionalFigure({
        id: 'gideon', name: '基甸', title: '三百勇士的士師', role: '士師', icon: '🔥', style: 'judge',
        homeFacility: 'walls', stats: [91, 84, 95, 85], requiredCount: 6, books: ['士師記'],
        book: '士師記', chapter: 7, mapPos: [32.1000, 35.3000], mapPlace: '俄弗拉', bioPersonId: 'Gideon001',
        quote: '耶和華沙龍。',
        murmurs: ['「得勝不在乎人數多少，乃在乎神的同在。」', '「夜裡拿著火把和角出發，記得先把水瓶放穩。」']
    }),
    createAdditionalFigure({
        id: 'samson', name: '參孫', title: '力大無比的士師', role: '士師', icon: '💪', style: 'judge',
        homeFacility: 'walls', stats: [82, 76, 98, 78], requiredCount: 6, books: ['士師記'],
        book: '士師記', chapter: 16, mapPos: [31.7650, 34.9900], mapPlace: '瑣拉', bioPersonId: 'Samson001',
        quote: '我雖然死，也與非利士人同死！',
        murmurs: ['「力量是託付，不是任性行事的藉口。」', '「這城門真的很重……不過我今天不打算搬它。」']
    }),
    createAdditionalFigure({
        id: 'samuel', name: '撒母耳', title: '先知與士師', role: '士師／先知', icon: '📯', style: 'prophet',
        homeFacility: 'sanctuary', stats: [96, 93, 88, 91], requiredCount: 7,
        books: ['撒母耳記上', '撒母耳記下'], book: '撒母耳記上', chapter: 3,
        mapPos: [32.0560, 35.2900], mapPlace: '示羅', bioPersonId: 'Samuel001',
        quote: '耶和華啊，請說，僕人敬聽！',
        murmurs: ['「學習安靜聆聽，才聽得見神要我們走的方向。」', '「半夜聽見有人叫我，這次我記得先回答：請說。」']
    }),
    createAdditionalFigure({
        id: 'elisha', name: '以利沙', title: '承接使命的先知', role: '先知', icon: '🫗', style: 'prophet',
        homeFacility: 'garden', stats: [94, 93, 88, 92], requiredCount: 7,
        books: ['列王紀上', '列王紀下'], book: '列王紀下', chapter: 6,
        mapPos: [32.2723, 35.1903], mapPlace: '撒馬利亞', bioPersonId: 'Elisha001',
        quote: '與我們同在的比與他們同在的更多。',
        murmurs: ['「求神開我們的眼睛，看見祂比眼前困境更大。」', '「一小瓶油也能成為供應，別小看神手中的資源。」']
    }),
    createAdditionalFigure({
        id: 'jeremiah', name: '耶利米', title: '流淚的先知', role: '先知', icon: '📜', style: 'prophet',
        homeFacility: 'sanctuary', stats: [96, 94, 87, 95], requiredCount: 8,
        books: ['耶利米書', '耶利米哀歌'], book: '耶利米書', chapter: 1,
        mapPos: [31.8190, 35.2580], mapPlace: '亞拿突', bioPersonId: 'Jeremiah001',
        quote: '我未將你造在腹中，我已曉得你。',
        murmurs: ['「即使要傳講艱難的信息，也要存著盼望與憐憫。」', '「眼淚不是信心不足，有時正是仍然愛著百姓的記號。」']
    }),
    createAdditionalFigure({
        id: 'ezra', name: '以斯拉', title: '律法文士', role: '祭司與文士', icon: '📖', style: 'scribe',
        homeFacility: 'treasury', stats: [96, 98, 86, 90], requiredCount: 8,
        books: ['以斯拉記', '尼希米記'], book: '以斯拉記', chapter: 7,
        mapPos: [31.7767, 35.2345], mapPlace: '耶路撒冷', bioPersonId: 'Ezra001',
        quote: '以斯拉定志考究遵行耶和華的律法。',
        murmurs: ['「讀懂神的話，也要靠著恩典實踐出來。」', '「卷軸整理好了，現在輪到大家一起打開來讀。」']
    }),
    createAdditionalFigure({
        id: 'job', name: '約伯', title: '受苦中的義人', role: '義人', icon: '🌄', style: 'faithful',
        homeFacility: 'sanctuary', stats: [98, 91, 93, 92], requiredCount: 8, books: ['約伯記'],
        book: '約伯記', chapter: 19, mapPos: [32.0000, 36.0000], mapPlace: '烏斯地', bioPersonId: 'Job002',
        quote: '我知道我的救贖主活著。',
        murmurs: ['「有些問題暫時沒有答案，仍可把自己交託給神。」', '「朋友來陪伴很好；若能少講幾句大道理就更好了。」']
    }),
    createAdditionalFigure({
        id: 'ezekiel', name: '以西結', title: '異象中的先知', role: '先知', icon: '🌬️', style: 'prophet',
        homeFacility: 'treasury', stats: [94, 96, 91, 88], requiredCount: 8, books: ['以西結書'],
        book: '以西結書', chapter: 37, mapPos: [32.5364, 44.4208], mapPlace: '迦巴魯河邊', bioPersonId: 'Ezekiel001',
        quote: '我又要將我的靈放在你們裡面，你們就要活了。',
        murmurs: ['「枯骨也能重新站立，神的盼望不受絕境限制。」', '「異象看起來很奇妙，先記下來，再慢慢領受其中的信息。」']
    }),
    createAdditionalFigure({
        id: 'joseph_carpenter', name: '約瑟（耶穌的養父）', title: '忠心的木匠', role: '義人', icon: '🪚', style: 'faithful',
        homeFacility: 'lumberyard', stats: [95, 86, 91, 94], requiredCount: 6,
        books: ['馬太福音', '路加福音'], book: '馬太福音', chapter: 2,
        mapPos: [32.6996, 35.3035], mapPlace: '拿撒勒', bioPersonId: 'Joseph003',
        quote: '約瑟就起來，夜間帶著小孩子和他母親往埃及去。',
        murmurs: ['「在沒有人看見的日常裡忠心行事，也是重要的信仰。」', '「木工先量兩次再下鋸，保護家人也要步步謹慎。」']
    }),
    createAdditionalFigure({
        id: 'john_baptist', name: '施洗約翰', title: '為主預備道路的先知', role: '先知', icon: '💧', style: 'prophet',
        homeFacility: 'garden', stats: [95, 91, 98, 86], requiredCount: 8,
        books: ['馬太福音', '馬可福音', '路加福音', '約翰福音'], book: '馬太福音', chapter: 3,
        mapPos: [31.8350, 35.5500], mapPlace: '約旦河', bioPersonId: 'JohntheBaptist001',
        quote: '看哪，神的羔羊，除去世人罪孽的！',
        murmurs: ['「預備主的道路，也預備自己的心，讓祂在生命中居首位。」', '「曠野生活簡單，信息可不能含糊。」']
    }),
    createAdditionalFigure({
        id: 'matthew', name: '馬太', title: '蒙召的福音作者', role: '使徒', icon: '✒️', style: 'apostle',
        homeFacility: 'plaza', stats: [93, 95, 88, 90], requiredCount: 8,
        books: ['馬太福音', '使徒行傳'], book: '馬太福音', chapter: 9,
        mapPos: [32.8803, 35.5753], mapPlace: '迦百農', bioPersonId: 'Matthew001',
        quote: '所以你們要去，使萬民作我的門徒。',
        murmurs: ['「蒙召之後，舊帳本放下了，新的使命開始了。」', '「別只顧著算帳，也要記得數算恩典。」']
    }),
    createAdditionalFigure({
        id: 'mary_magdalene', name: '抹大拉的馬利亞', title: '復活的首位見證人', role: '門徒／使徒', icon: '🌅', style: 'witness',
        homeFacility: 'sanctuary', stats: [96, 88, 94, 98], requiredCount: 6,
        books: ['馬太福音', '馬可福音', '路加福音', '約翰福音'], book: '約翰福音', chapter: 20,
        mapPos: [32.8360, 35.5200], mapPlace: '抹大拉', bioPersonId: 'MaryMagdalene001',
        quote: '我已經看見了主。',
        murmurs: ['「悲傷的清晨有了新的盼望，我要把好消息告訴弟兄。」', '「天還沒亮就出門，幸好最重要的消息值得早起。」']
    }),
    createAdditionalFigure({
        id: 'timothy', name: '提摩太', title: '忠心的年輕牧者', role: '使徒', icon: '📜', style: 'apostle',
        homeFacility: 'plaza', stats: [94, 91, 88, 96], requiredCount: 6,
        books: ['使徒行傳', '提摩太前書', '提摩太後書'], book: '提摩太前書', chapter: 4,
        mapPos: [37.5773, 32.4653], mapPlace: '路司得', bioPersonId: 'Timothy001',
        quote: '總要在言語、行為、愛心、信心、清潔上，都作信徒的榜樣。',
        murmurs: ['「年輕不妨礙忠心，願你在每件小事上作榜樣。」', '「提摩太，記得照顧身體，也別忘了把信上的提醒讀完。」']
    }),
    createAdditionalFigure({
        id: 'luke', name: '路加', title: '忠心的醫者與作者', role: '使徒', icon: '🩺', style: 'apostle',
        homeFacility: 'sanctuary', stats: [93, 97, 87, 95], requiredCount: 8,
        books: ['路加福音', '使徒行傳'], book: '路加福音', chapter: 1,
        mapPos: [36.2021, 36.1604], mapPlace: '安提阿', bioPersonId: 'Luke001',
        quote: '我既從起頭都詳細考察了，就定意要按著次序寫給你。',
        murmurs: ['「仔細查考、按著次序記錄，讓讀者確知所領受的道理。」', '「今天先整理見證，再陪保羅走下一段路。」']
    })
];

const BIBLICAL_FIGURES = [
    {
        id: 'abraham',
        name: '亞伯拉罕',
        title: '信心之父',
        role: '先祖',
        icon: '⛺',
        robeColor: '#d4a373',
        accentColor: '#f4e285',
        headgear: 'keffiyeh',
        homeFacility: 'grove',
        element: 'starlight',
        stats: { faith: 99, wisdom: 86, courage: 88, compassion: 90 },
        requiredCount: 5,
        books: ['創世記'],
        requirementLabel: '閱讀《創世記》5 章',
        book: '創世記',
        chapter: 12,
        mapPos: [31.5326, 35.0998],
        mapPlace: '希伯崙',
        bioName: '亞伯拉罕',
        bioPersonId: 'Abraham001',
        quote: '你要離開本地、本族、父家，往我所要指示你的地去。',
        murmurs: [
            '「只要信靠主的應許，即使前路未明，每一步都有祂的同在與祝福。」',
            '「每次搬帳棚都唔開導航，淨係跟住應許行，好彩無迷路咋！」',
            '「仰望星空便知道，神的信實永遠大過我們的擔憂，今日也憑信心前行吧。」',
            '「啲後裔多到好似天上嘅星？我數到頸都痠埋啦…」'
        ]
    },
    {
        id: 'moses',
        name: '摩西',
        title: '律法領袖',
        role: '先知',
        icon: '🪨',
        robeColor: '#5c6f68',
        accentColor: '#e9c46a',
        headgear: 'beard_hood',
        homeFacility: 'garden',
        element: 'water',
        stats: { faith: 95, wisdom: 94, courage: 92, compassion: 91 },
        requiredCount: 10,
        books: ['出埃及記', '利未記', '民數記', '申命記'],
        requirementLabel: '閱讀摩西五經（出–申）10 章',
        book: '出埃及記',
        chapter: 14,
        mapPos: [28.5392, 33.9750],
        mapPlace: '西乃山',
        bioName: '摩西',
        bioPersonId: 'Moses001',
        quote: '不要懼怕，只管站住！看耶和華今天向你們所要施行的救恩。',
        murmurs: [
            '「不要懼怕，只管站住！主今天仍然在你生命中為你開出紅海般的道路。」',
            '「唉，真係唔應該一時火滾再敲多下塊磐石…差少少就入到迦南！」',
            '「曠野雖然漫長，但主每日賜下的嗎哪與活水從不缺乏，願你得著力量。」',
            '「分紅海分到隻手都痠，後面班人仲問今日又有冇嗎哪以外嘅菜…」'
        ]
    },
    {
        id: 'david',
        name: '大衛',
        title: '合神心意的王',
        role: '君王與詩人',
        icon: '👑',
        robeColor: '#6d3b47',
        accentColor: '#f6bd60',
        headgear: 'crown',
        homeFacility: 'sanctuary',
        element: 'music',
        stats: { faith: 94, wisdom: 88, courage: 97, compassion: 92 },
        requiredCount: 12,
        books: ['撒母耳記上', '撒母耳記下', '詩篇'],
        requirementLabel: '閱讀《撒母耳記上下／詩篇》12 章',
        book: '詩篇',
        chapter: 23,
        mapPos: [31.7767, 35.2345],
        mapPlace: '耶路撒冷',
        bioName: '大衛',
        bioPersonId: 'David001',
        quote: '耶和華是我的牧者，我必不致缺乏。',
        murmurs: [
            '「耶和華是我的牧者，願你今日的心靈安歇在青草地與可安歇的水邊。」',
            '「以前攞個甩石機弦就搞掂歌利亞，依家改寫詩篇仲難過打仗呀！」',
            '「即使行過死蔭的幽谷也不怕遭害，因為主必以恩惠慈愛隨著你。」',
            '「掃羅追足我咁多年，好彩我跑山路練得快咋～」'
        ]
    },
    {
        id: 'elijah',
        name: '以利亞',
        title: '烈火先知',
        role: '先知',
        icon: '🔥',
        robeColor: '#8c4a27',
        accentColor: '#f28482',
        headgear: 'wild_mantle',
        homeFacility: 'walls',
        element: 'fire',
        stats: { faith: 96, wisdom: 84, courage: 98, compassion: 78 },
        requiredCount: 8,
        books: ['列王紀上', '列王紀下'],
        requirementLabel: '閱讀《列王紀上下》8 章',
        book: '列王紀上',
        chapter: 18,
        mapPos: [32.7340, 35.0470],
        mapPlace: '迦密山',
        bioName: '以利亞',
        bioPersonId: 'Elijah001',
        quote: '耶和華是神！耶和華是神！',
        murmurs: [
            '「在微小的聲音裡靜心聆聽，你會發現主從未離開，一直溫柔扶持你。」',
            '「叫巴力啲先知大聲啲啦，可能佢哋個神瞓緊晏覺或者去咗洗手間呢～」',
            '「剛強壯膽！單單敬拜真神的人，必看見祂大能與信實的印證。」',
            '「淋多幾桶水落祭壇呀，等陣天火落嚟先夠震撼！」'
        ]
    },
    {
        id: 'isaiah',
        name: '以賽亞',
        title: '彌賽亞先知',
        role: '先知',
        icon: '📜',
        robeColor: '#3d5a80',
        accentColor: '#e0fbfc',
        headgear: 'turban',
        homeFacility: 'treasury',
        element: 'light',
        stats: { faith: 95, wisdom: 96, courage: 89, compassion: 87 },
        requiredCount: 12,
        books: ['以賽亞書', '耶利米書', '以西結書'],
        requirementLabel: '閱讀《以賽亞／耶利米／以西結書》12 章',
        book: '以賽亞書',
        chapter: 40,
        mapPos: [31.7660, 35.2220],
        mapPlace: '耶路撒冷聖殿山',
        bioName: '以賽亞',
        bioPersonId: 'Isaiah001',
        quote: '但那等候耶和華的必從新得力，他們必如鷹展翅上騰。',
        murmurs: [
            '「那等候耶和華的必從新得力，願你今天如鷹展翅上騰，奔跑卻不困倦。」',
            '「寫足六十六章書卷寫到手軟，記得真係要慢慢讀呀！」',
            '「不要害怕，因為主與你同在；祂必用公義的右手堅固你、幫助你。」',
            '「等候耶和華嘅如鷹展翅上騰——唔好淨係掛住掛機呀！」'
        ]
    },
    {
        id: 'daniel',
        name: '但以理',
        title: '異象先知',
        role: '先知',
        icon: '🦁',
        robeColor: '#4a4e69',
        accentColor: '#f2cc8f',
        headgear: 'sash_cap',
        homeFacility: 'treasury',
        element: 'vision',
        stats: { faith: 97, wisdom: 98, courage: 93, compassion: 84 },
        requiredCount: 6,
        books: ['但以理書'],
        requirementLabel: '閱讀《但以理書》6 章',
        book: '但以理書',
        chapter: 6,
        mapPos: [32.5364, 44.4208],
        mapPlace: '巴比倫',
        bioName: '但以理',
        bioPersonId: 'Daniel002',
        quote: '智慧人必發光，如同天上的光；那使多人歸義的，必發光如星。',
        murmurs: [
            '「無論環境如何變動，每日向神屈膝禱告，祂必賜下從上頭來的智慧與平安。」',
            '「其實啲獅子幾乖㗎，成晚當大貓陪我瞓覺…」',
            '「忠心守住信仰的人必如星發光，主必在最困難的時刻封住獅子的口。」',
            '「食菜飲水都可以咁精神，唔使日日食大魚大肉啦！」'
        ]
    },
    {
        id: 'peter',
        name: '彼得',
        title: '磐石使徒',
        role: '使徒',
        icon: '🔑',
        robeColor: '#2a6f97',
        accentColor: '#a9d6e5',
        headgear: 'fisherman',
        homeFacility: 'garden',
        element: 'rock',
        stats: { faith: 91, wisdom: 82, courage: 95, compassion: 89 },
        requiredCount: 12,
        books: ['馬太福音', '馬可福音', '路加福音', '彼得前書', '彼得後書'],
        requirementLabel: '閱讀福音書／彼得書信 12 章',
        book: '馬太福音',
        chapter: 16,
        mapPos: [32.8803, 35.5753],
        mapPlace: '迦百農',
        bioName: '彼得',
        bioPersonId: 'Peter001',
        quote: '你是基督，是永生神的兒子。',
        murmurs: [
            '「將一切憂慮卸給神，因為祂顧念你；跌倒了也別灰心，主的愛總能重新堅固你。」',
            '「我又搶先衝出嚟答問題啦…好彩今次冇即刻跌落水！」',
            '「主的話語是永生之道，願你今日在磐石上站得更穩、走得更有盼望。」',
            '「聽到雞啼就醒神晒，今日你有冇溫習經文先？」'
        ]
    },
    {
        id: 'paul',
        name: '保羅',
        title: '外邦使徒',
        role: '使徒',
        icon: '✉️',
        robeColor: '#7f4f24',
        accentColor: '#dde5b6',
        headgear: 'traveler',
        homeFacility: 'plaza',
        element: 'wind',
        stats: { faith: 97, wisdom: 96, courage: 96, compassion: 90 },
        requiredCount: 12,
        books: ['使徒行傳', '羅馬書', '哥林多前書', '哥林多後書', '加拉太書', '以弗所書', '腓立比書', '歌羅西書'],
        requirementLabel: '閱讀《使徒行傳／保羅書信》12 章',
        book: '使徒行傳',
        chapter: 13,
        mapPos: [36.2021, 36.1604],
        mapPlace: '安提阿',
        bioName: '保羅',
        bioPersonId: 'Paul001',
        quote: '我靠著那加給我力量的，凡事都能做。',
        murmurs: [
            '「我靠著那加給我力量的，凡事都能做；願主豐盛的恩典成為你今日的力量。」',
            '「坐船遇到三次海難都仲要繼續寄信，你讀一章聖經邊算辛苦呀！」',
            '「忘記背後，努力面前的，向著標竿直跑！你的每一分堅持在主裡都不會徒然。」',
            '「邊織帳棚邊寫羅馬書，呢份專注力夠晒勵志啦掛～」'
        ]
    },
    {
        id: 'john',
        name: '約翰',
        title: '愛的使徒',
        role: '使徒',
        icon: '🕊️',
        robeColor: '#52796f',
        accentColor: '#cad2c5',
        headgear: 'halo_robe',
        homeFacility: 'sanctuary',
        element: 'heaven',
        stats: { faith: 95, wisdom: 93, courage: 86, compassion: 99 },
        requiredCount: 10,
        books: ['約翰福音', '約翰一書', '約翰二書', '約翰三書', '啟示錄'],
        requirementLabel: '閱讀《約翰福音／書信／啟示錄》10 章',
        book: '啟示錄',
        chapter: 21,
        mapPos: [37.3167, 26.5467],
        mapPlace: '拔摩海島',
        bioName: '約翰',
        bioPersonId: 'John001',
        quote: '看哪，神的帳幕在人間。祂要與人同住，他們要作祂的子民。',
        murmurs: [
            '「神就是愛；願你今天深深體會主的同在，也在彼此相愛中經歷真實的喜樂。」',
            '「唔好成日同彼得鬥快跑啦，記得彼此相愛先係重點喎。」',
            '「看哪，神的帳幕在人間；每一章經文都在預備我們迎見祂榮耀的應許。」',
            '「望住呢座聖城，真係有少少似拔摩海島見到嘅異象呢…」'
        ]
    },
    {
        id: 'noah',
        name: '挪亞',
        title: '方舟義人',
        role: '先祖',
        icon: '🚢',
        robeColor: '#6c584c',
        accentColor: '#a98467',
        headgear: 'beard_hood',
        homeFacility: 'lumberyard',
        element: 'water',
        stats: { faith: 98, wisdom: 87, courage: 90, compassion: 85 },
        requiredCount: 9,
        books: ['創世記'],
        requirementLabel: '閱讀《創世記》9 章',
        book: '創世記',
        chapter: 6,
        mapPos: [39.7019, 44.2983],
        mapPlace: '亞拉臘山',
        bioName: '挪亞',
        bioPersonId: 'Noah001',
        quote: '我把虹放在雲彩中，這就可作我與地立約的記號了。',
        murmurs: [
            '「天上的彩虹提醒我們，神的慈愛與立約永不改變，今日也安心交託吧。」',
            '「起隻方舟起咗百幾年，隔離鄰舍日日笑我，落雨嗰日佢哋就靜晒啦！」',
            '「只要照神所吩咐的忠心預備，風雨再大，方舟裡總有平安。」',
            '「兩隻兩隻動物上船，最難搞其實係每日鏟屎同分糧呀…」'
        ]
    },
    {
        id: 'joshua',
        name: '約書亞',
        title: '剛強領袖',
        role: '領袖',
        icon: '🛡️',
        robeColor: '#7f3c2d',
        accentColor: '#e9c46a',
        headgear: 'sash_cap',
        homeFacility: 'walls',
        element: 'rock',
        stats: { faith: 94, wisdom: 85, courage: 99, compassion: 82 },
        requiredCount: 8,
        books: ['約書亞記', '士師記'],
        requirementLabel: '閱讀《約書亞記／士師記》8 章',
        book: '約書亞記',
        chapter: 1,
        mapPos: [31.8700, 35.4430],
        mapPlace: '耶利哥',
        bioName: '約書亞',
        bioPersonId: 'Joshua001',
        quote: '你當剛強壯膽！不要懼怕，也不要驚惶；因為你無論往哪裡去，耶和華你的神必與你同在。',
        murmurs: [
            '「剛強壯膽！無論今天面對什麼高牆，主必與你同在，領你得勝。」',
            '「圍住耶利哥城行足七日唔出聲，我啲兵行到腳都軟，好彩一吹角牆就冧！」',
            '「至於我和我家，我們必定事奉耶和華；願你的家也充滿平安與祝福。」',
            '「叫太陽停喺基遍上空嗰次，真係 OT 史上最長嘅一日呀～」'
        ]
    },
    {
        id: 'ruth',
        name: '路得',
        title: '忠誠拾穗者',
        role: '信心典範',
        icon: '🌾',
        robeColor: '#bc6c25',
        accentColor: '#fefae0',
        headgear: 'keffiyeh',
        homeFacility: 'grove',
        element: 'starlight',
        stats: { faith: 93, wisdom: 84, courage: 88, compassion: 98 },
        requiredCount: 4,
        books: ['路得記'],
        requirementLabel: '閱讀《路得記》4 章',
        book: '路得記',
        chapter: 1,
        mapPos: [31.7054, 35.2024],
        mapPlace: '伯利恆',
        bioName: '路得',
        bioPersonId: 'Ruth001',
        quote: '你往哪裡去，我也往哪裡去；你的國就是我的國，你的神就是我的神。',
        murmurs: [
            '「願耶和華照你所行的賞賜你，你來投靠在祂翅膀下，必得著滿滿的恩典。」',
            '「喺波阿斯塊麥田執麥執到腰都彎，點知執執下執埋個好老公返嚟！」',
            '「忠心與溫柔從不落空，神總在平凡的田間為你預備意想不到的祝福。」',
            '「伯利恆啲大麥真係特別重手，今日收成夠晒全城整餅食啦～」'
        ]
    },
    {
        id: 'solomon',
        name: '所羅門',
        title: '智慧之王',
        role: '君王',
        icon: '⚖️',
        robeColor: '#5e3a6e',
        accentColor: '#ffd166',
        headgear: 'crown',
        homeFacility: 'treasury',
        element: 'light',
        stats: { faith: 82, wisdom: 99, courage: 80, compassion: 84 },
        requiredCount: 10,
        books: ['箴言', '傳道書', '雅歌'],
        requirementLabel: '閱讀《箴言／傳道書／雅歌》10 章',
        book: '箴言',
        chapter: 3,
        mapPos: [31.7781, 35.2354],
        mapPlace: '耶路撒冷聖殿',
        bioName: '所羅門',
        bioPersonId: 'Solomon001',
        quote: '敬畏耶和華是智慧的開端；認識至聖者便是聰明。',
        murmurs: [
            '「你要專心仰賴耶和華，不可倚靠自己的聰明，祂必指引你今日的每一步。」',
            '「寫三千句箴言寫到墨水都乾晒，大家記得睇完要真係用出嚟呀！」',
            '「神造萬物，各按其時成為美好；願你在今日的節奏裡得享從容與智慧。」',
            '「示巴女王遠道而來考我謎題，好彩我平時讀得書多冇考起咋～」'
        ]
    },
    {
        id: 'esther',
        name: '以斯帖',
        title: '勇敢王后',
        role: '王后',
        icon: '🌟',
        robeColor: '#9b2226',
        accentColor: '#ee9b00',
        headgear: 'crown',
        homeFacility: 'plaza',
        element: 'heaven',
        stats: { faith: 92, wisdom: 91, courage: 97, compassion: 94 },
        requiredCount: 5,
        books: ['以斯帖記'],
        requirementLabel: '閱讀《以斯帖記》5 章',
        book: '以斯帖記',
        chapter: 4,
        mapPos: [32.1889, 48.2578],
        mapPlace: '書珊城',
        bioName: '以斯帖',
        bioPersonId: 'Esther001',
        quote: '焉知你得了王后的位分，不是為現今的機會嗎？',
        murmurs: [
            '「神將你放在今日的位置必有美意，放膽倚靠祂，你必成為別人的祝福。」',
            '「要請國王同哈曼食兩餐御宴先講重點，呢啲叫沉得住氣、慢慢收網呀！」',
            '「在看不見神名字的日子裡，祂的手依然在幕後細心保守每一個信靠祂的人。」',
            '「未奉召入內院個心跳到嘭嘭聲，好彩王即刻伸支金杖出嚟咋…」'
        ]
    },
    {
        id: 'nehemiah',
        name: '尼希米',
        title: '重建省長',
        role: '領袖',
        icon: '🧱',
        robeColor: '#3a5a40',
        accentColor: '#dad7cd',
        headgear: 'traveler',
        homeFacility: 'walls',
        element: 'rock',
        stats: { faith: 93, wisdom: 92, courage: 94, compassion: 88 },
        requiredCount: 8,
        books: ['以斯拉記', '尼希米記'],
        requirementLabel: '閱讀《以斯拉記／尼希米記》8 章',
        book: '尼希米記',
        chapter: 2,
        mapPos: [31.7746, 35.2348],
        mapPlace: '耶路撒冷城牆',
        bioName: '尼希米',
        bioPersonId: 'Nehemiah002',
        quote: '你們不要憂愁，因靠耶和華而得的喜樂是你們的力量。',
        murmurs: [
            '「靠耶和華而得的喜樂是我們的力量！無論重建多艱鉅，主必賜你堅持到底的恩典。」',
            '「五十二日就起返晒成圈耶路撒冷城牆，我呢個項目經理夠晒效率啦掛？」',
            '「一面禱告、一面踏實做工，神必使你手所作的盡都堅立。」',
            '「一手攞灰匙一手攞刀開工，仲有人喺隔離吹水叫我停工開會，彩佢都有味！」'
        ]
    },
    {
        id: 'jonah',
        name: '約拿',
        title: '尼尼微先知',
        role: '先知',
        icon: '🐋',
        robeColor: '#1d3557',
        accentColor: '#a8dadc',
        headgear: 'fisherman',
        homeFacility: 'garden',
        element: 'water',
        stats: { faith: 76, wisdom: 78, courage: 72, compassion: 74 },
        requiredCount: 4,
        books: ['約拿書', '何西阿書', '阿摩司書', '彌迦書'],
        requirementLabel: '閱讀小先知書（何／摩／拿／彌）4 章',
        book: '約拿書',
        chapter: 2,
        mapPos: [36.3594, 43.1528],
        mapPlace: '尼尼微',
        bioName: '約拿',
        bioPersonId: 'Jonah001',
        quote: '我遭遇患難求告耶和華，你就應允我；救恩出於耶和華。',
        murmurs: [
            '「即使走到最深的海底，只要回轉呼求主，祂滿有憐憫與恩典，必拉你上來。」',
            '「搭船走佬去他施點知轉乘大魚肚三日三夜，啲海草味到依家仲記得…」',
            '「神的慈愛寬廣無比，遠超我們所能想像，願我們也學會以恩典待人。」',
            '「棵蓖麻樹一夜生一夜枯，曬到我成個頭頂都紅晒啦！」'
        ]
    },
    {
        id: 'mary',
        name: '馬利亞',
        title: '順服的器皿',
        role: '信心典範',
        icon: '🕯️',
        robeColor: '#457b9d',
        accentColor: '#f1faee',
        headgear: 'halo_robe',
        homeFacility: 'sanctuary',
        element: 'light',
        stats: { faith: 98, wisdom: 89, courage: 90, compassion: 97 },
        requiredCount: 6,
        books: ['路加福音'],
        requirementLabel: '閱讀《路加福音》6 章',
        book: '路加福音',
        chapter: 1,
        mapPos: [32.6996, 35.3035],
        mapPlace: '拿撒勒',
        bioName: '馬利亞',
        bioPersonId: 'Mary001',
        quote: '我心尊主為大，我靈以神我的救主為樂。',
        murmurs: [
            '「願你心尊主為大，將神的話語反覆思想存在心裡，必得著深沉的平安。」',
            '「喺耶路撒冷搵咗三日先喺聖殿搵返十二歲嘅耶穌，做阿媽真係嚇到個心離一離！」',
            '「出於神的話，沒有一句不帶能力的；今日也以溫柔順服的心回應祂吧。」',
            '「迦拿婚宴冇酒嗰陣我一早知交俾佢就搞掂，唔使慌張嘅～」'
        ]
    },
    ...ADDITIONAL_BIBLICAL_FIGURES
].map(figure => {
    const assignment = FIGURE_UNLOCK_ASSIGNMENTS[figure.id];
    if (!assignment || typeof assignment.book !== 'string' ||
        !Number.isInteger(assignment.requiredCount) ||
        assignment.requiredCount < 1 ||
        assignment.requiredCount > figure.requiredCount) {
        throw new Error(`Invalid unlock assignment for biblical figure "${figure.id}"`);
    }
    if (assignedFigureUnlockBooks.has(assignment.book)) {
        throw new Error(`Bible book "${assignment.book}" unlocks more than one biblical figure`);
    }
    assignedFigureUnlockBooks.add(assignment.book);
    const propIds = CHARACTER_PROP_MAP[figure.id];
    if (!Array.isArray(propIds) || propIds.length === 0 || propIds.every(prop => prop === '')) {
        throw new Error(`Missing handheld prop mapping for biblical figure "${figure.id}"`);
    }
    if (propIds.length > PROP_HANDS.length) {
        throw new Error(`Too many handheld props for biblical figure "${figure.id}"`);
    }
    const props = propIds.flatMap((prop, index) => {
        if (prop === '') return [];
        const hand = PROP_HANDS[index];
        if (typeof prop !== 'string' || !PROP_HANDS.includes(hand)) {
            throw new Error(`Invalid handheld prop mapping for biblical figure "${figure.id}"`);
        }
        return [{ prop, hand }];
    });
    const bioSummary = BIBLICAL_FIGURE_BIO_SUMMARIES[figure.id];
    if (!bioSummary) {
        throw new Error(`Missing biography summary for biblical figure "${figure.id}"`);
    }
    return {
        ...figure,
        books: [assignment.book],
        requiredCount: assignment.requiredCount,
        requirementLabel: `閱讀《${assignment.book}》${assignment.requiredCount} 章`,
        props,
        bioSummary
    };
}).sort((first, second) =>
    BIBLICAL_FIGURE_ORDER_INDEX.get(first.id) - BIBLICAL_FIGURE_ORDER_INDEX.get(second.id)
);

const FIGURE_FOIL_RANKS = (() => {
    const rankedFigures = BIBLICAL_FIGURES
        .map((figure, index) => {
            const score = ['faith', 'wisdom', 'courage', 'compassion']
                .reduce((total, stat) => {
                    const value = figure.stats?.[stat];
                    if (!Number.isFinite(value)) {
                        throw new Error(`Missing ${stat} score for biblical figure "${figure.id}"`);
                    }
                    return total + value;
                }, 0);
            return { id: figure.id, index, score };
        })
        .sort((first, second) => first.score - second.score || first.index - second.index);
    return new Map(rankedFigures.map(({ id }, index) => [
        id,
        Math.min(4, Math.floor(index * 4 / rankedFigures.length) + 1)
    ]));
})();

function getFigureFoilRank(figure) {
    const rank = figure.foilRank ?? FIGURE_FOIL_RANKS.get(figure.id);
    if (!Number.isInteger(rank) || rank < 1 || rank > 4) {
        throw new Error(`Invalid foil rank for biblical figure "${figure.id}"`);
    }
    return rank;
}

const FIGURE_FOIL_RARITIES = {
    1: { id: 'common', label: '普通' },
    2: { id: 'rare', label: '稀有' },
    3: { id: 'epic', label: '史詩' },
    4: { id: 'legendary', label: '傳說' }
};

const RESOURCE_LABELS = {
    wood: '木材（香柏木）',
    stone: '石材',
    silver: '銀幣（他連得）',
    gold: '金幣',
    tokens: '食物',
    seeds: '活水'
};

const RESOURCE_SHORT_LABELS = {
    wood: '木材',
    stone: '石材',
    silver: '銀幣',
    gold: '金幣',
    tokens: '食物',
    seeds: '活水'
};

const LEGACY_ACHIEVEMENT_CHAPTERS = [
    ['創世記', 1], ['創世記', 12], ['出埃及記', 14], ['出埃及記', 20],
    ['約書亞記', 6], ['撒母耳記上', 17], ['詩篇', 23], ['箴言', 3],
    ['馬太福音', 5], ['路加福音', 2], ['約翰福音', 20], ['使徒行傳', 2],
    ['啟示錄', 21]
];
const ACHIEVEMENT_ICONS = ['📜', '🌱', '🪨', '🕊️', '⭐', '🏕️', '🛡️', '🔥', '🌾', '👑'];

function createDefaultReadingProgress() {
    return {
        version: READING_PROGRESS_VERSION,
        completed: [],
        rewarded: [],
        unlockedAchievements: [],
        rewardedAchievements: [],
        tokens: 0,
        seeds: 0,
        wood: 0,
        stone: 0,
        silver: 0,
        gold: 0,
        houseLevel: 0,
        villagers: 1,
        activeSeconds: 0,
        tokenSeconds: 0,
        seedSeconds: 0,
        upgrades: {
            garden: 0,
            grove: 0,
            lumberyard: 0,
            walls: 0,
            plaza: 0,
            treasury: 0
        },
        unlockedFigures: [],
        rewardedFigures: [],
        miniGameStats: {
            dateKey: '',
            dailyRewardsClaimed: 0,
            totalCorrect: 0,
            streak: 0,
            lastPlayDate: ''
        },
        lastActiveTimestamp: 0
    };
}

let readingProgress = createDefaultReadingProgress();
let readingProgressStorageError = '';
let pendingOfflineSummary = '';
let BIBLE_ACHIEVEMENTS = [];
let achievementOutlinePromise = null;
let achievementDefinitionsLoaded = false;
let pendingAchievementRewardKeys = new Set();
let achievementToastTimer = null;
let achievementToastTransitionTimer = null;
let resourceRateNoticeFadeTimer = null;
let achievementToastQueue = [];
let achievementToastVisible = false;
let figureUnlockAchievementToastsHeld = false;
let deferredAchievementToastQueue = [];
let figureUnlockRevealQueue = [];
let figureUnlockRevealActive = false;
let figureUnlockRevealWaiters = [];
let figureUnlockRevealReturnFocus = null;
let progressChecklistDraft = null;
let progressChecklistActiveBook = '';

function getMaxVillagers(progress = readingProgress) {
    const wallsLevel = Number(progress?.upgrades?.walls) || 0;
    return BASE_MAX_VILLAGERS + wallsLevel * 2;
}

function getLocalDateKey(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function normalizeUpgrades(rawUpgrades) {
    const defaults = { garden: 0, grove: 0, lumberyard: 0, walls: 0, plaza: 0, treasury: 0 };
    if (!rawUpgrades || typeof rawUpgrades !== 'object') return defaults;
    for (const landmark of CITY_LANDMARKS) {
        const value = rawUpgrades[landmark.id];
        if (Number.isSafeInteger(value) && value >= 0 && value <= landmark.costs.length) {
            defaults[landmark.id] = value;
        }
    }
    return defaults;
}

function normalizeMiniGameStats(rawStats) {
    const defaults = {
        dateKey: '',
        dailyRewardsClaimed: 0,
        totalCorrect: 0,
        streak: 0,
        lastPlayDate: ''
    };
    if (!rawStats || typeof rawStats !== 'object') return defaults;
    return {
        dateKey: typeof rawStats.dateKey === 'string' ? rawStats.dateKey : '',
        dailyRewardsClaimed: Number.isSafeInteger(rawStats.dailyRewardsClaimed) && rawStats.dailyRewardsClaimed >= 0
            ? rawStats.dailyRewardsClaimed : 0,
        totalCorrect: Number.isSafeInteger(rawStats.totalCorrect) && rawStats.totalCorrect >= 0
            ? rawStats.totalCorrect : 0,
        streak: Number.isSafeInteger(rawStats.streak) && rawStats.streak >= 0
            ? rawStats.streak : 0,
        lastPlayDate: typeof rawStats.lastPlayDate === 'string' ? rawStats.lastPlayDate : ''
    };
}

function getProductionRates(progress = readingProgress) {
    const villagers = Math.max(1, Number(progress?.villagers) || 1);
    const figuresCount = Array.isArray(progress?.unlockedFigures) ? progress.unlockedFigures.length : 0;
    const groveLevel = Number(progress?.upgrades?.grove) || 0;
    const gardenLevel = Number(progress?.upgrades?.garden) || 0;
    const treasuryLevel = Number(progress?.upgrades?.treasury) || 0;
    const villagerBonus = 1 + (villagers - 1) * 0.15 + figuresCount * 0.05;
    const treasuryBlessing = 1 + treasuryLevel * 0.1;
    const foodRatePerSecond = (1 / BASE_FOOD_INTERVAL_SECONDS) * villagerBonus * (1 + groveLevel * 0.2) * treasuryBlessing;
    const waterRatePerSecond = (1 / BASE_WATER_INTERVAL_SECONDS) * villagerBonus * (1 + gardenLevel * 0.2) * treasuryBlessing;
    return {
        foodRatePerSecond,
        waterRatePerSecond,
        foodPerHour: Math.round(foodRatePerSecond * 3600),
        waterPerHour: Math.round(waterRatePerSecond * 3600)
    };
}

function showResourceHourlyRate(resourceKey) {
    const resourceNames = {
        food: '食物',
        water: '活水',
        wood: '木材',
        stone: '石材',
        silver: '銀幣',
        gold: '金幣'
    };
    const resourceName = resourceNames[resourceKey];
    if (!resourceName) return;

    const productionRates = getProductionRates();
    const hourlyRates = {
        food: productionRates.foodPerHour,
        water: productionRates.waterPerHour,
        wood: 0,
        stone: 0,
        silver: 0,
        gold: 0
    };
    const notice = document.getElementById('zionResourceRateNotice');
    if (!notice) return;
    if (resourceRateNoticeFadeTimer !== null) {
        window.clearTimeout(resourceRateNoticeFadeTimer);
        resourceRateNoticeFadeTimer = null;
    }
    notice.classList.remove('is-fading');
    notice.textContent = `${resourceName} +${hourlyRates[resourceKey]}/小時`;
    notice.hidden = false;

    const resourceBar = notice.parentElement;
    const resourceChip = resourceBar?.querySelector(`[data-resource-rate="${resourceKey}"]`);
    if (
        resourceChip &&
        typeof window.getComputedStyle === 'function' &&
        typeof notice.style.setProperty === 'function'
    ) {
        const chipRect = resourceChip.getBoundingClientRect();
        const resourceBarRect = resourceBar.getBoundingClientRect();
        const offset = chipRect.left + chipRect.width / 2 - resourceBarRect.left - resourceBar.clientLeft;
        notice.style.setProperty('--resource-rate-notice-offset', `${offset}px`);
    }
}

function dismissResourceHourlyRate(event) {
    const notice = document.getElementById('zionResourceRateNotice');
    if (!notice || notice.hidden || event?.target?.closest?.('[data-resource-rate]')) return;

    notice.classList.add('is-fading');
    if (resourceRateNoticeFadeTimer !== null) window.clearTimeout(resourceRateNoticeFadeTimer);
    resourceRateNoticeFadeTimer = window.setTimeout(() => {
        notice.hidden = true;
        notice.classList.remove('is-fading');
        notice.style.removeProperty('--resource-rate-notice-offset');
        resourceRateNoticeFadeTimer = null;
    }, 180);
}

function getFigureBookChapterCount(figure, completedSet) {
    let count = 0;
    const prefixes = figure.books.map(book => `${book}:`);
    completedSet.forEach(key => {
        if (prefixes.some(prefix => key.startsWith(prefix))) count += 1;
    });
    return count;
}

function getFirstUnreadFigureChapter(figure) {
    if (typeof window.getBibleBookChapterCounts !== 'function') {
        throw new Error('Bible book chapter data is unavailable.');
    }

    const books = window.getBibleBookChapterCounts();
    if (!Array.isArray(books) || books.length === 0) {
        throw new Error('Bible book chapter data is invalid.');
    }

    const completed = new Set(readingProgress.completed);
    for (const bookName of figure.books) {
        const book = books.find(candidate => candidate.name === bookName);
        if (!book || !Number.isSafeInteger(book.chapters) || book.chapters < 1) {
            throw new Error(`Bible chapter data is invalid for "${bookName}".`);
        }

        for (let chapter = 1; chapter <= book.chapters; chapter += 1) {
            if (!completed.has(`${book.name}:${chapter}`)) {
                return { book: book.name, chapter };
            }
        }
    }

    return null;
}

function waitForFigureUnlockReveals() {
    if (!figureUnlockRevealActive && figureUnlockRevealQueue.length === 0) {
        return Promise.resolve();
    }
    return new Promise(resolve => figureUnlockRevealWaiters.push(resolve));
}

function resolveFigureUnlockRevealWaiters() {
    if (figureUnlockRevealActive || figureUnlockRevealQueue.length > 0) return;
    figureUnlockAchievementToastsHeld = false;
    if (deferredAchievementToastQueue.length > 0) {
        achievementToastQueue.push(...deferredAchievementToastQueue);
        deferredAchievementToastQueue = [];
        showNextAchievementToast();
    }
    const waiters = figureUnlockRevealWaiters;
    figureUnlockRevealWaiters = [];
    waiters.forEach(resolve => resolve());
}

function waitForFigureShareCanvas(canvas, signal) {
    if (canvas.classList.contains('is-ready')) return Promise.resolve(true);
    if (!canvas.isConnected || typeof MutationObserver !== 'function') return Promise.resolve(false);

    return new Promise(resolve => {
        const observer = new MutationObserver(() => {
            if (canvas.classList.contains('is-ready')) finish(true);
            else if (!canvas.isConnected) finish(false);
        });
        let timeoutId = 0;
        let settled = false;
        const finish = ready => {
            if (settled) return;
            settled = true;
            observer.disconnect();
            window.clearTimeout(timeoutId);
            signal.removeEventListener('abort', cancel);
            resolve(ready);
        };
        const cancel = () => finish(false);

        observer.observe(canvas, { attributes: true, attributeFilter: ['class'] });
        timeoutId = window.setTimeout(() => finish(false), 15_000);
        signal.addEventListener('abort', cancel, { once: true });
    });
}

function createFigureShareActions(figure, characterCanvas) {
    const shareActions = document.createElement('div');
    shareActions.className = 'figure-unlock-share-actions';
    const shareModalButton = document.createElement('button');
    shareModalButton.type = 'button';
    shareModalButton.className = 'figure-unlock-share-button';
    shareModalButton.textContent = '分享角色卡';
    shareModalButton.disabled = true;
    shareActions.append(shareModalButton);
    shareActions.addEventListener('click', event => event.stopPropagation());

    const shareStatus = document.createElement('p');
    shareStatus.className = 'figure-unlock-share-status';
    shareStatus.setAttribute('role', 'status');
    shareStatus.setAttribute('aria-live', 'polite');
    shareStatus.style.visibility = 'hidden';

    let posterFile = null;
    let videoFile = null;
    let shareGenerationStarted = false;
    let shareGenerationController = null;
    let shareModalRoot = null;
    let shareModalHost = null;
    let videoPreparationPending = false;
    let refreshShareModalMedia = () => {};

    const shareResourcesPromise = typeof window.document === 'undefined'
        ? Promise.resolve(null)
        : Promise.all([
            import('react'),
            import('react-dom/client'),
            import('./components/ShareModal.tsx'),
            import('./figure-share-media.js')
        ]).then(async ([react, reactDom, modal, shareMedia]) => {
            try {
                await shareMedia.preloadFigureShareAssets(figure.id);
            } catch (error) {
                console.warn('無法預載角色分享圖片，稍後會重新載入：', error);
            }
            return { react, reactDom, modal, shareMedia };
        }).catch(error => {
            console.error('無法預載角色分享功能：', error);
            return null;
        });

    const clearSharePose = () => {
        delete characterCanvas.dataset.sharePoseRequested;
        delete characterCanvas.dataset.animationAction;
        delete characterCanvas.dataset.animationProgress;
    };

    const closeShareModal = () => {
        if (shareModalRoot) {
            shareModalRoot.unmount();
            shareModalRoot = null;
        }
        shareModalHost?.remove();
        shareModalHost = null;
        refreshShareModalMedia = () => {};
        if (characterCanvas.isConnected) shareModalButton.focus();
    };

    const openShareModal = async () => {
        if (!posterFile || shareModalRoot || shareModalHost) return;
        const host = document.createElement('div');
        shareModalHost = host;
        document.body.appendChild(host);
        try {
            const resources = await shareResourcesPromise;
            if (!resources) throw new Error('Share resources are unavailable.');
            if (!host.isConnected || !characterCanvas.isConnected) return;
            const root = resources.reactDom.createRoot(host);
            shareModalRoot = root;
            const renderModal = () => {
                if (shareModalRoot !== root || !host.isConnected) return;
                root.render(resources.react.createElement(resources.modal.ShareModal, {
                    isOpen: true,
                    onClose: closeShareModal,
                    title: figure.name,
                    subtitle: figure.title,
                    onExportMedia: () => {
                        if (!posterFile) throw new Error('The share card image is not ready.');
                        return {
                            image: posterFile,
                            video: videoFile,
                            videoPending: videoPreparationPending
                        };
                    }
                }));
            };
            refreshShareModalMedia = renderModal;
            renderModal();
        } catch (error) {
            shareModalRoot?.unmount();
            shareModalRoot = null;
            shareModalHost?.remove();
            shareModalHost = null;
            console.error('無法開啟角色卡分享畫面：', error);
            shareStatus.textContent = '無法開啟分享畫面，請重新載入頁面後再試。';
            shareStatus.style.visibility = 'visible';
        }
    };

    const generateShareFiles = async includeVideo => {
        const resources = await shareResourcesPromise;
        if (!resources) throw new Error('Share resources could not be loaded.');
        const { canRecordFigureShareVideo, createFigureShareRenderer, recordFigureShareVideo } =
            resources.shareMedia;
        if (!characterCanvas.isConnected || shareGenerationController.signal.aborted) return;
        const signal = shareGenerationController.signal;
        let renderer;
        try {
            renderer = await createFigureShareRenderer(figure, includeVideo ? characterCanvas : null, signal);
        } catch (error) {
            if (!includeVideo || signal.aborted) throw error;
            console.warn('無法擷取角色卡動畫，改用靜態分享照片：', error);
            includeVideo = false;
            renderer = await createFigureShareRenderer(figure, null, signal);
        }
        if (!characterCanvas.isConnected || shareGenerationController.signal.aborted) return;
        posterFile = new File([renderer.posterBlob], `${figure.id}-share.png`, {
            type: 'image/png'
        });
        shareModalButton.disabled = false;
        shareStatus.textContent = renderer.posterPose === 'propLook'
            ? 'PNG 分享卡已定格於自然側望姿勢；正在準備 5 秒影片…'
            : renderer.posterPose === 'wave'
                ? 'PNG 分享卡已定格於角色揮手姿勢；正在準備 5 秒影片…'
                : 'PNG 分享卡已就緒；正在準備 5 秒影片…';

        if (!includeVideo || !canRecordFigureShareVideo()) {
            videoPreparationPending = false;
            refreshShareModalMedia();
            shareStatus.textContent = includeVideo
                ? '此瀏覽器不支援 5 秒影片；分享卡照片仍可儲存。'
                : '角色動畫未能載入；分享卡照片仍可儲存。';
            return;
        }

        videoPreparationPending = true;
        refreshShareModalMedia();
        try {
            const { blob, mimeType } = await recordFigureShareVideo(
                renderer,
                shareGenerationController.signal
            );
            if (!characterCanvas.isConnected) return;
            const type = mimeType.split(';', 1)[0];
            const extension = type === 'video/mp4' ? 'mp4' : 'webm';
            videoFile = new File([blob], `${figure.id}-share.${extension}`, { type });
            shareStatus.textContent = renderer.posterPose === 'propLook'
                ? '分享素材已就緒；照片定格於自然側望姿勢，影片包含左右觀望與持道具動作。'
                : renderer.posterPose === 'wave'
                    ? '分享素材已就緒；照片定格於揮手姿勢，影片包含揮手與後續動作。'
                    : '分享素材已就緒；可儲存照片或影片。';
        } catch (error) {
            if (error?.name === 'AbortError') return;
            console.error('無法製作角色解鎖分享影片：', error);
            shareStatus.textContent = '5 秒影片未能製作；分享卡照片仍可儲存。';
        } finally {
            videoPreparationPending = false;
            refreshShareModalMedia();
        }
    };

    const startShareGeneration = (waitForAnimation = true) => {
        if (shareGenerationStarted || !characterCanvas.isConnected) return;
        shareGenerationStarted = true;
        shareGenerationController = new AbortController();
        shareStatus.style.visibility = 'visible';
        shareStatus.textContent = waitForAnimation
            ? '正在準備分享卡與 5 秒角色影片…'
            : '正在準備分享卡照片…';
        const generate = includeVideo => {
            if (shareGenerationController.signal.aborted || !characterCanvas.isConnected) return;
            void generateShareFiles(includeVideo)
                .catch(error => {
                    if (shareGenerationController.signal.aborted) return;
                    console.error('無法製作角色解鎖分享素材：', error);
                    shareStatus.textContent = '分享素材製作失敗，請重新開啟卡片再試。';
                })
                .finally(() => {
                    clearSharePose();
                    if (posterFile) shareModalButton.disabled = false;
                });
        };

        if (!waitForAnimation) {
            generate(false);
            return;
        }
        waitForFigureShareCanvas(characterCanvas, shareGenerationController.signal)
            .then(generate)
            .catch(error => {
                if (shareGenerationController.signal.aborted) return;
                console.error('無法確認角色動畫是否已載入：', error);
                generate(false);
            });
    };

    shareModalButton.addEventListener('click', () => {
        void openShareModal();
    });

    return {
        actions: shareActions,
        status: shareStatus,
        start: () => startShareGeneration(true),
        startWithoutAnimation: () => startShareGeneration(false),
        dispose: () => {
            shareGenerationController?.abort();
            closeShareModal();
            clearSharePose();
        }
    };
}

function showNextFigureUnlockReveal() {
    if (
        figureUnlockRevealActive ||
        figureUnlockRevealQueue.length === 0 ||
        !document.body ||
        typeof document.createElement !== 'function'
    ) return;

    const figure = figureUnlockRevealQueue.shift();
    const overlay = document.createElement('div');
    overlay.className = 'figure-unlock-overlay';
    overlay.tabIndex = -1;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', `新角色解鎖：${figure.name}，${figure.title}`);

    const stage = document.createElement('div');
    stage.className = 'figure-unlock-stage';
    const foilRank = getFigureFoilRank(figure);
    const foilRarity = FIGURE_FOIL_RARITIES[foilRank];
    stage.dataset.foilRank = String(foilRank);
    stage.dataset.foilRarity = foilRarity.id;
    const stars = document.createElement('div');
    stars.className = 'figure-unlock-stars';
    stars.setAttribute('aria-hidden', 'true');

    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'figure-unlock-card';
    card.dataset.foilRank = String(foilRank);
    card.dataset.foilRarity = foilRarity.id;
    card.setAttribute('aria-label', `翻開${foilRarity.label}稀有度的${figure.name}角色卡`);
    card.setAttribute('aria-pressed', 'false');
    const cardInner = document.createElement('div');
    cardInner.className = 'figure-unlock-card-inner';

    const back = document.createElement('div');
    back.className = 'figure-unlock-card-face figure-unlock-card-back';
    const backImage = document.createElement('img');
    backImage.src = '/asset/zion3d/cards/bible-adventure-card-back.jpg';
    backImage.alt = '';
    backImage.draggable = false;
    back.appendChild(backImage);

    const front = document.createElement('div');
    front.className = 'figure-unlock-card-face figure-unlock-card-front';
    const portraitFallback = document.createElement('span');
    portraitFallback.className = 'figure-unlock-portrait-fallback';
    portraitFallback.textContent = figure.icon || '👤';
    const portrait = document.createElement('img');
    portrait.className = 'figure-unlock-portrait';
    portrait.src = `/asset/zion3d/cards/${figure.id}.jpg`;
    portrait.alt = `${figure.name} · ${figure.title}`;
    portrait.draggable = false;
    if (typeof portrait.addEventListener === 'function') {
        portrait.addEventListener('error', () => {
            portrait.hidden = true;
        });
    }
    const glbCanvas = document.createElement('canvas');
    glbCanvas.className = 'figure-unlock-glb-canvas';
    glbCanvas.dataset.figureId = figure.id;
    glbCanvas.dataset.props = JSON.stringify(figure.props || []);
    glbCanvas.setAttribute('aria-label', `${figure.name} 3D 角色；拖曳以旋轉`);

    const frontBadge = document.createElement('span');
    frontBadge.className = 'figure-unlock-front-badge';
    frontBadge.textContent = `✦ ${foilRarity.label}角色解鎖`;
    const frontDetails = document.createElement('div');
    frontDetails.className = 'figure-unlock-front-details';
    const title = document.createElement('h2');
    title.textContent = `${figure.icon || '👤'} ${figure.name}`;
    const subtitle = document.createElement('p');
    subtitle.textContent = figure.title;
    const quote = document.createElement('p');
    quote.textContent = `「${figure.quote}」`;
    frontDetails.append(title, subtitle, quote);
    front.append(portraitFallback, portrait, glbCanvas, frontBadge, frontDetails);

    const cardPrompt = document.createElement('span');
    cardPrompt.className = 'figure-unlock-card-prompt';
    cardPrompt.textContent = '點擊卡片翻開，迎接新角色！';
    const sparks = document.createElement('span');
    sparks.className = 'figure-unlock-sparks';
    sparks.setAttribute('aria-hidden', 'true');
    for (let index = 0; index < 40; index += 1) {
        const spark = document.createElement('span');
        spark.className = 'figure-unlock-spark';
        spark.style.cssText = `--spark-angle:${index * 9}deg;--spark-delay:${(index % 10) * 12}ms;`;
        sparks.appendChild(spark);
    }
    cardInner.append(back, front);
    card.append(cardInner, cardPrompt);
    const dismissButton = document.createElement('button');
    dismissButton.type = 'button';
    dismissButton.className = 'figure-unlock-dismiss';
    dismissButton.disabled = true;
    dismissButton.textContent = '繼續';
    dismissButton.setAttribute('aria-label', `關閉${figure.name}解鎖動畫`);
    const skipButton = document.createElement('button');
    skipButton.type = 'button';
    skipButton.className = 'figure-unlock-skip';
    skipButton.textContent = '跳過';
    skipButton.setAttribute('aria-label', '跳過所有角色解鎖卡片');
    const figureShare = createFigureShareActions(figure, glbCanvas);
    const revealActions = document.createElement('div');
    revealActions.className = 'figure-unlock-controls';
    revealActions.append(dismissButton, figureShare.actions);
    stage.append(stars, sparks, card, revealActions, figureShare.status, skipButton);
    overlay.appendChild(stage);

    let glbPreviewStarted = false;
    let disposeGlbPreview = () => {};
    const startGlbPreview = () => {
        if (glbPreviewStarted || !glbCanvas.isConnected) return;
        glbPreviewStarted = true;
        import('./tcg-glb-preview.js')
            .then(({ mountTcgGlbRevealPreview }) => {
                if (!glbCanvas.isConnected) return;
                disposeGlbPreview = mountTcgGlbRevealPreview(glbCanvas, () => {
                    portraitFallback.hidden = true;
                    figureShare.start();
                }, error => {
                    console.error('無法載入角色卡 3D 動畫：', error);
                    figureShare.startWithoutAnimation();
                });
            })
            .catch(error => {
                console.error('無法載入角色卡 3D 動畫：', error);
                figureShare.startWithoutAnimation();
            });
    };
    cardInner.addEventListener('transitionend', event => {
        if (event.propertyName === 'transform') startGlbPreview();
    });

    card.addEventListener('click', () => {
        if (card.classList.contains('is-revealed')) return;
        window.mapBibleAudio?.playSfx?.('card-reveal');
        card.classList.add('is-revealed');
        card.setAttribute('aria-pressed', 'true');
        card.setAttribute('aria-label', `${figure.name}，${figure.title}`);
        stage.classList.add('is-revealed');
        dismissButton.disabled = false;
        const prefersReducedMotion = typeof window.matchMedia === 'function'
            && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (prefersReducedMotion) {
            startGlbPreview();
        } else {
            window.setTimeout(startGlbPreview, 1200);
        }
    });

    let closing = false;
    const closeReveal = () => {
        if (closing) return;
        closing = true;
        figureShare.dispose();
        overlay.classList.add('is-closing');
        window.setTimeout(() => {
            disposeGlbPreview();
            overlay.remove();
            figureUnlockRevealActive = false;
            if (figureUnlockRevealQueue.length > 0) {
                window.setTimeout(showNextFigureUnlockReveal, 220);
            } else {
                if (figureUnlockRevealReturnFocus?.isConnected) {
                    figureUnlockRevealReturnFocus.focus?.();
                }
                figureUnlockRevealReturnFocus = null;
                resolveFigureUnlockRevealWaiters();
            }
        }, 260);
    };

    dismissButton.addEventListener('click', closeReveal);
    skipButton.addEventListener('click', () => {
        figureUnlockRevealQueue = [];
        closeReveal();
    });
    overlay.addEventListener('click', event => {
        if (event.target === overlay) closeReveal();
    });
    overlay.addEventListener('keydown', event => {
        if (event.key === 'Escape') closeReveal();
    });

    document.body.appendChild(overlay);
    figureUnlockRevealActive = true;
    card.focus?.();
}

function showFigureUnlockReveal(figure) {
    if (!document.body || typeof document.createElement !== 'function') return;
    if (!figureUnlockRevealActive && figureUnlockRevealQueue.length === 0) {
        figureUnlockRevealReturnFocus = document.activeElement;
    }
    figureUnlockAchievementToastsHeld = true;
    figureUnlockRevealQueue.push(figure);
    showNextFigureUnlockReveal();
}

function reconcileUnlockedFigures(showToast = false) {
    const completedSet = new Set(readingProgress.completed);
    const unlockedSet = new Set(readingProgress.unlockedFigures);
    const rewardedSet = new Set(readingProgress.rewardedFigures);
    const newlyUnlocked = [];

    BIBLICAL_FIGURES.forEach(figure => {
        const count = getFigureBookChapterCount(figure, completedSet);
        if (count >= figure.requiredCount && !unlockedSet.has(figure.id)) {
            unlockedSet.add(figure.id);
            if (!rewardedSet.has(figure.id)) {
                rewardedSet.add(figure.id);
                readingProgress.wood += 10;
                readingProgress.stone += 10;
                readingProgress.silver += 5;
                readingProgress.gold += 1;
            }
            newlyUnlocked.push(figure);
        }
    });

    readingProgress.unlockedFigures = [...unlockedSet];
    readingProgress.rewardedFigures = [...rewardedSet];
    if (showToast) {
        newlyUnlocked.forEach(figure => {
            showFigureUnlockReveal(figure);
            showAchievementToast({
                title: `${figure.icon} 聖城迎來：${figure.name}（${figure.title}）`,
                description: `「${figure.quote}」\n獎勵：木材 +10 · 石材 +10 · 銀幣 +5 · 金幣 +1`
            });
        });
    }
    return newlyUnlocked;
}

function getCompletedLegacyAchievementCount(completed) {
    const completedSet = new Set(completed);
    return LEGACY_ACHIEVEMENT_CHAPTERS
        .filter(([book, chapter]) => completedSet.has(`${book}:${chapter}`))
        .length;
}

function loadReadingProgress() {
    try {
        pendingOfflineSummary = '';
        const saved = localStorage.getItem(READING_PROGRESS_STORAGE_KEY);
        if (!saved) return;

        const parsed = JSON.parse(saved);
        if (!parsed || ![1, 2, 3, 4, READING_PROGRESS_VERSION].includes(parsed.version) ||
            !Array.isArray(parsed.completed) || !Array.isArray(parsed.rewarded)) {
            throw new Error('Unsupported or invalid reading progress data.');
        }

        const nonNegativeInteger = value => Number.isSafeInteger(value) && value >= 0;
        const baseNumericFields = ['tokens', 'seeds', 'activeSeconds', 'tokenSeconds', 'seedSeconds'];
        if (baseNumericFields.some(field => !nonNegativeInteger(parsed[field]))) {
            throw new Error('Reading progress contains invalid resource values.');
        }

        const completed = [...new Set(parsed.completed.filter(key => typeof key === 'string'))];
        const rewarded = [...new Set(parsed.rewarded.filter(key => typeof key === 'string'))];
        const unlockedAchievements = new Set(
            Array.isArray(parsed.unlockedAchievements)
                ? parsed.unlockedAchievements.filter(id => typeof id === 'string')
                : []
        );
        const rewardedAchievements = new Set(
            Array.isArray(parsed.rewardedAchievements)
                ? parsed.rewardedAchievements.filter(id => typeof id === 'string')
                : unlockedAchievements
        );
        const upgrades = normalizeUpgrades(parsed.upgrades);
        const maxVillagersForSave = BASE_MAX_VILLAGERS + upgrades.walls * 2;

        let materials;
        if (parsed.version === 1) {
            materials = {
                wood: rewarded.length * 5,
                stone: rewarded.length * 3,
                silver: rewarded.length,
                gold: Math.floor(rewarded.length / 10) + getCompletedLegacyAchievementCount(completed),
                houseLevel: 0,
                villagers: 1
            };
        } else {
            const resourceFields = ['wood', 'stone', 'silver', 'gold', 'houseLevel', 'villagers'];
            if (resourceFields.some(field => !nonNegativeInteger(parsed[field])) ||
                parsed.houseLevel >= HOUSE_STAGES.length ||
                parsed.villagers < 1 ||
                parsed.villagers > maxVillagersForSave ||
                !Array.isArray(parsed.unlockedAchievements) ||
                ((parsed.version === 4 || parsed.version === READING_PROGRESS_VERSION) &&
                    !Array.isArray(parsed.rewardedAchievements))) {
                throw new Error('Reading progress contains invalid building data.');
            }
            materials = Object.fromEntries(resourceFields.map(field => [field, parsed[field]]));
        }

        const unlockedFigures = Array.isArray(parsed.unlockedFigures)
            ? [...new Set(parsed.unlockedFigures.filter(id => typeof id === 'string'))]
            : [];
        const rewardedFigures = Array.isArray(parsed.rewardedFigures)
            ? [...new Set(parsed.rewardedFigures.filter(id => typeof id === 'string'))]
            : [...unlockedFigures];
        const lastActiveTimestamp = nonNegativeInteger(parsed.lastActiveTimestamp)
            ? parsed.lastActiveTimestamp
            : 0;

        readingProgress = {
            version: READING_PROGRESS_VERSION,
            completed,
            rewarded,
            unlockedAchievements: [...unlockedAchievements],
            rewardedAchievements: [...rewardedAchievements],
            tokens: parsed.tokens,
            seeds: parsed.seeds,
            ...materials,
            activeSeconds: parsed.activeSeconds,
            tokenSeconds: parsed.tokenSeconds % BASE_FOOD_INTERVAL_SECONDS,
            seedSeconds: parsed.seedSeconds % BASE_WATER_INTERVAL_SECONDS,
            upgrades,
            unlockedFigures,
            rewardedFigures,
            miniGameStats: normalizeMiniGameStats(parsed.miniGameStats),
            lastActiveTimestamp
        };

        reconcileUnlockedFigures(false);

        if (lastActiveTimestamp > 0) {
            const elapsedSeconds = Math.floor((Date.now() - lastActiveTimestamp) / 1000);
            const cappedSeconds = Math.min(Math.max(elapsedSeconds, 0), MAX_OFFLINE_CATCHUP_SECONDS);
            if (cappedSeconds >= 60) {
                const rates = getProductionRates(readingProgress);
                const offlineFood = Math.floor(cappedSeconds * rates.foodRatePerSecond * 0.5);
                const offlineWater = Math.floor(cappedSeconds * rates.waterRatePerSecond * 0.5);
                if (offlineFood > 0 || offlineWater > 0) {
                    readingProgress.tokens += offlineFood;
                    readingProgress.seeds += offlineWater;
                    const hours = Math.floor(cappedSeconds / 3600);
                    const mins = Math.floor((cappedSeconds % 3600) / 60);
                    const durationText = hours > 0 ? `${hours} 小時 ${mins} 分鐘` : `${mins} 分鐘`;
                    pendingOfflineSummary = `聖城居民在過去 ${durationText} 辛勤耕作，為你收成了食物 +${offlineFood}、活水 +${offlineWater}。`;
                }
            }
        }
    } catch (error) {
        readingProgressStorageError = '無法讀取已儲存的進度；目前不會覆寫原有資料。';
        console.error('無法載入讀經進度：', error);
    }
}

function saveReadingProgress({ syncToCloud = true, stampTimestamp = true } = {}) {
    if (readingProgressStorageError) return;
    try {
        if (stampTimestamp) {
            readingProgress.lastActiveTimestamp = Date.now();
        }
        localStorage.setItem(READING_PROGRESS_STORAGE_KEY, JSON.stringify(readingProgress));
        if (syncToCloud && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
            window.dispatchEvent(new CustomEvent('mapbible:reading-progress-saved', {
                detail: JSON.parse(JSON.stringify(readingProgress))
            }));
        }
    } catch (error) {
        readingProgressStorageError = '瀏覽器無法儲存進度，請檢查此網站的儲存空間設定。';
        console.error('無法儲存讀經進度：', error);
        renderReadingProgress();
    }
}

function getCurrentChapterKey() {
    if (typeof bibleState === 'undefined' || !bibleState.CNname) return '';
    const chapter = Number(bibleState.currentChapter);
    if (!Number.isInteger(chapter) || chapter < 1) return '';
    return `${bibleState.CNname}:${chapter}`;
}

function getNextUnreadBibleReference() {
    if (readingProgressStorageError) {
        throw new Error(readingProgressStorageError);
    }
    if (typeof window.findFirstUnreadBibleReference !== 'function') {
        throw new Error('Bible reading progress lookup is unavailable.');
    }
    return window.findFirstUnreadBibleReference(readingProgress.completed);
}

function updateBibleChapterProgress() {
    const checkbox = document.getElementById('bibleChapterReadCheckbox');
    if (!checkbox) return;
    const key = getCurrentChapterKey();
    checkbox.checked = Boolean(key && readingProgress.completed.includes(key));
    checkbox.disabled = !key || Boolean(readingProgressStorageError);
    checkbox.nextElementSibling.textContent = checkbox.checked ? '本章已讀' : '標記本章已讀';
}

function grantChapterRewards(key) {
    if (readingProgress.rewarded.includes(key)) return false;

    const rewardedBefore = readingProgress.rewarded.length;
    readingProgress.rewarded.push(key);
    readingProgress.tokens += 5;
    readingProgress.seeds += 1;
    readingProgress.wood += 5;
    readingProgress.stone += 3;
    readingProgress.silver += 1;
    if (Math.floor(readingProgress.rewarded.length / 10) > Math.floor(rewardedBefore / 10)) {
        readingProgress.gold += 1;
    }
    return true;
}

function updateChapterCompletion(key, isRead, deferAchievementUpdates = false) {
    const alreadyCompleted = readingProgress.completed.includes(key);
    if (isRead && !alreadyCompleted) {
        readingProgress.completed.push(key);
    } else if (!isRead && alreadyCompleted) {
        readingProgress.completed = readingProgress.completed.filter(item => item !== key);
    }

    const rewardGranted = isRead ? grantChapterRewards(key) : false;
    let unlockedAchievements = [];
    if (!deferAchievementUpdates && isRead && !alreadyCompleted) {
        if (achievementDefinitionsLoaded) {
            unlockedAchievements = unlockCompletedAchievements([key]);
        } else {
            pendingAchievementRewardKeys.add(key);
        }
    } else if (!deferAchievementUpdates && !isRead && alreadyCompleted && achievementDefinitionsLoaded) {
        removeIncompleteAchievements();
    }

    if (isRead && !alreadyCompleted && !deferAchievementUpdates) {
        reconcileUnlockedFigures(true);
    }

    return {
        completionChanged: alreadyCompleted !== isRead,
        rewardGranted,
        unlockedAchievements
    };
}

function setBibleChapterRead(isRead) {
    if (readingProgressStorageError) {
        updateBibleChapterProgress();
        return;
    }

    const key = getCurrentChapterKey();
    if (!key) {
        updateBibleChapterProgress();
        return;
    }

    const result = updateChapterCompletion(key, isRead);
    if (isRead && result.completionChanged) {
        window.mapBibleAudio?.playSfx?.('chapter');
    }
    result.unlockedAchievements.forEach(showAchievementToast);

    saveReadingProgress();
    updateBibleChapterProgress();
    renderReadingProgress();
}

function setBibleReadingProgress(completedChapterKeys) {
    if (readingProgressStorageError) {
        throw new Error(readingProgressStorageError);
    }
    if (typeof window.getBibleBookChapterCounts !== 'function') {
        throw new Error('Bible book chapter data is unavailable.');
    }
    if (!Array.isArray(completedChapterKeys)) {
        throw new TypeError('Completed chapter keys must be an array.');
    }

    const books = window.getBibleBookChapterCounts();
    if (!Array.isArray(books) || books.length === 0) {
        throw new Error('Bible book chapter data is invalid.');
    }

    const validKeys = new Set();
    books.forEach(book => {
        if (!book || typeof book.name !== 'string' ||
            !Number.isSafeInteger(book.chapters) || book.chapters < 1) {
            throw new Error('Bible book chapter data is invalid.');
        }
        for (let chapter = 1; chapter <= book.chapters; chapter += 1) {
            validKeys.add(`${book.name}:${chapter}`);
        }
    });

    const currentKeys = new Set(readingProgress.completed);
    const requestedKeys = new Set();
    completedChapterKeys.forEach(key => {
        if (typeof key !== 'string' || (!validKeys.has(key) && !currentKeys.has(key))) {
            throw new Error(`Unknown Bible chapter progress key: ${key}`);
        }
        if (validKeys.has(key)) requestedKeys.add(key);
    });

    const preservedUnknownKeys = readingProgress.completed.filter(key => !validKeys.has(key));
    const nextCompleted = new Set([...preservedUnknownKeys, ...requestedKeys]);
    let changedChapters = 0;
    let rewardedChapters = 0;
    const newlyUnlockedAchievements = [];
    const newlyCompletedKeys = [];

    validKeys.forEach(key => {
        const wasCompleted = currentKeys.has(key);
        const shouldBeCompleted = nextCompleted.has(key);
        if (wasCompleted !== shouldBeCompleted) changedChapters += 1;

        const result = updateChapterCompletion(key, shouldBeCompleted, true);
        if (result.rewardGranted) rewardedChapters += 1;
        if (!wasCompleted && shouldBeCompleted) newlyCompletedKeys.push(key);
    });

    if (achievementDefinitionsLoaded) {
        newlyUnlockedAchievements.push(...unlockCompletedAchievements(newlyCompletedKeys));
    } else {
        newlyCompletedKeys.forEach(key => pendingAchievementRewardKeys.add(key));
    }
    reconcileUnlockedFigures(true);

    newlyUnlockedAchievements.forEach(showAchievementToast);
    saveReadingProgress();
    updateBibleChapterProgress();
    renderReadingProgress();

    return {
        changedChapters,
        rewardedChapters,
        unlockedAchievements: newlyUnlockedAchievements.length
    };
}

function formatActiveTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    return hours > 0 ? `${hours} 小時 ${minutes % 60} 分鐘` : `${minutes} 分鐘`;
}

function formatCost(cost) {
    return Object.entries(cost)
        .filter(([, amount]) => amount > 0)
        .map(([resource, amount]) => `${RESOURCE_LABELS[resource]} ${amount}`)
        .join(' · ');
}

function canAfford(cost) {
    return Object.entries(cost).every(([resource, amount]) => readingProgress[resource] >= amount);
}

function renderResourceRequirements(container, cost) {
    if (!container) return;
    const indicators = Object.entries(cost)
        .filter(([, amount]) => amount > 0)
        .map(([resource, amount]) => {
            const indicator = document.createElement('span');
            const isAffordable = readingProgress[resource] >= amount;
            const currentAmount = readingProgress[resource];
            indicator.className = `progress-resource-cost ${isAffordable ? 'is-affordable' : 'is-insufficient'}`;
            indicator.textContent = `${currentAmount}/${amount} ${RESOURCE_SHORT_LABELS[resource]}`;
            indicator.title = `${currentAmount}/${amount} ${RESOURCE_LABELS[resource]}`;
            indicator.setAttribute('role', 'img');
            indicator.setAttribute('aria-label', indicator.title);
            return indicator;
        });
    container.replaceChildren(...indicators);
}

function spendResources(cost) {
    if (!canAfford(cost)) return false;
    Object.entries(cost).forEach(([resource, amount]) => {
        readingProgress[resource] -= amount;
    });
    return true;
}

function getNextVillagerCost() {
    const currentCount = readingProgress.villagers;
    return {
        wood: 10 + currentCount * 5,
        tokens: currentCount * 5,
        seeds: 2 + Math.floor(currentCount / 3)
    };
}

function renderHouse() {
    const stage = HOUSE_STAGES[readingProgress.houseLevel];
    const scene = document.getElementById('progressVillageScene');
    const name = document.getElementById('progressHouseName');
    const nameOverlay = document.getElementById('progressHouseNameOverlay');
    const description = document.getElementById('progressHouseDescription');
    const upgradeButton = document.getElementById('progressUpgradeHouse');
    const upgradeLabel = document.getElementById('progressUpgradeLabel');
    const upgradeRequirements = document.getElementById('progressUpgradeRequirements');
    const villagerButton = document.getElementById('progressRecruitVillager');
    const villagerLabel = document.getElementById('progressRecruitLabel');
    const villagerRequirements = document.getElementById('progressRecruitRequirements');
    const villagerValue = document.getElementById('progressVillagerValue');
    const walkers = document.getElementById('progressVillagerWalkers');
    const maxVillagers = getMaxVillagers();
    const completedCount = readingProgress.completed.length;

    if (scene) {
        scene.dataset.houseLevel = String(readingProgress.houseLevel);
        scene.setAttribute(
            'aria-label',
            `磐石聖城：${stage.name}，${readingProgress.villagers} 位村民`
        );
    }
    if (name) name.textContent = stage.name;
    if (nameOverlay) nameOverlay.textContent = stage.name;
    if (description) description.textContent = stage.description;

    const upgradeCost = HOUSE_UPGRADE_COSTS[readingProgress.houseLevel];
    const requiredChapters = HOUSE_UPGRADE_MILESTONES[readingProgress.houseLevel] || 0;
    const meetsMilestone = completedCount >= requiredChapters;
    if (upgradeButton) {
        if (upgradeCost) {
            if (upgradeLabel) {
                upgradeLabel.textContent = `🏠 升級至${HOUSE_STAGES[readingProgress.houseLevel + 1].name}`;
            }
            upgradeButton.disabled = Boolean(readingProgressStorageError) ||
                !meetsMilestone ||
                !canAfford(upgradeCost);
        } else {
            if (upgradeLabel) upgradeLabel.textContent = '✨ 已建成金色聖殿';
            upgradeButton.disabled = true;
        }
    }
    renderResourceRequirements(upgradeRequirements, upgradeCost || {});
    if (upgradeRequirements && upgradeCost && requiredChapters > 0) {
        const milestoneIndicator = document.createElement('span');
        const milestonePercent = Math.round((requiredChapters / TOTAL_BIBLE_CHAPTERS) * 100);
        milestoneIndicator.className = `progress-resource-cost ${meetsMilestone ? 'is-affordable' : 'is-insufficient'}`;
        milestoneIndicator.textContent = `${completedCount}/${requiredChapters} 章 (${milestonePercent}%)`;
        milestoneIndicator.title = `需完成 ${requiredChapters} 章（${milestonePercent}%）`;
        milestoneIndicator.setAttribute('role', 'img');
        milestoneIndicator.setAttribute('aria-label', milestoneIndicator.title);
        upgradeRequirements.appendChild(milestoneIndicator);
    }

    const nextVillagerCost = getNextVillagerCost();
    const villagerLimitReached = readingProgress.villagers >= maxVillagers;
    if (villagerButton) {
        villagerButton.disabled = Boolean(readingProgressStorageError) ||
            villagerLimitReached ||
            !canAfford(nextVillagerCost);
    }
    if (villagerLabel) {
        villagerLabel.textContent = villagerLimitReached ? '🏡 聖城人口已滿' : '🧑‍🌾 招募村民';
    }
    renderResourceRequirements(villagerRequirements, villagerLimitReached ? {} : nextVillagerCost);
    if (villagerValue) villagerValue.textContent = `${readingProgress.villagers} / ${maxVillagers}`;

    if (walkers) {
        walkers.replaceChildren();
        const visibleVillagers = Math.min(readingProgress.villagers, 5);
        const villagerSprites = ['🧑‍🌾', '👩‍🌾', '🧑🏻‍🌾', '👩🏻‍🌾', '🧑🏽‍🌾'];
        for (let index = 0; index < visibleVillagers; index += 1) {
            const villager = document.createElement('span');
            villager.className = 'village-walker';
            villager.textContent = villagerSprites[index];
            walkers.appendChild(villager);
        }
        if (readingProgress.villagers > visibleVillagers) {
            const extra = document.createElement('span');
            extra.className = 'village-extra-residents';
            extra.textContent = `+${readingProgress.villagers - visibleVillagers}`;
            walkers.appendChild(extra);
        }
    }
}

function getLandmarksState() {
    const upgrades = normalizeUpgrades(readingProgress.upgrades);
    return CITY_LANDMARKS.map(landmark => {
        const level = upgrades[landmark.id] || 0;
        const maxLevel = landmark.costs.length;
        const nextCost = level < maxLevel ? landmark.costs[level] : null;
        return {
            ...landmark,
            level,
            maxLevel,
            currentStageName: landmark.levels[level] || landmark.levels[0],
            nextStageName: level < maxLevel ? landmark.levels[level + 1] : null,
            nextCost,
            affordable: Boolean(nextCost && !readingProgressStorageError && canAfford(nextCost))
        };
    });
}

function getBiblicalFiguresState() {
    const completedSet = new Set(readingProgress.completed);
    const unlockedSet = new Set(readingProgress.unlockedFigures);
    return BIBLICAL_FIGURES.map(figure => {
        const currentCount = getFigureBookChapterCount(figure, completedSet);
        const unlocked = unlockedSet.has(figure.id);
        return {
            ...figure,
            currentCount: Math.min(currentCount, figure.requiredCount),
            unlocked
        };
    });
}

function getStartupFigurePreloadOrder(figures) {
    const bookOrder = new Map(BIBLE_BOOKS.map((book, index) => [book.name, index]));
    return figures
        .map((figure, index) => ({ figure, index }))
        .sort((left, right) => {
            if (left.figure.unlocked !== right.figure.unlocked) {
                return Number(right.figure.unlocked) - Number(left.figure.unlocked);
            }

            const leftHasProgress = left.figure.currentCount > 0;
            const rightHasProgress = right.figure.currentCount > 0;
            if (leftHasProgress !== rightHasProgress) {
                return Number(rightHasProgress) - Number(leftHasProgress);
            }
            if (leftHasProgress) {
                const leftRemaining = Math.max(0, left.figure.requiredCount - left.figure.currentCount);
                const rightRemaining = Math.max(0, right.figure.requiredCount - right.figure.currentCount);
                if (leftRemaining !== rightRemaining) return leftRemaining - rightRemaining;
            }

            const leftBookOrder = bookOrder.get(left.figure.book) ?? Number.MAX_SAFE_INTEGER;
            const rightBookOrder = bookOrder.get(right.figure.book) ?? Number.MAX_SAFE_INTEGER;
            return leftBookOrder - rightBookOrder || left.index - right.index;
        })
        .map(({ figure }) => figure.id);
}

function upgradeLandmark(landmarkId) {
    const landmark = CITY_LANDMARKS.find(item => item.id === landmarkId);
    const status = document.getElementById('progressLandmarksStatus');
    if (!landmark || readingProgressStorageError) return false;

    const currentLevel = readingProgress.upgrades[landmark.id] || 0;
    const cost = landmark.costs[currentLevel];
    if (!cost) {
        if (status) status.textContent = `${landmark.name}已達最高等級。`;
        return false;
    }
    if (!spendResources(cost)) {
        if (status) status.textContent = `材料不足：${formatCost(cost)}`;
        return false;
    }

    readingProgress.upgrades[landmark.id] = currentLevel + 1;
    window.mapBibleAudio?.playSfx?.('upgrade');
    if (status) {
        status.textContent = `建造完成：${landmark.name}升級為「${landmark.levels[currentLevel + 1]}」！`;
    }
    saveReadingProgress();
    renderReadingProgress();
    if (typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
        window.dispatchEvent(new CustomEvent('mapbible:landmark-upgraded', {
            detail: { id: landmark.id, level: currentLevel + 1 }
        }));
    }
    return true;
}

function recordMiniGameReward({ correct = false, baseReward = { tokens: 8, seeds: 2, wood: 4, stone: 2 } } = {}) {
    if (readingProgressStorageError) {
        return { awarded: {}, remainingDailyRewards: 0, streak: readingProgress.miniGameStats.streak };
    }
    const today = getLocalDateKey();
    const stats = normalizeMiniGameStats(readingProgress.miniGameStats);
    if (stats.dateKey !== today) {
        stats.dateKey = today;
        stats.dailyRewardsClaimed = 0;
    }

    const awarded = {};
    if (correct) {
        stats.totalCorrect += 1;
        if (stats.lastPlayDate !== today) {
            const yesterday = getLocalDateKey(new Date(Date.now() - 86400000));
            stats.streak = stats.lastPlayDate === yesterday ? stats.streak + 1 : 1;
            stats.lastPlayDate = today;
        }

        if (stats.dailyRewardsClaimed < DAILY_MINIGAME_REWARD_CAP) {
            const plazaLevel = readingProgress.upgrades?.plaza || 0;
            const lumberLevel = readingProgress.upgrades?.lumberyard || 0;
            const treasuryLevel = readingProgress.upgrades?.treasury || 0;
            const multiplier = 1 + plazaLevel * 0.25;
            Object.entries(baseReward).forEach(([resource, amount]) => {
                if (typeof readingProgress[resource] === 'number' && amount > 0) {
                    const gained = Math.max(1, Math.round(amount * multiplier));
                    readingProgress[resource] += gained;
                    awarded[resource] = gained;
                }
            });
            if (lumberLevel > 0) {
                const extraWood = lumberLevel * 2;
                readingProgress.wood += extraWood;
                awarded.wood = (awarded.wood || 0) + extraWood;
            }
            if (treasuryLevel > 0) {
                readingProgress.silver += treasuryLevel;
                awarded.silver = (awarded.silver || 0) + treasuryLevel;
            }
            stats.dailyRewardsClaimed += 1;
        }
    }

    readingProgress.miniGameStats = stats;
    saveReadingProgress();
    renderReadingProgress();
    return {
        awarded,
        remainingDailyRewards: Math.max(0, DAILY_MINIGAME_REWARD_CAP - stats.dailyRewardsClaimed),
        streak: stats.streak,
        totalCorrect: stats.totalCorrect
    };
}

function renderLandmarks() {
    const grid = document.getElementById('progressLandmarksGrid');
    if (!grid) return;
    grid.replaceChildren();

    getLandmarksState().forEach(landmark => {
        const card = document.createElement('article');
        card.className = `progress-landmark-card ${landmark.level >= landmark.maxLevel ? 'is-maxed' : ''}`;
        card.dataset.facilityId = landmark.id;
        card.hidden = Boolean(grid.dataset.focusFacilityId && grid.dataset.focusFacilityId !== landmark.id);
        if (grid.dataset.focusFacilityId === landmark.id) {
            card.classList.add('is-selected-facility');
        }

        const header = document.createElement('div');
        header.className = 'progress-landmark-header';

        const title = document.createElement('h3');
        title.textContent = `${landmark.icon} ${landmark.name}`;

        const badge = document.createElement('span');
        badge.className = 'progress-landmark-level';
        badge.textContent = `Lv.${landmark.level} / ${landmark.maxLevel}`;
        header.append(title, badge);

        const resBadge = document.createElement('span');
        resBadge.className = 'progress-landmark-resource-badge';
        resBadge.textContent = landmark.resourceBadge || '';

        const stageName = document.createElement('p');
        stageName.className = 'progress-landmark-stage';
        stageName.textContent = `目前景觀：${landmark.currentStageName}`;

        const bonus = document.createElement('p');
        bonus.className = 'progress-landmark-bonus';
        bonus.textContent = landmark.bonusLabel;

        const reqs = document.createElement('div');
        reqs.className = 'progress-button-requirements';
        renderResourceRequirements(reqs, landmark.nextCost || {});

        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'progress-landmark-upgrade-btn';
        button.disabled = !landmark.affordable;
        button.textContent = landmark.nextStageName
            ? `升級至「${landmark.nextStageName}」`
            : '✨ 已達最高等級';
        if (typeof button.addEventListener === 'function') {
            button.addEventListener('click', () => upgradeLandmark(landmark.id));
        }

        card.append(header, resBadge, stageName, bonus, reqs, button);
        grid.appendChild(card);
    });
}

function bindFigureFoilInteractions(grid) {
    if (grid.dataset.figureFoilInteractionsBound === 'true') return;
    grid.dataset.figureFoilInteractionsBound = 'true';
    let activeCard = null;
    let touchGesture = null;

    const getCard = target => target?.closest?.('.progress-figure-card') || null;
    const isReducedMotion = () =>
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
    const clearCard = card => {
        if (!card) return;
        card.classList.remove('is-foil-active');
        card.style.setProperty('--foil-x', '50%');
        card.style.setProperty('--foil-y', '50%');
        card.style.setProperty('--foil-tilt-x', '0deg');
        card.style.setProperty('--foil-tilt-y', '0deg');
        if (activeCard === card) activeCard = null;
    };
    const updateCard = (card, event) => {
        if (card.clientWidth < 320 || isReducedMotion()) {
            if (activeCard) clearCard(activeCard);
            clearCard(card);
            return false;
        }
        if (activeCard && activeCard !== card) clearCard(activeCard);
        activeCard = card;
        card.classList.add('is-foil-active');

        const frame = card.querySelector('.tcg-art-frame');
        const frameRect = frame?.getBoundingClientRect();
        const cardRect = card.getBoundingClientRect();
        if (!frameRect || frameRect.width <= 0 || cardRect.width <= 0 || cardRect.height <= 0) {
            return true;
        }
        const x = Math.min(1, Math.max(0, (event.clientX - frameRect.left) / frameRect.width));
        const y = Math.min(1, Math.max(0, (event.clientY - frameRect.top) / frameRect.height));
        const tiltX = (0.5 - (event.clientY - cardRect.top) / cardRect.height) * 16;
        const tiltY = ((event.clientX - cardRect.left) / cardRect.width - 0.5) * 16;
        card.style.setProperty('--foil-x', `${(x * 100).toFixed(1)}%`);
        card.style.setProperty('--foil-y', `${(y * 100).toFixed(1)}%`);
        card.style.setProperty('--foil-tilt-x', `${tiltX.toFixed(2)}deg`);
        card.style.setProperty('--foil-tilt-y', `${tiltY.toFixed(2)}deg`);
        return true;
    };

    grid.addEventListener('pointermove', event => {
        const card = getCard(event.target);
        if (!card) return;
        if (event.pointerType === 'touch') {
            if (!touchGesture || touchGesture.pointerId !== event.pointerId) return;
            if (Math.hypot(event.clientX - touchGesture.startX, event.clientY - touchGesture.startY) > 5) {
                touchGesture.moved = true;
            }
        } else if (event.pointerType !== 'mouse') {
            return;
        }
        updateCard(card, event);
    });

    grid.addEventListener('pointerdown', event => {
        if (event.pointerType !== 'touch' || !event.isPrimary) return;
        const card = getCard(event.target);
        if (!card || card.clientWidth < 320 || isReducedMotion()) {
            if (activeCard) clearCard(activeCard);
            return;
        }
        touchGesture = {
            card,
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            moved: false
        };
        updateCard(card, event);
    });

    const finishTouch = event => {
        if (!touchGesture || touchGesture.pointerId !== event.pointerId) return;
        const { card, moved } = touchGesture;
        if (moved) card.dataset.foilDragged = 'true';
        touchGesture = null;
        clearCard(card);
    };
    grid.addEventListener('pointerup', finishTouch);
    grid.addEventListener('pointercancel', finishTouch);

    grid.addEventListener('pointerout', event => {
        if (event.pointerType !== 'mouse') return;
        const card = getCard(event.target);
        if (card && card === activeCard && getCard(event.relatedTarget) !== card) {
            clearCard(card);
        }
    });
}

function renderFigures() {
    const grid = document.getElementById('progressFiguresGrid');
    const countEl = document.getElementById('progressFigureCount');
    const figures = getBiblicalFiguresState();
    const unlockedCount = figures.filter(item => item.unlocked).length;
    if (countEl) {
        countEl.textContent = `${unlockedCount} / ${figures.length} 位已進駐`;
    }
    if (!grid) return;
    bindFigureFoilInteractions(grid);
    const figureStateSignature = JSON.stringify(
        figures.map(figure => [
            figure.id,
            figure.unlocked,
            figure.currentCount,
            getFigureFoilRank(figure)
        ])
    );
    if (grid.dataset.figureStateSignature === figureStateSignature &&
        grid.children.length === figures.length) {
        return;
    }
    grid.dataset.figureStateSignature = figureStateSignature;
    grid.replaceChildren();

    figures.forEach((figure, idx) => {
        const card = document.createElement('article');
        card.className = `progress-figure-card ${figure.unlocked ? 'is-unlocked' : 'is-locked'}`;
        card.dataset.foilTier = figure.foilTier === 'important' ? 'important' : 'standard';
        card.dataset.foilRank = String(getFigureFoilRank(figure));
        const foilRarity = FIGURE_FOIL_RARITIES[getFigureFoilRank(figure)];
        card.dataset.foilRarity = foilRarity.id;
        const sGradeIds = new Set(['moses', 'david', 'abraham', 'paul', 'peter', 'john', 'mary', 'john_baptist', 'jesus']);
        const aGradeIds = new Set(['aaron', 'miriam', 'joshua', 'elijah', 'samuel', 'solomon', 'daniel', 'isaiah', 'joseph', 'esther']);
        const fid = String(figure.id || '').toLowerCase();
        card.dataset.foilGrade = sGradeIds.has(fid) ? 'S' : aGradeIds.has(fid) ? 'A' : 'B';
        card.tabIndex = 0;
        card.setAttribute('role', 'button');
        card.setAttribute('aria-label', `${figure.name} 角色卡，點擊翻面`);

        const inner = document.createElement('div');
        inner.className = 'tcg-card-inner';

        // === FRONT FACE ===
        const front = document.createElement('div');
        front.className = 'tcg-card-face tcg-card-front';
        let figureShare = null;
        let figureShareCanvas = null;

        const topBar = document.createElement('div');
        topBar.className = 'tcg-top-bar';

        const basicBadge = document.createElement('span');
        basicBadge.className = 'tcg-basic-badge';
        basicBadge.textContent = foilRarity.label;
        basicBadge.setAttribute('aria-label', `${foilRarity.label}稀有度`);

        const name = document.createElement('h3');
        name.textContent = figure.name;

        const hpWrap = document.createElement('div');
        hpWrap.className = 'tcg-hp-wrap';
        const hp = document.createElement('span');
        hp.className = 'tcg-hp';
        hp.innerHTML = `<small>HP</small> ${figure.stats?.faith ?? 80}`;
        const avatar = document.createElement('span');
        avatar.className = 'progress-figure-avatar';
        avatar.textContent = figure.unlocked ? figure.icon : '🔒';
        hpWrap.append(hp, avatar);

        topBar.append(basicBadge, name, hpWrap);

        const banner = document.createElement(figure.unlocked ? 'div' : 'button');
        banner.className = 'tcg-location-banner';
        banner.textContent = figure.unlocked ? `已進駐聖城（${figure.mapPlace}）` : figure.requirementLabel;
        if (!figure.unlocked) {
            banner.type = 'button';
            banner.setAttribute('aria-label', `${figure.requirementLabel}，前往尚未讀過的章節`);
            banner.title = '前往本任務書卷中尚未讀過的第一章';
            banner.addEventListener('click', event => {
                event.stopPropagation();
                const target = getFirstUnreadFigureChapter(figure);
                if (!target) {
                    throw new Error(`No unread chapters remain for ${figure.name}'s reading task.`);
                }
                if (typeof window.jumpToBible !== 'function') {
                    throw new Error('Bible navigation is unavailable.');
                }
                window.jumpToBible(target.book, target.chapter, 1);
            });
        }

        const artFrame = document.createElement('div');
        artFrame.className = 'tcg-art-frame';
        const artFallback = document.createElement('div');
        artFallback.className = 'tcg-art-fallback';
        artFallback.textContent = figure.unlocked ? figure.icon : '';
        const artImg = document.createElement('img');
        artImg.className = 'tcg-art-img';
        artImg.src = `/asset/zion3d/cards/${figure.id}.jpg`;
        artImg.alt = `${figure.name} · ${figure.title}`;
        artImg.loading = 'lazy';
        if (typeof artImg.addEventListener === 'function') {
            artImg.addEventListener('error', () => {
                artImg.style.display = 'none';
            });
        }
        artFrame.append(artFallback, artImg);
        if (figure.unlocked) {
            const glbCanvas = document.createElement('canvas');
            glbCanvas.className = 'tcg-glb-canvas';
            glbCanvas.dataset.figureId = figure.id;
            glbCanvas.dataset.props = JSON.stringify(figure.props || []);
            glbCanvas.setAttribute('aria-label', `${figure.name} 3D 角色；拖曳以旋轉`);
            figureShareCanvas = glbCanvas;
            artFrame.append(glbCanvas);
        } else {
            const lockVisual = document.createElement('span');
            lockVisual.className = 'tcg-locked-visual';
            lockVisual.setAttribute('aria-hidden', 'true');
            const lock = document.createElement('span');
            lock.className = 'tcg-lock-3d';
            const shackle = document.createElement('span');
            shackle.className = 'tcg-lock-shackle';
            const body = document.createElement('span');
            body.className = 'tcg-lock-body';
            const keyhole = document.createElement('span');
            keyhole.className = 'tcg-lock-keyhole';
            body.append(keyhole);
            lock.append(shackle, body);
            lockVisual.append(lock);
            artFrame.append(lockVisual);
        }

        front.append(topBar, banner, artFrame);

        if (figure.stats) {
            const statsRow = document.createElement('div');
            statsRow.className = 'progress-figure-stats';
            const statDefs = [
                { key: 'faith', label: '信心', icon: '✨' },
                { key: 'wisdom', label: '智慧', icon: '📖' },
                { key: 'courage', label: '勇氣', icon: '🛡️' },
                { key: 'compassion', label: '慈愛', icon: '🕊️' }
            ];
            statDefs.forEach(({ key, label, icon }) => {
                const value = Math.min(100, Math.max(0, Number(figure.stats[key]) || 0));
                const item = document.createElement('div');
                item.className = `progress-figure-stat-bar is-${key}`;

                const head = document.createElement('div');
                head.className = 'progress-figure-stat-head';
                const nameSpan = document.createElement('span');
                nameSpan.textContent = `${icon} ${label}`;
                const valSpan = document.createElement('strong');
                valSpan.textContent = String(value);
                head.append(nameSpan, valSpan);

                const track = document.createElement('div');
                track.className = 'progress-figure-stat-track';
                const fill = document.createElement('span');
                fill.className = 'progress-figure-stat-fill';
                fill.style.width = `${value}%`;
                track.appendChild(fill);

                item.append(head, track);
                statsRow.appendChild(item);
            });
            front.appendChild(statsRow);
        }

        const quote = document.createElement('p');
        quote.className = 'progress-figure-quote tcg-quote-box';
        quote.textContent = figure.unlocked
            ? `「${figure.quote}」`
            : `解鎖進度：${figure.currentCount} / ${figure.requiredCount} 章`;

        const footer = document.createElement('div');
        footer.className = 'tcg-footer';
        const numSpan = document.createElement('span');
        numSpan.textContent = `No. ${String(idx + 1).padStart(3, '0')}/${String(figures.length).padStart(3, '0')} ★`;
        const title = document.createElement('span');
        title.className = 'tcg-footer-title';
        title.textContent = figure.title;
        footer.append(numSpan, title);
        if (figure.unlocked) {
            const findBtn = document.createElement('button');
            findBtn.type = 'button';
            findBtn.className = 'tcg-find-btn';
            findBtn.textContent = `🔍 找${figure.name}`;
            if (typeof findBtn.addEventListener === 'function') {
                findBtn.addEventListener('click', event => {
                    event.stopPropagation();
                    window.mapBibleSettings?.closeZionPanels?.();
                    window.mapBibleZion3D?.inspectFigure?.(figure.id);
                });
            }
            footer.append(findBtn);
        } else {
            const lockSpan = document.createElement('span');
            lockSpan.textContent = '尚未解鎖';
            footer.append(lockSpan);
        }

        front.append(quote, footer);

        // === BACK FACE ===
        const back = document.createElement('div');
        back.className = 'tcg-card-face tcg-card-back';

        const backHeader = document.createElement('div');
        backHeader.className = 'tcg-back-header';
        const backTitle = document.createElement('h3');
        backTitle.textContent = `${figure.unlocked ? figure.icon : '🔒'} ${figure.name} · ${figure.title}`;
        const flipHint = document.createElement('span');
        flipHint.className = 'tcg-flip-hint';
        flipHint.textContent = '↻ 點擊翻回正面';
        backHeader.append(backTitle, flipHint);

        const backMeta = document.createElement('p');
        backMeta.className = 'tcg-back-meta';
        backMeta.textContent = figure.unlocked
            ? `常駐聖城：${figure.mapPlace}｜「${figure.quote}」`
            : `尚未解鎖：${figure.requirementLabel}（${figure.currentCount} / ${figure.requiredCount} 章）`;

        back.appendChild(backHeader);

        if (figure.unlocked) {
            const biography = document.createElement('section');
            biography.className = 'tcg-bio-summary';
            const biographyTitle = document.createElement('h4');
            biographyTitle.textContent = '📜 生平概要';
            const biographyText = document.createElement('p');
            biographyText.textContent = figure.bioSummary;
            biography.append(biographyTitle, biographyText);
            back.append(biography, backMeta);

            const actions = document.createElement('div');
            actions.className = 'progress-figure-actions';

            const readBtn = document.createElement('button');
            readBtn.type = 'button';
            readBtn.textContent = `📖 ${figure.book} ${figure.chapter}章`;
            if (typeof readBtn.addEventListener === 'function') {
                readBtn.addEventListener('click', () => {
                    if (typeof window.jumpToBible === 'function') {
                        window.jumpToBible(figure.book, figure.chapter, 1);
                    }
                });
            }

            const mapBtn = document.createElement('button');
            mapBtn.type = 'button';
            mapBtn.textContent = `🗺️ ${figure.mapPlace}`;
            if (typeof mapBtn.addEventListener === 'function') {
                mapBtn.addEventListener('click', () => {
                    if (typeof window.focusBiblicalFigureOnMap === 'function') {
                        window.focusBiblicalFigureOnMap(figure.id);
                    }
                });
            }

            const bioBtn = document.createElement('button');
            bioBtn.type = 'button';
            bioBtn.textContent = '📜 生平';
            if (typeof bioBtn.addEventListener === 'function') {
                bioBtn.addEventListener('click', () => {
                    if (typeof window.openFigureBio === 'function') {
                        window.openFigureBio(figure.bioPersonId || figure.bioName);
                    }
                });
            }

            const zionBtn = document.createElement('button');
            zionBtn.type = 'button';
            zionBtn.textContent = '🏛️ 前往聖城查看';
            if (typeof zionBtn.addEventListener === 'function') {
                zionBtn.addEventListener('click', () => {
                    window.mapBibleSettings?.closeZionPanels?.();
                    window.mapBibleZion3D?.inspectFigure?.(figure.id);
                });
            }

            actions.append(readBtn, mapBtn, bioBtn, zionBtn);
            back.appendChild(actions);
            figureShare = createFigureShareActions(figure, figureShareCanvas);
            back.append(figureShare.actions, figureShare.status);
        } else {
            back.appendChild(backMeta);
        }

        inner.append(front, back);
        card.appendChild(inner);

        if (typeof card.addEventListener === 'function') {
            const toggleFlip = () => {
                if (card.classList.toggle('is-flipped')) figureShare?.start();
            };
            card.addEventListener('click', event => {
                if (card.dataset.foilDragged === 'true') {
                    delete card.dataset.foilDragged;
                    event.preventDefault();
                    return;
                }
                if (event.target.closest?.(
                    '.progress-figure-actions button, .tcg-find-btn, .tcg-location-banner, .figure-unlock-share-actions button'
                )) return;
                toggleFlip();
            });
            card.addEventListener('keydown', event => {
                if (event.target.closest?.(
                    '.progress-figure-actions button, .tcg-find-btn, .tcg-location-banner, .figure-unlock-share-actions button'
                )) return;
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                toggleFlip();
            });
        }

        grid.appendChild(card);
    });

    if (typeof IntersectionObserver !== 'undefined') {
        import('./tcg-glb-preview.js')
            .then(({ mountTcgGlbPreviews, setTcgGlbPropsEnabled }) => {
                setTcgGlbPropsEnabled(figureCardPropsEnabled);
                mountTcgGlbPreviews(grid);
            })
            .catch(error => {
                console.error('Unable to mount 3D figure card previews.', error);
            });
    }
}

function renderOfflineBanner() {
    const bannerEl = document.getElementById('progressOfflineBanner');
    if (bannerEl) {
        bannerEl.textContent = pendingOfflineSummary;
        bannerEl.hidden = !pendingOfflineSummary;
    }
}

const ACHIEVEMENT_CHAT_RULES = [
    {
        pattern: /創造|天地|伊甸|洪水|挪亞|受造/,
        lines: [
            '開場已經大製作喎，慢慢睇，唔好飛住睇結局啦。',
            '呢段畫面感幾強，睇清楚先，唔好淨係顧住趕進度。',
            '世界觀幾大喎，唔好兩眼掃完就扮晒熟。'
        ]
    },
    {
        pattern: /律法|誡命|條例|規定|立約|盟約|法令|典章/,
        lines: [
            '規矩同承諾都喺度，睇完先好扮自己一早知啦。',
            '呢段細節唔少喎，睇清楚上下文，唔好即刻跳走。',
            '先搞明白點解有呢啲安排，唔好淨係記住幾個名詞呀。'
        ]
    },
    {
        pattern: /家族|後裔|家譜|族譜|子孫|兄弟|家庭/,
        lines: [
            '呢家人支線幾多喎，記清楚邊個同邊個有關，唔好睇到打晒結。',
            '人物關係有啲密，慢慢跟啦，唔好一轉頭就認錯人。',
            '呢段家族故事幾有戲，唔好淨係記住邊個又出場呀。'
        ]
    },
    {
        pattern: /重建|修造|城牆|歸回|復興/,
        lines: [
            '重建要一步一步嚟，地基未穩就唔好急住封頂喎。',
            '返到嚟仲有好多手尾，慢慢睇，唔好未開工就話收工。',
            '呢段係耐力賽嚟，跟住進度讀，唔好中途失蹤呀。'
        ]
    },
    {
        pattern: /戰|仇敵|敵軍|爭戰|攻取|征服|叛亂|暴力|衝突/,
        lines: [
            '場面有啲緊張喎，睇清楚前因後果，唔好急住企隊。',
            '唔好淨係睇邊個贏，人物點樣揀先係重點呀。',
            '劇情幾火爆，冷靜啲睇，唔好一見打仗就跳到結尾。'
        ]
    },
    {
        pattern: /離開|前往|遷居|旅程|曠野|返回|行程|路上/,
        lines: [
            '呢趟路唔短喎，跟實路線，唔好未到站就走人。',
            '轉場轉得幾快，記住跟住行，唔好自己抄捷徑呀。',
            '旅程仲未完㗎，慢慢追，唔好行到半路就話攰。'
        ]
    },
    {
        pattern: /智慧|詩|歌|箴言|哀歌|讚美|詩人/,
        lines: [
            '呢段要慢慢咀嚼先有味，唔使同人鬥快睇完啦。',
            '字裏行間有啲意思喎，停一停諗下，唔好急住滑走。',
            '呢段唔係比手速，讀入腦先算贏呀。'
        ]
    },
    {
        pattern: /先知|預言|異象|宣告|預示/,
        lines: [
            '訊息幾密喎，睇清楚先評論，唔好淨係靠估。',
            '有啲畫面要諗一諗，唔好未睇完就急住落結論。',
            '呢段幾考理解力，慢慢嚟，唔好扮睇一眼就通晒。'
        ]
    },
    {
        pattern: /耶穌|基督|門徒|福音|使徒|復活|神蹟/,
        lines: [
            '對話同轉折都幾多，睇埋上下文，唔好一眼睇完就判案。',
            '呢段人物反應幾有意思，留心啲啦，唔好淨係追下一幕。',
            '先聽清楚佢哋講乜，唔好未睇完就急住答嘴喎。'
        ]
    },
    {
        pattern: /祭司|聖殿|敬拜|祭壇|獻祭/,
        lines: [
            '呢段儀式同細節幾多，耐心啲睇，唔好嫌長就跳章。',
            '睇清楚呢啲安排點樣連埋一齊，唔好走去偷睇下一段。',
            '呢度要留神細節喎，唔好一路睇一路發呆呀。'
        ]
    },
    {
        pattern: /審判|罪|災|刑罰|悔改/,
        lines: [
            '提醒幾直接喎，聽清楚先，唔好扮收唔到風。',
            '先睇埋點解會有呢個結果，唔好只睇熱鬧呀。',
            '呢段幾認真，慢慢讀，唔好即刻扮冇睇到。'
        ]
    }
];

function getAchievementChitChat(book, description, sectionIndex, chapterCount) {
    if (book === '利未記' && description === '獻祭規例與祭司承職') {
        return '五祭唔好撈亂：燔祭焚獻祭牲；素祭常用細麵、油和乳香；平安祭有部分祭物由祭司與獻者共享；贖罪祭關乎罪與潔淨；贖愆祭涉及補償，財物虧欠有時要另加五分之一。後面仲有亞倫一家承職，慢慢睇喎。';
    }

    const source = `${book} ${description}`;
    const rule = ACHIEVEMENT_CHAT_RULES.find(candidate => candidate.pattern.test(source));
    const lines = rule?.lines || [
        '呢段有啲料喎，睇埋前因後果，唔好淨係撳完成交功課。',
        '先睇完整段再評論啦，唔好睇兩句就扮專家喎。',
        '留心人物同轉折位，唔好急住滑去下一張卡呀。'
    ];
    const remark = lines[(sectionIndex + book.length) % lines.length];
    if (chapterCount <= 10) return remark;
    return `${remark} 呢段跨 ${chapterCount} 章，逐章跟住讀，唔好跳讀呃自己。`;
}

function parseBibleOutline(book, outline) {
    if (!book) throw new Error('Bible outline is missing its book name.');
    const entries = String(outline || '')
        .split(/[；;\r\n]+/)
        .map(entry => entry.trim())
        .filter(Boolean);
    if (entries.length === 0) {
        throw new Error(`Bible outline is empty for ${book}.`);
    }

    return entries.map((entry, index) => {
        const match = entry.match(/^(\d{1,3}):(\d{1,3})\s*[–—-]\s*(\d{1,3}):(\d{1,3})\s*(.+)$/);
        if (!match) {
            throw new Error(`Invalid outline entry ${index + 1} for ${book}: ${entry}`);
        }

        const [, startChapterText, startVerseText, endChapterText, endVerseText, titleText] = match;
        const startChapter = Number(startChapterText);
        const startVerse = Number(startVerseText);
        const endChapter = Number(endChapterText);
        const endVerse = Number(endVerseText);
        if (startChapter < 1 || startVerse < 1 || endChapter < startChapter || endVerse < 1) {
            throw new Error(`Invalid outline range for ${book}: ${entry}`);
        }

        const range = `${startChapter}:${startVerse}–${endChapter}:${endVerse}`;
        const title = titleText.trim();
        const requiredChapters = [];
        for (let chapter = startChapter; chapter <= endChapter; chapter += 1) {
            requiredChapters.push(`${book}:${chapter}`);
        }
        return {
            id: `${book}:${startChapter}:${startVerse}-${endChapter}:${endVerse}`,
            book,
            range,
            title,
            description: getAchievementChitChat(
                book,
                title,
                index,
                endChapter - startChapter + 1
            ),
            isDetailedDescription: book === '利未記' && title === '獻祭規例與祭司承職',
            requiredChapters,
            icon: ACHIEVEMENT_ICONS[index % ACHIEVEMENT_ICONS.length]
        };
    });
}

function buildBibleAchievements(rows) {
    if (!Array.isArray(rows) || rows.length === 0) {
        throw new Error('Bible outline data contains no book records.');
    }
    return rows.flatMap(row => parseBibleOutline(row.CNname?.trim(), row.Outline));
}

function removeIncompleteAchievements() {
    const completed = new Set(readingProgress.completed);
    const achievementsById = new Map(
        BIBLE_ACHIEVEMENTS.map(achievement => [achievement.id, achievement])
    );
    readingProgress.unlockedAchievements = readingProgress.unlockedAchievements.filter(id => {
        const achievement = achievementsById.get(id);
        return !achievement || achievement.requiredChapters.every(key => completed.has(key));
    });
}

function unlockCompletedAchievements(newlyCompletedKeys = []) {
    removeIncompleteAchievements();
    const completed = new Set(readingProgress.completed);
    const newlyCompleted = new Set(newlyCompletedKeys);
    const unlocked = [];

    BIBLE_ACHIEVEMENTS.forEach(achievement => {
        if (readingProgress.unlockedAchievements.includes(achievement.id) ||
            !achievement.requiredChapters.every(key => completed.has(key))) {
            return;
        }

        readingProgress.unlockedAchievements.push(achievement.id);
        if (achievement.requiredChapters.some(key => newlyCompleted.has(key))) {
            if (!readingProgress.rewardedAchievements.includes(achievement.id)) {
                readingProgress.gold += 1;
                readingProgress.rewardedAchievements.push(achievement.id);
            }
            unlocked.push(achievement);
        }
    });
    return unlocked;
}

function renderAchievements() {
    const grid = document.getElementById('progressAchievementGrid');
    const count = document.getElementById('progressAchievementCount');
    if (!grid) return;

    const unlocked = new Set(readingProgress.unlockedAchievements);
    const unlockedCount = BIBLE_ACHIEVEMENTS.filter(item => unlocked.has(item.id)).length;
    if (count) {
        count.textContent = achievementDefinitionsLoaded
            ? `${unlockedCount} / ${BIBLE_ACHIEVEMENTS.length} 已解鎖`
            : '載入中…';
    }

    grid.replaceChildren();
    BIBLE_ACHIEVEMENTS.forEach(achievement => {
        const isUnlocked = unlocked.has(achievement.id);
        const card = document.createElement('article');
        card.className = `progress-achievement-card ${isUnlocked ? 'is-unlocked' : 'is-locked'}`;
        card.setAttribute(
            'aria-label',
            `${achievement.book} ${achievement.range}：${achievement.title}，${isUnlocked ? '已解鎖' : '未解鎖'}`
        );

        const seal = document.createElement('span');
        seal.className = 'progress-achievement-seal';
        seal.textContent = isUnlocked ? achievement.icon : '🔒';

        const reference = document.createElement('button');
        reference.type = 'button';
        reference.className = 'progress-achievement-reference';
        reference.textContent = `${achievement.book} ${achievement.range}`;
        reference.setAttribute('aria-label', `開啟${achievement.book} ${achievement.range}`);
        const startReference = achievement.range.split(/[–—-]/u)[0].trim();
        reference.addEventListener('click', () => {
            window.openBibleWithVerse(`${achievement.book} ${startReference}`);
        });

        const title = document.createElement('h3');
        title.textContent = achievement.title;

        const outline = document.createElement('p');
        outline.className = 'progress-achievement-outline';
        outline.textContent = achievement.description;
        if (achievement.isDetailedDescription) outline.classList.add('is-detailed');

        const status = document.createElement('span');
        status.className = 'progress-achievement-lock';
        status.textContent = isUnlocked ? '已解鎖' : '完成涵蓋章節解鎖';

        card.append(seal, reference, title, outline, status);
        grid.appendChild(card);
    });
}

function loadAchievementOutlines() {
    if (achievementOutlinePromise) return achievementOutlinePromise;
    achievementOutlinePromise = (async () => {
        const status = document.getElementById('progressAchievementStatus');
        if (status) status.textContent = '正在載入章節大綱…';
        try {
            if (typeof window.loadBibleInformationRows !== 'function') {
                throw new Error('Bible chapter outline loader is unavailable.');
            }
            const rows = await window.loadBibleInformationRows();
            BIBLE_ACHIEVEMENTS = buildBibleAchievements(rows);
            achievementDefinitionsLoaded = true;

            const pendingKeys = [...pendingAchievementRewardKeys];
            pendingAchievementRewardKeys.clear();
            unlockCompletedAchievements(pendingKeys).forEach(showAchievementToast);
            saveReadingProgress();
            if (status) {
                status.textContent =
                    `${BIBLE_ACHIEVEMENTS.length} 個大綱成就已載入；完成該段涵蓋的所有章節即可解鎖。`;
            }
        } catch (error) {
            if (status) status.textContent = '經文大綱載入失敗，請檢查資料後重新整理。';
            console.error('無法載入經文大綱成就：', error);
        }
        renderAchievements();
    })();
    return achievementOutlinePromise;
}

function showNextAchievementToast() {
    const toast = document.getElementById('achievementToast');
    if (!toast || achievementToastVisible || achievementToastQueue.length === 0) return;
    const achievement = achievementToastQueue.shift();
    document.getElementById('achievementToastTitle').textContent = achievement.title;
    document.getElementById('achievementToastDescription').textContent =
        achievement.description.replace(/([。！？])\s*(?=\S)/g, '$1\n');
    toast.hidden = false;
    toast.classList.remove('is-visible');
    window.requestAnimationFrame(() => toast.classList.add('is-visible'));
    achievementToastVisible = true;
    achievementToastTimer = window.setTimeout(dismissAchievementToast, 5500);
    window.mapBibleAudio?.playSfx?.('achievement');
}

function showAchievementToast(achievement) {
    if (!achievement || !document.getElementById('achievementToast')) return;
    if (figureUnlockAchievementToastsHeld) {
        deferredAchievementToastQueue.push(achievement);
        return;
    }
    achievementToastQueue.push(achievement);
    showNextAchievementToast();
}

function dismissAchievementToast() {
    const toast = document.getElementById('achievementToast');
    if (!toast || !achievementToastVisible || achievementToastTransitionTimer !== null) return;
    window.clearTimeout(achievementToastTimer);
    achievementToastTimer = null;
    toast.classList.remove('is-visible');
    achievementToastTransitionTimer = window.setTimeout(() => {
        toast.hidden = true;
        achievementToastVisible = false;
        achievementToastTransitionTimer = null;
        showNextAchievementToast();
    }, 250);
}

function bindAchievementToastSwipe(toast) {
    let start = null;
    toast.addEventListener('pointerdown', event => {
        if (event.pointerType !== 'touch' || !event.isPrimary) return;
        start = { id: event.pointerId, x: event.clientX, y: event.clientY };
    });
    toast.addEventListener('pointercancel', event => {
        if (event.pointerId === start?.id) start = null;
    });
    toast.addEventListener('pointerup', event => {
        if (!start || event.pointerId !== start.id) return;
        const up = start.y - event.clientY;
        const sideways = Math.abs(start.x - event.clientX);
        start = null;
        if (!toast.classList.contains('is-visible') || up < 40 || up <= sideways) return;
        achievementToastQueue.length = 0;
        dismissAchievementToast();
    });
}

function getSanctuaryState() {
    const level = Number(readingProgress.houseLevel) || 0;
    const maxLevel = HOUSE_STAGES.length - 1;
    const stage = HOUSE_STAGES[level] || HOUSE_STAGES[0];
    const nextStage = level < maxLevel ? HOUSE_STAGES[level + 1] : null;
    const cost = HOUSE_UPGRADE_COSTS[level] || null;
    const requiredChapters = HOUSE_UPGRADE_MILESTONES[level] || 0;
    const completedCount = readingProgress.completed.length;
    const meetsMilestone = completedCount >= requiredChapters;
    return {
        id: 'sanctuary',
        icon: '🏛️',
        resourceBadge: '🏛️ 核心聖殿',
        name: stage.name,
        description: stage.description,
        level,
        maxLevel,
        nextStageName: nextStage ? nextStage.name : null,
        cost,
        requiredChapters,
        completedCount,
        meetsMilestone,
        affordable: Boolean(cost && !readingProgressStorageError && meetsMilestone && canAfford(cost))
    };
}

function upgradeHouse() {
    const cost = HOUSE_UPGRADE_COSTS[readingProgress.houseLevel];
    const requiredChapters = HOUSE_UPGRADE_MILESTONES[readingProgress.houseLevel] || 0;
    const status = document.getElementById('progressHouseStatus');
    if (!cost || readingProgressStorageError) return false;
    if (readingProgress.completed.length < requiredChapters) {
        if (status) status.textContent = `讀經里程碑尚未達成：需先完成 ${requiredChapters} 章。`;
        return false;
    }
    if (!spendResources(cost)) {
        if (status) status.textContent = `材料不足：${formatCost(cost)}`;
        return false;
    }

    readingProgress.houseLevel += 1;
    window.mapBibleAudio?.playSfx?.('sanctuary-upgrade');
    if (status) status.textContent = `建造完成：${HOUSE_STAGES[readingProgress.houseLevel].name}！`;
    saveReadingProgress();
    renderReadingProgress();
    return true;
}

function recruitVillager() {
    const status = document.getElementById('progressHouseStatus');
    const maxVillagers = getMaxVillagers();
    if (readingProgressStorageError) return;
    if (readingProgress.villagers >= maxVillagers) {
        if (status) status.textContent = `聖城已達 ${maxVillagers} 位村民上限（升級城牆可擴充上限）。`;
        return;
    }

    const cost = getNextVillagerCost();
    if (!spendResources(cost)) {
        if (status) status.textContent = `活水或材料不足：${formatCost(cost)}`;
        return;
    }
    readingProgress.villagers += 1;
    window.mapBibleAudio?.playSfx?.('villager-recruit');
    if (status) status.textContent = `新村民加入了！目前有 ${readingProgress.villagers} 位村民。`;
    saveReadingProgress();
    renderReadingProgress();
}

function renderReadingProgress() {
    const completedCount = readingProgress.completed.length;
    const percent = Math.round((completedCount / TOTAL_BIBLE_CHAPTERS) * 1000) / 10;
    const progressBar = document.getElementById('progressBar');
    const progressTrack = document.querySelector('.progress-bar-track');
    const status = document.getElementById('progressStorageStatus');

    document.getElementById('progressPercent').textContent = `${percent}%`;
    const summaryPercent = document.getElementById('progressSummaryPercent');
    if (summaryPercent) summaryPercent.textContent = `${percent}%`;
    document.getElementById('progressChapterCount').textContent =
        `已完成 ${completedCount.toLocaleString()} / ${TOTAL_BIBLE_CHAPTERS.toLocaleString()} 章`;
    document.getElementById('progressTokens').textContent = readingProgress.tokens.toLocaleString();
    document.getElementById('progressSeeds').textContent = readingProgress.seeds.toLocaleString();
    document.getElementById('progressActiveTime').textContent = formatActiveTime(readingProgress.activeSeconds);
    const recentBook = document.getElementById('progressRecentBook');
    if (recentBook) {
        const latestChapter = readingProgress.completed[readingProgress.completed.length - 1];
        recentBook.textContent = latestChapter ? latestChapter.replace(/:\d+$/, '') : '尚未開始';
    }
    document.getElementById('progressWood').textContent = readingProgress.wood.toLocaleString();
    document.getElementById('progressStone').textContent = readingProgress.stone.toLocaleString();
    document.getElementById('progressSilver').textContent = readingProgress.silver.toLocaleString();
    document.getElementById('progressGold').textContent = readingProgress.gold.toLocaleString();
    if (progressBar) progressBar.style.width = `${Math.min(percent, 100)}%`;
    if (progressTrack) progressTrack.setAttribute('aria-valuenow', String(Math.min(percent, 100)));
    if (status) {
        status.textContent = readingProgressStorageError;
        status.hidden = !readingProgressStorageError;
        status.classList.toggle('has-error', Boolean(readingProgressStorageError));
    }

    renderHouse();
    renderLandmarks();
    renderFigures();
    renderOfflineBanner();
    renderAchievements();

    if (typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
        window.dispatchEvent(new CustomEvent('mapbible:reading-progress-rendered', {
            detail: JSON.parse(JSON.stringify(readingProgress))
        }));
    }

    const recentList = document.getElementById('progressRecentList');
    if (recentList) {
        recentList.replaceChildren();
        const recent = readingProgress.completed.slice(-5).reverse();
        if (recent.length === 0) {
            const emptyItem = document.createElement('li');
            emptyItem.textContent = '完成第一章後，旅程記錄就會出現在這裡。';
            recentList.appendChild(emptyItem);
        } else {
            recent.forEach(key => {
                const item = document.createElement('li');
                item.textContent = `✓ ${key.replace(/:(\d+)$/, ' 第 $1 章')}`;
                recentList.appendChild(item);
            });
        }
    }
}

function getProgressChecklistBooks() {
    if (typeof window.getBibleBookChapterCounts !== 'function') {
        throw new Error('Bible book chapter data is unavailable.');
    }
    const books = window.getBibleBookChapterCounts();
    if (!Array.isArray(books) || books.length === 0) {
        throw new Error('Bible book chapter data is invalid.');
    }
    return books;
}

function getProgressBookCompletedCount(book) {
    const completed = new Set(progressChecklistDraft || readingProgress.completed);
    let completedCount = 0;
    for (let chapter = 1; chapter <= book.chapters; chapter += 1) {
        if (completed.has(`${book.name}:${chapter}`)) {
            completedCount += 1;
        }
    }
    return completedCount;
}

function updateProgressBookButton(button, book) {
    const completedCount = getProgressBookCompletedCount(book);
    const isComplete = completedCount === book.chapters;
    button.classList.toggle('is-complete', isComplete);
    button.classList.toggle('is-partial', completedCount > 0 && !isComplete);
    button.disabled = Boolean(readingProgressStorageError);
    button.setAttribute('aria-pressed', String(isComplete));
    button.setAttribute(
        'aria-label',
        `${book.name}，已讀 ${completedCount} / ${book.chapters} 章。點一下切換整卷已讀，長按或按 Shift+Enter 編輯章節。`
    );
    button.querySelector('.progress-book-count').textContent =
        `${completedCount} / ${book.chapters} 章`;
}

function applyProgressChecklistRange(
    items,
    initialSelection,
    startIndex,
    previousEndIndex,
    endIndex,
    targetSelection,
    rangeWasApplied,
    setRangeSelection,
    restoreSelection
) {
    if (
        startIndex < 0 || previousEndIndex < 0 || endIndex < 0 ||
        startIndex >= items.length || previousEndIndex >= items.length || endIndex >= items.length
    ) {
        return { rangeApplied: rangeWasApplied, changed: false };
    }

    const previousStart = Math.min(startIndex, previousEndIndex);
    const previousEnd = Math.max(startIndex, previousEndIndex);
    const rangeStart = Math.min(startIndex, endIndex);
    const rangeEnd = Math.max(startIndex, endIndex);
    let changed = false;
    items.forEach((item, index) => {
        const wasInRange = rangeWasApplied && index >= previousStart && index <= previousEnd;
        const isInRange = index >= rangeStart && index <= rangeEnd;
        if (isInRange && !wasInRange) {
            changed = setRangeSelection(item, targetSelection) || changed;
        } else if (wasInRange && !isInRange) {
            changed = restoreSelection(item, initialSelection[index]) || changed;
        }
    });
    return { rangeApplied: true, changed };
}

function initializeProgressChecklistRangeSelection(
    container,
    { itemSelector, isSelected, captureSelection, setSelected, restoreSelection, isDisabled, onChange, onComplete }
) {
    let activeRange = null;
    let suppressNextClick = false;
    let autoScrollFrame = 0;

    const getItemFromTarget = target => {
        const item = target?.closest?.(itemSelector);
        return item && container.contains(item) ? item : null;
    };

    const getScrollableAncestor = () => {
        let element = container;
        while (element && element !== document.documentElement) {
            const overflowY = window.getComputedStyle(element).overflowY;
            if (
                (overflowY === 'auto' || overflowY === 'scroll') &&
                element.scrollHeight > element.clientHeight
            ) {
                return element;
            }
            element = element.parentElement;
        }
        return null;
    };

    const getScrollBounds = scrollTarget => {
        const rect = scrollTarget.getBoundingClientRect();
        let top = rect.top + 6;
        let bottom = rect.bottom - 6;
        if (scrollTarget.classList.contains('progress-checklist-dialog')) {
            const heading = scrollTarget.querySelector(':scope > h2');
            const actions = scrollTarget.querySelector('#progressChecklistActions');
            if (heading) top = Math.max(top, heading.getBoundingClientRect().bottom + 4);
            if (actions) bottom = Math.min(bottom, actions.getBoundingClientRect().top - 4);
        }
        return { top, bottom };
    };

    const updateRangeAt = (clientX, clientY, event, edgeDirection = 0) => {
        const range = activeRange;
        if (!range) return;
        let item = getItemFromTarget(document.elementFromPoint(clientX, clientY));
        if (!item && edgeDirection) {
            const scrollTarget = getScrollableAncestor();
            if (scrollTarget) {
                const bounds = getScrollBounds(scrollTarget);
                const visibleItems = range.items.filter(candidate => {
                    const rect = candidate.getBoundingClientRect();
                    const centerY = rect.top + rect.height / 2;
                    return centerY >= bounds.top && centerY <= bounds.bottom;
                });
                item = edgeDirection > 0
                    ? visibleItems[visibleItems.length - 1]
                    : visibleItems[0];
            }
        }
        const endIndex = range.items.indexOf(item);
        if (endIndex < 0 || endIndex === range.endIndex) return;

        if (endIndex !== range.startIndex) range.didDrag = true;
        const result = applyProgressChecklistRange(
            range.items,
            range.initialSelection,
            range.startIndex,
            range.endIndex,
            endIndex,
            range.targetSelection,
            range.rangeApplied,
            setSelected,
            restoreSelection
        );
        range.endIndex = endIndex;
        range.rangeApplied = result.rangeApplied;
        if (range.didDrag) event?.preventDefault();
        if (result.changed) onChange?.();
    };

    const autoScroll = timestamp => {
        autoScrollFrame = 0;
        const range = activeRange;
        if (!range) return;
        const scrollTarget = getScrollableAncestor();
        if (scrollTarget) {
            const bounds = getScrollBounds(scrollTarget);
            const edgeSize = Math.min(64, (bounds.bottom - bounds.top) / 2);
            let intensity = 0;
            let direction = 0;
            if (range.pointerY < bounds.top + edgeSize) {
                direction = -1;
                intensity = (bounds.top + edgeSize - range.pointerY) / edgeSize;
            } else if (range.pointerY > bounds.bottom - edgeSize) {
                direction = 1;
                intensity = (range.pointerY - (bounds.bottom - edgeSize)) / edgeSize;
            }
            if (direction) {
                intensity = Math.min(1.5, Math.max(0, intensity));
                const elapsedMs = range.lastAutoScrollAt
                    ? Math.min(timestamp - range.lastAutoScrollAt, 50)
                    : 0;
                const speed = 900 * intensity * intensity * direction;
                scrollTarget.scrollTop += speed * elapsedMs / 1000;
                updateRangeAt(range.pointerX, range.pointerY, null, direction);
            }
            range.lastAutoScrollAt = timestamp;
        }
        autoScrollFrame = window.requestAnimationFrame(autoScroll);
    };

    const finishRange = (event, canceled = false) => {
        if (!activeRange || (event && event.pointerId !== activeRange.pointerId)) return;
        const range = activeRange;
        activeRange = null;
        if (autoScrollFrame) {
            window.cancelAnimationFrame(autoScrollFrame);
            autoScrollFrame = 0;
        }
        document.removeEventListener('pointermove', updateRange);
        document.removeEventListener('pointerup', finishRange);
        document.removeEventListener('pointercancel', cancelRange);
        window.removeEventListener('blur', cancelRange);

        if (canceled || !range.didDrag) return;
        suppressNextClick = true;
        window.setTimeout(() => {
            suppressNextClick = false;
        }, 0);
        onComplete?.(range.items[range.startIndex], range.items[range.endIndex], range.targetSelection);
    };

    const cancelRange = event => finishRange(event?.pointerId === undefined ? null : event, true);

    const updateRange = event => {
        if (!activeRange || event.pointerId !== activeRange.pointerId) return;
        activeRange.pointerX = event.clientX;
        activeRange.pointerY = event.clientY;
        updateRangeAt(event.clientX, event.clientY, event);
    };

    container.addEventListener('pointerdown', event => {
        if (event.button !== 0 || event.isPrimary === false) return;
        const startItem = getItemFromTarget(event.target);
        if (!startItem || isDisabled(startItem)) return;

        const items = [...container.querySelectorAll(itemSelector)];
        const startIndex = items.indexOf(startItem);
        if (startIndex < 0) return;
        activeRange = {
            pointerId: event.pointerId,
            pointerX: event.clientX,
            pointerY: event.clientY,
            items,
            startIndex,
            endIndex: startIndex,
            initialSelection: items.map(captureSelection),
            targetSelection: !isSelected(startItem),
            rangeApplied: false,
            didDrag: false
        };
        document.addEventListener('pointermove', updateRange);
        document.addEventListener('pointerup', finishRange);
        document.addEventListener('pointercancel', cancelRange);
        window.addEventListener('blur', cancelRange);
        autoScrollFrame = window.requestAnimationFrame(autoScroll);
    });

    container.addEventListener('click', event => {
        if (!suppressNextClick || !getItemFromTarget(event.target)) return;
        suppressNextClick = false;
        event.preventDefault();
        event.stopImmediatePropagation();
    }, true);
}

function addProgressBookButton(book, container) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'progress-book-button';
    button.dataset.bookName = book.name;
    button.dataset.chapterCount = String(book.chapters);

    const name = document.createElement('span');
    name.className = 'progress-book-name';
    name.textContent = book.name;

    const count = document.createElement('span');
    count.className = 'progress-book-count';
    button.append(name, count);
    updateProgressBookButton(button, book);

    let longPressTimer = null;
    let longPressReady = false;
    let longPressHandled = false;
    let pressStartX = 0;
    let pressStartY = 0;
    const clearLongPressTimer = () => {
        if (longPressTimer !== null) {
            window.clearTimeout(longPressTimer);
            longPressTimer = null;
        }
    };

    button.addEventListener('pointerdown', event => {
        if (event.button !== 0 || readingProgressStorageError) return;
        clearLongPressTimer();
        longPressReady = false;
        longPressHandled = false;
        pressStartX = event.clientX;
        pressStartY = event.clientY;
        longPressTimer = window.setTimeout(() => {
            longPressTimer = null;
            longPressReady = true;
        }, 550);
    });
    button.addEventListener('pointermove', event => {
        if (!longPressTimer && !longPressReady) return;
        if (Math.hypot(event.clientX - pressStartX, event.clientY - pressStartY) < 8) return;
        clearLongPressTimer();
        longPressReady = false;
    });
    button.addEventListener('pointerup', event => {
        clearLongPressTimer();
        if (!longPressReady) return;
        longPressReady = false;
        longPressHandled = true;
        event.preventDefault();
        window.setTimeout(() => openProgressChapterEditor(book.name), 0);
    });
    ['pointerleave', 'pointercancel'].forEach(eventName => {
        button.addEventListener(eventName, () => {
            clearLongPressTimer();
            longPressReady = false;
        });
    });
    button.addEventListener('contextmenu', event => event.preventDefault());
    button.addEventListener('keydown', event => {
        if (event.shiftKey && event.key === 'Enter' && !readingProgressStorageError) {
            event.preventDefault();
            openProgressChapterEditor(book.name);
        }
    });
    button.addEventListener('click', event => {
        if (longPressHandled) {
            longPressHandled = false;
            event.preventDefault();
            return;
        }
        toggleProgressBook(book, button);
    });
    container.appendChild(button);
}

function renderProgressBookList() {
    const container = document.getElementById('progressBookChecklist');
    const books = getProgressChecklistBooks();
    const groups = [
        { label: '舊約', books: books.slice(0, 39) },
        { label: '新約', books: books.slice(39) }
    ];

    container.replaceChildren();
    groups.forEach(group => {
        const section = document.createElement('section');
        section.className = 'progress-book-group';

        const heading = document.createElement('h3');
        heading.textContent = group.label;
        section.appendChild(heading);

        const grid = document.createElement('div');
        grid.className = 'progress-book-grid';
        group.books.forEach(book => addProgressBookButton(book, grid));
        section.appendChild(grid);
        container.appendChild(section);
    });
}

function toggleProgressBook(book, button) {
    const isComplete = getProgressBookCompletedCount(book) === book.chapters;
    const shouldComplete = !isComplete;
    setProgressBookCompletion(book, shouldComplete, button);
    const feedback = shouldComplete
        ? `已選擇${book.name}全卷已讀；按「儲存進度」才會套用。`
        : `已取消${book.name}整卷已讀選擇；按「儲存進度」才會套用。`;
    setProgressChecklistFeedback(feedback);
}

function setProgressBookCompletion(book, shouldComplete, button) {
    setProgressBookSelection(book, shouldComplete, button);
}

function setProgressBookSelection(book, selection, button) {
    let changed = false;
    for (let chapter = 1; chapter <= book.chapters; chapter += 1) {
        const key = `${book.name}:${chapter}`;
        const shouldComplete = Array.isArray(selection) ? selection[chapter - 1] : selection;
        if (progressChecklistDraft.has(key) === shouldComplete) continue;
        changed = true;
        if (shouldComplete) {
            progressChecklistDraft.add(key);
        } else {
            progressChecklistDraft.delete(key);
        }
    }

    if (changed) updateProgressBookButton(button, book);
    return changed;
}

function renderProgressChecklistBook(bookName) {
    const book = getProgressChecklistBooks().find(item => item.name === bookName);
    if (!book) throw new Error(`Unknown Bible book: ${bookName}`);

    const chapterList = document.getElementById('progressChapterChecklist');
    const isReadOnly = Boolean(readingProgressStorageError);
    chapterList.replaceChildren();

    for (let chapter = 1; chapter <= book.chapters; chapter += 1) {
        const label = document.createElement('label');
        label.className = 'progress-chapter-checkbox';

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.value = String(chapter);
        checkbox.checked = Boolean(progressChecklistDraft?.has(`${book.name}:${chapter}`));
        checkbox.disabled = isReadOnly;
        checkbox.addEventListener('change', () => {
            const key = `${book.name}:${chapter}`;
            if (checkbox.checked) {
                progressChecklistDraft.add(key);
            } else {
                progressChecklistDraft.delete(key);
            }
            updateProgressChecklistSummary(book);
        });

        const chapterNumber = document.createElement('span');
        chapterNumber.textContent = String(chapter);
        label.append(checkbox, chapterNumber);
        chapterList.appendChild(label);
    }

    updateProgressChecklistSummary(book);
}

function updateProgressChecklistSummary(book) {
    const completedCount = [...Array(book.chapters)].filter((_, index) =>
        progressChecklistDraft.has(`${book.name}:${index + 1}`)
    ).length;
    document.getElementById('progressChecklistSummary').textContent =
        `已讀 ${completedCount} / ${book.chapters} 章`;
}

function setProgressChecklistFeedback(message, isError = false) {
    const feedback = document.getElementById('progressChecklistFeedback');
    feedback.textContent = message;
    feedback.classList.toggle('is-error', isError);
}

function openProgressChecklist({ firstVisit = false } = {}) {
    const dialog = document.getElementById('progressChecklistDialog');
    const title = firstVisit ? '設定讀經進度' : '修改進度';
    const cancel = document.getElementById('progressChecklistCancel');
    document.getElementById('progressChecklistFirstVisitIntro').hidden = !firstVisit;
    cancel.textContent = firstVisit ? '稍後設定' : '關閉';
    try {
        progressChecklistDraft = new Set(readingProgress.completed);
        progressChecklistActiveBook = '';
        document.getElementById('progressChecklistTitle').textContent = title;
        document.getElementById('progressBookListView').hidden = false;
        document.getElementById('progressChapterEditorView').hidden = true;
        document.getElementById('progressChecklistSave').disabled = Boolean(readingProgressStorageError);
        renderProgressBookList();
        const bookListHint = window.matchMedia('(pointer: coarse)').matches
            ? '點一下書卷切換整卷進度；長按可編輯個別章節。'
            : '點一下書卷切換整卷進度；長按或按 Shift+Enter 可編輯個別章節。';
        setProgressChecklistFeedback(
            readingProgressStorageError || bookListHint,
            Boolean(readingProgressStorageError)
        );
        if (!dialog.open) dialog.showModal();
    } catch (error) {
        console.error('無法開啟讀經進度清單：', error);
        setProgressChecklistFeedback('無法載入聖經書卷資料，請重新整理後再試。', true);
        if (!dialog.open) dialog.showModal();
    }
}

function openProgressChapterEditor(bookName) {
    try {
        const book = getProgressChecklistBooks().find(item => item.name === bookName);
        if (!book) throw new Error(`Unknown Bible book: ${bookName}`);

        progressChecklistActiveBook = book.name;
        if (!progressChecklistDraft) {
            progressChecklistDraft = new Set(readingProgress.completed);
        }
        document.getElementById('progressChecklistTitle').textContent = `${book.name} 章節進度`;
        document.getElementById('progressBookListView').hidden = true;
        document.getElementById('progressChapterEditorView').hidden = false;
        document.getElementById('progressChecklistSave').disabled = Boolean(readingProgressStorageError);
        renderProgressChecklistBook(book.name);
        setProgressChecklistFeedback(
            readingProgressStorageError ||
                '勾選已讀章節後按「儲存進度」返回書卷清單；再按一次儲存才會套用。',
            Boolean(readingProgressStorageError)
        );
    } catch (error) {
        console.error('無法開啟書卷章節清單：', error);
        setProgressChecklistFeedback('無法載入此書卷的章節清單。', true);
    }
}

function returnToProgressBookList() {
    progressChecklistActiveBook = '';
    const firstVisit = !document.getElementById('progressChecklistFirstVisitIntro').hidden;
    document.getElementById('progressChecklistTitle').textContent = firstVisit ? '設定讀經進度' : '修改進度';
    document.getElementById('progressBookListView').hidden = false;
    document.getElementById('progressChapterEditorView').hidden = true;
    renderProgressBookList();
    setProgressChecklistFeedback(
        readingProgressStorageError ||
            '章節清單已暫存；按「儲存進度」套用所有變更，或按「關閉」放棄。',
        Boolean(readingProgressStorageError)
    );
}

function saveProgressChecklist() {
    if (!progressChecklistDraft) {
        setProgressChecklistFeedback('讀經進度尚未載入，請關閉後重新開啟。', true);
        return;
    }

    if (progressChecklistActiveBook) {
        returnToProgressBookList();
        return;
    }

    try {
        setBibleReadingProgress([...progressChecklistDraft]);
        if (readingProgressStorageError) {
            document.getElementById('progressChecklistSave').disabled = true;
            setProgressChecklistFeedback(readingProgressStorageError, true);
            return;
        }

        progressChecklistDraft = null;
        progressChecklistActiveBook = '';
        document.getElementById('progressChecklistDialog').close();
    } catch (error) {
        console.error('無法儲存讀經進度清單：', error);
        setProgressChecklistFeedback(error.message || '無法儲存讀經進度，請稍後再試。', true);
    }
}

function initializeProgressChecklist() {
    const bookContainer = document.getElementById('progressBookChecklist');
    const getBookFromButton = button => ({
        name: button.dataset.bookName,
        chapters: Number(button.dataset.chapterCount)
    });
    initializeProgressChecklistRangeSelection(bookContainer, {
        itemSelector: '.progress-book-button',
        isSelected: button => button.classList.contains('is-complete'),
        captureSelection: button => {
            const book = getBookFromButton(button);
            return Array.from({ length: book.chapters }, (_, index) =>
                progressChecklistDraft.has(`${book.name}:${index + 1}`)
            );
        },
        setSelected: (button, selected) => {
            setProgressBookSelection(getBookFromButton(button), selected, button);
        },
        restoreSelection: (button, selection) =>
            setProgressBookSelection(getBookFromButton(button), selection, button),
        isDisabled: button => button.disabled,
        onComplete: (startBook, endBook, selected) => {
            const action = selected ? '已選擇' : '已取消';
            setProgressChecklistFeedback(
                `${action}${startBook.dataset.bookName}至${endBook.dataset.bookName}的整卷進度；按「儲存進度」才會套用。`
            );
        }
    });

    const chapterContainer = document.getElementById('progressChapterChecklist');
    const setChapterSelection = (label, selected) => {
        const checkbox = label.querySelector('input');
        if (checkbox.checked === selected) return false;
        checkbox.checked = selected;
        const key = `${progressChecklistActiveBook}:${checkbox.value}`;
        if (selected) {
            progressChecklistDraft.add(key);
        } else {
            progressChecklistDraft.delete(key);
        }
        return true;
    };
    initializeProgressChecklistRangeSelection(chapterContainer, {
        itemSelector: '.progress-chapter-checkbox',
        isSelected: label => label.querySelector('input').checked,
        captureSelection: label => label.querySelector('input').checked,
        setSelected: setChapterSelection,
        restoreSelection: setChapterSelection,
        isDisabled: label => label.querySelector('input').disabled,
        onChange: () => {
            const book = getProgressChecklistBooks().find(
                item => item.name === progressChecklistActiveBook
            );
            if (book) updateProgressChecklistSummary(book);
        }
    });

    document.getElementById('openProgressChecklist').addEventListener('click', () => openProgressChecklist());
    document.getElementById('progressChecklistSave').addEventListener('click', saveProgressChecklist);
    document.getElementById('progressChecklistCancel').addEventListener('click', () => {
        document.getElementById('progressChecklistDialog').close();
    });
    document.getElementById('progressChecklistDialog').addEventListener('close', () => {
        progressChecklistDraft = null;
        progressChecklistActiveBook = '';
    });
}

function collectActiveTime() {
    if (document.visibilityState !== 'visible' || readingProgressStorageError) return;
    const rates = getProductionRates();
    const foodInterval = Math.max(10, Math.round(1 / rates.foodRatePerSecond));
    const waterInterval = Math.max(15, Math.round(1 / rates.waterRatePerSecond));

    readingProgress.activeSeconds += 1;
    readingProgress.tokenSeconds += 1;
    readingProgress.seedSeconds += 1;

    if (readingProgress.tokenSeconds >= foodInterval) {
        readingProgress.tokens += Math.floor(readingProgress.tokenSeconds / foodInterval);
        readingProgress.tokenSeconds %= foodInterval;
    }
    if (readingProgress.seedSeconds >= waterInterval) {
        readingProgress.seeds += Math.floor(readingProgress.seedSeconds / waterInterval);
        readingProgress.seedSeconds %= waterInterval;
    }

    if (readingProgress.activeSeconds % 10 === 0) {
        saveReadingProgress({ syncToCloud: readingProgress.activeSeconds % 300 === 0 });
    }
    if (readingProgress.activeSeconds % 5 === 0) renderReadingProgress();
}

let backgroundFigurePreloadIds = [];
let backgroundFigurePreloadScheduled = false;

window.mapBibleProgress = {
    openProgressChecklist,
    waitForFigureUnlockReveals,
    resetProgress() {
        const resetProgress = createDefaultReadingProgress();
        try {
            localStorage.setItem(READING_PROGRESS_STORAGE_KEY, JSON.stringify(resetProgress));
        } catch (error) {
            readingProgressStorageError = '無法重設讀經進度，請檢查瀏覽器儲存空間設定。';
            console.error('無法重設讀經進度：', error);
            renderReadingProgress();
            throw error;
        }

        readingProgress = resetProgress;
        readingProgressStorageError = '';
        pendingOfflineSummary = '';
        pendingAchievementRewardKeys.clear();
        figureUnlockRevealQueue = [];
        figureUnlockAchievementToastsHeld = false;
        deferredAchievementToastQueue = [];
        resolveFigureUnlockRevealWaiters();

        if (achievementToastTimer !== null) window.clearTimeout(achievementToastTimer);
        if (achievementToastTransitionTimer !== null) window.clearTimeout(achievementToastTransitionTimer);
        achievementToastTimer = null;
        achievementToastTransitionTimer = null;
        achievementToastQueue = [];
        achievementToastVisible = false;
        const achievementToast = document.getElementById('achievementToast');
        if (achievementToast) {
            achievementToast.classList.remove('is-visible');
            achievementToast.hidden = true;
        }

        updateBibleChapterProgress();
        renderReadingProgress();
        const snapshot = JSON.parse(JSON.stringify(readingProgress));
        if (typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
            window.dispatchEvent(new CustomEvent('mapbible:reading-progress-reset', { detail: snapshot }));
        }
        return snapshot;
    },
    getSnapshot() {
        if (readingProgressStorageError) return null;
        return JSON.parse(JSON.stringify(readingProgress));
    },
    getStorageError() {
        return readingProgressStorageError;
    },
    getLandmarks() {
        return getLandmarksState();
    },
    getSanctuaryState() {
        return getSanctuaryState();
    },
    upgradeHouse() {
        return upgradeHouse();
    },
    upgradeLandmark(landmarkId) {
        return upgradeLandmark(landmarkId);
    },
    getBiblicalFigures() {
        return getBiblicalFiguresState();
    },
    async preloadFigureModels(onProgress = () => {}) {
        const prioritizedFigureIds = getStartupFigurePreloadOrder(getBiblicalFiguresState());
        const startupFigureIds = prioritizedFigureIds.slice(0, 5);
        const { preloadTcgGlbCharacterAssets } = await import('./tcg-glb-preview.js');
        await preloadTcgGlbCharacterAssets(startupFigureIds, onProgress, 4);
        backgroundFigurePreloadIds = prioritizedFigureIds.slice(startupFigureIds.length);
    },
    preloadRemainingFigureModels() {
        if (backgroundFigurePreloadScheduled || backgroundFigurePreloadIds.length === 0 ||
            typeof window.requestIdleCallback !== 'function') return;
        backgroundFigurePreloadScheduled = true;

        const scheduleNextBatch = () => {
            if (backgroundFigurePreloadIds.length === 0) return;
            window.requestIdleCallback(deadline => {
                if (deadline.timeRemaining() < 5) {
                    scheduleNextBatch();
                    return;
                }
                void preloadNextBatch();
            });
        };

        const preloadNextBatch = async () => {
            const batch = backgroundFigurePreloadIds.slice(0, 2);
            try {
                const { preloadTcgGlbCharacterAssets } = await import('./tcg-glb-preview.js');
                await preloadTcgGlbCharacterAssets(batch, undefined, 2);
            } catch (error) {
                console.error('Unable to preload the next background batch of character models.', error);
                return;
            }
            backgroundFigurePreloadIds = backgroundFigurePreloadIds.slice(batch.length);
            scheduleNextBatch();
        };

        scheduleNextBatch();
    },
    recordMiniGameReward(options) {
        return recordMiniGameReward(options);
    },
    getProductionRates() {
        return getProductionRates();
    },
    applyCloudSnapshot(snapshot) {
        const previous = localStorage.getItem(READING_PROGRESS_STORAGE_KEY);
        localStorage.setItem(READING_PROGRESS_STORAGE_KEY, JSON.stringify(snapshot));
        readingProgressStorageError = '';
        readingProgress = createDefaultReadingProgress();
        loadReadingProgress();
        if (readingProgressStorageError) {
            const error = new Error(readingProgressStorageError);
            if (previous === null) {
                localStorage.removeItem(READING_PROGRESS_STORAGE_KEY);
                readingProgressStorageError = '';
                readingProgress = createDefaultReadingProgress();
            } else {
                localStorage.setItem(READING_PROGRESS_STORAGE_KEY, previous);
                readingProgressStorageError = '';
                readingProgress = createDefaultReadingProgress();
                loadReadingProgress();
            }
            renderReadingProgress();
            throw error;
        }
        renderReadingProgress();
        return JSON.parse(JSON.stringify(readingProgress));
    }
};

window.dispatchEvent(new Event('mapbible:reading-progress-ready'));

window.updateBibleChapterProgress = updateBibleChapterProgress;
window.setBibleChapterRead = setBibleChapterRead;
window.setBibleReadingProgress = setBibleReadingProgress;
window.renderReadingProgress = renderReadingProgress;
window.getNextUnreadBibleReference = getNextUnreadBibleReference;

document.addEventListener('DOMContentLoaded', () => {
    loadReadingProgress();
    updateBibleChapterProgress();
    renderReadingProgress();
    loadAchievementOutlines();

    initializeProgressChecklist();
    document.getElementById('progressUpgradeHouse').addEventListener('click', upgradeHouse);
    document.getElementById('progressRecruitVillager').addEventListener('click', recruitVillager);
    document.getElementById('achievementToastClose').addEventListener('click', dismissAchievementToast);
    bindAchievementToastSwipe(document.getElementById('achievementToast'));
    document.querySelectorAll('[data-resource-rate]').forEach(button => {
        button.addEventListener('click', () => showResourceHourlyRate(button.dataset.resourceRate));
    });
    const figurePropsToggle = document.getElementById('figurePropsToggle');
    if (figurePropsToggle) {
        figurePropsToggle.addEventListener('click', async () => {
            const showProps = figurePropsToggle.getAttribute('aria-pressed') !== 'true';
            figurePropsToggle.disabled = true;
            try {
                const { setTcgGlbPropsEnabled } = await import('./tcg-glb-preview.js');
                setTcgGlbPropsEnabled(showProps);
                figureCardPropsEnabled = showProps;
                figurePropsToggle.setAttribute('aria-pressed', String(showProps));
                figurePropsToggle.textContent = showProps ? '🧰 道具：顯示' : '🧰 道具：隱藏';
            } catch (error) {
                console.error('Unable to change character card props visibility.', error);
            } finally {
                figurePropsToggle.disabled = false;
            }
        });
    }
    document.addEventListener('pointerdown', dismissResourceHourlyRate);

    window.setInterval(collectActiveTime, 1000);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible') saveReadingProgress();
    });
    window.addEventListener('pagehide', saveReadingProgress);
});
