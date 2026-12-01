# Contabo VPS 唯讀 API 整合

## Cloudflare Production Secrets

請在 Cloudflare Workers & Pages → VPS → Settings → Variables and Secrets → Production 設定以下四個 Secret：

- `CONTABO_CLIENT_ID`
- `CONTABO_CLIENT_SECRET`
- `CONTABO_API_USERNAME`（Contabo 帳戶 Email）
- `CONTABO_API_PASSWORD`（在 Contabo Security & Access 透過 Send Link 設定的 API Password）

不得將 Secret 寫入 D1、JSON 設定、前端程式碼或 Git。

## 管理後台供應商資料

在「管理後台 → 供應商設定」新增：

- 供應商代碼：`contabo-vps`
- 供應商名稱：`Contabo VPS`
- 服務類型：`VPS 虛擬主機`
- 供應方式：`第三方 API`
- Adapter 代碼：`contabo`
- Cloudflare Secret 名稱：`CONTABO_CLIENT_SECRET`
- 額外設定：`{}`

儲存後保持停用。點擊「檢查設定」即可執行唯讀測試。

## API 與安全界線

- OAuth2：`POST https://auth.contabo.com/auth/realms/contabo/protocol/openid-connect/token`
- Grant：`password`
- VPS 清單：`GET https://api.contabo.com/v1/compute/instances?page=1&size=100`
- 每次清單請求都產生 UUID `x-request-id`。
- API 回應只回傳經過白名單整理的 VPS 欄位；不回傳 Access Token 或完整供應商原始資料。
- 不記錄、回傳或寫入任何憑證。
- 此階段沒有任何 POST/PUT/PATCH/DELETE compute 操作，不會下單或改變主機。
- 讀取清單僅取得第一頁最多 100 筆；此階段不進行自動採購、方案同步或生命週期操作。

## 部署

Cloudflare Workers Builds：Build command 使用 `npm run cf:build`，Deploy command 使用 `npm run deploy`。部署成功後，管理員在供應商卡片執行「檢查設定」。
