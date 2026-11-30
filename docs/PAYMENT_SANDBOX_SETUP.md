# CloudNest 金流測試環境設定

目前僅允許測試環境。API 會拒絕未設定 `PAYMENT_SANDBOX=true` 的請求，且固定使用兩家測試端點；程式沒有正式環境切換。

## Cloudflare Workers Secrets

在 Cloudflare Worker 的 Settings → Variables and Secrets 設定下列 Secrets（不可提交到 Git）：

- `PAYMENT_SANDBOX` = `true`
- `ECPAY_MERCHANT_ID` = 綠界測試特店編號
- `ECPAY_HASH_KEY` = 綠界測試 HashKey
- `ECPAY_HASH_IV` = 綠界測試 HashIV
- `NEWEBPAY_MERCHANT_ID` = 藍新測試商店代號
- `NEWEBPAY_HASH_KEY` = 藍新測試 HashKey
- `NEWEBPAY_HASH_IV` = 藍新測試 HashIV

測試帳密請從各金流商官方測試商店後台取得，不要把正式商店金鑰放入測試 Worker。

## 已新增

- `POST /api/payments/create`：登入會員為本人待付款訂單建立測試付款。
- `POST /api/payments/ecpay/notify`：驗證 ECPay CheckMacValue、訂單編號、金額後更新付款。
- `POST /api/payments/newebpay/notify`：驗證 NewebPay TradeSha、解密 TradeInfo、訂單編號、金額後更新付款。
- `/payment/checkout?orderId=<UUID>`：測試付款方式選擇頁。
- `/payment/result`：返回結果說明；實際狀態以伺服器通知為準。
- Migration `0004_payment_gateway_sandbox.sql`：付款欄位與事件去重表。

## 必須完成的測試

1. 對 Cloudflare D1 套用 migration 0004。
2. 設定上述六個金流測試 Secrets 及 PAYMENT_SANDBOX。
3. 綠界後台設定 ReturnURL 為 `https://你的網域/api/payments/ecpay/notify`。
4. 藍新測試商店設定 NotifyURL 為 `https://你的網域/api/payments/newebpay/notify`。
5. 分別完成測試付款，確認 D1 的 payments/orders 狀態更新。
6. 測試錯誤簽章、錯誤金額、重複通知、付款取消及逾時。

## 安全限制

- 前端不接觸 HashKey / HashIV。
- 只接受訂單所屬會員發起付款，金額由 D1 讀取。
- 只以驗證過的伺服器通知更新付款狀態。
- 目前未串接退款、定期定額、正式收款或設備自動開通。
- NewebPay MPG 欄位及通知行為須使用商店帳號實測，正式上線前依官方最新版本手冊做整合測試。
