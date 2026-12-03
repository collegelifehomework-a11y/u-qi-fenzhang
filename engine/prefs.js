// u起分帳_前端重製 — 外觀偏好（本機保存，不跨裝置）

const KEY = "uqsz2:prefs:v1";

export const DEFAULT_PREFS = Object.freeze({
  style: "clean",
  palette: "green",
  mode: "light",
  font: "normal"
});

export const STYLE_OPTIONS = [
  { id: "clean", label: "清爽簡約", caption: "白底・細線" },
  { id: "life", label: "日系生活", caption: "暖米・圓潤" },
  { id: "tech", label: "科技深色", caption: "冷灰・緊湊" }
];

export const PALETTE_OPTIONS = [
  { id: "green", label: "奶油白＋深綠", color: "#2f6b4f" },
  { id: "blue", label: "白色＋藍色", color: "#2563eb" },
  { id: "orange", label: "米白＋橘色", color: "#c96a12" },
  { id: "purple", label: "黑灰＋紫色", color: "#6d4bc4" }
];

export const MODE_OPTIONS = [
  { id: "light", label: "淺色" },
  { id: "dark", label: "深色" },
  { id: "system", label: "跟隨系統" }
];

export const FONT_OPTIONS = [
  { id: "normal", label: "標準" },
  { id: "large", label: "大字" }
];

export function loadPrefs() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_PREFS, ...parsed };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePrefs(prefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch (error) {
    console.warn("[uqsz2] 無法保存外觀偏好", error);
  }
}

export function applyPrefs(prefs) {
  const root = document.documentElement;
  root.dataset.style = prefs.style;
  root.dataset.palette = prefs.palette;
  root.dataset.mode = prefs.mode;
  root.dataset.font = prefs.font;

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    const dark =
      prefs.mode === "dark" ||
      (prefs.mode === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    meta.setAttribute("content", dark ? "#101512" : "#f4f6f3");
  }
}
