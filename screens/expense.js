// u起分帳_前端重製 — 新增／編輯支出

import { html, raw } from "../shared/markup.js";
import { fmtJpyChi, fmtTwd } from "../shared/pretty.js";
import { topbar, bottomNav, notice } from "../widgets/chrome.js";
import { icon } from "../widgets/glyphs.js";
import { showToast } from "../widgets/snack.js";
import { confirmDialog } from "../widgets/modal.js";
import { commit, getState, tripMembers, tripExpenses } from "../engine/store.js";
import { navigate } from "../engine/routes.js";
import {
  CATEGORIES, CATEGORY_LABEL, CATEGORY_ICON, computeExpense, validateExpense
} from "../model/expense.js";
import { SPLIT_MODES } from "../model/split.js";
import { uid } from "../gateway/stub.js";

let draft = null;
let draftKey = null;
let expandedItemId = null;
let errors = {};
let discountOpen = false;

const NUMERIC_FIELDS = new Set(["totalAmount", "discount", "reward"]);
const NUMERIC_ITEM_PROPS = new Set(["qty", "unitPrice", "itemDiscount"]);
const NUMERIC_PAY_PROPS = new Set(["jpyAmount", "rate", "actualTwd"]);

function currentMember(members) {
  return members.find((m) => m.role === "primary_manager") ?? members[0];
}

function blankItem() {
  return { id: uid("i"), name: "", qty: 1, unit: "份", unitPrice: "", itemDiscount: 0, note: "", allocations: {} };
}

function makeDraft(trip, members, existing = null) {
  const me = currentMember(members);
  if (existing) {
    return {
      ...existing,
      items: (existing.items ?? []).map((item) => ({ ...item, allocations: { ...(item.allocations ?? {}) } })),
      payments: (existing.payments ?? []).map((payment) => ({ ...payment })),
      customChi: { ...(existing.customChi ?? {}) }
    };
  }
  return {
    id: null,
    tripId: trip.id,
    title: "",
    date: new Date().toISOString().slice(0, 10),
    category: "food",
    currency: "JPY",
    mode: "items",
    totalAmount: "",
    items: [blankItem()],
    payments: [{ id: uid("p"), memberId: me?.id ?? "", method: "cash", jpyAmount: "", rate: 0.213, actualTwd: "" }],
    discount: 0,
    reward: 0,
    rewardMode: "proportional",
    splitMode: "average",
    customChi: {},
    note: "",
    status: "active",
    createdBy: me?.id ?? "",
    updatedBy: me?.nickname ?? ""
  };
}

function ensureDraft(ctx) {
  const state = getState();
  const key = `${ctx.route.tripId}:${ctx.route.id}`;
  if (draft && draftKey === key) return;

  const members = tripMembers(ctx.route.tripId);
  const trip = state.db.trips.find((t) => t.id === ctx.route.tripId);
  const existing = ctx.route.id === "new"
    ? null
    : tripExpenses(ctx.route.tripId).find((e) => e.id === ctx.route.id) ?? null;

  draft = makeDraft(trip, members, existing);
  draftKey = key;
  expandedItemId = draft.items[0]?.id ?? null;
  discountOpen = Boolean(existing && ((existing.discount ?? 0) > 0 || (existing.reward ?? 0) > 0));
  errors = {};
}

function errClass(key) {
  return errors[key] ? "invalid" : "";
}

function bindDiscountFold() {
  const fold = document.querySelector('[data-fold="discount"]');
  if (!fold) return;
  fold.open = discountOpen;
  fold.addEventListener("toggle", () => {
    discountOpen = fold.open;
  });
}

function itemNet(item) {
  return Math.max(0, Math.round((Number(item.qty) || 0) * (Number(item.unitPrice) || 0) * 10) - Math.round((Number(item.itemDiscount) || 0) * 10));
}

