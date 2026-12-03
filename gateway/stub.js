// u起分帳_前端重製 — 示範資料（模擬後端，不連線 Google Sheets／GAS）
// 資料形狀刻意貼近未來正式結構：tripId / memberId / expenseId / payments / items / allocations。

const STORAGE_KEY = "uqsz2:demo-db:v1";

export const INVITE_CODES = {
  t1: "KYOTO-26",
  t2: "TOKYO-25"
};

export const uid = (prefix) =>
  `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const now = () => new Date().toISOString();

function member(id, tripId, nickname, role, joinedAt, status = "active") {
  return { id, tripId, nickname, role, joinedAt, status };
}

function seed() {
  const trips = [
    {
      id: "t1",
      name: "京都・大阪慢旅",
      country: "日本・關西",
      startDate: "2026-11-28",
      endDate: "2026-12-02",
      currency: "JPY",
      status: "active",
      inviteCode: "KYOTO-26",
      cover: 0,
      createdAt: "2026-11-01T09:00:00.000Z"
    },
    {
      id: "t2",
      name: "東京聖誕快閃",
      country: "日本・東京",
      startDate: "2026-12-24",
      endDate: "2026-12-27",
      currency: "JPY",
      status: "planning",
      inviteCode: "TOKYO-25",
      cover: 1,
      createdAt: "2026-11-20T10:00:00.000Z"
    },
    {
      id: "t3",
      name: "北海道雪祭",
      country: "日本・北海道",
      startDate: "2026-02-05",
      endDate: "2026-02-09",
      currency: "JPY",
      status: "archived",
      cover: 2,
      createdAt: "2026-01-05T10:00:00.000Z"
    }
  ];

  const members = [
    member("m1", "t1", "阿宏", "primary_manager", "2026-11-01T09:00:00.000Z"),
    member("m2", "t1", "小美", "traveller", "2026-11-02T10:00:00.000Z"),
    member("m3", "t1", "阿哲", "traveller", "2026-11-03T11:00:00.000Z"),
    member("m4", "t1", "莉莉", "traveller", "2026-11-04T12:00:00.000Z"),
    member("m5", "t2", "阿宏", "primary_manager", "2026-11-20T10:00:00.000Z"),
    member("m6", "t2", "小美", "traveller", "2026-11-21T10:00:00.000Z"),
    member("m7", "t2", "老王", "traveller", "2026-11-22T10:00:00.000Z"),
    member("m8", "t3", "阿宏", "primary_manager", "2026-01-05T10:00:00.000Z")
  ];

  const expenses = [
    {
      id: "e1",
      tripId: "t1",
      title: "HARUKA 特急車票",
      date: "2026-11-28",
      category: "transport",
      currency: "JPY",
      mode: "items",
      items: [
        { id: "e1i1", name: "特急券", qty: 2, unit: "張", unitPrice: 1800, itemDiscount: 0, note: "機場 → 京都" }
      ],
      payments: [{ id: "p1", memberId: "m1", method: "card", actualTwd: 766 }],
      discount: 0,
      reward: 0,
      rewardMode: "proportional",
      splitMode: "average",
      customChi: {},
      status: "active",
      createdBy: "m1",
      updatedBy: "阿宏",
      createdAt: "2026-11-28T02:10:00.000Z",
      updatedAt: "2026-11-28T02:10:00.000Z"
    },
    {
      id: "e2",
      tripId: "t1",
      title: "拉麵小路晚餐",
      date: "2026-11-28",
      category: "food",
      currency: "JPY",
      mode: "items",
      items: [
        { id: "e2i1", name: "醬油拉麵", qty: 2, unit: "碗", unitPrice: 1100, itemDiscount: 0, note: "", allocations: { m1: 1, m2: 1, m3: 0, m4: 0 } },
        { id: "e2i2", name: "煎餃", qty: 1, unit: "份", unitPrice: 450, itemDiscount: 0, note: "分食", allocations: { m1: 0, m2: 0, m3: 1, m4: 0 } }
      ],
      payments: [{ id: "p2", memberId: "m2", method: "cash", jpyAmount: 2650, rate: 0.213 }],
      discount: 100,
      reward: 0,
      rewardMode: "proportional",
      splitMode: "item",
      customChi: {},
      status: "active",
      createdBy: "m2",
      updatedBy: "小美",
      createdAt: "2026-11-28T11:30:00.000Z",
      updatedAt: "2026-11-28T11:30:00.000Z"
    },
    {
      id: "e3",
      tripId: "t1",
      title: "町家民宿兩晚",
      date: "2026-11-29",
      category: "stay",
      currency: "JPY",
      mode: "total",
      totalAmount: 24800,
      items: [],
      payments: [{ id: "p3", memberId: "m1", method: "card", actualTwd: 5290 }],
      discount: 0,
      reward: 120,
      rewardMode: "proportional",
      splitMode: "average",
      customChi: {},
      status: "active",
      createdBy: "m1",
      updatedBy: "阿宏",
      createdAt: "2026-11-29T01:00:00.000Z",
      updatedAt: "2026-11-29T01:00:00.000Z"
    },
    {
      id: "e4",
      tripId: "t1",
      title: "清水寺門票",
      date: "2026-11-30",
      category: "ticket",
      currency: "JPY",
      mode: "items",
      items: [
        { id: "e4i1", name: "拝観券", qty: 4, unit: "張", unitPrice: 400, itemDiscount: 0, note: "" }
      ],
      payments: [{ id: "p4", memberId: "m3", method: "cash", jpyAmount: 1600, rate: 0.214 }],
      discount: 0,
      reward: 0,
      rewardMode: "proportional",
      splitMode: "average",
      customChi: {},
      status: "active",
      createdBy: "m3",
      updatedBy: "阿哲",
      createdAt: "2026-11-30T03:20:00.000Z",
      updatedAt: "2026-11-30T03:20:00.000Z"
    },
    {
      id: "e5",
      tripId: "t1",
      title: "錦市場小吃",
      date: "2026-11-30",
      category: "food",
      currency: "JPY",
      mode: "items",
      items: [
        { id: "e5i1", name: "玉子燒", qty: 2, unit: "串", unitPrice: 350, itemDiscount: 0, note: "", allocations: { m1: 1, m2: 0, m3: 0, m4: 1 } },
        { id: "e5i2", name: "章魚燒", qty: 1, unit: "盒", unitPrice: 500, itemDiscount: 0, note: "", allocations: { m1: 0, m2: 1, m3: 0, m4: 0 } },
        { id: "e5i3", name: "抹茶冰淇淋", qty: 3, unit: "支", unitPrice: 400, itemDiscount: 100, note: "第二支折價", allocations: { m1: 1, m2: 1, m3: 1, m4: 0 } }
      ],
      payments: [{ id: "p5", memberId: "m4", method: "cash", jpyAmount: 1900, rate: 0.215 }],
      discount: 0,
      reward: 0,
      rewardMode: "proportional",
      splitMode: "item",
      customChi: {},
      status: "active",
      createdBy: "m4",
      updatedBy: "莉莉",
      createdAt: "2026-11-30T06:40:00.000Z",
      updatedAt: "2026-11-30T06:40:00.000Z"
    },
    {
      id: "e6",
      tripId: "t1",
      title: "藥妝採買",
      date: "2026-12-01",
      category: "shopping",
      currency: "JPY",
      mode: "total",
      totalAmount: 8600,
      items: [],
      payments: [{ id: "p6", memberId: "m2", method: "card", actualTwd: 1832 }],
      discount: 0,
      reward: 0,
      rewardMode: "proportional",
      splitMode: "personal",
      customChi: {},
      status: "active",
      createdBy: "m2",
      updatedBy: "小美",
      createdAt: "2026-12-01T05:10:00.000Z",
      updatedAt: "2026-12-01T05:10:00.000Z"
    },
    {
      id: "e7",
      tripId: "t1",
      title: "嵐山小火車",
      date: "2026-12-01",
      category: "ticket",
      currency: "JPY",
      mode: "items",
      items: [
        { id: "e7i1", name: "トロッコ乗車券", qty: 4, unit: "張", unitPrice: 880, itemDiscount: 0, note: "" }
      ],
      payments: [{ id: "p7", memberId: "m1", method: "cash", jpyAmount: 3520, rate: 0.213 }],
      discount: 0,
      reward: 0,
      rewardMode: "proportional",
      splitMode: "average",
      customChi: {},
      status: "active",
      createdBy: "m1",
      updatedBy: "阿宏",
      createdAt: "2026-12-01T02:05:00.000Z",
      updatedAt: "2026-12-01T02:05:00.000Z"
    },
    {
      id: "e8",
      tripId: "t1",
      title: "居酒屋慶功宴",
      date: "2026-12-02",
      category: "food",
      currency: "JPY",
      mode: "total",
      totalAmount: 15600,
      items: [],
      payments: [{ id: "p8", memberId: "m3", method: "card", actualTwd: 3174 }],
      discount: 800,
      reward: 60,
      rewardMode: "proportional",
      splitMode: "custom",
      customChi: { m1: 4800, m2: 3800, m3: 3400, m4: 2800 },
      status: "active",
      createdBy: "m3",
      updatedBy: "阿哲",
      createdAt: "2026-12-02T10:30:00.000Z",
      updatedAt: "2026-12-02T10:30:00.000Z"
    },
    {
      id: "e9",
      tripId: "t1",
      title: "便利商店宵夜",
      date: "2026-12-02",
      category: "food",
      currency: "JPY",
      mode: "total",
      totalAmount: 1280,
      items: [],
      payments: [{ id: "p9", memberId: "m4", method: "cash", jpyAmount: 1280, rate: 0.214 }],
      discount: 0,
      reward: 0,
      rewardMode: "proportional",
      splitMode: "personal",
      customChi: {},
      status: "active",
      createdBy: "m4",
      updatedBy: "莉莉",
      createdAt: "2026-12-02T12:20:00.000Z",
      updatedAt: "2026-12-02T12:20:00.000Z"
    },
    {
      id: "e10",
      tripId: "t1",
      title: "計程車共乘（重複記錄）",
      date: "2026-12-01",
      category: "transport",
      currency: "JPY",
      mode: "total",
      totalAmount: 2400,
      items: [],
      payments: [{ id: "p10", memberId: "m3", method: "cash", jpyAmount: 2400, rate: 0.213 }],
      discount: 0,
      reward: 0,
      rewardMode: "proportional",
      splitMode: "average",
      customChi: {},
      status: "cancelled",
      createdBy: "m3",
      updatedBy: "阿哲",
      createdAt: "2026-12-01T13:00:00.000Z",
      updatedAt: "2026-12-01T13:40:00.000Z"
    },
    {
      id: "e11",
      tripId: "t2",
      title: "東京來回機票訂金",
      date: "2026-11-22",
      category: "transport",
      currency: "JPY",
      mode: "total",
      totalAmount: 48000,
      items: [],
      payments: [{ id: "p11", memberId: "m5", method: "card", actualTwd: 10240 }],
      discount: 0,
      reward: 0,
      rewardMode: "proportional",
      splitMode: "average",
      customChi: {},
      status: "active",
      createdBy: "m5",
      updatedBy: "阿宏",
      createdAt: "2026-11-22T08:00:00.000Z",
      updatedAt: "2026-11-22T08:00:00.000Z"
    }
  ];

  const spots = [
    { id: "s1", tripId: "t1", date: "2026-11-28", order: 0, name: "關西國際機場", address: "日本大阪府泉佐野市泉州空港北1", note: "入境、領行李", dwell: 40 },
    { id: "s2", tripId: "t1", date: "2026-11-28", order: 1, name: "京都車站", address: "日本京都府京都市下京區東塩小路町", note: "買 ICOCA、寄放行李", dwell: 30 },
    { id: "s3", tripId: "t1", date: "2026-11-28", order: 2, name: "町家民宿 check-in", address: "日本京都府京都市下京區", note: "密碼鎖 4821", dwell: 30 },
    { id: "s4", tripId: "t1", date: "2026-11-28", order: 3, name: "拉麵小路", address: "日本京都府京都市下京區烏丸通塩小路下ル東塩小路町 902", note: "京都車站 10 樓", dwell: 70 },
    { id: "s5", tripId: "t1", date: "2026-11-29", order: 0, name: "伏見稻荷大社", address: "日本京都府京都市伏見區深草藪之內町68", note: "千本鳥居", dwell: 90 },
    { id: "s6", tripId: "t1", date: "2026-11-29", order: 1, name: "錦市場", address: "日本京都府京都市中京區錦小路通", note: "午餐、小吃", dwell: 75 },
    { id: "s7", tripId: "t1", date: "2026-11-29", order: 2, name: "鴨川河畔散步", address: "日本京都府京都市中京區鴨川", note: "傍晚氣氛最好", dwell: 45 },
    { id: "s8", tripId: "t1", date: "2026-11-30", order: 0, name: "清水寺", address: "日本京都府京都市東山區清水1丁目294", note: "門票 ¥400", dwell: 90 },
    { id: "s9", tripId: "t1", date: "2026-11-30", order: 1, name: "二年坂・三年坂", address: "日本京都府京都市東山區", note: "和菓子、雜貨", dwell: 60 },
    { id: "s10", tripId: "t1", date: "2026-11-30", order: 2, name: "八坂神社", address: "日本京都府京都市東山區祇園町北側625", note: "點燈到 21:00", dwell: 40 },
    { id: "s11", tripId: "t1", date: "2026-12-01", order: 0, name: "嵐山竹林小徑", address: "日本京都府京都市右京區嵯峨小倉山田淵山町", note: "早點到避開人潮", dwell: 60 },
    { id: "s12", tripId: "t1", date: "2026-12-01", order: 1, name: "渡月橋", address: "日本京都府京都市右京區嵯峨天龍寺芒ノ馬場町", note: "拍照", dwell: 30 },
    { id: "s13", tripId: "t1", date: "2026-12-01", order: 2, name: "嵐山小火車", address: "日本京都府京都市右京區嵯峨天龍寺車道町", note: "トロッコ嵯峨站", dwell: 60 },
    { id: "s14", tripId: "t1", date: "2026-12-02", order: 0, name: "京都車站最後採買", address: "日本京都府京都市下京區東塩小路町", note: "伴手禮", dwell: 45 },
    { id: "s15", tripId: "t1", date: "2026-12-02", order: 1, name: "關西國際機場", address: "日本大阪府泉佐野市泉州空港北1", note: "提早 2.5 小時到", dwell: 90 },
    { id: "s16", tripId: "t2", date: "2026-12-24", order: 0, name: "成田機場", address: "日本千葉縣成田市三里塚御料牧場1-1", note: "", dwell: 40 },
    { id: "s17", tripId: "t2", date: "2026-12-24", order: 1, name: "澀谷十字路口", address: "日本東京都澀谷區道玄坂2丁目", note: "聖誕燈飾", dwell: 60 }
  ];

  // 路段資料獨立存放：fromSpotId → toSpotId 之間才有交通方式與時間。
  const legs = [
    { id: "l1", tripId: "t1", date: "2026-11-28", fromSpotId: "s1", toSpotId: "s2", transport: "火車", travelMin: 75 },
    { id: "l2", tripId: "t1", date: "2026-11-28", fromSpotId: "s2", toSpotId: "s3", transport: "公車", travelMin: 15 },
    { id: "l3", tripId: "t1", date: "2026-11-28", fromSpotId: "s3", toSpotId: "s4", transport: "走路", travelMin: 12 },
    { id: "l4", tripId: "t1", date: "2026-11-29", fromSpotId: "s5", toSpotId: "s6", transport: "火車", travelMin: 20 },
    { id: "l5", tripId: "t1", date: "2026-11-29", fromSpotId: "s6", toSpotId: "s7", transport: "公車", travelMin: 25 },
    { id: "l6", tripId: "t1", date: "2026-11-30", fromSpotId: "s8", toSpotId: "s9", transport: "走路", travelMin: 15 },
    { id: "l7", tripId: "t1", date: "2026-11-30", fromSpotId: "s9", toSpotId: "s10", transport: "走路", travelMin: 10 },
    { id: "l8", tripId: "t1", date: "2026-12-01", fromSpotId: "s11", toSpotId: "s12", transport: "走路", travelMin: 10 },
    { id: "l9", tripId: "t1", date: "2026-12-01", fromSpotId: "s12", toSpotId: "s13", transport: "走路", travelMin: 5 },
    { id: "l10", tripId: "t1", date: "2026-12-02", fromSpotId: "s14", toSpotId: "s15", transport: "火車", travelMin: 75 },
    { id: "l11", tripId: "t2", date: "2026-12-24", fromSpotId: "s16", toSpotId: "s17", transport: "火車", travelMin: 60 }
  ];

  return { trips, members, expenses, spots, legs };
}

export function normalizeDb(db) {
  if (!db || typeof db !== "object") return db;
  if (!Array.isArray(db.spots)) db.spots = [];

  // 舊資料沒有 legs：把景點上的 transport／travelMin 轉成獨立路段。
  if (!Array.isArray(db.legs)) {
    db.legs = [];
    const groups = new Map();
    for (const spot of db.spots) {
      const key = `${spot.tripId}|${spot.date}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(spot);
    }
    for (const list of groups.values()) {
      list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      for (let index = 0; index < list.length - 1; index += 1) {
        const from = list[index];
        const to = list[index + 1];
        if (from.transport || from.travelMin) {
          db.legs.push({
            id: `l_${from.id}_${to.id}`,
            tripId: from.tripId,
            date: from.date,
            fromSpotId: from.id,
            toSpotId: to.id,
            transport: from.transport || "走路",
            travelMin: Math.max(0, Number(from.travelMin) || 0)
          });
        }
      }
    }
  }

  // 景點本身不再持有交通欄位。
  for (const spot of db.spots) {
    delete spot.transport;
    delete spot.travelMin;
  }
  for (const leg of db.legs) {
    if (!leg.id) leg.id = `l_${leg.fromSpotId}_${leg.toSpotId}`;
  }
  return db;
}

export function loadDb() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.trips)) return normalizeDb(parsed);
    }
  } catch (error) {
    console.warn("[uqsz2] 讀取示範資料失敗，改用初始資料", error);
  }
  return normalizeDb(seed());
}

export function saveDb(db) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch (error) {
    console.warn("[uqsz2] 儲存示範資料失敗", error);
  }
}

export function resetDb() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
  return normalizeDb(seed());
}

export { seed };
