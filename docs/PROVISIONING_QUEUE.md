# CloudNest 設備自動開通佇列

## 本階段
- 新增 D1 migration 0005：`provisioning_jobs` 持久化佇列表，包含狀態、重試次數、上限、可執行時間、鎖定時間與錯誤摘要。
- 綠界與藍新付款通知通過簽章、金額及訂單驗證後，使用同一個 D1 batch 將訂單改為 `provisioning` 並建立 queued 工作。
- `order_id` 唯一索引確保同一訂單不會因金流重複通知而產生多筆開通工作。
- 新增管理員唯讀 API `GET /api/admin/provisioning` 與頁面 `/admin/provisioning`，可檢視佇列與狀態統計。
- 後台首頁增加付款管理與設備開通佇列入口。

## 目前不會自動建立真實設備
本版本只會將已付款訂單安全地排入佇列。尚未提供 job worker、鎖定／租約、供應商 Adapter 實作、供應商冪等鍵、設備連線資訊加密儲存及失敗補償流程。因此不會呼叫第三方或自建設備，避免重複開機、重複計費或錯誤派發。

## 部署步驟
1. 確認雙金流程式已合併至 main。
2. 對 Cloudflare D1 套用 `migrations/0005_provisioning_queue.sql`。
3. 確認付款 Migration 0004 已先套用。
4. 部署後以管理員登入 `/admin/provisioning`。
5. 以金流商測試帳號完成付款，確認訂單變成 provisioning，且只有一筆 queued 工作。

## 下一階段仍需完成
- Cloudflare Queues consumer 或受保護的 Cron worker。
- 原子 claim、lease timeout、指數退避與 dead-letter。
- 自建 VPS agent、第三方 VPS API、雲手機供應商 Adapter。
- 供應商請求冪等、輪詢狀態、取消／補償。
- 連線密碼／Token 加密儲存與會員端安全顯示。
- 付款通知、開通失敗及人工介入告警。