function summaryHtml(computed, members) {
  const rows = members.map((member) => ({
    member,
    chi: computed.shares[member.id] ?? 0
  }));
  const customCheck = draft.splitMode === "custom"
    ? members.reduce((sum, m) => sum + (Math.round(Number(draft.customChi[m.id]) || 0)), 0) - computed.finalChi
    : 0;

  return html`
    <div class="summary-line"><span class="muted">品項小計</span><span class="v num">${fmtJpyChi(computed.grossChi)}</span></div>
    ${computed.itemDiscountChi > 0
      ? html`<div class="summary-line"><span class="muted">品項折扣</span><span class="v num">−${fmtJpyChi(computed.itemDiscountChi)}</span></div>`
      : ""}
    ${computed.receiptDiscountChi > 0
      ? html`<div class="summary-line"><span class="muted">整筆折扣</span><span class="v num">−${fmtJpyChi(computed.receiptDiscountChi)}</span></div>`
      : ""}
    <div class="summary-line total"><span>最終總額</span><span class="v num">${fmtJpyChi(computed.finalChi)}</span></div>
    <div class="summary-line"><span class="muted">付款合計（台幣）</span><span class="v num">${fmtTwd(computed.anchorTwd)}</span></div>

    <div class="hr mt-8"></div>
    <div class="tiny dim" style="margin:8px 0 6px">分攤預覽（日圓）</div>
    <div class="split-preview">
      ${rows.map(({ member, chi }) => html`
        <div class="sp-row">
          <span class="grow">${member.nickname}</span>
          <span class="v num">${fmtJpyChi(chi)}</span>
        </div>
      `)}
    </div>
    ${draft.splitMode === "custom" && customCheck !== 0
      ? html`<p class="err mt-8">自訂金額與總額相差 ${fmtJpyChi(customCheck)}</p>`
      : ""}
    ${draft.splitMode === "item"
      ? html`<p class="tiny dim mt-8">依品項分攤：請在每個品項內分配數量，合計需等於購買數量。</p>`
      : ""}
  `;
}

function refreshSummary() {
  if (!draft) return;
  const members = tripMembers(draft.tripId).filter((m) => m.status !== "exited");
  const computed = computeExpense(draft, members);

  const box = document.getElementById("summary");
  if (box) box.innerHTML = String(summaryHtml(computed, members));

  for (const item of draft.items ?? []) {
    const net = itemNet(item);
    const el = document.querySelector(`[data-item-sum="${item.id}"]`);
    if (el) el.textContent = fmtJpyChi(net);

    const status = document.getElementById(`alloc-status-${item.id}`);
    if (status) {
      const sum = Object.values(item.allocations ?? {}).reduce((acc, v) => acc + (Number(v) || 0), 0);
      const ok = Math.abs(sum - (Number(item.qty) || 0)) < 0.001;
      status.textContent = `已分配 ${sum} / ${item.qty}`;
      status.className = `tiny ${ok ? "pos" : "neg"}`;
    }
  }
}

function setNumeric(target, key, value) {
  const n = Number(value);
  target[key] = Number.isFinite(n) ? n : 0;
}

function save(ctx) {
  const members = tripMembers(ctx.route.tripId).filter((m) => m.status !== "exited");
  const check = validateExpense(draft, members);
  errors = check.errors;

  if (!check.ok) {
    const first = Object.values(errors)[0];
    showToast(first, "err");
    const form = document.getElementById("expense-form");
    if (form) form.outerHTML = String(renderForm(ctx, members));
    bindDiscountFold();
    document.querySelector(".invalid")?.focus();
    return;
  }

  const state = getState();
  const me = currentMember(members);
  const nowIso = new Date().toISOString();

  if (draft.id) {
    const existing = state.db.expenses.find((e) => e.id === draft.id);
    if (existing) {
      Object.assign(existing, {
        ...draft,
        items: draft.items.map((item) => ({ ...item, allocations: { ...item.allocations } })),
        payments: draft.payments.map((payment) => ({ ...payment })),
        customChi: { ...draft.customChi },
        updatedBy: me?.nickname ?? "—",
        updatedAt: nowIso
      });
    }
  } else {
    state.db.expenses.push({
      ...draft,
      id: uid("e"),
      items: draft.items.map((item) => ({ ...item, allocations: { ...item.allocations } })),
      payments: draft.payments.map((payment) => ({ ...payment })),
      customChi: { ...draft.customChi },
      createdBy: me?.id ?? draft.createdBy,
      createdAt: nowIso,
      updatedBy: me?.nickname ?? "—",
      updatedAt: nowIso,
      status: "active"
    });
  }

  const tripId = draft.tripId;
  draft = null;
  draftKey = null;
  commit();
  navigate("ledger", { tripId });
  showToast("支出已儲存", "ok");
}

