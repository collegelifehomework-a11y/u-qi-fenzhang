# u 起分帳・前端重製（第一階段雛形）

與舊版 `前端學習` 完全隔離的獨立專案。**所有資料都是本機假資料，操作為模擬，不連 Google Sheets／GAS。**

- 版本：`0.1.0-rebuild`
- 技術：原生 HTML / CSS / ES Modules，**無建置工具、無框架、無第三方套件**
- 語言：繁體中文
- 設計：Mobile First；手機底部五項導覽；平板單欄、桌面側欄＋多欄版型
- 儲存：`localStorage`，命名空間 `uqsz2:`（示範資料 `uqsz2:demo-db:v1`、外觀 `uqsz2:prefs:v1`）

## 啟動

```powershell
cd "C:\Users\USER\Desktop\Agent\u起分帳_前端重製"
node tools/serve.mjs
# http://127.0.0.1:5601/
```

> Windows PowerShell 若擋下 `npm.ps1`，可直接用 `node tools/serve.mjs`，或改用 `npm.cmd run dev`。

| 指令 | 說明 |
| --- | --- |
| `npm run dev` / `node tools/serve.mjs` | 啟動本機靜態伺服器（port 5601） |
| `npm test` / `node --test tests/unit/model.test.mjs` | 金額、分攤、折扣、回饋、行程時間單元測試 |
| `npm run test:e2e` / `node tools/e2e.mjs` | 以無頭 Chrome 操作真實 UI 的端到端測試（需先啟動伺服器） |
| `npm run shots` / `node tools/shoot.mjs` | 以 CDP 在 360／390／768／1280 真實視窗寬度量測、截圖（需先啟動伺服器） |

## 第一階段畫面

| 畫面 | 路由 | 已實作 |
| --- | --- | --- |
| 首頁 | `#/home` | 旅程清單、狀態、建立旅程、以邀請碼加入 |
| 旅程總覽 | `#/trip/:id` | 花費摘要、個人分攤、未結清、最近支出、每日摘要、分類占比 |
| 行程 | `#/trip/:id/schedule` | 日期列與行程同步左右滑動、每日開始時間、時間軸、停留時間、景點長按／滑鼠拖曳排序、景點之間獨立交通、新增／編輯／刪除景點、地址＋Google Maps 連結 |
| 記帳 | `#/trip/:id/ledger` | 日期分組、搜尋、日期篩選、排序、收合、已取消標記、統計與分類小計 |
| 新增／編輯支出 | `#/trip/:id/expense/new`、`.../expense/:expenseId` | 逐項／總額、分攤方式（位於基本資料後）、品項分配、四種分攤、折扣與回饋折疊區塊、付款人／方式、即時試算、驗證、軟取消／恢復 |
| 旅伴 | `#/trip/:id/companions` | 成員、角色、邀請碼複製／重新產生、新增／編輯／退出（模擬） |
| 結算 | `#/trip/:id/settle` | 應付／應收、每人差額、分類金額與占比、建議還款（模擬）、規則說明 |
| 設定 | `#/prefs` | 3 種風格 × 4 主題色 × 3 顯示模式 × 2 字級、即時預覽、保存／取消／恢復預設、重設示範資料 |

## 已落實的規則

- **四種分攤**：個人費用、平均分攤、自訂金額、依品項分攤（逐品項分配數量，過期或超額會驗證）。
- **金額單位**：日圓以 **0.1 日圓（角）** 為最小單位，內部整數運算；分攤尾差用最大餘數法，確保加總等於總額。
- **台幣**：現金依匯率換算後四捨五入為整數；信用卡以帳單實際扣款為準。
- **支出分類**：餐飲、交通、住宿、購物、門票、其他；結算顯示金額與占比。
- **回饋**：僅「按比例分配」與「全歸刷卡人」兩種；結算時刷卡人的有效墊付會扣除回饋，避免應收／應付出現差額。
- **刪除支出**：軟取消（`status: "cancelled"`），保留紀錄、可恢復、不列入統計。
- **交通方式**：走路、汽車、公車、自行車、機車、火車、捷運、飛機、船（共 9 種）。
- **行程路段**：交通方式與交通時間屬於「前後兩個景點」之間的路段資料；新增景點表單不再包含交通欄位，路段可獨立新增、編輯、刪除。
- **行程保存**：景點新增／編輯／刪除、拖曳排序、路段交通皆寫入 `localStorage`，重新整理後仍會載入；不影響其他旅程資料。
- **加入規則**：首次加入只需邀請碼；退出後重新加入需管理者核准（此階段僅 UI 與狀態模擬）。
- **地圖**：第一階段只提供地址與 Google Maps 外部連結，不內嵌地圖。
- **旅程隔離**：所有支出、成員、景點皆以 `tripId` 篩選，不同旅程不互相顯示。

## 架構

```text
index.html                 入口（5 個 CSS + start.js）
start.js                   composition root：套用外觀、註冊路由、事件委派
engine/                    store（單一 state）、prefs、hash routes
model/                     money／split／expense／settle／schedule 純函式
gateway/stub.js            示範資料、uid、localStorage 讀寫、重設
screens/                   home／trip／schedule／ledger／expense／companions／settle／prefs
widgets/                   topbar／bottomNav／modal／toast／icons
shared/                    html tagged template（SafeString）、格式化
theme/                     tokens／base／chrome／widgets／screens
tests/                     unit（node:test）、e2e.html
tools/                     serve.mjs、e2e.mjs、shoot.mjs
screenshots/               四種寬度實測截圖
```

