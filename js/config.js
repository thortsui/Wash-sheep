// 所有可調的數值都在這裡。距離公尺、時間秒（NET、MATCH 是毫秒）。規則說明見 docs/遊戲規格.md
export const VERSION = '3';             // 連線版本：協定或規則改了就加一，兩邊不同會請玩家重新整理

/** 店面：以原點為中心，洗羊台在正中間；大門在 +Z 那面牆，門外有一塊空地。尺寸要和 map_shop.glb 一致 */
export const ROOM = { hx: 9.9, hz: 7.9, h: 5, wall: .5, gate: 3.75, gateH: 3.66, out: 8.4, ox: 9 };
/** 洗羊台：上面是會轉、會升降的圓盤。r＝半徑、h＝原本的檯面高度、rise＝三段高度各升多少、up＝升降速度、spin＝停、慢、中、快每秒轉幾弧度、acc＝加速、brake＝按停時多快停下來；
 *  最快連續轉 warn 秒開始預警、fling 秒把羊甩飛；air＝飛多久、daze＝暈多久、back＝走回來的速度、lost＝走太久就直接跳回台上（保險） */
export const PAD = { r: 2.45, h: .34, rise: [0, .5, 1], up: .7, spin: [0, .7, 1.7, 4.2], acc: 2.4, brake: 14, warn: 4, fling: 6, air: 1.25, daze: 2.4, back: 1.5, lost: 8, jump: .75, step: .3 };
/** 洗羊台控制台：正面朝 +Z（操作的人看得到台上的羊）。at＝面板中心、tilt＝往後仰、reach＝離多近按得到、s＝整座放大幾倍（下面的尺寸都是放大前的）、r＝按鈕半徑；keys 的 x、y 是面板上的位置。順序就是編號，不要重排 */
export const DESK = { x: -3.7, z: 3.5, s: 1.15, hx: 1.17, hz: .44, h: 1.7, y: 1.12, dz: .1, tilt: .6, reach: 2.7, r: .18, keys: [
  { k: 'ccw', name: '逆時鐘', x: -.72, y: -.1, color: '#1e88ff' }, { k: 'stop', name: '停止', x: -.28, y: -.1, color: '#e8281c' }, { k: 'cw', name: '順時鐘', x: .16, y: -.1, color: '#16a860' },
  { k: 'up', name: '上升', x: .64, y: .16, color: '#ff9a1f' }, { k: 'down', name: '下降', x: .64, y: -.25, color: '#8a55d8' }] };
/** 工具和泥巴堆的位置（y 是放在架上的高度） */
export const HOMES = [   // 每種只有 1 把（使用者決定）
  { kind: 'water', x: -8.9, y: 1.12, z: -2.6, yaw: Math.PI / 2 },
  { kind: 'foam', x: -8.9, y: 1.12, z: 3.2, yaw: Math.PI / 2 },
  { kind: 'dryer', x: 8.9, y: 1.12, z: .4, yaw: -Math.PI / 2 },
];
/** 擠爆時工具被羊群推到門外的位置：[x, 離門多遠]，順序同 HOMES */
export const OUTSIDE = [[-1.9, 4.4], [0, 5.4], [1.9, 4.4]];
export const MUDPILE = { x: 5.4, z: -6.4, r: 1.25, reach: 3.1 };
/** 工具和泥巴的大小、標示。world＝在場上的倍率、hand＝拿在手上、ball＝飛出去的泥巴球、pile＝泥巴堆；float＝沒人拿時離地多高飄著、bob＝上下浮動幅度 */
export const GEAR = { world: 2.2, hand: 1.4, ball: 1.7, pile: 1.35, float: .8, bob: .07, colors: { water: '#1ea7ff', foam: '#ff5fae', dryer: '#ff9a1f', mud: '#a8703c' } };
/** 擋人的方塊：[中心x, 中心z, 半寬, 半深, 高]，kind 是畫面要放什麼。牆在 sim.js 依 ROOM 產生 */
export const BLOCKS = [
  ...HOMES.map(h => ({ x: h.x, z: h.z, hx: .42, hz: .42, h: 1, kind: 'stand', yaw: h.yaw })),
  { x: -9.05, z: -4.2, hx: .75, hz: .8, h: 2.1, kind: 'pump', yaw: Math.PI / 2 }, { x: -9.05, z: -5.75, hx: .72, hz: .75, h: 1.55, kind: 'tank', yaw: Math.PI / 2 },   // 水槍站：大水泵＋大水桶
  { x: MUDPILE.x, z: MUDPILE.z, hx: 1.05, hz: .85, h: .75, kind: 'mud', yaw: 0 },
  // 比較大的裝飾也擋人，才不會穿過去：[名稱, x, z, 半徑, 高]
  ...[['map_selfwash', -8.35, -7.1, .6, 2.6], ['map_hosereel', -9.3, -7.25, .62, .8], ['map_selfwash', 8.3, -7.2, .45, 2.6], ['map_kumquat', -9.35, 7.3, .4, 1.4], ['map_red_envelope', 9.3, 7.3, .42, .9], ['map_red_envelope', -9.35, 5.5, .42, .9], ['map_willow', 9.4, 2.6, .38, 1.4], ['map_willow', -9.4, 1.2, .38, 1.4], ['map_willow', -5.4, -7.4, .4, 1.4], ['map_kumquat', -5.6, 9.2, .4, 1.4], ['map_kumquat', 5.6, 9.2, .4, 1.4]].map(([name, x, z, r, h]) => ({ x, z, hx: r, hz: r, h, kind: 'deco', name, yaw: x < -8.5 ? Math.PI / 2 : x > 8.5 ? -Math.PI / 2 : 0 })),
  { x: DESK.x, z: DESK.z, hx: DESK.hx, hz: DESK.hz, h: DESK.h, kind: 'desk', yaw: 0 },
  { x: -1.95, z: -6.55, hx: .72, hz: 1.35, h: 4.3, kind: 'gantry' }, { x: 1.95, z: -6.55, hx: .72, hz: 1.35, h: 4.3, kind: 'gantry' },   // 後牆的龍門洗車機，兩隻腳擋人
];

