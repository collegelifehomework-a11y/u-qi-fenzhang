// u起分帳_前端重製 — 以無頭 Chrome 執行 tests/e2e.html 並輸出結果
// 前置：先啟動開發伺服器（npm run dev）
// 執行：node tools/e2e.mjs
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { writeFile } from "node:fs/promises";
import path from "node:path";

const run = promisify(execFile);
const CHROME = process.env.CHROME || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const ORIGIN = process.env.ORIGIN || "http://127.0.0.1:5601";
const ROOT = path.resolve(import.meta.dirname, "..");

let stdout = "";
try {
  const result = await run(CHROME, [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--hide-scrollbars",
    `--user-data-dir=${path.join(ROOT, "tests", ".e2e-profile")}`,
    "--virtual-time-budget=45000",
    "--dump-dom",
    `${ORIGIN}/tests/e2e.html`
  ], { maxBuffer: 32 * 1024 * 1024, timeout: 120000 });
  stdout = result.stdout;
} catch (error) {
  if (error.stdout) stdout = error.stdout;
  else {
    console.error("無法啟動 Chrome：", error.message);
    process.exit(2);
  }
}

const match = stdout.match(/<pre id="out">([\s\S]*?)<\/pre>/);
if (!match) {
  console.error("找不到測試輸出（頁面可能未載入完成）");
  process.exit(2);
}

const text = match[1]
  .replaceAll("&lt;", "<")
  .replaceAll("&gt;", ">")
  .replaceAll("&amp;", "&")
  .trim();

let report;
try {
  report = JSON.parse(text);
} catch {
  console.error(text);
  process.exit(1);
}

await writeFile(path.join(ROOT, "tests", "e2e-result.json"), JSON.stringify(report, null, 2), "utf8");

console.log(`E2E：${report.passed}/${report.total} 通過，失敗 ${report.failed}，Console 錯誤 ${report.consoleErrors.length}`);
for (const row of report.results) {
  console.log(`${row.pass ? "PASS" : "FAIL"}  ${row.name}`);
  if (!row.pass) console.log(`      ${row.detail}`);
}
if (report.consoleErrors.length) {
  console.log("Console 錯誤：");
  for (const line of report.consoleErrors) console.log(`  - ${line}`);
}

process.exit(report.failed === 0 && report.consoleErrors.length === 0 ? 0 : 1);
