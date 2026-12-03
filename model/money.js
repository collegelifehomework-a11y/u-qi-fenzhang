// u起分帳_前端重製 — 金額基礎（JPY 以 0.1 日圓「角」為整數單位）

/** 將日圓數值轉為角（整數）。 */
export function toChi(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 10);
}

/** 將角轉回日圓數值（僅供顯示或再計算）。 */
export function fromChi(chi) {
  return Math.round(Number(chi) || 0) / 10;
}

/** 將台幣轉為整數元。 */
export function toTwd(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n);
}

/**
 * 最大餘數法：把 total（整數）依 weights 分配到各 key。
 * 同餘數時依傳入順序（即加入順序）決定，符合規格。
 */
export function allocate(total, parts) {
  const amount = Math.round(Number(total) || 0);
  const list = parts.map((part, index) => ({
    key: part.key,
    weight: Math.max(0, Number(part.weight) || 0),
    index
  }));
  const weightSum = list.reduce((sum, part) => sum + part.weight, 0);

  if (amount <= 0 || weightSum <= 0) {
    return list.map((part) => ({ key: part.key, amount: 0 }));
  }

  const rows = list.map((part) => {
    const exact = (amount * part.weight) / weightSum;
    const base = Math.floor(exact);
    return { ...part, base, remainder: exact - base };
  });

  let left = amount - rows.reduce((sum, row) => sum + row.base, 0);
  const order = [...rows].sort((a, b) => {
    if (b.remainder !== a.remainder) return b.remainder - a.remainder;
    return a.index - b.index;
  });

  let cursor = 0;
  while (left > 0 && order.length > 0) {
    const row = order[cursor % order.length];
    if (row.weight > 0) {
      row.base += 1;
      left -= 1;
    }
    cursor += 1;
    if (cursor > order.length * 4) break;
  }

  const byKey = new Map(rows.map((row) => [row.key, row.base]));
  return list.map((part) => ({ key: part.key, amount: byKey.get(part.key) ?? 0 }));
}

/** 現金付款：日圓角 × 匯率（TWD/JPY）→ 整數台幣，四捨五入。 */
export function cashToTwd(chi, rate) {
  const r = Number(rate);
  if (!Number.isFinite(r) || r <= 0) return 0;
  return Math.round(((Number(chi) || 0) / 10) * r);
}

/** 加總工具。 */
export function sumBy(list, pick) {
  return list.reduce((sum, item) => sum + (Number(pick(item)) || 0), 0);
}
