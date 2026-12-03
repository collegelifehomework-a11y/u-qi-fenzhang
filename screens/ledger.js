// u起分帳_前端重製 — 記帳清單

import { html, raw } from "../shared/markup.js";
import { fmtDate, fmtJpyChi, fmtTwd, weekday } from "../shared/pretty.js";
import { topbar, bottomNav, emptyState } from "../widgets/chrome.js";
import { icon } from "../widgets/glyphs.js";
import { getState, tripMembers, tripExpenses, commit } from "../engine/store.js";
import { CATEGORY_ICON, CATEGORY_LABEL, computeExpense } from "../model/expense.js";
import { SPLIT_LABEL } from "../model/split.js";
import { dateRange } from "../model/schedule.js";
import { tripSummary } from "../model/settle.js";

function matches(expense, query, members) {
  if (!query) return true;
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const payer = members.find((m) => m.id === expense.payments?.[0]?.memberId)?.nickname ?? "";
  const haystack = [
    expense.title,
    CATEGORY_LABEL[expense.category] ?? "",
    payer,
    ...(expense.items ?? []).map((item) => item.name)
  ].join(" ").toLowerCase();
  return haystack.includes(q);
}

export const ledger = {
  render(ctx) {
    const { tripId } = ctx.route;
    const state = getState();
    const found = state.db.trips.find((t) => t.id === tripId);
    if (!found) {
      return html`${topbar({ back: "#/home" })}<main class="page"><div class="card">${emptyState("🧭", "找不到旅程", "請回首頁重新選擇。")}</div></main>`;
    }

    const members = tripMembers(tripId).filter((m) => m.status !== "exited");
    const all = tripExpenses(tripId);
    const ui = state.ui.ledger;
    const days = dateRange(found.startDate, found.endDate);
    const summary = tripSummary(found, members, all);

    const filtered = all
      .filter((expense) => (ui.date === "all" ? true : expense.date === ui.date))
      .filter((expense) => matches(expense, ui.q, members));

    const groups = new Map();
    for (const expense of filtered) {
      if (!groups.has(expense.date)) groups.set(expense.date, []);
      groups.get(expense.date).push(expense);
    }

    const dates = [...groups.keys()].sort((a, b) => (ui.sort === "desc" ? b.localeCompare(a) : a.localeCompare(b)));

    const rowsFor = (date) => {
      const rows = groups.get(date) ?? [];
      return [...rows].sort((a, b) =>
        ui.sort === "desc"
          ? (b.createdAt ?? "").localeCompare(a.createdAt ?? "")
          : (a.createdAt ?? "").localeCompare(b.createdAt ?? "")
      );
    };

    return html`
      ${topbar({ title: found.name, subtitle: "記帳", back: "#/home", tripId })}
      <main class="page" id="main">
        <div class="row-between" style="margin-bottom:12px">
          <div>
            <div class="page-kicker">LEDGER</div>
            <h1 class="page-title">記帳</h1>
          </div>
          <a class="btn btn-primary" href="#/trip/${tripId}/expense/new">${raw(icon("plus"))}新增</a>
        </div>

        <div class="toolbar">
          <div class="search-wrap">
            ${raw(icon("search"))}
            <input class="input" id="ledger-q" data-input="search" value="${ui.q}" placeholder="搜尋支出、品項、付款人" aria-label="搜尋支出">
          </div>
          <select class="select" data-change="date" aria-label="日期篩選" style="flex:0 1 160px">
            <option value="all" ${ui.date === "all" ? raw("selected") : ""}>全部日期</option>
            ${days.map((date) => html`
              <option value="${date}" ${ui.date === date ? raw("selected") : ""}>${fmtDate(date)}（${weekday(date)}）</option>
            `)}
          </select>
          <button class="btn btn-ghost" data-act="sort" aria-label="切換排序">
            ${raw(icon("refresh", 17))}${ui.sort === "desc" ? "新到舊" : "舊到新"}
          </button>
        </div>

        <div class="ledger-grid mt-16">
          <div>
            ${dates.length
              ? dates.map((date) => {
                  const rows = rowsFor(date);
                  const collapsed = Boolean(ui.collapsed[date]);
                  const totalChi = rows
                    .filter((e) => e.status === "active")
                    .reduce((sum, e) => sum + computeExpense(e, members).finalChi, 0);
                  return html`
                    <section class="date-group">
                      <button class="date-head ${collapsed ? "closed" : ""}" data-act="collapse" data-date="${date}" aria-expanded="${collapsed ? "false" : "true"}">
                        <span class="chev">${raw(icon("down"))}</span>
                        <span class="d-label">${fmtDate(date)}・${weekday(date)}</span>
                        <span class="pill">${rows.length} 筆</span>
                        <span class="d-sum num">${fmtJpyChi(totalChi)}</span>
                      </button>
                      ${collapsed ? "" : html`
                        <div class="card flush">
                          ${rows.map((expense) => {
                            const payer = members.find((m) => m.id === expense.payments?.[0]?.memberId);
                            const computed = computeExpense(expense, members);
                            const cancelled = expense.status === "cancelled";
                            return html`
                              <a class="list-row expense-row ${cancelled ? "cancelled" : ""}"
                                 href="#/trip/${tripId}/expense/${expense.id}">
                                <span class="cat-dot">${CATEGORY_ICON[expense.category] ?? "📦"}</span>
                                <span class="list-main">
                                  <span class="list-title">${expense.title}${cancelled ? html` <span class="pill danger">已取消</span>` : ""}</span>
                                  <span class="list-meta">
                                    ${CATEGORY_LABEL[expense.category] ?? "其他"}・${payer?.nickname ?? "—"} 付款・${SPLIT_LABEL[expense.splitMode] ?? ""}
                                  </span>
                                  <span class="list-meta tiny dim">最後修改：${expense.updatedBy ?? "—"}</span>
                                </span>
                                <span class="list-end">
                                  <span class="list-amount num">${fmtJpyChi(computed.finalChi)}</span>
                                  <span class="list-amount-sub num">${fmtTwd(computed.anchorTwd)}</span>
                                </span>
                              </a>
                            `;
                          })}
                        </div>
                      `}
                    </section>
                  `;
                })
              : html`<div class="card">${emptyState("🔍", "沒有符合的支出", "試試其他關鍵字或清除日期篩選。")}</div>`}
          </div>

          <aside class="stack">
            <section class="card">
              <div class="card-title">本期統計</div>
              <div class="mt-8 stack-sm">
                <div class="row-between"><span class="small muted">總花費</span><span class="strong num">${fmtJpyChi(summary.totalChi)}</span></div>
                <div class="row-between"><span class="small muted">台幣估算</span><span class="strong num">${fmtTwd(summary.totalTwd)}</span></div>
                <div class="row-between"><span class="small muted">有效筆數</span><span class="strong num">${summary.count} 筆</span></div>
                <div class="row-between"><span class="small muted">已取消</span><span class="strong num">${all.filter((e) => e.status === "cancelled").length} 筆</span></div>
              </div>
              <hr class="hr mt-12">
              <p class="tiny dim mt-8">取消支出會保留紀錄並標記為「已取消」，不列入統計。</p>
            </section>

            <section class="card">
              <div class="card-title">分類小計</div>
              <div class="mt-8">
                ${Object.entries(summary.categories).length
                  ? Object.entries(summary.categories)
                      .sort((a, b) => b[1] - a[1])
                      .map(([key, value]) => html`
                        <div class="row-between" style="padding:5px 0;font-size:.82rem">
                          <span>${CATEGORY_ICON[key] ?? "📦"} ${CATEGORY_LABEL[key] ?? "其他"}</span>
                          <span class="num strong">${fmtTwd(value)}</span>
                        </div>
                      `)
                  : html`<p class="small muted">尚無資料。</p>`}
              </div>
            </section>
          </aside>
        </div>
      </main>
      ${bottomNav("ledger", tripId)}
    `;
  },

  actions: {
    sort() {
      const ui = getState().ui.ledger;
      ui.sort = ui.sort === "desc" ? "asc" : "desc";
      commit({ persist: false });
    },
    collapse(ctx, el) {
      const ui = getState().ui.ledger;
      const date = el.dataset.date;
      ui.collapsed[date] = !ui.collapsed[date];
      commit({ persist: false });
    }
  },

  oninput(ctx, el) {
    if (el.dataset.input !== "search") return;
    const ui = getState().ui.ledger;
    ui.q = el.value;
    commit({ persist: false });
    const input = document.getElementById("ledger-q");
    if (input) {
      input.focus();
      const length = input.value.length;
      input.setSelectionRange(length, length);
    }
  },

  onchange(ctx, el) {
    if (el.dataset.change !== "date") return;
    const ui = getState().ui.ledger;
    ui.date = el.value;
    commit({ persist: false });
  }
};
