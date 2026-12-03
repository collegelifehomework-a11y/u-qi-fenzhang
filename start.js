// u起分帳_前端重製 — 組裝入口（唯一 composition root）
// 與舊版「前端學習」完全獨立，未共用任何程式碼。

import { getState, subscribe } from "./engine/store.js";
import { define, getScreen, parseHash, setRouteListener, start } from "./engine/routes.js";
import { applyPrefs, loadPrefs } from "./engine/prefs.js";

import { home } from "./screens/home.js";
import { trip } from "./screens/trip.js";
import { schedule } from "./screens/schedule.js";
import { ledger } from "./screens/ledger.js";
import { expense } from "./screens/expense.js";
import { companions } from "./screens/companions.js";
import { settle } from "./screens/settle.js";
import { prefs } from "./screens/prefs.js";

applyPrefs(loadPrefs());

define("home", home);
define("trip", trip);
define("schedule", schedule);
define("ledger", ledger);
define("expense", expense);
define("companions", companions);
define("settle", settle);
define("prefs", prefs);

let activeScreen = null;
let activeCtx = null;
let lastRouteKey = "";

function render() {
  const route = parseHash();
  const screen = getScreen(route.name);
  const state = getState();
  const ctx = { route, state, navigate: null };

  activeScreen = screen;
  activeCtx = ctx;

  const app = document.getElementById("app");
  app.innerHTML = String(screen.render(ctx));
  screen.mount?.(ctx);

  const routeKey = `${route.name}:${route.tripId ?? ""}:${route.id ?? ""}`;
  if (routeKey !== lastRouteKey) {
    lastRouteKey = routeKey;
    window.scrollTo(0, 0);
  }

  const trip = route.tripId ? state.db.trips.find((t) => t.id === route.tripId) : null;
  const titles = {
    home: "u 起分帳",
    prefs: "設定",
    trip: "旅程總覽",
    schedule: "行程",
    ledger: "記帳",
    expense: route.id === "new" ? "新增支出" : "編輯支出",
    companions: "旅伴",
    settle: "結算"
  };
  document.title = `${titles[route.name] ?? "u 起分帳"}${trip ? `・${trip.name}` : ""}｜u 起分帳`;
}

setRouteListener(render);
subscribe(render);

document.addEventListener("click", (event) => {
  const el = event.target.closest("[data-act]");
  if (!el || el.disabled) return;
  const handler = activeScreen?.actions?.[el.dataset.act];
  if (!handler) return;
  event.preventDefault();
  handler(activeCtx, el, event);
});

document.addEventListener("input", (event) => {
  const el = event.target.closest("[data-input],[data-field],[data-item],[data-pay-prop],[data-custom],[data-alloc]");
  if (!el) return;
  activeScreen?.oninput?.(activeCtx, el, event);
});

document.addEventListener("change", (event) => {
  const el = event.target.closest("[data-change]");
  if (!el) return;
  activeScreen?.onchange?.(activeCtx, el, event);
});

document.addEventListener("submit", (event) => {
  const form = event.target.closest("[data-form]");
  if (!form) return;
  event.preventDefault();
  activeScreen?.onsubmit?.(activeCtx, event, form);
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;
  const el = event.target.closest('[data-act][role="button"]');
  if (!el) return;
  event.preventDefault();
  el.click();
});

// 除錯與自動測試用的唯讀入口
window.__uqsz2 = {
  state: getState,
  route: () => parseHash(),
  version: "0.1.0-rebuild"
};

console.info(
  "%cu 起分帳・重製雛形 v0.1.0",
  "color:#2f6b4f;font-weight:700",
  "— 與舊版完全獨立，資料為本機示範內容"
);

start();
