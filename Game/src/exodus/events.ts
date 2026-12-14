import type { Role } from './units.ts';

export type EventId =
  | 'intro'
  | 'fatigue'
  | 'sea'
  | 'sea-close'
  | 'marah'
  | 'manna'
  | 'panic'
  | 'thirst'
  | 'lost-child'
  | 'spring';
export type EventChoice = { id: string; label: string; hint: string };
export const events: Record<
  EventId,
  {
    title: string;
    speaker: string;
    portrait: Role;
    text: string;
    reference: string;
    choices?: EventChoice[];
  }
> = {
  intro: {
    title: '離開蘭塞',
    speaker: '摩西、亞倫與米利暗',
    portrait: 'moses',
    text: '摩西：法老終於容許我們離開埃及；我們要帶百姓離開奴役，敬拜耶和華。\n亞倫：第一站是紅海西岸，先沿路經過以倘。\n米利暗：我會陪伴百姓。摩西，請帶大家到海邊，再帶領我們走過前路！\n任務：前往左側紅海岸邊的金色標記。法老的步兵與戰車將在第三回合後從蘭塞追來。',
    reference: '出埃及記 12:37',
  },
  fatigue: {
    title: '百姓疲憊',
    speaker: '以色列百姓',
    portrait: 'civilian',
    text: '百姓驚呼：「埃及的戰車追上來了！」眾人又累又怕。可以停下休息一回合、恢復體力，但追兵仍會前進；也可以聽從摩西鼓勵，加快腳步（本回合移動力增加 1，百姓士氣各減少 15）。',
    reference: '',
  },
  sea: {
    title: '舉杖分海',
    speaker: '摩西',
    portrait: 'moses',
    text: '摩西向海伸杖，海中露出八格長、兩格寬的乾地。請讓百姓全部通過；摩西要留在東岸指定格（瑪拉以北的金色格）。最後一隊百姓離開海床時，將觸發合海劇情。',
    reference: '出埃及記 14:21-22',
  },
  'sea-close': {
    title: '合起紅海',
    speaker: '摩西',
    portrait: 'moses',
    text: '眾人已安全越過紅海。摩西再次伸杖，海水轟然合起，仍在海床上的埃及兵馬被水淹沒。',
    reference: '出埃及記 14:26-28',
  },
  marah: {
    title: '苦水變甜',
    speaker: '以色列百姓',
    portrait: 'civilian',
    text: '瑪拉的水本來是苦的。摩西照耶和華所指示的，把木頭丟進水裡，水就變甜了。全隊恢復體力、士氣與糧水。',
    reference: '出埃及記 15:23-25',
  },
  manna: {
    title: '天降嗎哪',
    speaker: '摩西',
    portrait: 'moses',
    text: '百姓在訊曠野得到從天而來的食物。糧水與士氣回升，本回合起友軍移動力增加 1，向西奈山前進。',
    reference: '出埃及記 16:13-15',
  },
  panic: {
    title: '百姓恐慌',
    speaker: '以色列百姓',
    portrait: 'civilian',
    text: '百姓向摩西哭喊：「難道在埃及沒有墳地，你把我們帶來死在曠野嗎？」追兵的塵土已在身後揚起，眾人進退失據。',
    reference: '出埃及記 14:11-13',
    choices: [
      { id: 'comfort', label: '安撫百姓', hint: '全隊士氣 +20，糧水 −1' },
      { id: 'hasten', label: '催促趕路', hint: '本回合移動力 +1，百姓士氣 −15' },
      { id: 'pray', label: '亞倫代禱', hint: '全隊士氣 +10，亞倫本回合不可行動' },
    ],
  },
  thirst: {
    title: '糧水告急',
    speaker: '以色列百姓',
    portrait: 'civilian',
    text: '水袋見底，孩童哭著要水，牲畜也走不動了。必須立刻決定怎樣分配僅餘的糧水。',
    reference: '出埃及記 15:22',
    choices: [
      { id: 'ration', label: '嚴格配給', hint: '糧水 +2，全隊士氣 −10' },
      { id: 'search', label: '派人尋找水源', hint: '糧水 +4，百姓士氣 −5' },
      { id: 'endure', label: '忍耐趕路', hint: '本回合移動力 +1，全隊士氣 −5' },
    ],
  },
  'lost-child': {
    title: '孩童走失',
    speaker: '一位母親',
    portrait: 'civilian',
    text: '一位母親哭著跑來：她的孩子在隊伍中走失了。停下來尋找會耗費糧水與時間；繼續前進，百姓的心會沉下去。',
    reference: '',
    choices: [
      { id: 'search-child', label: '停下尋找', hint: '糧水 −1，全隊士氣 +15' },
      { id: 'press-on', label: '繼續前進', hint: '糧水 +1，全隊士氣 −10' },
    ],
  },
  spring: {
    title: '曠野清泉',
    speaker: '米利暗',
    portrait: 'miriam',
    text: '米利暗在岩縫間發現一股清泉！眾人歡呼。是讓大家暢飲休息，還是把水袋全部裝滿再上路？',
    reference: '',
    choices: [
      { id: 'drink', label: '暢飲休息', hint: '全隊體力與士氣恢復' },
      { id: 'fill', label: '裝滿水袋', hint: '糧水補滿，士氣 −5' },
    ],
  },
};
