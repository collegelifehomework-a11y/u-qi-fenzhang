// u起分帳_前端重製 — 以 Chrome DevTools Protocol 在「真實視窗寬度」下量測並截圖
// 用途：驗證 360 / 390 / 768 / 1280 四種寬度的水平溢出、導覽與觸控尺寸。
// 執行：node tools/shoot.mjs
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const ORIGIN = process.env.ORIGIN || "http://127.0.0.1:5601";
const PORT = 9333;
const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, "screenshots");
const PROFILE = path.join(ROOT, "tests", ".cdp-profile");
const CHROME = process.env.CHROME || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

await mkdir(OUT, { recursive: true });

const pages = [
  { name: "home", url: "#/home", label: "首頁" },
  { name: "trip", url: "#/trip/t1", label: "旅程總覽" },
  { name: "schedule", url: "#/trip/t1/schedule", label: "行程" },
  { name: "ledger", url: "#/trip/t1/ledger", label: "記帳" },
  { name: "expense-new", url: "#/trip/t1/expense/new", label: "新增支出" },
  { name: "expense-edit", url: "#/trip/t1/expense/e1", label: "編輯支出" },
  { name: "companions", url: "#/trip/t1/companions", label: "旅伴" },
  { name: "settle", url: "#/trip/t1/settle", label: "結算" },
  { name: "prefs", url: "#/prefs", label: "設定" }
];

const profiles = [
  { width: 360, height: 780, mobile: true, label: "手機窄螢幕" },
  { width: 390, height: 844, mobile: true, label: "手機一般螢幕" },
  { width: 768, height: 1024, mobile: false, label: "平板" },
  { width: 1280, height: 900, mobile: false, label: "桌面" }
];