function cancelExpense(ctx) {
  const state = getState();
  const existing = state.db.expenses.find((e) => e.id === ctx.route.id);
  if (!existing) return;
  const members = tripMembers(ctx.route.tripId);
  const me = currentMember(members);

  confirmDialog({
    title: "取消這筆支出",
    message: "取消後會保留紀錄並標記為「已取消」，不列入統計。此為軟取消，不會永久刪除。",
    confirmText: "確認取消",
    onConfirm() {
      existing.status = "cancelled";
      existing.updatedBy = me?.nickname ?? "—";
      existing.updatedAt = new Date().toISOString();
      draft.status = "cancelled";
      commit();
      showToast("支出已取消，紀錄已保留");
      navigate("ledger", { tripId: ctx.route.tripId });
    }
  });
}

function restoreExpense(ctx) {
  const state = getState();
  const existing = state.db.expenses.find((e) => e.id === ctx.route.id);
  if (!existing) return;
  existing.status = "active";
  existing.updatedAt = new Date().toISOString();
  draft.status = "active";
  commit();
  showToast("支出已恢復", "ok");
}

function renderItem(item, members, computed) {
  const expanded = expandedItemId === item.id;
  const net = computed.items.find((row) => row.id === item.id)?.netChi ?? itemNet(item);
  const allocSum = Object.values(item.allocations ?? {}).reduce((acc, v) => acc + (Number(v) || 0), 0);
  const allocOk = Math.abs(allocSum - (Number(item.qty) || 0)) < 0.001;

  return html`
    <div class="item-card">
      <div class="item-head" role="button" tabindex="0" data-act="toggle-item" data-id="${item.id}"
           aria-expanded="${expanded ? "true" : "false"}">
        <span class="i-name">${item.name || "未命名品項"}</span>
        <span class="pill">×${item.qty}</span>
        <span class="i-sum num" data-item-sum="${item.id}">${fmtJpyChi(net)}</span>
        <span style="color:var(--ink-3);transform:rotate(${expanded ? 180 : 0}deg)">${raw(icon("down", 16))}</span>
      </div>
      ${expanded
        ? html`<div class="item-body">
            <div class="form-grid cols-2">
              <div class="field" style="grid-column:1/-1">
                <label>品項名稱</label>
                <input class="input" data-item="${item.id}" data-prop="name" value="${item.name}" placeholder="例如：醬油拉麵">
              </div>
              <div class="field">
                <label>數量</label>
                <input class="input" data-item="${item.id}" data-prop="qty" type="number" inputmode="decimal" min="0" step="0.1" value="${item.qty}">
              </div>
              <div class="field">
                <label>單位</label>
                <input class="input" data-item="${item.id}" data-prop="unit" value="${item.unit}" placeholder="碗／份／張">
              </div>
              <div class="field">
                <label>單價（日圓）</label>
                <input class="input" data-item="${item.id}" data-prop="unitPrice" type="number" inputmode="decimal" min="0" step="0.1" value="${item.unitPrice}">
              </div>
              <div class="field">
                <label>品項折扣（日圓）</label>
                <input class="input" data-item="${item.id}" data-prop="itemDiscount" type="number" inputmode="decimal" min="0" step="0.1" value="${item.itemDiscount}">
              </div>
              <div class="field" style="grid-column:1/-1">
                <label>備註</label>
                <input class="input" data-item="${item.id}" data-prop="note" value="${item.note}" placeholder="口味、規格、免費贈品">
              </div>
            </div>

            ${draft.splitMode === "item"
              ? html`<div class="mt-12">
                  <div class="row-between">
                    <span class="field-label">分配數量</span>
                    <span class="tiny ${allocOk ? "pos" : "neg"}" id="alloc-status-${item.id}">已分配 ${allocSum} / ${item.qty}</span>
                  </div>
                  <div class="alloc-grid mt-8">
                    ${members.map((member) => html`
                      <label class="alloc-cell">
                        <span class="avatar">${member.nickname.slice(0, 1)}</span>
                        <span class="grow" style="font-size:.76rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${member.nickname}</span>
                        <input data-alloc="${item.id}" data-member="${member.id}" type="number" inputmode="decimal" min="0" step="0.1"
                               value="${item.allocations?.[member.id] ?? ""}" placeholder="0">
                        <span class="unit">${item.unit || "份"}</span>
                      </label>
                    `)}
                  </div>
                </div>`
              : ""}

            <div class="row-between mt-12">
              <span class="tiny dim">此品項折後 <b class="num">${fmtJpyChi(net)}</b></span>
              <button type="button" class="btn btn-danger btn-sm" data-act="del-item" data-id="${item.id}">
                ${raw(icon("trash", 15))}刪除品項
              </button>
            </div>
          </div>`
        : ""}
    </div>
  `;
}