/** 噴的東西畫多粗（半徑，公尺）：只影響畫面，判定看 TOOLS 的 fat。own＝自己噴的水（從背後看會變小，所以畫粗一點）、clear＝自己噴的時候準心附近要多透明、gun＝自己噴的水在槍口多粗、
 *  tilt＝自己開著的時候槍口往畫面 [右, 下] 偏多少：水才會從右下斜斜衝向準心，不會正對著看成一圈（命中點不變） */
export const SPRAY = { water: .32, own: .42, wind: .75, clear: .34, gun: .2, tilt: { water: [.55, .4], foam: [.45, .25], dryer: [.95, .3] } };
export const MAN = {
  r: .34, h: 1.55, speed: 4.3, shoulder: .42, eye: 1.5, cam: 3.3, pitch: [-1.05, .95],
  reach: 2.9, steal: 3, stealBack: 1,        // 拿起、搶走的距離；剛被搶的人幾秒內不能搶回來
  throw: 11, mud: 17, mudFade: 15, wetFade: 14, foamFade: 10,
  skins: ['mechanic', 'cleaner', 'clerk', 'lion'], names: ['修車技師', '清潔隊阿姨', '超商店員', '舞獅武師'],
};
export const TOOLS = {
  water: { name: '水槍', on: '開水', off: '關水', range: 8.5, fat: .06 },
  foam: { name: '泡泡槍', on: '開泡泡', off: '關泡泡', range: 6.5, fat: .12 },
  dryer: { name: '吹風機', on: '開風', off: '關風', range: 6, fat: .3 },
  mud: { name: '泥巴球' },
};
/** 清洗：每一區 v 從 0 走到 4（沖水、泡泡、沖水、吹乾），rate 是正中間噴到時每秒走多少 */
export const WASH = {
  rate: .95, spread: 1.08, done: .95, tools: ['water', 'foam', 'water', 'dryer'], steps: ['沖水', '泡泡', '沖水', '吹乾'],
  paper: 1.5,                                 // 紙折羊沖多久融化
  mini: [1.7, 1.5, 1.7, 1.9],                 // 迷你羊四個步驟各要噴中幾秒（牠很小，噴到就是整隻）
  drop: .9, cheer: 3.2, next: 1.6, prank: [5, 10], splash: 4.4,
  miniSpeed: 3.5, miniSlow: .5, miniTurn: [1.6, 3.4], miniAssist: .1,   // 迷你羊：跑速（人是 4.3）、被噴到時剩幾成速度、多久換方向、判定放寬多少公尺
};
/** 羊身上的分區（公尺，頭朝 +Z、腳底 y=0），位置對著 sheep.glb 量的 */
export const ZONES = [
  [-.68, 1.15, -1], [-.72, 1.15, -.38], [-.64, 1.15, .25], [.68, 1.15, -1], [.72, 1.15, -.38], [.64, 1.15, .25],
  [0, 1.8, -.98], [0, 1.84, -.36], [0, 1.78, .25], [0, 1.15, -1.42], [0, 1, .62], [0, 1.6, 1.02], [0, .4, -.78], [0, .4, .3],
];
/** 羊的外形：打中判定用的橢圓球 [x,y,z,半寬,半高,半長] */
export const SHAPE = [[0, 1.17, -.42, .78, .76, 1.08], [0, .45, -.25, .48, .5, .85], [0, 1.55, 1, .4, .5, .5]];

