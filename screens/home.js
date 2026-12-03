// u起分帳_前端重製 — 首頁（旅程清單、建立、加入）

import { html, raw } from "../shared/markup.js";
import { fmtRange, fmtTwd, fmtJpyChi, dayCount, fmtDate } from "../shared/pretty.js";
import { topbar } from "../widgets/chrome.js";
import { icon } from "../widgets/glyphs.js";
import { openModal } from "../widgets/modal.js";
import { showToast } from "../widgets/snack.js";
import { commit, getState } from "../engine/store.js";
import { navigate } from "../engine/routes.js";
import { tripSummary } from "../model/settle.js";
import { INVITE_CODES, uid } from "../gateway/stub.js";

const STATUS = {
  active: { label: "進行中", cls: "ok", order: 0 },
  planning: { label: "規劃中", cls: "accent", order: 1 },
  finished: { label: "已結束", cls: "", order: 2 },
  archived: { label: "已封存", cls: "", order: 3 }
};

function todayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function statusOf(trip) {
  if (trip.status === "archived") return STATUS.archived;
  const iso = todayIso();
  if (trip.endDate && iso > trip.endDate) return STATUS.finished;
  if (trip.startDate && iso < trip.startDate) return STATUS.planning;
  if (trip.status === "planning") return STATUS.planning;
  return STATUS.active;
}

function sortTrips(trips) {
  return [...trips].sort((a, b) => {
    const sa = statusOf(a).order;
    const sb = statusOf(b).order;
    if (sa !== sb) return sa - sb;
    return (b.startDate ?? "").localeCompare(a.startDate ?? "");
  });
}

function tripCard(trip, summary, memberCount) {
  const status = statusOf(trip);
  return html`
    <a class="trip-card" href="#/trip/${trip.id}">
      <div class="trip-card-top">
        <div class="grow">
          <h3>${trip.name}</h3>
          <div class="meta">${trip.country || "未設定地區"}・${fmtRange(trip.startDate, trip.endDate)}</div>
        </div>
        <span class="pill ${status.cls}">${status.label}</span>
      </div>
      <div class="trip-card-foot">
        <div class="row" style="gap:6px">
          <span class="pill">${memberCount} 位旅伴</span>
          <span class="pill">${dayCount(trip.startDate, trip.endDate)} 天</span>
        </div>
        <div class="money num">
          ${fmtJpyChi(summary.totalChi)}
          <small>${fmtTwd(summary.totalTwd)}・${summary.count} 筆</small>
        </div>
      </div>
    </a>
  `;
}

