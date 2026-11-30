# CloudNest VMOS API 整合（第一階段）

## 已完成
- `src/lib/providers/vmos/client.ts`：VMOS OpenAPI V2 SHA-256 簽章客戶端。
- `POST /api/admin/providers/vmos/test`：僅管理員可用，唯讀查詢 Android 13、15 SKU。
- 測試端點不會購買、續租、重置或修改設備。
- 建立訂單方法支援 VMOS `customOrderNo`，固定單次購買 1 台、`autoRenew=false`，並驗證 Android 版本、國碼與 SKU ID。

## Cloudflare Worker Secrets
Cloudflare Dashboard → Workers & Pages → CloudNest Worker → Settings → Variables and Secrets 新增：
- `VMOS_ACCESS_KEY`：VMOS Developer → API 的 Access Key ID。
- `VMOS_SECRET_KEY`：VMOS Developer → API 的 Secret Access Key。

不要把密鑰放進 GitHub、D1 或前端。VMOS 官方 V2 簽章為 SHA-256(`SK + unixSeconds + path + exactBodyOrQuery`)；時間戳為秒，允許前後 5 分鐘。GET query 的順序及 URL 編碼必須與實際送出的 URL 完全一致；JSON body 必須單行序列化後以同一字串簽章及送出。

## 連線測試
部署後登入管理員帳號，呼叫 `POST /api/admin/providers/vmos/test`。成功時回傳 Android 13 與 Android 15 SKU 清單。此測試只讀取 SKU，不會產生費用。

## 尚未啟用付款後自動採購
本階段刻意不把 VMOS create API 接到付款回呼。下一階段必須先完成：
1. 將 CloudNest 商品與供應商 SKU 綁定（供應商 SKU ID、Android 版本、國碼、區域、規格）。
2. D1 provisioning job 原子 claim、lease、冪等及逾時對帳。
3. 付款成功後由背景 worker 呼叫 VMOS `createMoneyOrder`，傳入唯一且穩定的 `customOrderNo`；不得在付款 webhook 同步呼叫供應商。
4. 依 `getOrderByCustomOrderNo` 輪詢訂單狀態；支付狀態不等於設備交付完成，需確認設備交付資料後才標記 rental running。
5. 將設備識別碼及敏感連線資料安全儲存；會員只能存取自己的設備。
6. 完成續租、到期釋放、失敗告警與供應商費用上限。
7. VMOS 帳戶須有足夠供應商餘額；會員付款不會自動替 VMOS 帳戶充值。

## VMOS 官方文件
- API 文件：https://cloud.vmoscloud.com/vmoscloud/doc/en/server/OpenAPI.html
- V2 簽章與密鑰申請：https://cloud.vmoscloud.com/vmoscloud/doc/en/server/example.html
- SKU API：`/vcpcloud/api/padApi/getCloudGoodList`
- 建立設備：`/vcpcloud/api/padApi/createMoneyOrder`
- 以自訂訂單號查詢：`/vcpcloud/api/padApi/getOrderByCustomOrderNo`

目前已完成程式客戶端及唯讀連線測試端點；尚未取得帳戶密鑰，故未進行真實連線測試，也沒有建立任何收費設備。
