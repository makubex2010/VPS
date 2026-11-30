# CloudNest

CloudNest — 台灣 VPS 虛擬主機與 Android 雲手機租借平台。

## 技術架構
- Next.js App Router + TypeScript
- Cloudflare Workers（OpenNext）
- Cloudflare D1 / R2 / KV

## Cloudflare Workers Builds 設定

請在 Cloudflare Workers Builds 專案設定：

- Root directory：Repository 根目錄
- Build command：`npm run cf:build`
- Deploy command：`npm run deploy`

**重要：Build command 與 Deploy command 必須分開。** `npm run cf:build` 會執行 OpenNext Cloudflare build；OpenNext 內部會呼叫專案的 `npm run build`，因此 `build` 必須保持為一般的 `next build`，不可把它設定成 OpenNext 命令，否則會造成無限遞迴。Deploy command 只部署已建置的 Worker，不會再次建置。

不要把 Build command 設成單獨的 `next build`，因為它不會產生 Cloudflare Worker 所需的 `.open-next` 編譯輸出。

## 本機指令

- `npm run dev`：啟動開發伺服器
- `npm run build`：一般 Next.js build
- `npm run cf:build`：建立 OpenNext Cloudflare Worker
- `npm run preview`：預覽已建置的 Worker
- `npm run preview:build`：先執行 OpenNext build 再本機預覽
- `npm run deploy`：部署已建置的 Worker
- `npm run deploy:all`：先執行 OpenNext build 再部署（本機手動使用）

## Cloudflare 資源

建立 D1、R2、KV 後，將實際資源 ID／名稱填入 `wrangler.toml`。密鑰請使用 Cloudflare Secrets，禁止提交至 Git。

## 專案狀態

此 Repository 為全新專案，採繁體中文（台灣）介面。商品與價格目前為展示範例；正式金流、會員驗證及供應商 API 尚需完成整合，預設不啟用真實扣款或設備操作。

## VMOS Cloud 雲手機供應商整合

本專案提供 VMOS Cloud 的伺服器端 V2 API 簽名、SKU 唯讀同步、設備庫存同步、管理員手動分配，以及已付款訂單的自動供應佇列。

### 首次設定

1. 在 Cloudflare Worker Secrets 設定（可在 Cloudflare Dashboard → Worker → Settings → Variables and Secrets 新增，或使用 Wrangler）：
   - `npx wrangler secret put VMOS_ACCESS_KEY`
   - `npx wrangler secret put VMOS_SECRET_KEY`
   - `npx wrangler secret put CRON_SECRET`（至少 32 字元的隨機值）
2. 套用新增的 D1 Migration：
   `npx wrangler d1 migrations apply vps --remote`
3. 部署後，管理員進入「管理後台 → 供應商設定」，確認 VMOS Cloud 供應商；再進入 SKU 對應頁同步型號，建立並啟用 30／90／365 天方案對應。
4. 在供應商設定中啟用 VMOS。啟用前會檢查 VMOS Secrets 及至少一筆啟用中的 SKU 對應。
5. 「設備庫存與手動分配」可同步 VMOS 帳戶設備，並把未分配設備綁定到 CloudNest 會員。

### 自動供應流程

- ECPay／NewebPay 的付款通知驗證成功後，現有付款流程會將訂單及佇列標記為待供應。**目前專案的金流仍是沙盒模式，正式收款尚未啟用。**
- Worker Cron 每 5 分鐘執行 `/api/cron/vmos-provisioning`。
- 供應工作只處理已付款、VMOS 供應商已啟用、SKU 對應已啟用的訂單。
- VMOS `customOrderNo` 由 CloudNest 訂單 ID 確定性產生；重試時沿用相同訂單號與相同參數，利用 VMOS 的冪等規則避免重複購買。
- VMOS 回報設備交付後，CloudNest 才會把租用實例及訂單更新為運作中／已啟用；等待交付會保留在佇列重查，達到重試上限則轉人工處理。
- Cron 使用 `CRON_SECRET` 驗證；請勿將此值放入前端或 Git。

### 重要限制

- 手動分配只建立 CloudNest 會員租用關係，不會將 VMOS 設備所有權轉移到其他 VMOS 帳號。
- 目前自動採購只支援已建立 SKU 對應的雲手機日數方案（30、90、365 天），不會猜測未配置的 SKU。
- 計時設備採購、供應商退款、設備轉移，以及 VMOS 端自動續費不會被此流程自動觸發。
- 新增 Migration 必須先套用到 Cloudflare D1；部署程式碼不會自動替遠端資料庫執行 Migration。
