// u起分帳_前端重製 — 分攤（個人／平均／自訂／依品項）

import { allocate } from "./money.js";

export const SPLIT_MODES = [
  { id: "personal", label: "個人費用", hint: "全額由記錄者負擔" },
  { id: "average", label: "平均分攤", hint: "所有在場旅伴均分" },
  { id: "custom", label: "自訂分攤", hint: "逐人輸入金額" },
  { id: "item", label: "依品項分攤", hint: "依各人品項數量" }
];

export const SPLIT_LABEL = Object.fromEntries(SPLIT_MODES.map((m) => [m.id, m.label]));

/**
 * 依分攤模式產生每人角數。
 * @param {object} input
 * @param {string} input.mode
 * @param {number} input.totalChi 最終日圓角數
 * @param {string} input.recorderId 記錄者 memberId
 * @param {string[]} input.memberIds 參與成員（順序即加入順序）
 * @param {Record<string, number>} [input.customChi] 自訂分攤（角）
 * @param {{ netChi: number, allocations: Record<string, number> }[]} [input.items]
 * @returns {Record<string, number>}
 */
export function splitShares({ mode, totalChi, recorderId, memberIds, customChi = {}, items = [] }) {
  const result = Object.fromEntries(memberIds.map((id) => [id, 0]));

  if (mode === "personal") {
    if (recorderId) result[recorderId] = totalChi;
    return result;
  }

  if (mode === "custom") {
    for (const id of memberIds) {
      result[id] = Math.max(0, Math.round(Number(customChi[id]) || 0));
    }
    return result;
  }

  if (mode === "item") {
    for (const item of items) {
      const parts = memberIds.map((id) => ({
        key: id,
        weight: Math.max(0, Number(item.allocations?.[id]) || 0)
      }));
      for (const row of allocate(item.netChi, parts)) {
        result[row.key] = (result[row.key] ?? 0) + row.amount;
      }
    }
    return result;
  }

  // average
  const parts = memberIds.map((id) => ({ key: id, weight: 1 }));
  for (const row of allocate(totalChi, parts)) {
    result[row.key] = row.amount;
  }
  return result;
}

/** 驗證自訂分攤是否等於總額。 */
export function validateCustom(customChi, totalChi, memberIds) {
  const sum = memberIds.reduce((acc, id) => acc + (Math.round(Number(customChi[id]) || 0)), 0);
  return { ok: sum === totalChi, sum, diff: sum - totalChi };
}