const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
  "--hide-scrollbars", "--force-device-scale-factor=1",
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`, "about:blank"
], { stdio: "ignore" });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForChrome() {
  for (let i = 0; i < 100; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (res.ok) return res.json();
    } catch {}
    await sleep(150);
  }
  throw new Error("Chrome 未在時限內啟動");
}

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 0;
    this.pending = new Map();
    this.listeners = new Map();
    ws.addEventListener("message", (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id) {
        const entry = this.pending.get(msg.id);
        if (!entry) return;
        this.pending.delete(msg.id);
        if (msg.error) entry.reject(new Error(`${msg.error.message}`));
        else entry.resolve(msg.result);
        return;
      }
      const list = this.listeners.get(msg.method) ?? [];
      for (const fn of list) fn(msg.params);
    });
  }

  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", () => reject(new Error("WebSocket 連線失敗")), { once: true });
    });
    return new CDP(ws);
  }

  send(method, params = {}) {
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }

  once(method, timeout = 15000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`${method} 逾時`)), timeout);
      const handler = (params) => {
        clearTimeout(timer);
        const list = this.listeners.get(method) ?? [];
        this.listeners.set(method, list.filter((fn) => fn !== handler));
        resolve(params);
      };
      this.on(method, handler);
    });
  }
}

const version = await waitForChrome();
const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
const cdp = await CDP.connect(target.webSocketDebuggerUrl);

await cdp.send("Page.enable");
await cdp.send("Runtime.enable");
await cdp.send("Log.enable");

let consoleErrors = [];
cdp.on("Runtime.exceptionThrown", (params) => {
  consoleErrors.push(`exception: ${params.exceptionDetails?.text ?? "unknown"}`);
});
cdp.on("Runtime.consoleAPICalled", (params) => {
  if (params.type === "error") {
    consoleErrors.push(`console.error: ${params.args.map((a) => a.value ?? a.description ?? "").join(" ")}`);
  }
});
cdp.on("Log.entryAdded", (params) => {
  if (params.entry.level === "error") consoleErrors.push(`log: ${params.entry.text}`);
});

const REPORT = { browser: version.Browser, profiles: [], checks: [], consoleErrors: [] };

// 每次量測都從乾淨的示範資料與預設外觀開始（避免沿用前一次執行留下的 localStorage）
await navigate("#/home");
await evaluate("localStorage.clear()");
await navigate("#/home");

async function navigate(url) {
  consoleErrors = [];
  const loaded = cdp.once("Page.loadEventFired");
  await cdp.send("Page.navigate", { url: `${ORIGIN}/?t=${Date.now()}${url}` });
  await loaded;
  await sleep(320);
}

async function evaluate(expression) {
  const result = await cdp.send("Runtime.evaluate", {
    expression, returnByValue: true, awaitPromise: true
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.text ?? "evaluate failed");
  }
  return result.result.value;
}

async function screenshot(name) {
  const shot = await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true });
  await writeFile(path.join(OUT, `${name}.png`), Buffer.from(shot.data, "base64"));
}

const MEASURE = `(() => {
  const de = document.documentElement;
  const visible = (el) => {
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
  };
  const interactive = [...document.querySelectorAll("button, a[href], input, select, textarea, [role=button]")].filter(visible);
  const small = interactive
    .map((el) => {
      const rect = el.getBoundingClientRect();
      return {
        tag: el.tagName.toLowerCase(),
        text: (el.textContent || el.getAttribute("aria-label") || el.value || "").trim().slice(0, 24),
        w: Math.round(rect.width),
        h: Math.round(rect.height)
      };
    })
    .filter((el) => el.h < 44);
  return {
    innerWidth,
    innerHeight,
    clientWidth: de.clientWidth,
    scrollWidth: de.scrollWidth,
    overflowX: de.scrollWidth - de.clientWidth,
    bodyOverflow: document.body.scrollWidth - document.body.clientWidth,
    navItems: document.querySelectorAll(".bottomnav .nav-item").length,
    navActive: document.querySelector(".bottomnav .nav-item.active")?.textContent?.trim() ?? null,
    title: document.querySelector(".page-title")?.textContent?.trim() ?? document.title,
    interactiveCount: interactive.length,
    smallTargets: small,
    horizontalOverflowers: [...document.querySelectorAll("body *")]
      .filter((el) => visible(el) && el.getBoundingClientRect().right > de.clientWidth + 1)
      .slice(0, 6)
      .map((el) => ({ tag: el.tagName.toLowerCase(), cls: String(el.className).slice(0, 40), right: Math.round(el.getBoundingClientRect().right) }))
  };
})()`;

for (const profile of profiles) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: profile.width,
    height: profile.height,
    deviceScaleFactor: 1,
    mobile: profile.mobile
  });
  REPORT.profiles.push({ ...profile, screenshots: [] });

  for (const page of pages) {
    const ticket = `${profile.width}-${page.name}`;
    await navigate(page.url);
    const metrics = await evaluate(MEASURE);
    await screenshot(ticket);
    REPORT.profiles.at(-1).screenshots.push(ticket);
    REPORT.checks.push({
      width: profile.width,
      page: page.name,
      label: page.label,
      title: metrics.title,
      overflowX: metrics.overflowX,
      bodyOverflow: metrics.bodyOverflow,
      navItems: metrics.navItems,
      navActive: metrics.navActive,
      interactive: metrics.interactiveCount,
      smallTargets: metrics.smallTargets,
      overflowers: metrics.horizontalOverflowers
    });
    if (consoleErrors.length) {
      REPORT.consoleErrors.push({ width: profile.width, page: page.name, errors: [...new Set(consoleErrors)] });
    }
  }
}

// 深色模式截圖（390 寬）
await cdp.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await navigate("#/prefs");
await evaluate(`localStorage.setItem("uqsz2:prefs:v1", JSON.stringify({style:"soft",palette:"purple",mode:"dark",font:"medium"})); location.reload()`);
await sleep(900);
await screenshot("390-dark-prefs");
await navigate("#/trip/t1/ledger");
await screenshot("390-dark-ledger");

await writeFile(path.join(ROOT, "tests", "layout-report.json"), JSON.stringify(REPORT, null, 2), "utf8");
console.log(JSON.stringify({
  browser: REPORT.browser,
  checks: REPORT.checks.length,
  overflowFailures: REPORT.checks.filter((c) => c.overflowX > 0).length,
  consoleErrorPages: REPORT.consoleErrors.length,
  smallTargets: REPORT.checks
    .filter((c) => c.width <= 390)
    .flatMap((c) => c.smallTargets.map((t) => `${c.width}/${c.page}: ${t.tag} "${t.text}" ${t.h}px`))
}, null, 2));

await cdp.send("Browser.close").catch(() => {});
chrome.kill();
