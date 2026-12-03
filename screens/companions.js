// u起分帳_前端重製 — 旅伴與邀請碼

import { html, raw } from "../shared/markup.js";
import { fmtDate } from "../shared/pretty.js";
import { topbar, bottomNav, avatar, emptyState, notice } from "../widgets/chrome.js";
import { icon } from "../widgets/glyphs.js";
import { openModal, confirmDialog } from "../widgets/modal.js";
import { showToast } from "../widgets/snack.js";
import { commit, getState, tripMembers } from "../engine/store.js";
import { INVITE_CODES, uid } from "../gateway/stub.js";

const ROLE_LABEL = {
  primary_manager: "主要管理者",
  co_manager: "共同管理者",
  traveller: "一般旅伴"
};

function inviteCodeOf(trip, tripId) {
  return trip.inviteCode ?? INVITE_CODES[tripId] ?? "----";
}

function memberModal({ tripId, member = null }) {
  const editing = Boolean(member);
  openModal({
    title: editing ? "編輯旅伴" : "新增旅伴",
    subtitle: editing ? "暱稱每 24 小時最多修改一次（正式版）" : "示範用：直接加入一位旅伴",
    confirmText: editing ? "儲存" : "新增",
    body: html`
      <div class="field">
        <label for="nm-nick">暱稱</label>
        <input class="input" id="nm-nick" name="nickname" value="${member?.nickname ?? ""}" maxlength="12" placeholder="旅程中顯示的名字">
      </div>
      <div class="field">
        <label for="nm-role">角色</label>
        <select class="select" id="nm-role" name="role" ${member?.role === "primary_manager" ? raw("disabled") : ""}>
          <option value="traveller" ${member?.role === "traveller" || !editing ? raw("selected") : ""}>一般旅伴</option>
          <option value="co_manager" ${member?.role === "co_manager" ? raw("selected") : ""}>共同管理者</option>
          ${member?.role === "primary_manager" ? raw('<option value="primary_manager" selected>主要管理者</option>') : ""}
        </select>
      </div>
      <p class="err" data-error hidden></p>
    `,
    onConfirm(form) {
      const data = new FormData(form);
      const nickname = String(data.get("nickname") ?? "").trim();
      const role = String(data.get("role") ?? "traveller");
      const error = form.querySelector("[data-error]");
      const state = getState();

      if (!nickname) {
        error.hidden = false;
        error.textContent = "請輸入暱稱";
        return false;
      }
      const duplicate = state.db.members.some(
        (m) => m.tripId === tripId && m.id !== member?.id && m.nickname === nickname && m.status !== "exited"
      );
      if (duplicate) {
        error.hidden = false;
        error.textContent = "這個暱稱在這趟旅程已有人使用";
        return false;
      }

      if (editing) {
        member.nickname = nickname;
        if (member.role !== "primary_manager") member.role = role;
      } else {
        state.db.members.push({
          id: uid("m"),
          tripId,
          nickname,
          role,
          joinedAt: new Date().toISOString(),
          status: "active"
        });
      }
      commit();
      showToast(editing ? "旅伴資料已更新" : "已新增旅伴", "ok");
    }
  });
}

