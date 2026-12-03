// u起分帳_前端重製 — 行程（日期列、景點時間軸、交通）

import { html, raw } from "../shared/markup.js";
import { fmtDate, weekday } from "../shared/pretty.js";
import { topbar, bottomNav, emptyState, notice } from "../widgets/chrome.js";
import { icon } from "../widgets/glyphs.js";
import { openModal, confirmDialog } from "../widgets/modal.js";
import { showToast } from "../widgets/snack.js";
import { commit, getState, tripMembers, tripSpots } from "../engine/store.js";
import { dateRange, computeTimeline, TRANSPORT_MODES } from "../model/schedule.js";
import { uid } from "../gateway/stub.js";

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
      <div class="form-grid cols-2">
        <div class="field">
          <label for="ns-dwell">停留時間（分鐘）</label>
          <input class="input" id="ns-dwell" name="dwell" type="number" inputmode="numeric" min="0" max="600" step="5" value="${spot?.dwell ?? 60}">
        </div>
        <div class="field">
          <label for="ns-transport">前往下一站的交通</label>
          <select class="select" id="ns-transport" name="transport">
            ${TRANSPORT_MODES.map((mode) => html`
              <option value="${mode}" ${spot?.transport === mode ? raw("selected") : ""}>${mode}</option>
            `)}
          </select>
        </div>
      </div>
      <div class="field">
        <label for="ns-travel">交通時間（分鐘）</label>
        <input class="input" id="ns-travel" name="travel" type="number" inputmode="numeric" min="0" max="600" step="5" value="${spot?.travelMin ?? 15}">
      </div>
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
      const travelMin = Math.max(0, Math.round(Number(data.get("travel")) || 0));
      const transport = String(data.get("transport") ?? "走路");
      const address = String(data.get("address") ?? "").trim();
      const note = String(data.get("note") ?? "").trim();

      if (editing) {
        Object.assign(spot, { name, address, note, dwell, transport, travelMin });
      } else {
        const sameDay = state.db.spots.filter((s) => s.tripId === tripId && s.date === date);
        state.db.spots.push({
          id: uid("s"),
          tripId,
          date,
          order: sameDay.length,
          name,
          address,
          note,
          dwell,
          transport,
          travelMin
        });
      }
      commit();
      showToast(editing ? "景點已更新" : "已新增景點", "ok");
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
    const days = dateRange(found.startDate, found.endDate);
    const stored = state.ui.schedule.date;
    const selected = days.includes(stored) ? stored : days[0] ?? found.startDate;
    state.ui.schedule.date = selected;

    const spots = tripSpots(tripId).filter((s) => s.date === selected);
    const startMinutes = startMinutesOf(found, selected);
    const timeline = computeTimeline(spots, startMinutes);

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
            ? html`<div class="mt-12">
                ${timeline.map((spot, index) => html`
                  <div class="spot">
                    <div class="spot-time">
                      ${spot.arriveLabel}
                      ${spot.dayOffset > 0 ? html`<small>+${spot.dayOffset} 日</small>` : ""}
                    </div>
                    <div class="spot-body">
                      <div class="row-between" style="align-items:flex-start">
                        <h4>${spot.name}</h4>
                        <div class="spot-actions">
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
                  ${index < timeline.length - 1
                    ? html`<div class="transport-row">
                        ${raw(icon("right", 14))}
                        <select data-change="transport" data-id="${spot.id}" aria-label="交通方式">
                          ${TRANSPORT_MODES.map((mode) => html`
                            <option value="${mode}" ${spot.transport === mode ? raw("selected") : ""}>${mode}</option>
                          `)}
                        </select>
                        <span class="t-time">
                          <input data-change="travel" data-id="${spot.id}" type="number" inputmode="numeric"
                                 min="0" max="600" step="5" value="${spot.travelMin}" aria-label="交通時間分鐘"> 分
                        </span>
                      </div>`
                    : ""}
                `)}
              </div>`
            : emptyState("📍", "這天還沒有景點", "點右上角「新增景點」開始安排。")}

          <div class="mt-12">
            ${notice("地圖第一階段只提供地址與 Google Maps 連結，不內嵌地圖。")}
          </div>
        </section>
      </main>
      ${bottomNav("schedule", tripId)}
    `;
  },

  actions: {
    date(ctx, el) {
      const date = el.dataset.date;
      getState().ui.schedule.date = date;
      commit({ persist: false });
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
        message: `確定刪除「${spot.name}」？此操作在雛形中會立即生效。`,
        confirmText: "刪除",
        onConfirm() {
          state.db.spots = state.db.spots.filter((s) => s.id !== spot.id);
          commit();
          showToast("景點已刪除");
        }
      });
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
    const spot = state.db.spots.find((s) => s.id === el.dataset.id);
    if (!spot) return;
    if (el.dataset.change === "transport") {
      spot.transport = el.value;
    } else if (el.dataset.change === "travel") {
      spot.travelMin = Math.max(0, Math.round(Number(el.value) || 0));
    }
    commit();
  }
};