function createTripModal() {
  openModal({
    title: "建立旅程",
    subtitle: "建立後會直接進入旅程總覽",
    confirmText: "建立旅程",
    body: html`
      <div class="field">
        <label for="nt-name">旅程名稱</label>
        <input class="input" id="nt-name" name="name" placeholder="例如：京都・大阪慢旅" maxlength="40" required>
      </div>
      <div class="field">
        <label for="nt-country">國家／地區</label>
        <input class="input" id="nt-country" name="country" placeholder="例如：日本・關西" maxlength="30">
      </div>
      <div class="form-grid cols-2">
        <div class="field">
          <label for="nt-start">開始日期</label>
          <input class="input" id="nt-start" name="start" type="date" required>
        </div>
        <div class="field">
          <label for="nt-end">結束日期</label>
          <input class="input" id="nt-end" name="end" type="date" required>
        </div>
      </div>
      <div class="field">
        <label for="nt-currency">旅程幣別</label>
        <select class="select" id="nt-currency" name="currency">
          <option value="JPY" selected>JPY・日圓（預設）</option>
          <option value="TWD">TWD・台幣</option>
        </select>
      </div>
      <div class="field">
        <label for="nt-cover">封面（暫定：以顏色區分）</label>
        <select class="select" id="nt-cover" name="cover">
          <option value="0">森林綠</option>
          <option value="1">暮色藍</option>
          <option value="2">暖陽橘</option>
        </select>
      </div>
      <p class="err" data-error hidden></p>
    `,
    onConfirm(form) {
      const data = new FormData(form);
      const name = String(data.get("name") ?? "").trim();
      const start = String(data.get("start") ?? "");
      const end = String(data.get("end") ?? "");
      const error = form.querySelector("[data-error]");

      if (!name) {
        error.hidden = false;
        error.textContent = "請輸入旅程名稱";
        form.querySelector("#nt-name").focus();
        return false;
      }
      if (!start || !end || end < start) {
        error.hidden = false;
        error.textContent = "結束日期不可早於開始日期";
        form.querySelector("#nt-end").focus();
        return false;
      }

      const state = getState();
      const tripId = uid("t");
      const memberId = uid("m");
      const nowIso = new Date().toISOString();

      state.db.trips.push({
        id: tripId,
        name,
        country: String(data.get("country") ?? "").trim(),
        startDate: start,
        endDate: end,
        currency: String(data.get("currency") ?? "JPY"),
        status: "planning",
        inviteCode: `TRIP-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        cover: Number(data.get("cover") ?? 0),
        createdAt: nowIso
      });
      state.db.members.push({
        id: memberId,
        tripId,
        nickname: "阿宏",
        role: "primary_manager",
        joinedAt: nowIso,
        status: "active"
      });
      commit();
      showToast(`已建立「${name}」`, "ok");
      navigate("trip", { tripId });
    }
  });
}

function joinTripModal() {
  openModal({
    title: "加入旅程",
    subtitle: "首次加入只需正確邀請碼",
    confirmText: "加入",
    body: html`
      <div class="field">
        <label for="nj-code">邀請碼</label>
        <input class="input" id="nj-code" name="code" placeholder="例如：KYOTO-26" autocomplete="off" required>
        <span class="hint">示範邀請碼：KYOTO-26、TOKYO-25</span>
      </div>
      <div class="field">
        <label for="nj-nick">你的暱稱</label>
        <input class="input" id="nj-nick" name="nickname" placeholder="旅程中顯示的名字" maxlength="12" required>
      </div>
      <p class="err" data-error hidden></p>
    `,
    onConfirm(form) {
      const data = new FormData(form);
      const code = String(data.get("code") ?? "").trim().toUpperCase();
      const nickname = String(data.get("nickname") ?? "").trim();
      const error = form.querySelector("[data-error]");
      const state = getState();

      const tripId =
        Object.keys(INVITE_CODES).find((id) => INVITE_CODES[id] === code) ??
        state.db.trips.find((trip) => String(trip.inviteCode ?? "").toUpperCase() === code)?.id;
      if (!tripId) {
        error.hidden = false;
        error.textContent = "邀請碼不正確或已失效";
        return false;
      }
      if (!nickname) {
        error.hidden = false;
        error.textContent = "請輸入暱稱";
        return false;
      }
      const exists = state.db.members.some(
        (m) => m.tripId === tripId && m.nickname === nickname && m.status !== "exited"
      );
      if (exists) {
        error.hidden = false;
        error.textContent = "這個暱稱在這趟旅程已有人使用";
        return false;
      }
      const exited = state.db.members.find(
        (m) => m.tripId === tripId && m.nickname === nickname && m.status === "exited"
      );
      if (exited) {
        error.hidden = false;
        error.textContent = "此暱稱曾退出這趟旅程，重新加入需由管理者核准";
        return false;
      }

      state.db.members.push({
        id: uid("m"),
        tripId,
        nickname,
        role: "traveller",
        joinedAt: new Date().toISOString(),
        status: "active"
      });
      commit();
      showToast(`已加入旅程，歡迎 ${nickname}`, "ok");
      navigate("trip", { tripId });
    }
  });
}

export const home = {
  render() {
    const { db } = getState();
    const trips = sortTrips(db.trips);
    const cards = trips.map((trip) => {
      const members = db.members.filter((m) => m.tripId === trip.id);
      const expenses = db.expenses.filter((e) => e.tripId === trip.id);
      const summary = tripSummary(trip, members, expenses);
      return tripCard(trip, summary, members.filter((m) => m.status !== "exited").length);
    });

    return html`
      ${topbar()}
      <main class="page" id="main">
        <section class="hero">
          <div class="hero-kicker">TRIP LEDGER</div>
          <h1>下一趟旅行，<br>分帳不再頭痛。</h1>
          <p>建立旅程、隨手記帳、行程與結算都在同一個地方。目前為可操作雛形，資料為示範內容。</p>
          <div class="hero-actions">
            <button class="btn solid" data-act="create">${raw(icon("plus"))}建立旅程</button>
            <button class="btn" data-act="join">${raw(icon("users"))}加入旅程</button>
          </div>
        </section>

        <div class="row-between mt-24" style="margin-bottom:10px">
          <h2 class="card-title">我的旅程</h2>
          <span class="pill">${trips.length} 趟</span>
        </div>

        ${trips.length
          ? html`<div class="trip-list stack">${cards}</div>`
          : html`<div class="card"><div class="empty"><div class="emoji">🧳</div><strong>還沒有旅程</strong><p>建立第一趟旅程，或使用邀請碼加入。</p></div></div>`}

        <p class="tiny dim mt-24" style="text-align:center">
          示範資料儲存在此瀏覽器本機，不會連線 Google Sheets／GAS。
        </p>
      </main>
    `;
  },

  actions: {
    create: () => createTripModal(),
    join: () => joinTripModal()
  }
};
