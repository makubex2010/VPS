# CloudNest 設備開通安全操作

## 已新增
- 管理員 API：`POST /api/admin/provisioning/{jobId}/retry`
- 僅管理員可重新排程。
- 僅接受 `failed` 或 `manual_review` 狀態。
- 達到最大重試次數時拒絕操作。
- 重新排程及操作者寫入 audit_logs。
- 不會直接呼叫供應商或建立真實設備。

## 供應商整合現況
目前程式碼只有統一的 `ComputeProviderAdapter` 介面與 Provider Registry，尚無可執行的 VPS 或雲手機供應商 Adapter。供應商管理頁的 Secret 檢查不代表 API 已完成連線測試。

## 開通前必備
1. 選定 VPS 供應商與雲手機供應商，取得官方 API 文件及測試帳號。
2. 實作每家供應商 Adapter，並在測試環境註冊。
3. 設計 idempotency key，防止工作重試時重複建立 VM。
4. 建立佇列 worker，使用原子 claim、租約、逾時回收、退避重試及 dead-letter。
5. 將登入密碼、API Token 等設備機密加密保存，僅授權會員短暫讀取。
6. 完成停止、啟動、重啟、重裝、終止等生命週期操作及權限測試。
7. 完成供應商沙盒端到端測試後，才可由管理員啟用正式 Adapter。
