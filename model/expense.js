// u起分帳_前端重製 — 支出計算（純函式，無 DOM／無 I/O）

import { allocate, cashToTwd, toChi } from "./money.js";
import { splitShares, validateCustom } from "./split.js";

export const CATEGORIES = [
  { id: "food", label: "餐飲", icon: "🍜" },
  { id: "transport", label: "交通", icon: "🚉" },
  { id: "stay", label: "住宿", icon: "🏨" },
  { id: "shopping", label: "購物", icon: "🛍️" },
  { id: "ticket", label: "門票", icon: "🎫" },
  { id: "other", label: "其他", icon: "📦" }
];

export const CATEGORY_LABEL = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.label]));
export const CATEGORY_ICON = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.icon]));

export const PAY_METHODS = [
  { id: "cash", label: "現金" },
  { id: "card", label: "信用卡" }
];

export function paymentTwd(payment) {
  if (payment.method === "card") return Math.round(Number(payment.actualTwd) || 0);
  return cashToTwd(toChi(payment.jpyAmount), payment.rate);
}

/** 計算單筆支出：品項、折扣、分攤、回饋、付款。 */
export function computeExpense(expense, members) {
  const memberIds = members.filter((m) => m.status !== "exited").map((m) => m.id);

  const totalMode = expense.mode === "total";

  const rawItems = totalMode ? [] : (expense.items ?? []).map((item) => {
    const grossChi = toChi((Number(item.qty) || 0) * (Number(item.unitPrice) || 0));
    const discountChi = Math.min(grossChi, toChi(item.itemDiscount));
    return {
      id: item.id,
      name: item.name,
      qty: Number(item.qty) || 0,
      unit: item.unit ?? "",
      unitPrice: Number(item.unitPrice) || 0,
      grossChi,
      discountChi,
      netChi: grossChi - discountChi,
      allocations: item.allocations ?? {}
    };
  });

  const grossChi = totalMode
    ? toChi(expense.totalAmount)
    : rawItems.reduce((sum, item) => sum + item.grossChi, 0);
  const itemDiscountChi = totalMode
    ? 0
    : rawItems.reduce((sum, item) => sum + item.discountChi, 0);
  const afterItemDiscount = grossChi - itemDiscountChi;

  const receiptDiscountChi = Math.min(afterItemDiscount, toChi(expense.discount));

  // 整張收據折扣：依品項折扣後淨額比例分回各品項
  let items = rawItems;
  if (receiptDiscountChi > 0 && rawItems.length > 0) {
    const allocated = allocate(
      receiptDiscountChi,
      rawItems.map((item) => ({ key: item.id, weight: item.netChi }))
    );
    const cut = Object.fromEntries(allocated.map((row) => [row.key, row.amount]));
    items = rawItems.map((item) => ({
      ...item,
      netChi: Math.max(0, item.netChi - (cut[item.id] ?? 0))
    }));
  }

  const finalChi = Math.max(0, afterItemDiscount - receiptDiscountChi);

  const shares = splitShares({
    mode: expense.splitMode,
    totalChi: finalChi,
    recorderId: expense.createdBy,
    memberIds,
    customChi: expense.customChi ?? {},
    items
  });

  const paidTwd = Object.fromEntries(memberIds.map((id) => [id, 0]));
  for (const payment of expense.payments ?? []) {
    const id = payment.memberId;
    if (!id) continue;
    paidTwd[id] = (paidTwd[id] ?? 0) + paymentTwd(payment);
  }
  const anchorTwd = Object.values(paidTwd).reduce((sum, value) => sum + value, 0);

  const owedRows = allocate(
    anchorTwd,
    memberIds.map((id) => ({ key: id, weight: shares[id] ?? 0 }))
  );
  const owedTwd = Object.fromEntries(owedRows.map((row) => [row.key, row.amount]));

  // 回饋折抵（TWD）：按比例分給全體，或全歸付款人
  const rewardTwd = Math.max(0, Math.round(Number(expense.reward) || 0));
  const rewardBy = Object.fromEntries(memberIds.map((id) => [id, 0]));
  if (rewardTwd > 0) {
    if (expense.rewardMode === "payer") {
      const payerId = expense.payments?.[0]?.memberId ?? expense.createdBy;
      if (payerId) rewardBy[payerId] = rewardTwd;
    } else {
      const rows = allocate(
        rewardTwd,
        memberIds.map((id) => ({ key: id, weight: shares[id] ?? 0 }))
      );
      for (const row of rows) rewardBy[row.key] = row.amount;
    }
  }

  const netTwd = Object.fromEntries(
    memberIds.map((id) => [id, (owedTwd[id] ?? 0) - (rewardBy[id] ?? 0)])
  );

  // 回饋以現金回饋給刷卡人：結算時刷卡人的「有效墊付」需扣除回饋，
  // 否則應收與應付會相差一筆回饋金額（現金流不對稱）。
  const payerId = expense.payments?.[0]?.memberId ?? expense.createdBy;
  const effectivePaidTwd = { ...paidTwd };
  if (rewardTwd > 0 && payerId && payerId in effectivePaidTwd) {
    effectivePaidTwd[payerId] -= rewardTwd;
  }

  return {
    grossChi,
    itemDiscountChi,
    receiptDiscountChi,
    finalChi,
    items,
    shares,
    anchorTwd,
    paidTwd,
    effectivePaidTwd,
    owedTwd,
    rewardBy,
    netTwd,
    memberIds
  };
}