- `shared/markup.js` 的 `html` 會回傳 SafeString，巢狀模板不重複跳脫；動態文字一律跳脫。
- `engine/store.js` 目前是單一 state ＋ `commit()` 通知重繪；畫面只讀 state，不直接碰 localStorage。
- 尚未引入 Service Worker／manifest，避免重現舊版 cache-first 造成的更新問題。

## 驗證結果（2026-12-04）

環境：Node `v24.19.0`、Chrome `158.0.8127.89`、Windows。

| 項目 | 結果 |
| --- | --- |
| 單元測試 `node --test` | **16 / 16 通過** |
| E2E `node tools/e2e.mjs` | **30 / 30 通過**，Console 錯誤 **0** |
| 版面量測 `node tools/shoot.mjs` | **36 項檢查**（4 寬度 × 9 頁），水平溢出 **0**，Console 錯誤頁 **0** |
| 觸控尺寸 | 360／390 寬、9 個主要頁面的可見互動元件高度皆 **≥ 44px** |
| 導覽 | 五項底部導覽切換、active 狀態皆通過 |
| 表單 | 建立旅程、加入旅程、新增／編輯／取消支出、新增景點、外觀保存皆通過 |
| 旅程隔離 | t2 不出現 t1 的支出 |
| 截圖 | `screenshots/`：4 種寬度 × 9 個頁面共 36 張＋深色模式 2 張 |

本輪新增的實測項目：

- 分攤方式確實位於「基本資料」與「消費明細」之間。
- 折扣與回饋可展開／收合，展開後欄位仍可正常輸入與計算。
- 日期列左右滑動後，日期列選取狀態與下方景點內容同步切換。
- 新增景點視窗已無交通方式與交通時間欄位。
- 滑鼠拖曳與手機長按拖曳都能調整景點順序。
- 景點之間可獨立新增、編輯、刪除交通方式與時間，且不影響景點資料。
- 重新整理頁面後，景點、排序、路段交通仍存在。
- 在非第一天新增景點後重新整理，會停留在原本日期並看見該景點。

量測報告原始檔：`tests/layout-report.json`；E2E 原始輸出：`tests/e2e-result.json`。

### 截圖索引

- 手機窄螢幕：`360-home.png`
- 手機一般螢幕：`390-trip.png`、`390-schedule.png`、`390-ledger.png`、`390-expense-new.png`、`390-companions.png`、`390-settle.png`、`390-prefs.png`
- 平板：`768-trip.png`、`768-settle.png`
- 桌面：`1280-home.png`、`1280-trip.png`、`1280-ledger.png`、`1280-settle.png`
- 深色模式：`390-dark-prefs.png`、`390-dark-ledger.png`

## 本輪變更檔案（2026-12-04）

| 檔案 | 變更 |
| --- | --- |
| `screens/expense.js` | 分攤方式移到基本資料後；折扣與回饋改為 `<details>` 折疊區塊；保留原計算與驗證 |
| `screens/schedule.js` | 日期滑動同步、記住每趟旅程的最後日期、景點拖曳排序、景點間路段交通、移除景點表單交通欄位、所有行程操作即時保存 |
| `engine/store.js` | `ui.schedule` 增加 `tripId`，避免不同旅程共用日期選取狀態 |
| `model/schedule.js` | 新增 `legKey()`／`indexLegs()`；時間軸改讀路段資料，保留舊資料相容 |
| `gateway/stub.js` | 新增獨立 `legs` 資料、示範路段；載入時自動把舊景點交通欄位轉為路段 |
| `widgets/glyphs.js` | 新增拖曳把手圖示 |
| `theme/screens.css` | 日期滑動、拖曳狀態、路段列、折疊區塊樣式 |
| `tests/unit/model.test.mjs` | 新增路段索引、獨立交通時間與舊資料遷移測試（16 項） |
| `tests/e2e.html` | 新增分攤位置、折疊、日期滑動、拖曳、路段 CRUD、重新整理持久化測試（30 項） |
| `README.md` | 更新交通清單、完成範圍與測試結果 |

## 尚未實作／本階段刻意不做

- Google Sheets／GAS 串接、正式帳務資料、正式權限驗證、正式結算與付款狀態機。
- 離線記帳、PWA 安裝、Service Worker 快取、通知。
- 多人共同付款（目前為單一付款人）、部分付款、退款、爭議申訴。
- 內嵌地圖、行程跨日複製、匯率即時來源。
- 使用者帳號、跨裝置同步、邀請碼寄送。

## 待確認事項（未定案，不視為正式規格）

1. 介面風格與主題色最終選擇（目前 3 風格 × 4 色皆可預覽，預設「清爽簡約＋深綠」）。
2. 「旅程狀態」是否改由日期自動判定；目前首頁已依日期顯示進行中／規劃中／已結束（封存為手動）。
3. 回饋點數與台幣的固定換算（目前示範 1 點 = NT$1）。
4. 分類是否固定六類，或允許旅程自訂分類。
5. 結算尾差與跨幣別付款的正式規則，仍需以 Notion／GAS 規格為準。
6. 平板是否要提前使用雙欄（目前 900px 以上才切換桌面版型）。
7. 旅伴退出期間，既有支出的分攤會以「目前仍在旅程中的成員」重算；尚未實作分攤快照。此為雛形限制，重新核准加入後會恢復。