/** 圖鑑：順序就是編號，不要重排（圖鑑存檔用 id，快照用編號）。w＝稀有度權重，越小越少見 */
export const KINDS = [
  { id: 'white', name: '白羊', w: 10, color: '#fff8ea', tip: '最常見的羊，洗乾淨會發亮。' },
  { id: 'gray', name: '灰羊', w: 10, color: '#9aa0a8', tip: '不是沒洗乾淨，本來就是灰的。' },
  { id: 'red', name: '紅羊', w: 10, color: '#d63a2c', tip: '過年就是要紅通通。' },
  { id: 'brown', name: '咖啡羊', w: 9, color: '#7a4a28', tip: '洗完好像跟沒洗一樣？' },
  { id: 'cow', name: '乳牛花紋羊', w: 7, color: '#fffaf0', tip: '洗乾淨才發現有黑斑。' },
  { id: 'gold', name: '金羊', w: 2.5, color: '#ffc62e', tip: '稀有！全身金光閃閃。' },
  { id: 'rainbow', name: '彩虹羊', w: 2.5, color: '#ff7bb0', tip: '稀有！身上有一道彩虹。' },
  { id: 'lion', name: '舞獅羊', w: 5, color: '#fff3e0', tip: '披著獅頭和彩衣來拜年。' },
  { id: 'candy', name: '棉花糖羊', w: 5, color: '#ffa9cf', tip: '吹乾以後膨脹成一大團。' },
  { id: 'paper', name: '紙折羊', w: 5, color: '#f4e6c8', tip: '紙折的，一碰水就融化了。' },
  { id: 'fake', name: '假扮羊的人', w: 5, color: '#8a5a34', tip: '羊毛洗掉以後，好尷尬……' },
  { id: 'mini', name: '迷你羊', w: 5, color: '#fff8ea', tip: '小小一隻，一直跑，追著牠洗！' },
];
export const K = Object.fromEntries(KINDS.map((k, i) => [k.id, i]));
export const NEWBOOST = 4;                    // 還沒收集到的種類，機率乘幾倍

export const HERD = {
  max: 30, ok: 22, r: .95, mini: .36, man: .4, walk: .85, rest: [3, 9],
  water: 3.1, dryer: 4.6, shove: .55,         // 被水、風推動的速度；推一下持續多久
  flee: 4.6, shoo: .35,                       // 逃出大門的速度；擠滿時被噴多久就會跑出去
  crush: 3.4,                                 // 擠滿時把人往外推的速度
  slots: [[-1.45, 1.1], [1.45, 1.1], [0, 2.5]],   // 擠滿時門口讓出來的位置（z 從門算起）
};

export const GAME = { maxPlayers: 4, minPlayers: 1, skins: MAN.skins };
export const AUTO = { human: '玩家' };
export const NET = {
  proto: 1, prefix: 'thortsui-washsheep-',
  snap: 66, input: 50, ping: 1000, tick: 100,   // 快照、輸入、心跳、內部檢查的間隔
  quiet: 4000,       // 多久沒消息算離開
  grace: 10000,      // 非房主斷線保留多久
  hold: 6000, choose: 3000,   // 換房主：總共幾秒、第幾秒公布人選
  giveUp: 60000,     // 換房主最久等多久
  hidden: 2500,      // 房主切到背景多久就主動交棒
  try: 11000, tryLong: 60000,   // 加入時最久自動試多久：打房號、找不到；用連結進來或房主沒回應
  dial: 9000, redial: 3500, candDial: 3500, hello: 6000, pending: 12,
  guest: { msg: 2048, cast: 32, rate: 20, burst: 50, castRate: 35, castBurst: 70, strikes: 20, flood: 200 }, // 訪客資料上限
};
export const MATCH = {
  prefix: NET.prefix + 'm', slots: 8,   // 公開槽位的名稱：字首＋版本＋號碼。同時在「等人」的房間最多這麼多，開始後就讓出來
  need: 4, few: 2,     // 滿幾個人自動開始；有幾個人以上就開始倒數
  count: 3000, patience: 15000,   // 滿了之後倒數多久；沒滿但有 few 人以上時等多久
  slow: 25000,         // 等多久提示可以改玩別的
  hold: 4000, choose: 2000, lost: 4000,   // 等人時換房主、斷線保留都比遊戲中短
  dial: 5000, claim: 6000, stale: 20000,
  tend: [5000, 20000], verify: 45000,
};
/** 背景音樂：要換歌就把檔案放進 assets/audio/ 再改這裡。start、len＝循環的起點和長度（秒），len 是 0 代表整首循環 */
export const MUSIC = { file: 'song.mp3', start: .25, len: 43.68, vol: .3 };
