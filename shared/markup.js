// u起分帳_前端重製 — HTML 安全輸出

class SafeString extends String {}

export function raw(value) {
  return new SafeString(String(value ?? ""));
}

export function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderValue(value) {
  if (value === null || value === undefined || value === false) return "";
  if (Array.isArray(value)) return value.map(renderValue).join("");
  if (value instanceof SafeString) return String(value);
  return esc(value);
}

/** 標記模板：插值預設跳脫；巢狀 html() 與 raw() 不會被再次跳脫。 */
export function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i += 1) {
    out += renderValue(values[i]) + strings[i + 1];
  }
  return new SafeString(out);
}

/** 將值轉為可放進屬性的字串。 */
export function attr(value) {
  return esc(value);
}