export const companions = {
  render(ctx) {
    const { tripId } = ctx.route;
    const state = getState();
    const trip = state.db.trips.find((t) => t.id === tripId);
    if (!trip) {
      return html`${topbar({ back: "#/home" })}<main class="page"><div class="card">${emptyState("🧭", "找不到旅程", "請回首頁重新選擇。")}</div></main>`;
    }

    const members = tripMembers(tripId);
    const active = members.filter((m) => m.status !== "exited");
    const exited = members.filter((m) => m.status === "exited");
    const code = inviteCodeOf(trip, tripId);

    return html`
      ${topbar({ title: trip.name, subtitle: "旅伴", back: "#/home", tripId })}
      <main class="page" id="main">
        <div class="row-between" style="margin-bottom:12px">
          <div>
            <div class="page-kicker">TRAVELERS</div>
            <h1 class="page-title">旅伴</h1>
            <p class="page-sub">${active.length} 位在旅程中・${exited.length} 位已退出</p>
          </div>
          <button class="btn btn-primary" data-act="add">${raw(icon("plus"))}新增旅伴</button>
        </div>

        <div class="settle-grid">
          <div class="stack">
            <section class="card flush">
              <div class="card-head" style="padding:14px 14px 0;margin-bottom:4px">
                <div class="card-title">成員清單</div>
                <span class="pill">${active.length} 人</span>
              </div>
              <div class="list">
                ${active.map((member) => html`
                  <div class="list-row">
                    ${avatar(member.nickname, "lg")}
                    <div class="list-main">
                      <div class="list-title">${member.nickname}
                        <span class="pill ${member.role === "primary_manager" ? "accent" : ""}">${ROLE_LABEL[member.role]}</span>
                      </div>
                      <div class="list-meta">加入於 ${fmtDate(String(member.joinedAt).slice(0, 10))}</div>
                    </div>
                    <div class="row" style="gap:2px">
                      <button class="icon-btn" data-act="edit" data-id="${member.id}" aria-label="編輯 ${member.nickname}">${raw(icon("edit", 17))}</button>
                      ${member.role !== "primary_manager"
                        ? html`<button class="icon-btn" data-act="exit" data-id="${member.id}" aria-label="退出 ${member.nickname}">${raw(icon("trash", 17))}</button>`
                        : ""}
                    </div>
                  </div>
                `)}
              </div>
            </section>

            ${exited.length
              ? html`<section class="card flush">
                  <div class="card-head" style="padding:14px 14px 0;margin-bottom:4px">
                    <div class="card-title">已退出</div>
                  </div>
                  <div class="list">
                    ${exited.map((member) => html`
                      <div class="list-row" style="opacity:.7">
                        ${avatar(member.nickname, "lg")}
                        <div class="list-main">
                          <div class="list-title">${member.nickname}</div>
                          <div class="list-meta">退出後僅能讀取既有資料；重新加入需管理者核准</div>
                        </div>
                        <button class="btn btn-soft btn-sm" data-act="approve" data-id="${member.id}">核准重新加入</button>
                      </div>
                    `)}
                  </div>
                </section>`
              : ""}
          </div>

          <div class="stack">
            <section class="invite-box">
              <div class="tiny" style="font-weight:700;letter-spacing:.08em;color:var(--accent)">旅程邀請碼</div>
              <div class="invite-code" id="invite-code">${code}</div>
              <div class="tiny dim">有效 7 天・同時只有一組有效</div>
              <div class="row mt-12" style="gap:8px">
                <button class="btn btn-primary grow" data-act="copy">${raw(icon("copy"))}複製邀請碼</button>
                <button class="btn btn-ghost" data-act="regen" aria-label="重新產生邀請碼">${raw(icon("refresh"))}</button>
              </div>
            </section>

            <section class="card">
              <div class="card-title">加入規則</div>
              <ul class="stack-sm mt-8 small muted" style="padding-left:2px">
                <li>・首次加入只需正確邀請碼，不需要帳號註冊。</li>
                <li>・同一旅程暱稱不可重複。</li>
                <li>・退出後重新加入，需管理者核准。</li>
                <li>・所有旅伴都能新增、修改、取消任何人的支出（正式版由 GAS 驗證）。</li>
              </ul>
            </section>

            ${notice("此頁為雛形：角色與退出僅模擬前端狀態，尚未實作正式權限驗證。")}
          </div>
        </div>
      </main>
      ${bottomNav("companions", tripId)}
    `;
  },

  actions: {
    add(ctx) {
      memberModal({ tripId: ctx.route.tripId });
    },
    edit(ctx, el) {
      const member = getState().db.members.find((m) => m.id === el.dataset.id);
      if (member) memberModal({ tripId: ctx.route.tripId, member });
    },
    exit(ctx, el) {
      const state = getState();
      const member = state.db.members.find((m) => m.id === el.dataset.id);
      if (!member) return;
      confirmDialog({
        title: "讓旅伴退出",
        message: `確定讓「${member.nickname}」退出？成員與歷史支出紀錄會保留，重新加入需管理者核准。`,
        confirmText: "確認退出",
        onConfirm() {
          member.status = "exited";
          commit();
          showToast(`${member.nickname} 已退出旅程`);
        }
      });
    },
    approve(ctx, el) {
      const state = getState();
      const member = state.db.members.find((m) => m.id === el.dataset.id);
      if (!member) return;
      confirmDialog({
        title: "核准重新加入",
        message: `確定讓「${member.nickname}」重新加入？原先的支出與分攤紀錄會保留。`,
        confirmText: "核准",
        danger: false,
        onConfirm() {
          member.status = "active";
          member.rejoinedAt = new Date().toISOString();
          commit();
          showToast(`${member.nickname} 已重新加入`, "ok");
        }
      });
    },
    async copy(ctx) {
      const trip = getState().db.trips.find((t) => t.id === ctx.route.tripId);
      const code = inviteCodeOf(trip, ctx.route.tripId);
      try {
        await navigator.clipboard.writeText(code);
        showToast("邀請碼已複製", "ok");
      } catch {
        showToast(`邀請碼：${code}`);
      }
    },
    regen(ctx) {
      const state = getState();
      const trip = state.db.trips.find((t) => t.id === ctx.route.tripId);
      if (!trip) return;
      confirmDialog({
        title: "重新產生邀請碼",
        message: "舊邀請碼會立即失效。確定要產生新的邀請碼嗎？",
        confirmText: "重新產生",
        danger: false,
        onConfirm() {
          const random = Math.random().toString(36).slice(2, 6).toUpperCase();
          trip.inviteCode = `TRIP-${random}`;
          commit();
          showToast("已產生新的邀請碼", "ok");
        }
      });
    }
  }
};
