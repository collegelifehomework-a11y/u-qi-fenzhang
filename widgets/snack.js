// u起分帳_前端重製 — 輕提示

import { html } from "../shared/markup.js";

let timer = null;

export function showToast(message, kind = "") {
  let wrap = document.querySelector(".toast-wrap");
  if (!wrap) {
    wrap = document.createElement("div");
    wrap.className = "toast-wrap";
    wrap.setAttribute("role", "status");
    wrap.setAttribute("aria-live", "polite");
    document.body.appendChild(wrap);
  }
  wrap.innerHTML = html`<div class="toast ${kind}">${message}</div>`;
  if (timer) window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    wrap.innerHTML = "";
  }, 2400);
}
