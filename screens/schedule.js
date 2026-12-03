// u起分帳_前端重製 — 行程（日期滑動、景點拖曳排序、景點間交通）

import { html, raw } from "../shared/markup.js";
import { fmtDate, weekday } from "../shared/pretty.js";
import { topbar, bottomNav, emptyState, notice } from "../widgets/chrome.js";
import { icon } from "../widgets/glyphs.js";
import { openModal, confirmDialog } from "../widgets/modal.js";
import { showToast } from "../widgets/snack.js";
import { commit, getState, tripMembers, tripSpots } from "../engine/store.js";
import {
  dateRange, computeTimeline, indexLegs, legKey, TRANSPORT_MODES
} from "../model/schedule.js";
import { uid } from "../gateway/stub.js";

let dragState = null;
let dragTimer = null;
let lastDragEnd = 0;
let swipeState = null;

function mapsUrl(address) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address || "")}`;
}

function startMinutesOf(trip, date) {
  const value = trip.dayStarts?.[date];
  return Number.isFinite(Number(value)) ? Number(value) : 9 * 60;
}

function timeToMinutes(value) {
  const [h, m] = String(value || "09:00").split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 9 * 60;
  return h * 60 + m;
}

function tripDays(trip) {
  return dateRange(trip.startDate, trip.endDate);
}

function setDay(ctx, date) {
  if (!date) return;
  const state = getState();
  const tripId = ctx.route.tripId;
  state.ui.schedule.date = date;
  state.ui.schedule.tripId = tripId;
  const trip = state.db.trips.find((t) => t.id === tripId);
  if (trip) trip.lastViewedDate = date;
  commit();
}

function shiftDay(ctx, delta) {
  const state = getState();
  const trip = state.db.trips.find((t) => t.id === ctx.route.tripId);
  if (!trip) return;
  const days = tripDays(trip);
  const current = days.includes(state.ui.schedule.date) ? state.ui.schedule.date : days[0];
  const next = days[days.indexOf(current) + delta];
  if (next) setDay(ctx, next);
}

function legsFor(state, tripId, date) {
  return (state.db.legs ?? []).filter((leg) => leg.tripId === tripId && leg.date === date);
}

function findLeg(state, fromSpotId, toSpotId) {
  return (state.db.legs ?? []).find(
    (leg) => leg.fromSpotId === fromSpotId && leg.toSpotId === toSpotId
  ) ?? null;
}

function spotModal({ tripId, date, spot = null }) {
  const editing = Boolean(spot);
  openModal({
    title: editing ? "編輯景點" : "新增景點",
    subtitle: `${fmtDate(date)}（${weekday(date)}）`,
    confirmText: editing ? "儲存變更" : "新增景點",
    body: html`
      <div class="field">
        <label for="ns-name">景點名稱</label>
        <input class="input" id="ns-name" name="name" value="${spot?.name ?? ""}" placeholder="例如：清水寺" maxlength="40" required>
      </div>
      <div class="field">
        <label for="ns-address">地址</label>
        <input class="input" id="ns-address" name="address" value="${spot?.address ?? ""}" placeholder="貼上地址，會產生 Google Maps 連結">
      </div>
      <div class="field">
        <label for="ns-note">備註</label>
        <textarea class="textarea" id="ns-note" name="note" placeholder="門票、集合時間、注意事項">${spot?.note ?? ""}</textarea>
      </div>
      <div class="field">
        <label for="ns-dwell">停留時間（分鐘）</label>
        <input class="input" id="ns-dwell" name="dwell" type="number" inputmode="numeric" min="0" max="600" step="5" value="${spot?.dwell ?? 60}">
      </div>
      <p class="hint">景點之間的交通方式與交通時間，請在時間軸上兩景點之間獨立編輯。</p>
      <p class="err" data-error hidden></p>
    `,
    onConfirm(form) {
      const data = new FormData(form);
      const name = String(data.get("name") ?? "").trim();
      const error = form.querySelector("[data-error]");
      if (!name) {
        error.hidden = false;
        error.textContent = "請輸入景點名稱";
        return false;
      }

      const state = getState();
      const dwell = Math.max(0, Math.round(Number(data.get("dwell")) || 0));
      const address = String(data.get("address") ?? "").trim();
      const note = String(data.get("note") ?? "").trim();

      if (editing) {
        Object.assign(spot, { name, address, note, dwell });
      } else {
        const sameDay = state.db.spots.filter((s) => s.tripId === tripId && s.date === date);
        const nextOrder = sameDay.reduce((max, row) => Math.max(max, Number(row.order) || 0), -1) + 1;
        state.db.spots.push({
          id: uid("s"),
          tripId,
          date,
          order: nextOrder,
          name,
          address,
          note,
          dwell
        });
      }
      commit();
      showToast(editing ? "景點已更新" : "已新增景點", "ok");
    }
  });
}

function transportOptions(selected) {
  return TRANSPORT_MODES.map((mode) => html`
    <option value="${mode}" ${selected === mode ? raw("selected") : ""}>${mode}</option>
  `);
}

function legRow(from, to, leg) {
  return html`
    <div class="transport-row ${leg ? "" : "empty"}" data-leg-row>
      ${raw(icon("right", 14))}
      ${leg
        ? html`
            <select data-change="leg-transport" data-from="${from.id}" data-to="${to.id}"
                    aria-label="${from.name} 到 ${to.name} 的交通方式">
              ${transportOptions(leg.transport)}
            </select>
            <span class="t-time">
              <input data-change="leg-travel" data-from="${from.id}" data-to="${to.id}"
                     type="number" inputmode="numeric" min="0" max="600" step="5"
                     value="${leg.travelMin}" aria-label="${from.name} 到 ${to.name} 的交通時間分鐘"> 分
            </span>
            <button type="button" class="leg-del" data-act="del-leg"
                    data-from="${from.id}" data-to="${to.id}" aria-label="刪除這段交通資料">
              ${raw(icon("close", 14))}
            </button>
          `
        : html`
            <span class="tiny dim grow">尚未設定交通</span>
            <button type="button" class="btn btn-ghost btn-sm" data-act="add-leg"
                    data-from="${from.id}" data-to="${to.id}">新增交通</button>
          `}
    </div>
  `;
}

function scrollSelectedDay() {
  const strip = document.querySelector(".day-strip");
  const tab = strip?.querySelector(".day-tab.on");
  if (!strip || !tab) return;
  const target = tab.offsetLeft - strip.clientWidth / 2 + tab.clientWidth / 2;
  strip.scrollTo({ left: Math.max(0, target), behavior: "smooth" });
}

function resetDragState() {
  if (dragTimer) clearTimeout(dragTimer);
  dragTimer = null;
  dragState = null;
  document.body.classList.remove("is-dragging");
}

function activateDrag() {
  if (!dragState || dragState.active) return;
  dragState.active = true;
  dragState.row.classList.add("dragging");
  document.body.classList.add("is-dragging");
  try {
    dragState.list.setPointerCapture?.(dragState.pointerId);
  } catch {
    /* 合成事件或某些瀏覽器不支援 pointer capture */
  }
  navigator.vibrate?.(10);
}

function startPress(row, x, y, mode, pointerType, pointerId) {
  if (dragState) return;
  dragState = {
    row,
    list: row.parentElement,
    startX: x,
    startY: y,
    pointerType,
    pointerId,
    active: false
  };
  if (mode === "handle") {
    activateDrag();
    return;
  }
  dragTimer = setTimeout(() => {
    dragTimer = null;
    activateDrag();
  }, 300);
}

function updateDrag(y) {
  if (!dragState?.active) return;
  const { row, list } = dragState;
  const rows = [...list.querySelectorAll("[data-spot-id]")].filter((candidate) => candidate !== row);
  if (!rows.length) return;

  let best = null;
  for (const candidate of rows) {
    const rect = candidate.getBoundingClientRect();
    const center = rect.top + rect.height / 2;
    const distance = Math.abs(y - center);
    if (!best || distance < best.distance) best = { row: candidate, center, distance };
  }

  const target = best.row;
  const after = y > best.center;
  const leg = row.nextElementSibling?.classList.contains("transport-row")
    ? row.nextElementSibling
    : null;

  if (after) {
    const anchor = target.nextElementSibling?.classList.contains("transport-row")
      ? target.nextElementSibling
      : target;
    if (anchor === row) return;
    anchor.after(row);
    if (leg) row.after(leg);
  } else {
    if (target === row.nextElementSibling) return;
    target.before(row);
    if (leg) row.after(leg);
  }
}

function saveOrder(ctx) {
  const state = getState();
  const rows = [...document.querySelectorAll("[data-spot-id]")];
  if (!rows.length) return;
  rows.forEach((row, index) => {
    const spot = state.db.spots.find((item) => item.id === row.dataset.spotId);
    if (spot) spot.order = index;
  });
  commit();
  showToast("景點順序已更新", "ok");
}

function endPress(ctx) {
  const active = Boolean(dragState?.active);
  resetDragState();
  if (!active) return;
  lastDragEnd = Date.now();
  saveOrder(ctx);
}

function cancelPress() {
  resetDragState();
}

function bindSpotDrag(ctx) {
  const list = document.querySelector("[data-spot-list]");
  if (!list) return;

  list.addEventListener("touchstart", (event) => {
    if (dragState) return;
    const row = event.target.closest("[data-spot-id]");
    if (!row || !list.contains(row)) return;
    const handle = event.target.closest("[data-drag-handle]");
    if (event.target.closest("a, button, input, select, textarea, label") && !handle) return;
    const touch = event.changedTouches[0];
    if (!touch) return;
    startPress(row, touch.clientX, touch.clientY, handle ? "handle" : "body", "touch", touch.identifier);
  }, { passive: true });

  list.addEventListener("touchmove", (event) => {
    if (!dragState || dragState.pointerType !== "touch") return;
    const touch = [...event.changedTouches].find((item) => item.identifier === dragState.pointerId)
      ?? event.changedTouches[0];
    if (!touch) return;
    if (!dragState.active) {
      if (Math.hypot(touch.clientX - dragState.startX, touch.clientY - dragState.startY) > 10) {
        cancelPress();
      }
      return;
    }
    event.preventDefault();
    updateDrag(touch.clientY);
  }, { passive: false });

  list.addEventListener("touchend", () => {
    if (!dragState || dragState.pointerType !== "touch") return;
    endPress(ctx);
  });

  list.addEventListener("touchcancel", () => {
    if (!dragState || dragState.pointerType !== "touch") return;
    cancelPress();
  });

  list.addEventListener("contextmenu", (event) => {
    if (dragState) event.preventDefault();
  });

  list.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "touch" || event.button !== 0 || dragState) return;
    const row = event.target.closest("[data-spot-id]");
    if (!row || !list.contains(row)) return;
    const handle = event.target.closest("[data-drag-handle]");
    if (event.target.closest("a, button, input, select, textarea, label") && !handle) return;
    startPress(row, event.clientX, event.clientY, handle ? "handle" : "body", "mouse", event.pointerId);
    if (handle) event.preventDefault();
  });

  list.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch" || !dragState || dragState.pointerType !== "mouse") return;
    if (!dragState.active) {
      if (Math.hypot(event.clientX - dragState.startX, event.clientY - dragState.startY) > 5) {
        activateDrag();
      } else {
        return;
      }
    }
    event.preventDefault();
    updateDrag(event.clientY);
  });

  list.addEventListener("pointerup", (event) => {
    if (event.pointerType === "touch" || !dragState || dragState.pointerType !== "mouse") return;
    endPress(ctx);
  });

  list.addEventListener("pointercancel", (event) => {
    if (event.pointerType === "touch") return;
    cancelPress();
  });
}

function bindSwipe(ctx) {
  const panel = document.querySelector("[data-day-swipe]");
  if (!panel) return;

  panel.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (event.target.closest("a, button, input, select, textarea, label")) return;
    swipeState = {
      x: event.clientX,
      y: event.clientY,
      pointerId: event.pointerId,
      startedAt: Date.now()
    };
  });

  panel.addEventListener("pointerup", (event) => {
    if (!swipeState || swipeState.pointerId !== event.pointerId) return;
    const start = swipeState;
    swipeState = null;
    if (dragState?.active) return;
    if (Date.now() - lastDragEnd < 350) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    const elapsed = Date.now() - start.startedAt;
    if (elapsed > 900) return;
    if (Math.abs(dx) < 48 || Math.abs(dx) <= Math.abs(dy) * 1.2) return;
    shiftDay(ctx, dx < 0 ? 1 : -1);
  });

  panel.addEventListener("pointercancel", () => {
    swipeState = null;
  });

  panel.addEventListener("keydown", (event) => {
    if (event.target.closest("input, select, textarea, button")) return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      shiftDay(ctx, -1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      shiftDay(ctx, 1);
    }
  });
}

export const schedule = {
  render(ctx) {
    const { tripId } = ctx.route;
    const state = getState();
    const found = state.db.trips.find((t) => t.id === tripId);
    if (!found) {
      return html`${topbar({ back: "#/home" })}<main class="page"><div class="card">${emptyState("🧭", "找不到旅程", "請回首頁重新選擇。")}</div></main>`;
    }

    const members = tripMembers(tripId).filter((m) => m.status !== "exited");
    const days = tripDays(found);
    const stored = state.ui.schedule.tripId === tripId
      ? state.ui.schedule.date
      : found.lastViewedDate;
    const selected = days.includes(stored) ? stored : days[0] ?? found.startDate;
    state.ui.schedule.date = selected;
    state.ui.schedule.tripId = tripId;

    const spots = tripSpots(tripId).filter((s) => s.date === selected);
    const legs = legsFor(state, tripId, selected);
    const legMap = indexLegs(legs);
    const startMinutes = startMinutesOf(found, selected);
    const timeline = computeTimeline(spots, startMinutes, legs);

    const startValue = `${String(Math.floor(startMinutes / 60)).padStart(2, "0")}:${String(startMinutes % 60).padStart(2, "0")}`;

    return html`
      ${topbar({ title: found.name, subtitle: "行程", back: "#/home", tripId })}
      <main class="page" id="main">
        <div class="row-between" style="margin-bottom:10px">
          <div>
            <div class="page-kicker">ITINERARY</div>
            <h1 class="page-title">行程安排</h1>
          </div>
          <button class="btn btn-primary" data-act="add" data-date="${selected}">
            ${raw(icon("plus"))}新增景點
          </button>
        </div>

        <div class="day-strip" role="tablist" aria-label="選擇日期">
          ${days.map((date) => {
            const d = new Date(`${date}T00:00:00`);
            const dayNo = days.indexOf(date) + 1;
            return html`
              <button class="day-tab ${date === selected ? "on" : ""}" data-act="date" data-date="${date}"
                      role="tab" aria-selected="${date === selected ? "true" : "false"}">
                <span class="d">${d.getMonth() + 1}/${d.getDate()}</span>
                <span class="w">${weekday(date)}・D${dayNo}</span>
              </button>
            `;
          })}
        </div>
        <div class="swipe-hint tiny dim">左右滑動切換日期，日期列與下方行程會同步更新。</div>

        <div class="day-swipe" data-day-swipe tabindex="0"
             aria-label="行程內容，可左右滑動或使用左右方向鍵切換日期">
          <section class="card mt-8">
            <div class="row-between" style="flex-wrap:wrap;gap:8px">
              <div>
                <div class="card-title">${fmtDate(selected)}（${weekday(selected)}）</div>
                <div class="card-sub">${spots.length} 個景點・${members.length} 位旅伴</div>
              </div>
              <div class="row" style="gap:6px">
                <label class="tiny dim" for="day-start">每日開始</label>
                <input class="input" id="day-start" data-change="start" type="time" value="${startValue}"
                       style="width:156px;padding:6px 10px">
              </div>
            </div>

            ${timeline.length
              ? html`<div class="mt-12 spot-list" data-spot-list>
                  ${timeline.map((spot, index) => {
                    const next = timeline[index + 1] ?? null;
                    const leg = next ? legMap.get(legKey(spot.id, next.id)) ?? null : null;
                    return html`
                      <div class="spot" data-spot-id="${spot.id}">
                        <div class="spot-time">
                          ${spot.arriveLabel}
                          ${spot.dayOffset > 0 ? html`<small>+${spot.dayOffset} 日</small>` : ""}
                        </div>
                        <div class="spot-body">
                          <div class="row-between" style="align-items:flex-start">
                            <h4>${spot.name}</h4>
                            <div class="spot-actions">
                              <button class="icon-btn drag-handle" data-drag-handle data-id="${spot.id}" aria-label="長按拖曳排序 ${spot.name}">
                                ${raw(icon("grip", 16))}
                              </button>
                              <button class="icon-btn" data-act="edit" data-id="${spot.id}" aria-label="編輯 ${spot.name}">${raw(icon("edit", 16))}</button>
                              <button class="icon-btn" data-act="del" data-id="${spot.id}" aria-label="刪除 ${spot.name}">${raw(icon("trash", 16))}</button>
                            </div>
                          </div>
                          ${spot.address
                            ? html`<a class="addr" href="${mapsUrl(spot.address)}" target="_blank" rel="noopener">
                                ${raw(icon("pin", 13))}<span>${spot.address}</span>
                              </a>`
                            : html`<div class="tiny dim mt-4">未設定地址</div>`}
                          ${spot.note ? html`<div class="note">${spot.note}</div>` : ""}
                          <div class="tiny dim mt-4">停留 ${spot.dwell} 分・${spot.arriveLabel}–${spot.departLabel}</div>
                        </div>
                      </div>
                      ${next ? legRow(spot, next, leg) : ""}
                    `;
                  })}
                </div>`
              : emptyState("📍", "這天還沒有景點", "點右上角「新增景點」開始安排。")}

            <div class="mt-12">
              ${notice("地圖第一階段只提供地址與 Google Maps 連結，不內嵌地圖。")}
            </div>
          </section>
        </div>
      </main>
      ${bottomNav("schedule", tripId)}
    `;
  },

  mount(ctx) {
    resetDragState();
    scrollSelectedDay();
    bindSwipe(ctx);
    bindSpotDrag(ctx);
  },

  actions: {
    date(ctx, el) {
      setDay(ctx, el.dataset.date);
    },
    "prev-day"(ctx) {
      shiftDay(ctx, -1);
    },
    "next-day"(ctx) {
      shiftDay(ctx, 1);
    },
    add(ctx, el) {
      spotModal({ tripId: ctx.route.tripId, date: el.dataset.date });
    },
    edit(ctx, el) {
      const state = getState();
      const spot = state.db.spots.find((s) => s.id === el.dataset.id);
      if (spot) spotModal({ tripId: ctx.route.tripId, date: spot.date, spot });
    },
    del(ctx, el) {
      const state = getState();
      const spot = state.db.spots.find((s) => s.id === el.dataset.id);
      if (!spot) return;
      confirmDialog({
        title: "刪除景點",
        message: `確定刪除「${spot.name}」？此操作在雛形中會立即生效，相關路段交通也會一併移除。`,
        confirmText: "刪除",
        onConfirm() {
          state.db.spots = state.db.spots.filter((s) => s.id !== spot.id);
          state.db.legs = (state.db.legs ?? []).filter(
            (leg) => leg.fromSpotId !== spot.id && leg.toSpotId !== spot.id
          );
          commit();
          showToast("景點已刪除");
        }
      });
    },
    "add-leg"(ctx, el) {
      const state = getState();
      const { from, to } = el.dataset;
      if (!from || !to || findLeg(state, from, to)) return;
      state.db.legs = state.db.legs ?? [];
      state.db.legs.push({
        id: uid("l"),
        tripId: ctx.route.tripId,
        date: state.ui.schedule.date,
        fromSpotId: from,
        toSpotId: to,
        transport: "走路",
        travelMin: 10
      });
      commit();
      showToast("已新增交通資料", "ok");
    },
    "del-leg"(ctx, el) {
      const state = getState();
      const { from, to } = el.dataset;
      state.db.legs = (state.db.legs ?? []).filter(
        (leg) => !(leg.fromSpotId === from && leg.toSpotId === to)
      );
      commit();
      showToast("交通資料已刪除");
    }
  },

  onchange(ctx, el) {
    const state = getState();
    if (el.dataset.change === "start") {
      const found = state.db.trips.find((t) => t.id === ctx.route.tripId);
      if (!found) return;
      found.dayStarts = found.dayStarts ?? {};
      found.dayStarts[state.ui.schedule.date] = timeToMinutes(el.value);
      commit();
      return;
    }

    if (el.dataset.change === "leg-transport" || el.dataset.change === "leg-travel") {
      const leg = findLeg(state, el.dataset.from, el.dataset.to);
      if (!leg) return;
      if (el.dataset.change === "leg-transport") {
        leg.transport = el.value;
      } else {
        leg.travelMin = Math.max(0, Math.round(Number(el.value) || 0));
      }
      commit();
    }
  }
};
