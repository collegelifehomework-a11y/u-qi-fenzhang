// u起分帳_前端重製 — 顯示格式化（不參與計算）

const jpyFmt = new Intl.NumberFormat("zh-TW", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 1
});
const twdFmt = new Intl.NumberFormat("zh-TW", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0
});

export function fmtJpyChi(chi, { sign = false } = {}) {
  const value = chi / 10;
  const body = `¥${jpyFmt.format(Math.abs(value))}`;
  if (sign) return `${value < 0 ? "−" : "+"}${body}`;
  return `${value < 0 ? "−" : ""}${body}`;
}

export function fmtJpy(value, { sign = false } = {}) {
  return fmtJpyChi(Math.round((Number(value) || 0) * 10), { sign });
}

export function fmtTwd(value, { sign = false } = {}) {
  const n = Math.round(Number(value) || 0);
  const body = `NT$${twdFmt.format(Math.abs(n))}`;
  if (sign) return `${n < 0 ? "−" : "+"}${body}`;
  return `${n < 0 ? "−" : ""}${body}`;
}

export function fmtNumber(value, digits = 1) {
  return new Intl.NumberFormat("zh-TW", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits
  }).format(Number(value) || 0);
}

const WEEK = ["日", "一", "二", "三", "四", "五", "六"];

export function fmtDate(iso) {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `${m}/${d}`;
}

export function fmtDateLong(iso) {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `${y} 年 ${m} 月 ${d} 日`;
}

export function weekday(iso) {
  if (!iso) return "";
  const date = new Date(`${iso}T00:00:00`);
  return Number.isNaN(date.getTime()) ? "" : `週${WEEK[date.getDay()]}`;
}

export function fmtRange(start, end) {
  if (!start || !end) return "日期未定";
  if (start === end) return fmtDate(start);
  return `${fmtDate(start)} – ${fmtDate(end)}`;
}

export function dayCount(start, end) {
  if (!start || !end) return 0;
  const a = new Date(`${start}T00:00:00`);
  const b = new Date(`${end}T00:00:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
  return Math.max(0, Math.round((b - a) / 86400000) + 1);
}

export function initials(name) {
  const text = String(name ?? "").trim();
  if (!text) return "?";
  return [...text].slice(0, 1).join("").toUpperCase();
}

export function pct(part, total) {
  if (!total) return 0;
  return Math.round((part / total) * 1000) / 10;
}

export function fmtTime(minutesFromMidnight) {
  const total = Math.max(0, Math.round(minutesFromMidnight));
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
