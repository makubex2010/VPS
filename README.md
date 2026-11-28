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
