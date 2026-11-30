# CloudNest 供應商 SKU 與租期對應

Migration 0007 新增 `provider_plan_mappings`，讓每個 CloudNest 雲手機租期方案對應到供應商實際 SKU。

欄位包括：
- CloudNest provider / product / rental plan
- 供應商 SKU ID、供應商區域、國家代碼
- Android 版本
- 供應商方案實際天數
- 供應商成本（最小貨幣單位）與幣別
- active 開關（預設停用）

管理 API：
- `GET /api/admin/provider-plan-mappings`：管理員讀取對應清單。
- `POST /api/admin/provider-plan-mappings`：管理員新增或更新對應；同一供應商與租期方案只允許一筆。

安全限制：
- 只允許 cloud_phone 類型供應商、商品與方案。
- SKU 對應啟用不會觸發採購。
- 此 API 不會呼叫 VMOS createMoneyOrder，也不會呼叫其他供應商付費 API。
- 實際自動開通仍需背景工作佇列、原子鎖、供應商訂單冪等及交付狀態核對。

## 套用 Migration
在 Cloudflare D1 Console 執行 `migrations/0007_provider_plan_mappings.sql`，或部署流程使用 Wrangler migrations。請先確認 0001–0006 均已套用。

## VMOS API 修正
VMOS `getOrderByCustomOrderNo` 是 GET，不是 POST。客戶端已改為 GET，並以 URLSearchParams 產生實際 query string，再以完全相同的原始 query string 計算 V2 簽章。VMOS V2 規格要求 GET 簽章內容與送出的 query string 順序及編碼完全一致。

官方依據：
- V2 簽章指南：https://cloud.vmoscloud.com/vmoscloud/doc/en/server/example-v2.html
- API 文件：https://cloud.vmoscloud.com/vmoscloud/doc/en/server/OpenAPI.html
