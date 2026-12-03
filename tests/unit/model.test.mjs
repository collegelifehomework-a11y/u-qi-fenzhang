// u起分帳_前端重製 — 金額／分攤／支出計算單元測試
import test from "node:test";
import assert from "node:assert/strict";

import { allocate, toChi, cashToTwd } from "../../model/money.js";
import { splitShares, validateCustom } from "../../model/split.js";
import { computeExpense } from "../../model/expense.js";
import { tripSummary } from "../../model/settle.js";
import { computeTimeline, dateRange, TRANSPORT_MODES } from "../../model/schedule.js";

const members = [
  { id: "m1", nickname: "阿宏", status: "active" },
  { id: "m2", nickname: "小美", status: "active" },
  { id: "m3", nickname: "阿哲", status: "active" },
  { id: "m4", nickname: "莉莉", status: "active" }
];

test("allocate 守恆：三人均分 100 角", () => {
  const rows = allocate(100, [
    { key: "a", weight: 1 },
    { key: "b", weight: 1 },
    { key: "c", weight: 1 }
  ]);
  assert.equal(rows.reduce((s, r) => s + r.amount, 0), 100);
  assert.deepEqual(rows.map((r) => r.amount), [34, 33, 33]);
});

test("allocate 同餘數時依加入順序", () => {
  const rows = allocate(10, [
    { key: "first", weight: 1 },
    { key: "second", weight: 1 },
    { key: "third", weight: 1 }
  ]);
  assert.equal(rows[0].amount, 4);
  assert.equal(rows[1].amount, 3);
  assert.equal(rows[2].amount, 3);
});

test("toChi 以 0.1 日圓為單位", () => {
  assert.equal(toChi(0.1), 1);
  assert.equal(toChi(1234.5), 12345);
  assert.equal(toChi(""), 0);
});

test("現金換算四捨五入為整數台幣", () => {
  assert.equal(cashToTwd(1000, 0.213), 21);
  assert.equal(cashToTwd(1280, 0.214), 27);
});

test("個人費用：全額歸記錄者", () => {
  const shares = splitShares({ mode: "personal", totalChi: 5000, recorderId: "m2", memberIds: members.map((m) => m.id) });
  assert.equal(shares.m2, 5000);
  assert.equal(shares.m1, 0);
});

test("平均分攤守恆", () => {
  const shares = splitShares({ mode: "average", totalChi: 10001, recorderId: "m1", memberIds: members.map((m) => m.id) });
  const sum = Object.values(shares).reduce((s, v) => s + v, 0);
  assert.equal(sum, 10001);
});

test("自訂分攤驗證差額", () => {
  const ok = validateCustom({ m1: 3000, m2: 2000 }, 5000, ["m1", "m2"]);
  assert.equal(ok.ok, true);
  const bad = validateCustom({ m1: 3000, m2: 1000 }, 5000, ["m1", "m2"]);
  assert.equal(bad.ok, false);
  assert.equal(bad.diff, -1000);
});

test("依品項分攤：各品項分配數量對應金額", () => {
  const shares = splitShares({
    mode: "item",
    totalChi: 0,
    recorderId: "m1",
    memberIds: members.map((m) => m.id),
    items: [
      { netChi: 2000, allocations: { m1: 1, m2: 1 } },
      { netChi: 1000, allocations: { m3: 1 } }
    ]
  });
  assert.equal(shares.m1, 1000);
  assert.equal(shares.m2, 1000);
  assert.equal(shares.m3, 1000);
  assert.equal(shares.m4, 0);
});

test("整筆折扣依品項比例分回，總額守恆", () => {
  const expense = {
    id: "x",
    tripId: "t",
    mode: "items",
    items: [
      { id: "i1", name: "A", qty: 1, unitPrice: 1000, itemDiscount: 0, allocations: {} },
      { id: "i2", name: "B", qty: 1, unitPrice: 2000, itemDiscount: 100, allocations: {} }
    ],
    payments: [{ id: "p", memberId: "m1", method: "cash", jpyAmount: 2900, rate: 0.21 }],
    discount: 300,
    reward: 0,
    rewardMode: "proportional",
    splitMode: "average",
    createdBy: "m1"
  };
  const computed = computeExpense(expense, members);
  // 3000 − 100（品項折扣）− 300（整筆折扣）= 2600 日圓 = 26000 角
  assert.equal(computed.finalChi, 26000);
  const shareSum = Object.values(computed.shares).reduce((s, v) => s + v, 0);
  assert.equal(shareSum, 26000);
  assert.equal(computed.anchorTwd, 609);
});

test("回饋全歸付款人時不影響其他人", () => {
  const expense = {
    id: "x",
    tripId: "t",
    mode: "total",
    totalAmount: 4000,
    items: [],
    payments: [{ id: "p", memberId: "m2", method: "card", actualTwd: 1000 }],
    discount: 0,
    reward: 100,
    rewardMode: "payer",
    splitMode: "average",
    createdBy: "m1"
  };
  const computed = computeExpense(expense, members);
  assert.equal(computed.rewardBy.m2, 100);
  assert.equal(computed.rewardBy.m1, 0);
});

test("回饋不造成應收與應付差額（現金流守恆）", () => {
  const expense = {
    id: "x",
    tripId: "t",
    mode: "total",
    totalAmount: 4000,
    items: [],
    payments: [{ id: "p", memberId: "m2", method: "card", actualTwd: 1000 }],
    discount: 0,
    reward: 100,
    rewardMode: "proportional",
    splitMode: "average",
    createdBy: "m1"
  };
  const trip = { id: "t", startDate: "2026-12-01", endDate: "2026-12-02" };
  const summary = tripSummary(trip, members, [expense]);
  assert.equal(summary.receivable, summary.payable);
  assert.equal(summary.balances.reduce((sum, row) => sum + row.balance, 0), 0);
  const transfers = summary.balances.reduce((sum, row) => sum + Math.max(0, row.balance), 0);
  assert.equal(transfers, summary.receivable);
});

test("行程時間連貫與跨午夜", () => {
  const timeline = computeTimeline(
    [
      { id: "a", dwell: 60, travelMin: 30 },
      { id: "b", dwell: 120, travelMin: 0 }
    ],
    23 * 60
  );
  assert.equal(timeline[0].arriveLabel, "23:00");
  assert.equal(timeline[1].arriveLabel, "00:30");
  assert.equal(timeline[1].dayOffset, 1);
});

test("日期區間含頭尾", () => {
  assert.deepEqual(dateRange("2026-11-28", "2026-12-01"), [
    "2026-11-28",
    "2026-11-29",
    "2026-11-30",
    "2026-12-01"
  ]);
});

test("交通方式為已確認的九種", () => {
  assert.deepEqual(TRANSPORT_MODES, [
    "走路", "汽車", "公車", "自行車", "機車", "火車", "捷運", "飛機", "船"
  ]);
});
