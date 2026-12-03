// u起分帳_前端重製 — 行程時間推算

export const TRANSPORT_MODES = [
  "走路", "汽車", "公車", "自行車", "機車", "火車", "捷運", "飛機", "船"
];

export const DAY_START_MINUTES = 9 * 60;

/**
 * 由每日開始時間、停留時間、交通時間依序推算抵達／出發。
 * 跨午夜時回傳 dayOffset > 0。
 */
export function computeTimeline(spots, startMinutes = DAY_START_MINUTES) {
  let clock = Number(startMinutes) || 0;
  return spots.map((spot, index) => {
    const arrive = clock;
    const dwell = Math.max(0, Number(spot.dwell) || 0);
    const depart = arrive + dwell;
    const travel = Math.max(0, Number(spot.travelMin) || 0);
    clock = depart + travel;
    return {
      ...spot,
      index,
      arrive,
      depart,
      dayOffset: Math.floor(arrive / 1440),
      arriveLabel: fmtMinutes(arrive),
      departLabel: fmtMinutes(depart)
    };
  });
}

export function fmtMinutes(totalMinutes) {
  const total = Math.max(0, Math.round(Number(totalMinutes) || 0));
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** 產生旅程期間的日期陣列（YYYY-MM-DD）。 */
export function dateRange(start, end) {
  if (!start || !end) return [];
  const out = [];
  const a = new Date(`${start}T00:00:00`);
  const b = new Date(`${end}T00:00:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime()) || b < a) return [];
  const cursor = new Date(a);
  let guard = 0;
  while (cursor <= b && guard < 400) {
    const y = cursor.getFullYear();
    const m = String(cursor.getMonth() + 1).padStart(2, "0");
    const d = String(cursor.getDate()).padStart(2, "0");
    out.push(`${y}-${m}-${d}`);
    cursor.setDate(cursor.getDate() + 1);
    guard += 1;
  }
  return out;
}
