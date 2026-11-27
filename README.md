# CloudNest

CloudNest — 台灣 VPS 虛擬主機與 Android 雲手機租借平台。

## 技術架構
- Next.js App Router + TypeScript
- Cloudflare Workers（OpenNext）
- Cloudflare D1 / R2 / KV

## Cloudflare Workers 建置設定
請在 Cloudflare Workers Builds 專案設定：
- Root directory：`/`（Repository 根目錄）
- Build command：`npm run build`（此命令會執行 `opennextjs-cloudflare build`）
- Deploy command：`npx opennextjs-cloudflare deploy`

不要把 Build command 設成 `next build`，因為它只會產生 Next.js `.next`，不會產生 Cloudflare Worker 所需的 `.open-next` 編譯輸出。

本機指令：
- `npm run dev`：啟動開發伺服器
- `npm run build`：建立 OpenNext Cloudflare Worker
- `npm run preview`：本機預覽 Worker
- `npm run deploy`：建置並部署 Worker

## Cloudflare 資源
建立 D1、R2、KV 後，將實際資源 ID／名稱填入 `wrangler.toml`。密鑰請使用 Cloudflare Secrets，禁止提交至 Git。

## 專案狀態
此 Repository 為全新專案，採繁體中文（台灣）介面。商品與價格目前為展示範例；正式金流、會員驗證及供應商 API 尚需完成整合，預設不啟用真實扣款或設備操作。
