// u起分帳_前端重製 — 旅程彙總（總覽、結算預覽）

import { computeExpense } from "./expense.js";

export function tripSummary(trip, members, expenses) {
  const activeMembers = members.filter((m) => m.status !== "exited");
  const memberIds = activeMembers.map((m) => m.id);
  const active = expenses.filter((e) => e.status === "active");

  const paid = Object.fromEntries(memberIds.map((id) => [id, 0]));
  const owed = Object.fromEntries(memberIds.map((id) => [id, 0]));
  const categories = {};
  let totalChi = 0;
  let totalTwd = 0;
  let sharedTwd = 0;
  let personalTwd = 0;

  for (const expense of active) {
    const computed = computeExpense(expense, activeMembers);
    totalChi += computed.finalChi;
    totalTwd += computed.anchorTwd;

    for (const id of memberIds) {
      paid[id] += computed.effectivePaidTwd[id] ?? 0;
      owed[id] += computed.netTwd[id] ?? 0;
    }

    if (expense.splitMode === "personal") personalTwd += computed.anchorTwd;
    else sharedTwd += computed.anchorTwd;

    const key = expense.category ?? "other";
    categories[key] = (categories[key] ?? 0) + computed.anchorTwd;
  }

  const balances = memberIds.map((id) => ({
    memberId: id,
    paid: paid[id],
    owed: owed[id],
    balance: paid[id] - owed[id]
  }));

  const receivable = balances.filter((b) => b.balance > 0).reduce((s, b) => s + b.balance, 0);
  const payable = balances.filter((b) => b.balance < 0).reduce((s, b) => s - b.balance, 0);

  const recent = [...active]
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "") || (b.createdAt ?? "").localeCompare(a.createdAt ?? ""))
    .slice(0, 4);

  return {
    activeMembers,
    memberIds,
    expenses: active,
    totalChi,
    totalTwd,
    sharedTwd,
    personalTwd,
    categories,
    balances,
    receivable,
    payable,
    unsettled: receivable,
    recent,
    count: active.length
  };
}

/** 建議還款（雛形示範：貪婪配對，非正式結算）。 */
export function suggestTransfers(balances) {
  const debtors = balances
    .filter((b) => b.balance < 0)
    .map((b) => ({ id: b.memberId, left: -b.balance }))
    .sort((a, b) => b.left - a.left);
  const creditors = balances
    .filter((b) => b.balance > 0)
    .map((b) => ({ id: b.memberId, left: b.balance }))
    .sort((a, b) => b.left - a.left);

  const transfers = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].left, creditors[j].left);
    if (amount > 0) {
      transfers.push({ from: debtors[i].id, to: creditors[j].id, amount });
    }
    debtors[i].left -= amount;
    creditors[j].left -= amount;
    if (debtors[i].left <= 0) i += 1;
    if (creditors[j].left <= 0) j += 1;
  }
  return transfers;
}
