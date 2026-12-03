// u起分帳_前端重製 — 設定與外觀

import { html, raw } from "../shared/markup.js";
import { topbar, notice } from "../widgets/chrome.js";
import { icon } from "../widgets/glyphs.js";
import { showToast } from "../widgets/snack.js";
import { confirmDialog } from "../widgets/modal.js";
import { commit, getState } from "../engine/store.js";
import { navigate } from "../engine/routes.js";
import {
  DEFAULT_PREFS, FONT_OPTIONS, MODE_OPTIONS, PALETTE_OPTIONS, STYLE_OPTIONS,
  applyPrefs, loadPrefs, savePrefs
} from "../engine/prefs.js";
import { resetDb, seed } from "../gateway/stub.js";

let draftPrefs = loadPrefs();

function setPref(patch) {
  draftPrefs = { ...draftPrefs, ...patch };
  applyPrefs(draftPrefs);
  commit({ persist: false });
}

export const prefs = {
  render() {
    return html`
      ${topbar({ back: "#/home" })}
      <main class="page" id="main">
        <div class="page-kicker">APPEARANCE</div>
        <h1 class="page-title">設定</h1>
        <p class="page-sub">外觀偏好只存在這台裝置，不會影響帳本或其他旅伴。</p>

        <div class="form-wide" style="margin:16px auto 0">
          <section class="card">
            <div class="card-head">
              <div>
                <div class="card-title">介面風格</div>
                <div class="card-sub">切換後立即預覽，按保存才正式儲存</div>
              </div>
              <span class="pill accent">${STYLE_OPTIONS.find((s) => s.id === draftPrefs.style)?.label ?? ""}</span>
            </div>
            <div class="style-grid">
              ${STYLE_OPTIONS.map((style) => html`
                <button class="style-opt ${draftPrefs.style === style.id ? "on" : ""}" data-act="style" data-id="${style.id}">
                  <div class="preview" style="color:var(--accent)"></div>
                  <div class="lbl">${style.label}</div>
                  <div class="cap">${style.caption}</div>
                </button>
              `)}
            </div>
          </section>

          <section class="card mt-16">
            <div class="card-title">主題色</div>
            <div class="swatch-row mt-12">
              ${PALETTE_OPTIONS.map((palette) => html`
                <div style="text-align:center">
                  <button class="swatch ${draftPrefs.palette === palette.id ? "on" : ""}"
                          style="background:${palette.color}" data-act="palette" data-id="${palette.id}"
                          aria-label="${palette.label}" aria-pressed="${draftPrefs.palette === palette.id ? "true" : "false"}"></button>
                  <div class="tiny dim mt-4">${palette.label.split("＋")[1] ?? palette.label}</div>
                </div>
              `)}
            </div>
          </section>

          <section class="card mt-16">
            <div class="prefs-row">
              <div class="pl">
                <b>顯示模式</b>
                <span>淺色、深色或跟隨系統</span>
              </div>
              <div class="segmented" style="flex:0 0 auto">
                ${MODE_OPTIONS.map((mode) => html`
                  <button class="${draftPrefs.mode === mode.id ? "on" : ""}" data-act="mode" data-id="${mode.id}">${mode.label}</button>
                `)}
              </div>
            </div>
            <div class="prefs-row">
              <div class="pl">
                <b>字體大小</b>
                <span>大字模式會放大全站字級</span>
              </div>
              <div class="segmented" style="flex:0 0 auto">
                ${FONT_OPTIONS.map((font) => html`
                  <button class="${draftPrefs.font === font.id ? "on" : ""}" data-act="font" data-id="${font.id}">${font.label}</button>
                `)}
              </div>
            </div>
          </section>

          <section class="card mt-16">
            <div class="card-title">預覽</div>
            <div class="card tint mt-8" style="box-shadow:none">
              <div class="row-between">
                <div>
                  <div class="tiny dim">旅程總花費</div>
                  <div style="font-size:1.35rem;font-weight:800;letter-spacing:-.03em">¥86,420.0</div>
                  <div class="tiny dim">NT$18,395・9 筆</div>
                </div>
                <span class="pill accent">進行中</span>
              </div>
              <div class="row mt-12" style="gap:8px">
                <span class="btn btn-primary btn-sm">主要按鈕</span>
                <span class="btn btn-ghost btn-sm">次要按鈕</span>
              </div>
            </div>
          </section>

          <div class="stack-sm mt-16">
            <div class="row" style="gap:8px">
              <button class="btn btn-primary grow" data-act="save">${raw(icon("check"))}保存設定</button>
              <button class="btn btn-ghost grow" data-act="cancel">取消修改</button>
            </div>
            <button class="btn btn-ghost btn-block" data-act="reset">恢復預設值</button>
          </div>

          <section class="card mt-24">
            <div class="card-title">示範資料</div>
            <p class="small muted mt-4">所有資料都只存在這個瀏覽器，可隨時重設回初始示範內容。</p>
            <button class="btn btn-danger btn-block mt-12" data-act="reset-data">${raw(icon("refresh"))}重設示範資料</button>
          </section>

          <div class="mt-16">
            ${notice("尚未實作：PWA 安裝、離線快取、通知、正式權限與 GAS 串接。")}
          </div>

          <p class="tiny dim mt-16" style="text-align:center">u 起分帳・重製雛形 v0.1・與舊版完全獨立</p>
        </div>
      </main>
    `;
  },

  actions: {
    style(ctx, el) { setPref({ style: el.dataset.id }); },
    palette(ctx, el) { setPref({ palette: el.dataset.id }); },
    mode(ctx, el) { setPref({ mode: el.dataset.id }); },
    font(ctx, el) { setPref({ font: el.dataset.id }); },
    save() {
      savePrefs(draftPrefs);
      showToast("外觀設定已保存", "ok");
    },
    cancel() {
      draftPrefs = loadPrefs();
      applyPrefs(draftPrefs);
      commit({ persist: false });
      showToast("已取消修改，恢復原本設定");
    },
    reset() {
      confirmDialog({
        title: "恢復預設值",
        message: "會將介面風格、主題色、顯示模式與字體大小恢復為預設，不影響帳本資料。",
        confirmText: "恢復預設",
        danger: false,
        onConfirm() {
          draftPrefs = { ...DEFAULT_PREFS };
          applyPrefs(draftPrefs);
          savePrefs(draftPrefs);
          commit({ persist: false });
          showToast("已恢復預設值", "ok");
        }
      });
    },
    "reset-data"() {
      confirmDialog({
        title: "重設示範資料",
        message: "會清除此瀏覽器中的示範旅程、支出與行程，回到初始內容。",
        confirmText: "重設",
        onConfirm() {
          const state = getState();
          state.db = seed();
          commit();
          showToast("示範資料已重設", "ok");
          navigate("home");
        }
      });
    }
  }
};
