import type { Role } from './units.ts';

export type EventId = 'intro' | 'fatigue' | 'sea' | 'sea-close' | 'marah' | 'manna';
export const events: Record<EventId, { title: string; speaker: string; portrait: Role; text: string; reference: string }> = {
    intro: {
        title: '離開蘭塞', speaker: '摩西、亞倫與米利暗', portrait: 'moses',
        text: '摩西：法老終於容許我們離開埃及；我們要帶百姓離開奴役，敬拜耶和華。\n亞倫：第一站是紅海西岸，先沿路經過以倘。\n米利暗：我會陪伴百姓。摩西，請帶大家到海邊，再帶領我們走過前路！\n任務：前往左側紅海岸邊的金色標記。法老的步兵與戰車將在第三回合後從蘭塞追來。',
        reference: '出埃及記 12:37'
    },
    fatigue: {
        title: '百姓疲憊', speaker: '以色列百姓', portrait: 'civilian',
        text: '百姓驚呼：「埃及的戰車追上來了！」眾人又累又怕。可以停下休息一回合、恢復體力，但追兵仍會前進；也可以聽從摩西鼓勵，加快腳步（本回合移動力增加 1，百姓士氣各減少 15）。',
        reference: ''
    },
    sea: {
        title: '舉杖分海', speaker: '摩西', portrait: 'moses',
        text: '摩西向海伸杖，海中露出八格長、兩格寬的乾地。請讓百姓全部通過；摩西要留在東岸指定格（瑪拉以北的金色格）。最後一隊百姓離開海床時，將觸發合海劇情。',
        reference: '出埃及記 14:21-22'
    },
    'sea-close': {
        title: '合起紅海', speaker: '摩西', portrait: 'moses',
        text: '眾人已安全越過紅海。摩西再次伸杖，海水轟然合起，仍在海床上的埃及兵馬被水淹沒。',
        reference: '出埃及記 14:26-28'
    },
    marah: {
        title: '苦水變甜', speaker: '以色列百姓', portrait: 'civilian',
        text: '瑪拉的水本來是苦的。摩西照耶和華所指示的，把木頭丟進水裡，水就變甜了。全隊恢復體力、士氣與糧水。',
        reference: '出埃及記 15:23-25'
    },
    manna: {
        title: '天降嗎哪', speaker: '摩西', portrait: 'moses',
        text: '百姓在訊曠野得到從天而來的食物。糧水與士氣回升，本回合起友軍移動力增加 1，向西奈山前進。',
        reference: '出埃及記 16:13-15'
    }
};