/** 表單驗證：回傳 { ok, errors }。 */
export function validateExpense(draft, members) {
  const errors = {};
  if (!String(draft.title ?? "").trim()) errors.title = "請輸入支出名稱";
  if (!draft.date) errors.date = "請選擇消費日期";
  if (!draft.category) errors.category = "請選擇支出分類";

  if (draft.mode === "total") {
    if (!(Number(draft.totalAmount) > 0)) errors.totalAmount = "總額需大於 0";
  } else {
    if (!(draft.items ?? []).length) errors.items = "請至少新增一個品項";
    for (const item of draft.items ?? []) {
      if (!String(item.name ?? "").trim()) {
        errors.items = "品項名稱不可空白";
        break;
      }
      if (!(Number(item.qty) > 0)) {
        errors.items = "品項數量需大於 0";
        break;
      }
      if (!(Number(item.unitPrice) > 0)) {
        errors.items = "品項單價需大於 0";
        break;
      }
    }
  }

  if (!(draft.payments ?? []).length) errors.payments = "請設定付款資訊";
  for (const payment of draft.payments ?? []) {
    if (!payment.memberId) errors.payments = "請選擇付款人";
    if (payment.method === "cash") {
      if (!(Number(payment.jpyAmount) > 0)) errors.payments = "現金金額需大於 0";
      if (!(Number(payment.rate) > 0)) errors.payments = "請輸入有效匯率";
    } else if (!(Number(payment.actualTwd) > 0)) {
      errors.payments = "請輸入實際台幣扣款";
    }
  }

  const computed = computeExpense(draft, members);
  if (toChi(draft.discount) > computed.grossChi) {
    errors.discount = "折扣不可大於原始金額";
  }

  if (draft.splitMode === "custom") {
    const check = validateCustom(draft.customChi ?? {}, computed.finalChi, computed.memberIds);
    if (!check.ok) errors.custom = `自訂金額合計 ${check.sum / 10} 日圓，需等於 ${computed.finalChi / 10} 日圓`;
  }

  if (draft.splitMode === "item") {
    for (const item of computed.items) {
      const sum = Object.values(item.allocations ?? {}).reduce(
        (acc, value) => acc + (Number(value) || 0),
        0
      );
      if (Math.abs(sum - item.qty) > 0.001) {
        errors.alloc = `「${item.name || "未命名品項"}」分配數量需等於購買數量 ${item.qty}`;
        break;
      }
    }
  }

  return { ok: Object.keys(errors).length === 0, errors, computed };
}
