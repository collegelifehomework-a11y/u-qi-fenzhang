// u起分帳_前端重製 — 雜湊路由

const screens = new Map();
let listener = () => {};

export function define(name, screen) {
  screens.set(name, screen);
}

export function getScreen(name) {
  return screens.get(name) ?? screens.get("home");
}

export function setRouteListener(fn) {
  listener = fn;
}

export function parseHash(hash = window.location.hash) {
  const clean = String(hash || "").replace(/^#\/?/, "");
  const parts = clean.split("/").filter(Boolean);
  if (parts.length === 0) return { name: "home", tripId: null, id: null };

  if (parts[0] === "prefs") return { name: "prefs", tripId: null, id: null };

  if (parts[0] === "trip" && parts[1]) {
    const tripId = parts[1];
    if (parts.length === 1) return { name: "trip", tripId, id: null };
    const section = parts[2];
    if (section === "expense") {
      return { name: "expense", tripId, id: parts[3] ?? "new" };
    }
    if (["schedule", "ledger", "companions", "settle"].includes(section)) {
      return { name: section, tripId, id: null };
    }
    return { name: "trip", tripId, id: null };
  }

  return { name: "home", tripId: null, id: null };
}

export function pathFor(name, params = {}) {
  const { tripId, id } = params;
  if (name === "home") return "#/home";
  if (name === "prefs") return "#/prefs";
  if (!tripId) return "#/home";
  if (name === "trip") return `#/trip/${tripId}`;
  if (name === "expense") return `#/trip/${tripId}/expense/${id ?? "new"}`;
  return `#/trip/${tripId}/${name}`;
}

export function navigate(name, params = {}, { replace = false } = {}) {
  const path = pathFor(name, params);
  if (window.location.hash === path) {
    listener(parseHash(path));
    return;
  }
  if (replace) {
    const url = `${window.location.pathname}${window.location.search}${path}`;
    window.history.replaceState(null, "", url);
    listener(parseHash(path));
    return;
  }
  window.location.hash = path;
}

export function start() {
  window.addEventListener("hashchange", () => listener(parseHash()));
  if (!window.location.hash) {
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/home`);
  }
  listener(parseHash());
}
