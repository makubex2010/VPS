# CloudNest 金流管理中心

## 管理介面
- 管理後台新增「交易與付款紀錄」入口：`/admin/payments`
- 僅管理員可透過 `GET /api/admin/payments` 讀取交易資料。
- 可依付款狀態及金流渠道篩選，顯示最近最多 100 筆。
- 顯示交易總筆數、已付款金額、待付款及失敗筆數。
- 不回傳金流原始通知內容、HashKey、HashIV 或 Secret。

## 安全界線
- 此階段僅提供唯讀查詢，不允許後台手動將付款改成成功或失敗。
- 金流密鑰只放 Cloudflare Worker Secrets，不存入 D1 或前端。
- 金流啟用狀態仍由 Cloudflare 環境變數控制；管理頁不提供資料庫保存密鑰的功能。
- 付款狀態只能由已驗證的金流伺服器通知更新。

## 上線前
1. 確認雙金流 PR #13 已合併。
2. 在 D1 套用 `migrations/0004_payment_gateway_sandbox.sql`。
3. 完成綠界及藍新測試商店設定與通知 URL。
4. 以管理員、一般會員及未登入狀態測試管理 API 權限。
