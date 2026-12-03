// u起分帳_前端重製 — 共用畫面骨架

import { html, raw } from "../shared/markup.js";
import { icon } from "./glyphs.js";

export function topbar({ title = "u 起分帳", subtitle = "重製雛形", back = null, tripId = null } = {}) {
  return html`
    <header class="topbar">
      <div class="topbar-inner">
        ${back
          ? html`<a class="icon-btn" href="${back}" aria-label="返回">${raw(icon("back"))}</a>`
          : html`<a class="brand" href="#/home" aria-label="u 起分帳首頁">
              <span class="brand-mark">u</span>
              <span class="brand-text">
                <span class="brand-title">${title}</span>
                <span class="brand-sub">${subtitle}</span>
              </span>
            </a>`}
        <span class="dev-badge">DEV 0.1</span>
        <div class="topbar-actions">
          ${tripId
            ? html`<a class="icon-btn" href="#/trip/${tripId}/settle" aria-label="結算">${raw(icon("wallet"))}</a>`
            : ""}
          <a class="icon-btn" href="#/prefs" aria-label="設定">${raw(icon("settings"))}</a>
        </div>
      </div>
    </header>
  `;
}

export function bottomNav(active, tripId) {
  if (!tripId) return "";
  const items = [
    { id: "trip", label: "總覽", icon: "home" },
    { id: "schedule", label: "行程", icon: "map" },
    { id: "ledger", label: "記帳", icon: "receipt" },
    { id: "companions", label: "旅伴", icon: "users" },
    { id: "settle", label: "結算", icon: "wallet" }
  ];
  return html`
    <nav class="bottomnav" aria-label="旅程導覽">
      ${items.map((item) => html`
        <a class="nav-item ${item.id === active ? "active" : ""}"
           href="#/trip/${tripId}${item.id === "trip" ? "" : `/${item.id}`}"
           ${item.id === active ? raw('aria-current="page"') : ""}>
          ${raw(icon(item.icon, 22))}
          <span>${item.label}</span>
        </a>
      `)}
    </nav>
  `;
}

export function pageHead({ kicker, title, sub, actions = "" }) {
  return html`
    <div class="page-head">
      <div class="grow">
        ${kicker ? html`<div class="page-kicker">${kicker}</div>` : ""}
        <h1 class="page-title">${title}</h1>
        ${sub ? html`<p class="page-sub">${sub}</p>` : ""}
      </div>
      ${raw(actions)}
    </div>
  `;
}

export function emptyState(emoji, title, text) {
  return html`
    <div class="empty">
      <div class="emoji">${emoji}</div>
      <strong>${title}</strong>
      <p>${text}</p>
    </div>
  `;
}

export function notice(text, { warn = false, iconName = "alert" } = {}) {
  return html`
    <div class="notice ${warn ? "warn" : ""}">
      ${raw(icon(iconName, 17))}
      <div>${text}</div>
    </div>
  `;
}

export function avatar(name, size = "") {
  const label = String(name ?? "").trim().slice(0, 1) || "?";
  return html`<span class="avatar ${size}" aria-hidden="true">${label}</span>`;
}
