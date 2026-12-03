// u起分帳_前端重製 — 旅程總覽

import { html, raw } from "../shared/markup.js";
import {
  fmtDate, fmtDateLong, fmtJpyChi, fmtTwd, fmtRange, dayCount, weekday, pct
} from "../shared/pretty.js";
import { topbar, bottomNav, avatar, emptyState } from "../widgets/chrome.js";
import { icon } from "../widgets/glyphs.js";
import { getState, tripMembers, tripExpenses, tripSpots } from "../engine/store.js";
import { tripSummary } from "../model/settle.js";
import { CATEGORY_ICON, CATEGORY_LABEL, computeExpense } from "../model/expense.js";
import { dateRange } from "../model/schedule.js";

function dayInfo(trip) {
  const total = dayCount(trip.startDate, trip.endDate);
  const today = new Date();
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  if (iso < trip.startDate) return { text: `還有 ${Math.max(1, Math.ceil((new Date(trip.startDate) - today) / 86400000))} 天出發`, total };
  if (iso > trip.endDate) return { text: "旅程已結束", total };
  const index = dateRange(trip.startDate, trip.endDate).indexOf(iso);
  return { text: `第 ${index + 1} 天 / 共 ${total} 天`, total };
}

export const trip = {
  render(ctx) {
    const { tripId } = ctx.route;
    const state = getState();
    const found = state.db.trips.find((t) => t.id === tripId);
    if (!found) {
      return html`${topbar({ back: "#/home" })}<main class="page"><div class="card">${emptyState("🧭", "找不到旅程", "請回首頁重新選擇。")}</div></main>`;
    }

    const members = tripMembers(tripId);
    const activeMembers = members.filter((m) => m.status !== "exited");
    const expenses = tripExpenses(tripId);
    const summary = tripSummary(found, members, expenses);
    const me = activeMembers.find((m) => m.role === "primary_manager") ?? activeMembers[0];
    const myBalance = summary.balances.find((b) => b.memberId === me?.id);
    const spots = tripSpots(tripId);
    const days = dateRange(found.startDate, found.endDate);
    const info = dayInfo(found);

    const todayIso = new Date().toISOString().slice(0, 10);
    const focusDate = days.includes(todayIso) ? todayIso : days[0];
    const daySpots = spots.filter((s) => s.date === focusDate);
    const dayIndex = days.indexOf(focusDate) + 1;

    return html`
      ${topbar({ title: found.name, subtitle: found.country || "旅程", back: "#/home", tripId })}
      <main class="page" id="main">
        <div class="overview-grid">
          <div class="stack">
            <section class="trip-banner">
              <div class="banner-row">
                <div class="grow">
                  <span class="pill accent">${info.text}</span>
                  <h1 class="mt-8">${found.name}</h1>
                  <div class="meta">${found.country || "未設定地區"}・${fmtDateLong(found.startDate)} – ${fmtDate(found.endDate)}</div>
                </div>
                <a class="btn btn-primary" href="#/trip/${tripId}/expense/new">
                  ${raw(icon("plus"))}新增支出
                </a>
              </div>
              <div class="member-chips mt-12">
                ${activeMembers.map((m) => html`
                  <span class="member-chip">${avatar(m.nickname)}${m.nickname}${m.role === "primary_manager" ? "・管理" : ""}</span>
                `)}
              </div>
            </section>

            <div class="grid grid-2 stat-4">
              <div class="hero-stat">
                <small>旅程總花費</small>
                <div class="big num">${fmtJpyChi(summary.totalChi)}</div>
                <div class="twd num">${fmtTwd(summary.totalTwd)}・${summary.count} 筆</div>
              </div>
              <div class="hero-stat">
                <small>我的花費${me ? `（${me.nickname}）` : ""}</small>
                <div class="big num">${fmtTwd(myBalance?.owed ?? 0)}</div>
                <div class="twd">依目前分攤結果</div>
              </div>
              <div class="hero-stat">
                <small>共同支出</small>
                <div class="big num">${fmtTwd(summary.sharedTwd)}</div>
                <div class="twd">平均／自訂／依品項</div>
              </div>
              <div class="hero-stat">
                <small>各付各的</small>
                <div class="big num">${fmtTwd(summary.personalTwd)}</div>
                <div class="twd">個人費用</div>
              </div>
            </div>

            <section class="card">
              <div class="card-head">
                <div>
                  <div class="card-title">最近支出</div>
                  <div class="card-sub">依消費日期排序，點擊可編輯</div>
                </div>
                <a class="btn btn-ghost btn-sm" href="#/trip/${tripId}/ledger">全部</a>
              </div>
              ${summary.recent.length
                ? html`<div class="list">
                    ${summary.recent.map((expense) => {
                      const payer = activeMembers.find((m) => m.id === expense.payments?.[0]?.memberId);
                      const computed = computeExpense(expense, activeMembers);
                      return html`
                        <a class="list-row" href="#/trip/${tripId}/expense/${expense.id}">
                          <span class="avatar">${CATEGORY_ICON[expense.category] ?? "📦"}</span>
                          <span class="list-main">
                            <span class="list-title">${expense.title}</span>
                            <span class="list-meta">${fmtDate(expense.date)}・${CATEGORY_LABEL[expense.category] ?? "其他"}・${payer ? payer.nickname : "—"} 付款</span>
                          </span>
                          <span class="list-end">
                            <span class="list-amount num">${fmtJpyChi(computed.finalChi)}</span>
                            <span class="list-amount-sub">${expense.splitMode === "personal" ? "個人" : "共同"}</span>
                          </span>
                        </a>
                      `;
                    })}
                  </div>`
                : emptyState("🧾", "還沒有支出", "點右上角「新增支出」開始記帳。")}
            </section>
          </div>

          <aside class="overview-side">
            <section class="card">
              <div class="card-head">
                <div class="card-title">未結清</div>
                <span class="pill ${summary.unsettled > 0 ? "warn" : "ok"}">${summary.unsettled > 0 ? "待處理" : "已平衡"}</span>
              </div>
              <div class="row-between" style="align-items:flex-end">
                <div>
                  <div class="big num" style="font-size:1.5rem;font-weight:800;letter-spacing:-.03em">${fmtTwd(summary.unsettled)}</div>
                  <div class="tiny dim">應收 ${fmtTwd(summary.receivable)}・應付 ${fmtTwd(summary.payable)}</div>
                </div>
                <a class="btn btn-ghost btn-sm" href="#/trip/${tripId}/settle">查看結算</a>
              </div>
              <div class="mt-12 stack-sm">
                ${summary.balances.map((row) => {
                  const member = activeMembers.find((m) => m.id === row.memberId);
                  return html`
                    <div class="row" style="font-size:.82rem">
                      ${avatar(member?.nickname ?? "?", "sm")}
                      <span class="grow">${member?.nickname ?? "—"}</span>
                      <span class="num ${row.balance > 0 ? "pos" : row.balance < 0 ? "neg" : "dim"}" style="font-weight:700">
                        ${row.balance === 0 ? "已結清" : `${row.balance > 0 ? "應收" : "應付"} ${fmtTwd(Math.abs(row.balance))}`}
                      </span>
                    </div>
                  `;
                })}
              </div>
            </section>

            <section class="card">
              <div class="card-head">
                <div>
                  <div class="card-title">每日行程摘要</div>
                  <div class="card-sub">${dayIndex ? `第 ${dayIndex} 天・${fmtDate(focusDate)}（${weekday(focusDate)}）` : "尚未設定日期"}</div>
                </div>
                <a class="btn btn-ghost btn-sm" href="#/trip/${tripId}/schedule">行程</a>
              </div>
              ${daySpots.length
                ? html`<div class="stack-sm">
                    ${daySpots.slice(0, 3).map((spot, index) => html`
                      <div class="row" style="font-size:.82rem">
                        <span class="pill accent" style="min-width:24px;justify-content:center">${index + 1}</span>
                        <span class="grow break">${spot.name}</span>
                        <span class="tiny dim nowrap">${spot.dwell} 分</span>
                      </div>
                    `)}
                    ${daySpots.length > 3 ? html`<div class="tiny dim">還有 ${daySpots.length - 3} 個景點</div>` : ""}
                  </div>`
                : html`<p class="small muted">這天還沒有安排景點。</p>`}
            </section>

            <section class="card">
              <div class="card-title">分類占比</div>
              <div class="mt-8">
                ${Object.entries(summary.categories).length
                  ? Object.entries(summary.categories)
                      .sort((a, b) => b[1] - a[1])
                      .slice(0, 4)
                      .map(([key, value]) => html`
                        <div class="cat-row">
                          <div class="cat-top">
                            <span>${CATEGORY_ICON[key] ?? "📦"} ${CATEGORY_LABEL[key] ?? "其他"}</span>
                            <span class="v">${fmtTwd(value)}</span>
                            <span class="pct">${pct(value, summary.totalTwd)}%</span>
                          </div>
                          <div class="bar"><i style="width:${pct(value, summary.totalTwd)}%"></i></div>
                        </div>
                      `)
                  : html`<p class="small muted">尚無資料。</p>`}
              </div>
            </section>
          </aside>
        </div>
      </main>
      ${bottomNav("trip", tripId)}
    `;
  }
};