function renderForm(ctx, members) {
  const trip = getState().db.trips.find((t) => t.id === ctx.route.tripId);
  const computed = computeExpense(draft, members);
  const me = currentMember(members);
  const payment = draft.payments[0] ?? { memberId: me?.id, method: "cash", jpyAmount: "", rate: 0.213, actualTwd: "" };
  const cancelled = draft.status === "cancelled";

  return html`
    <form id="expense-form" data-form="expense" novalidate>
      <div class="stack">
        ${cancelled ? notice("這筆支出已取消，仍保留在紀錄中。可恢復後再編輯。", { warn: true }) : ""}

        <section class="card form-section">
          <div class="card-head">
            <div class="card-title"><span class="step-no">1</span>基本資料</div>
            <span class="pill">${trip?.name ?? ""}</span>
          </div>
          <div class="form-grid cols-2">
            <div class="field" style="grid-column:1/-1">
              <label for="ex-title">支出名稱</label>
              <input class="input ${errClass("title")}" id="ex-title" data-field="title" value="${draft.title}" placeholder="例如：拉麵小路晚餐" maxlength="40">
              ${errors.title ? html`<span class="err">${errors.title}</span>` : ""}
            </div>
            <div class="field">
              <label for="ex-date">消費日期</label>
              <input class="input ${errClass("date")}" id="ex-date" data-field="date" type="date" value="${draft.date}">
              ${errors.date ? html`<span class="err">${errors.date}</span>` : ""}
            </div>
            <div class="field">
              <label for="ex-cat">支出分類</label>
              <select class="select ${errClass("category")}" id="ex-cat" data-change="category">
                ${CATEGORIES.map((cat) => html`
                  <option value="${cat.id}" ${draft.category === cat.id ? raw("selected") : ""}>${cat.icon} ${cat.label}</option>
                `)}
              </select>
              ${errors.category ? html`<span class="err">${errors.category}</span>` : ""}
            </div>
            <div class="field" style="grid-column:1/-1">
              <label for="ex-note">整筆備註（選填）</label>
              <input class="input" id="ex-note" data-field="note" value="${draft.note ?? ""}" placeholder="例如：含服務費">
            </div>
          </div>
        </section>

        <section class="card form-section">
          <div class="card-head">
            <div class="card-title"><span class="step-no">2</span>分攤方式</div>
          </div>
          <div class="grid grid-2">
            ${SPLIT_MODES.map((mode) => {
              const disabled = draft.mode === "total" && mode.id === "item";
              return html`
                <button type="button" class="style-opt ${draft.splitMode === mode.id ? "on" : ""}"
                        data-act="split" data-mode="${mode.id}" ${disabled ? raw("disabled style=opacity:.45") : ""}>
                  <div style="font-size:.82rem;font-weight:750">${mode.label}</div>
                  <div class="cap">${mode.hint}</div>
                </button>
              `;
            })}
          </div>

          ${draft.splitMode === "custom"
            ? html`<div class="mt-12">
                <div class="row-between">
                  <span class="field-label">自訂金額（日圓）</span>
                  <span class="tiny dim">合計需等於 ${fmtJpyChi(computed.finalChi)}</span>
                </div>
                <div class="alloc-grid mt-8">
                  ${members.map((member) => html`
                    <label class="alloc-cell">
                      <span class="avatar">${member.nickname.slice(0, 1)}</span>
                      <span class="grow" style="font-size:.76rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${member.nickname}</span>
                      <input data-custom="${member.id}" type="number" inputmode="decimal" min="0" step="0.1"
                             value="${(draft.customChi[member.id] ?? 0) / 10}" aria-label="${member.nickname} 分攤金額">
                    </label>
                  `)}
                </div>
                ${errors.custom ? html`<p class="err mt-8">${errors.custom}</p>` : ""}
              </div>`
            : ""}

          ${draft.splitMode === "personal"
            ? html`<p class="hint mt-8">個人費用：全額由記錄者（${me?.nickname ?? "—"}）負擔，不參與其他旅伴分攤。</p>`
            : ""}
          ${draft.splitMode === "item"
            ? html`<p class="hint mt-8">請在上方各品項內分配數量；每個品項的分配合計需等於購買數量。</p>`
            : ""}
        </section>

        <section class="card form-section">
          <div class="card-head">
            <div class="card-title"><span class="step-no">3</span>消費明細</div>
          </div>
          <div class="segmented" role="tablist" aria-label="記錄模式">
            <button type="button" class="${draft.mode === "items" ? "on" : ""}" data-act="mode" data-mode="items">逐項記錄</button>
            <button type="button" class="${draft.mode === "total" ? "on" : ""}" data-act="mode" data-mode="total">直接輸入總額</button>
          </div>

          ${draft.mode === "total"
            ? html`<div class="mt-12 stack-sm">
                <div class="field">
                  <label for="ex-total">消費總額（日圓）</label>
                  <input class="input ${errClass("totalAmount")}" id="ex-total" data-field="totalAmount" type="number" inputmode="decimal" min="0" step="0.1" value="${draft.totalAmount}" placeholder="0">
                  <span class="hint">直接輸入總額時，分攤方式不能選「依品項分攤」。</span>
                </div>
              </div>`
            : html`<div class="mt-12">
                ${draft.items.map((item) => renderItem(item, members, computed))}
                <button type="button" class="btn btn-ghost btn-block mt-8" data-act="add-item">${raw(icon("plus"))}新增品項</button>
                ${errors.items ? html`<p class="err mt-8">${errors.items}</p>` : ""}
              </div>`}
        </section>

        <section class="card form-section">
          <div class="card-head">
            <div class="card-title"><span class="step-no">4</span>付款資訊</div>
          </div>
          <div class="form-grid cols-2">
            <div class="field">
              <label for="ex-payer">付款人</label>
              <select class="select" id="ex-payer" data-change="payer">
                ${members.map((member) => html`
                  <option value="${member.id}" ${payment.memberId === member.id ? raw("selected") : ""}>${member.nickname}</option>
                `)}
              </select>
            </div>
            <div class="field">
              <label>付款方式</label>
              <div class="segmented">
                <button type="button" class="${payment.method === "cash" ? "on" : ""}" data-act="method" data-method="cash">現金</button>
                <button type="button" class="${payment.method === "card" ? "on" : ""}" data-act="method" data-method="card">信用卡</button>
              </div>
            </div>

            ${payment.method === "cash"
              ? html`
                <div class="field">
                  <label for="ex-cash">現金金額（日圓）</label>
                  <input class="input" id="ex-cash" data-pay-prop="jpyAmount" type="number" inputmode="decimal" min="0" step="0.1" value="${payment.jpyAmount}" placeholder="0">
                </div>
                <div class="field">
                  <label for="ex-rate">匯率（TWD / JPY）</label>
                  <input class="input" id="ex-rate" data-pay-prop="rate" type="number" inputmode="decimal" min="0" step="0.0001" value="${payment.rate}">
                  <span class="hint">依消費日期帶入，可手動覆寫（示範值）。</span>
                </div>
              `
              : html`
                <div class="field" style="grid-column:1/-1">
                  <label for="ex-card">實際台幣扣款（TWD）</label>
                  <input class="input" id="ex-card" data-pay-prop="actualTwd" type="number" inputmode="decimal" min="0" step="1" value="${payment.actualTwd}" placeholder="帳單實際扣款">
                  <span class="hint">信用卡以帳單實際扣款為準，不用系統匯率重算。</span>
                </div>
              `}
          </div>
          <p class="tiny dim mt-8">多人付款（共同出資）列為下一階段，本雛形以單一付款人示範。</p>
        </section>

        <details class="card form-section fold" data-fold="discount" ${discountOpen ? raw("open") : ""}>
          <summary class="card-head">
            <span class="card-title"><span class="step-no">5</span>折扣與回饋</span>
            <span class="fold-meta">
              ${draft.discount > 0 || draft.reward > 0
                ? html`<span class="pill">${draft.discount > 0 ? `折扣 ${fmtJpyChi(Math.round(draft.discount * 10))}` : ""}${draft.discount > 0 && draft.reward > 0 ? "・" : ""}${draft.reward > 0 ? `回饋 ${draft.reward} 點` : ""}</span>`
                : html`<span class="tiny dim">選填</span>`}
              <span class="fold-chev">${raw(icon("down", 16))}</span>
            </span>
          </summary>
          <div class="fold-body">
          <div class="form-grid cols-2">
            <div class="field">
              <label for="ex-discount">整筆折扣（日圓）</label>
              <input class="input ${errClass("discount")}" id="ex-discount" data-field="discount" type="number" inputmode="decimal" min="0" step="0.1" value="${draft.discount}">
              ${errors.discount ? html`<span class="err">${errors.discount}</span>` : html`<span class="hint">空白視為 0；不得大於原始金額。</span>`}
            </div>
            <div class="field">
              <label for="ex-reward">回饋點數（TWD）</label>
              <input class="input" id="ex-reward" data-field="reward" type="number" inputmode="numeric" min="0" step="1" value="${draft.reward}">
              <span class="hint">示範：1 點 = NT$1。</span>
            </div>
            <div class="field" style="grid-column:1/-1">
              <label>回饋分配方式</label>
              <div class="segmented">
                <button type="button" class="${draft.rewardMode === "proportional" ? "on" : ""}" data-act="reward-mode" data-mode="proportional">按比例分配</button>
                <button type="button" class="${draft.rewardMode === "payer" ? "on" : ""}" data-act="reward-mode" data-mode="payer">全歸刷卡人</button>
              </div>
            </div>
          </div>
          </div>
        </details>

        <section class="card form-section">
          <div class="card-head">
            <div class="card-title"><span class="step-no">6</span>金額確認</div>
            <span class="pill accent">即時試算</span>
          </div>
          <div class="summary-box" id="summary">${summaryHtml(computed, members)}</div>
          ${errors.alloc ? html`<p class="err mt-8">${errors.alloc}</p>` : ""}
          <div class="notice mt-12">
            ${raw(icon("alert", 17))}
            <div>此為前端試算，正式結算仍以 GAS 後端計算為準。</div>
          </div>
        </section>

        <div class="stack-sm" style="margin-bottom:8px">
          <button type="submit" class="btn btn-primary btn-block">
            ${raw(icon("check"))}${draft.id ? "儲存變更" : "儲存支出"}
          </button>
          <div class="row" style="gap:8px">
            <a class="btn btn-ghost grow" href="#/trip/${draft.tripId}/ledger">取消返回</a>
            ${draft.id
              ? cancelled
                ? html`<button type="button" class="btn btn-soft grow" data-act="restore">恢復支出</button>`
                : html`<button type="button" class="btn btn-danger grow" data-act="cancel">取消支出</button>`
              : ""}
          </div>
        </div>
      </div>
    </form>
  `;
}

