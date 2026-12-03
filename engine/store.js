// u起分帳_前端重製 — 單一狀態容器（雛形用，正式版會改為 action/reducer）

import { loadDb, saveDb } from "../gateway/stub.js";

const state = {
  db: loadDb(),
  ui: {
    ledger: { q: "", date: "all", sort: "desc", collapsed: {} },
    schedule: { date: null, tripId: null },
    lastSavedExpense: null
  }
};

const listeners = new Set();

export function getState() {
  return state;
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function commit({ render = true, persist = true } = {}) {
  if (persist) saveDb(state.db);
  if (render) for (const listener of listeners) listener(state);
}

export function patchUi(patch, options) {
  Object.assign(state.ui, patch);
  commit(options);
}

/** 依 tripId 取得旅程（找不到回傳 null）。 */
export function findTrip(tripId) {
  return state.db.trips.find((trip) => trip.id === tripId) ?? null;
}

export function tripMembers(tripId) {
  return state.db.members.filter((member) => member.tripId === tripId);
}

export function tripExpenses(tripId) {
  return state.db.expenses.filter((expense) => expense.tripId === tripId);
}

export function tripSpots(tripId) {
  return state.db.spots
    .filter((spot) => spot.tripId === tripId)
    .sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
}

export function memberById(memberId) {
  return state.db.members.find((member) => member.id === memberId) ?? null;
}
