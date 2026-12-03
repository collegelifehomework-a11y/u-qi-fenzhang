// u起分帳_前端重製 — 對話框（手機底部彈出、桌面置中）

import { html, raw } from "../shared/markup.js";
import { icon } from "./glyphs.js";

let lastFocus = null;
let keyHandler = null;

export function closeModal() {
  const root = document.getElementById("overlay-root");
  if (root) root.innerHTML = "";
  if (keyHandler) {
    document.removeEventListener("keydown", keyHandler);
    keyHandler = null;
  }
  if (lastFocus && typeof lastFocus.focus === "function") {
    lastFocus.focus({ preventScroll: true });
  }
  lastFocus = null;
}

/**
 * @param {object} options
 * @param {string} options.title
 * @param {string} [options.subtitle]
 * @param {string|import("../shared/markup.js").SafeString} options.body
 * @param {string} [options.confirmText]
 * @param {string} [options.cancelText]
 * @param {(form: HTMLFormElement) => boolean|void} [options.onConfirm]
 * @param {boolean} [options.danger]
 */
export function openModal({
  title,
  subtitle = "",
  body,
  confirmText = "儲存",
  cancelText = "取消",
  onConfirm = null,
  danger = false
}) {
  closeModal();
  lastFocus = document.activeElement;

  const root = document.getElementById("overlay-root");
  root.innerHTML = html`
    <div class="overlay" data-overlay>
      <form class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" novalidate>
        <div class="sheet-handle"></div>
        <div class="sheet-head">
          <div class="grow">
            <h2 class="sheet-title" id="sheet-title">${title}</h2>
            ${subtitle ? html`<p class="sheet-sub">${subtitle}</p>` : ""}
          </div>
          <button type="button" class="icon-btn" data-close aria-label="關閉">${raw(icon("close"))}</button>
        </div>
        <div class="sheet-body">${body}</div>
        <div class="sheet-foot">
          <button type="button" class="btn btn-ghost" data-close>${cancelText}</button>
          <button type="submit" class="btn ${danger ? "btn-danger" : "btn-primary"}">${confirmText}</button>
        </div>
      </form>
    </div>
  `;

  const overlay = root.querySelector("[data-overlay]");
  const sheet = root.querySelector(".sheet");
  const form = root.querySelector("form");

  overlay.addEventListener("mousedown", (event) => {
    if (event.target === overlay) closeModal();
  });
  root.querySelectorAll("[data-close]").forEach((button) => {
    button.addEventListener("click", closeModal);
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!onConfirm) {
      closeModal();
      return;
    }
    const result = onConfirm(form);
    if (result !== false) closeModal();
  });

  keyHandler = (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeModal();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = [...sheet.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    )].filter((el) => !el.disabled && el.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };
  document.addEventListener("keydown", keyHandler);

  const firstInput = sheet.querySelector("input, select, textarea, button[type=submit]");
  if (firstInput) {
    window.setTimeout(() => firstInput.focus({ preventScroll: true }), 30);
  }
}

export function confirmDialog({ title, message, confirmText = "確認", danger = true, onConfirm }) {
  openModal({
    title,
    body: html`<p class="muted">${message}</p>`,
    confirmText,
    danger,
    onConfirm: () => {
      onConfirm?.();
    }
  });
}