export const expense = {
  render(ctx) {
    const state = getState();
    const found = state.db.trips.find((t) => t.id === ctx.route.tripId);
    if (!found) {
      return html`${topbar({ back: "#/home" })}<main class="page"><div class="card">找不到旅程。</div></main>`;
    }
    ensureDraft(ctx);
    const members = tripMembers(ctx.route.tripId).filter((m) => m.status !== "exited");
    const editing = ctx.route.id !== "new";

    return html`
      ${topbar({ title: found.name, subtitle: editing ? "編輯支出" : "新增支出", back: `#/trip/${ctx.route.tripId}/ledger`, tripId: ctx.route.tripId })}
      <main class="page" id="main">
        <div class="form-wide" style="margin:0 auto">
          <div class="row-between" style="margin-bottom:14px">
            <div>
              <div class="page-kicker">${editing ? "EDIT EXPENSE" : "NEW EXPENSE"}</div>
              <h1 class="page-title">${editing ? "編輯支出" : "新增支出"}</h1>
              <p class="page-sub">${draft.status === "cancelled" ? "此筆已取消" : "填寫後按「儲存」，資料會立即反映在記帳與結算。"}</p>
            </div>
            <span class="pill">${CATEGORY_ICON[draft.category] ?? "📦"} ${CATEGORY_LABEL[draft.category] ?? ""}</span>
          </div>
          ${renderForm(ctx, members)}
        </div>
      </main>
      ${bottomNav("ledger", ctx.route.tripId)}
    `;
  },

  mount() {
    bindDiscountFold();
  },

  actions: {
    mode(ctx, el) {
      draft.mode = el.dataset.mode;
      if (draft.mode === "total" && draft.splitMode === "item") draft.splitMode = "average";
      errors = {};
      commit({ persist: false });
    },
    "add-item"() {
      const item = blankItem();
      draft.items.push(item);
      expandedItemId = item.id;
      commit({ persist: false });
    },
    "del-item"(ctx, el) {
      draft.items = draft.items.filter((item) => item.id !== el.dataset.id);
      if (expandedItemId === el.dataset.id) expandedItemId = draft.items[0]?.id ?? null;
      commit({ persist: false });
    },
    "toggle-item"(ctx, el) {
      expandedItemId = expandedItemId === el.dataset.id ? null : el.dataset.id;
      commit({ persist: false });
    },
    method(ctx, el) {
      draft.payments[0].method = el.dataset.method;
      commit({ persist: false });
    },
    "reward-mode"(ctx, el) {
      draft.rewardMode = el.dataset.mode;
      commit({ persist: false });
    },
    split(ctx, el) {
      const mode = el.dataset.mode;
      if (mode === "item" && draft.mode === "total") {
        showToast("直接輸入總額時不支援依品項分攤", "err");
        return;
      }
      draft.splitMode = mode;
      if (mode === "custom") {
        const members = tripMembers(draft.tripId).filter((m) => m.status !== "exited");
        const computed = computeExpense(draft, members);
        for (const member of members) {
          if (!(member.id in draft.customChi)) {
            draft.customChi[member.id] = computed.shares[member.id] ?? 0;
          }
        }
      }
      errors = {};
      commit({ persist: false });
    },
    save(ctx) {
      save(ctx);
    },
    cancel(ctx) {
      cancelExpense(ctx);
    },
    restore(ctx) {
      restoreExpense(ctx);
    }
  },

  oninput(ctx, el) {
    if (!draft) return;
    const { field, item, prop, payProp, custom, alloc, member } = el.dataset;

    if (field) {
      if (NUMERIC_FIELDS.has(field)) setNumeric(draft, field, el.value);
      else draft[field] = el.value;
    } else if (item && prop) {
      const target = draft.items.find((row) => row.id === item);
      if (!target) return;
      if (NUMERIC_ITEM_PROPS.has(prop)) setNumeric(target, prop, el.value);
      else target[prop] = el.value;
    } else if (payProp) {
      const payment = draft.payments[0];
      if (!payment) return;
      if (NUMERIC_PAY_PROPS.has(payProp)) setNumeric(payment, payProp, el.value);
      else payment[payProp] = el.value;
    } else if (custom) {
      draft.customChi[custom] = Math.max(0, Math.round((Number(el.value) || 0) * 10));
    } else if (alloc) {
      const target = draft.items.find((row) => row.id === alloc);
      if (!target) return;
      target.allocations = target.allocations ?? {};
      const value = Number(el.value);
      if (!el.value) delete target.allocations[member];
      else target.allocations[member] = Number.isFinite(value) ? value : 0;
    } else {
      return;
    }
    refreshSummary();
  },

  onchange(ctx, el) {
    if (!draft) return;
    if (el.dataset.change === "category") {
      draft.category = el.value;
      commit({ persist: false });
    } else if (el.dataset.change === "payer") {
      draft.payments[0].memberId = el.value;
      commit({ persist: false });
    }
  },

  onsubmit(ctx, event) {
    event.preventDefault();
    save(ctx);
  }
};
