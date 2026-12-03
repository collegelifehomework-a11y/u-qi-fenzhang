// u起分帳_前端重製 — 結算（模擬結果，正式計算由 GAS）

import { html, raw } from "../shared/markup.js";
import { fmtJpyChi, fmtTwd, pct } from "../shared/pretty.js";
import { topbar, bottomNav, avatar, notice, emptyState } from "../widgets/chrome.js";
import { icon } from "../widgets/glyphs.js";
import { getState, tripMembers, tripExpenses } from "../engine/store.js";
import { tripSummary, suggestTransfers } from "../model/settle.js";
import { CATEGORY_ICON, CATEGORY_LABEL } from "../model/expense.js";

export const settle = {
  render(ctx) {
    const { tripId } = ctx.route;
    const state = getState();
    const trip = state.db.trips.find((t) => t.id === tripId);
    if (!trip) {
      return html`${topbar({ back: "#/home" })}<main class="page"><div class="card">${emptyState("🧭", "找不到旅程", "請回首頁重新選擇。")}</div></main>`;
    }

    const members = tripMembers(tripId);
    const active = members.filter((m) => m.status !== "exited");
    const summary = tripSummary(trip, members, tripExpenses(tripId));
    const byId = new Map(active.map((m) => [m.id, m]));
    const transfers = suggestTransfers(summary.balances);

    return html`
      ${topbar({ title: trip.name, subtitle: "結算", back: "#/home", tripId })}
      <main class="page" id="main">
        <div class="page-kicker">SETTLEMENT</div>
        <h1 class="page-title">結算</h1>
        <p class="page-sub">依目前支出與分攤結果試算，正式結算由 GAS 後端計算。</p>

        <div class="grid settle-hero mt-16">
          <div class="hero-stat">
            <small>總支出（台幣）</small>
            <div class="big num">${fmtTwd(summary.totalTwd)}</div>
            <div class="twd">${summary.count} 筆・${fmtJpyChi(summary.totalChi)}</div>
          </div>
          <div class="hero-stat">
            <small>應收合計</small>
            <div class="big num pos">${fmtTwd(summary.receivable)}</div>
            <div class="twd">墊付較多的人</div>
          </div>
          <div class="hero-stat">
            <small>未結清</small>
            <div class="big num ${summary.unsettled > 0 ? "neg" : "pos"}">${fmtTwd(summary.unsettled)}</div>
            <div class="twd">應付 ${fmtTwd(summary.payable)}</div>
          </div>
        </div>

        <div class="settle-grid mt-16">
          <section class="card">
            <div class="card-head">
              <div>
                <div class="card-title">每人應付／應收</div>
                <div class="card-sub">有效墊付（已扣回饋）− 應分攤（已折回饋）</div>
              </div>
              <span class="pill">${active.length} 人</span>
            </div>
            <div>
              ${summary.balances.map((row) => {
                const member = byId.get(row.memberId);
                const status = row.balance > 0 ? "應收" : row.balance < 0 ? "應付" : "已結清";
                return html`
                  <div class="balance-row">
                    ${avatar(member?.nickname ?? "?", "sm")}
                    <div class="grow" style="min-width:0">
                      <div style="font-size:.88rem;font-weight:650">${member?.nickname ?? "—"}</div>
                      <div class="tiny dim">已付 ${fmtTwd(row.paid)}・應分攤 ${fmtTwd(row.owed)}</div>
                    </div>
                    <div class="b-val ${row.balance > 0 ? "pos" : row.balance < 0 ? "neg" : "dim"}">
                      ${row.balance === 0 ? "NT$0" : fmtTwd(Math.abs(row.balance))}
                      <small>${status}</small>
                    </div>
                  </div>
                `;
              })}
            </div>
          </section>

          <section class="card">
            <div class="card-head">
              <div>
                <div class="card-title">支出分類統計</div>
                <div class="card-sub">依台幣金額計算占比</div>
              </div>
              <span class="pill">${Object.keys(summary.categories).length} 類</span>
            </div>
            ${Object.keys(summary.categories).length
              ? Object.entries(summary.categories)
                  .sort((a, b) => b[1] - a[1])
                  .map(([key, value]) => html`
                    <div class="cat-row">
                      <div class="cat-top">
                        <span>${CATEGORY_ICON[key] ?? "📦"} ${CATEGORY_LABEL[key] ?? "其他"}</span>
                        <span class="v num">${fmtTwd(value)}</span>
                        <span class="pct num">${pct(value, summary.totalTwd)}%</span>
                      </div>
                      <div class="bar"><i style="width:${pct(value, summary.totalTwd)}%"></i></div>
                    </div>
                  `)
              : html`<p class="small muted">尚無支出資料。</p>`}
          </section>

          <section class="card">
            <div class="card-head">
              <div>
                <div class="card-title">建議還款</div>
                <div class="card-sub">貪婪配對・僅供雛形示範</div>
              </div>
              <span class="pill warn">暫定</span>
            </div>
            ${transfers.length
              ? html`<div class="stack-sm">
                  ${transfers.map((transfer) => html`
                    <div class="row" style="font-size:.84rem;padding:7px 0;border-top:1px solid var(--line)">
                      <span class="grow">${byId.get(transfer.from)?.nickname ?? "—"}</span>
                      <span class="tiny dim">→</span>
                      <span class="grow">${byId.get(transfer.to)?.nickname ?? "—"}</span>
                      <span class="num strong">${fmtTwd(transfer.amount)}</span>
                    </div>
                  `)}
                </div>`
              : html`<p class="small muted">目前沒有需要轉帳的差額。</p>`}
          </section>

          <section class="card">
            <div class="card-title">結算規則（本階段）</div>
            <ul class="stack-sm mt-8 small muted">
              <li>・應付／應收以台幣整數顯示。</li>
              <li>・「已付」為扣除現金回饋後的有效墊付。</li>
              <li>・日圓分攤以 0.1 日圓為最小單位，尾差依最大餘數法分配。</li>
              <li>・回饋僅支援「按比例」與「全歸刷卡人」。</li>
              <li>・正式版會加入付款確認、部分付款、退款與爭議狀態。</li>
            </ul>
            <div class="mt-12">${notice("這是模擬試算，尚未實作正式結算與付款狀態機。")}</div>
          </section>
        </div>
      </main>
      ${bottomNav("settle", tripId)}
    `;
  }
};
