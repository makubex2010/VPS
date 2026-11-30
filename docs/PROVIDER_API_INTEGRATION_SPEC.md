# CloudNest 供應商 API 整合規格（2026-11-30）

本文件整理官方公開 API 文件，作為下一個程式實作階段的契約。這不是已完成的供應商串接；目前沒有發送供應商 API 請求，也沒有建立付費資源。

## 一、VPS：LightNode 第一優先

官方文件：https://apidoc.lightnode.com/en
API Base URL：`https://openapi.lightnode.com`
認證：HTTP Header `x-open-token`，Token 從 LightNode Console 申請。
官方 API 目錄列出：
- POST `/instance/create`
- POST `/instance/delete`
- POST `/instance/stop`
- POST `/instance/start`
- POST `/instance/restart`
- POST `/instance/reinstall`
- POST `/instance/reset-password`
- GET instance list/details
- GET image list、region list、package list、SSH key list、安全組
- GET async task result

### 建立流程（必須非同步）
1. 從供應商即時查詢 region、package、image、firewall/SSH key。
2. 驗證商品快照映射到允許的供應商 SKU；不可接受前端任意 packageCode/image UUID。
3. 以 CloudNest provisioning job UUID 作為內部冪等識別，寫入供應商請求紀錄。
4. 呼叫 create，保存 asyncTaskUUID 與 ecsResourceUUID。
5. 輪詢 task result；只有 processResult=SUCCESS 才更新 rental instance 為 running/active。
6. 以 instance details 再確認 IP、OS、規格，才把交付資訊提供給會員。
7. 若請求逾時但供應商已建立資源，先以供應商資源列表／請求標記對帳，不能直接重送 create。

官方建立文件指出建立 API 是非同步，回傳 asyncTaskUUID 與 ecsResourceUUID；需要查詢任務直到 processResult=SUCCESS。建立範例使用 x-open-token header，密碼登入支援 Linux root 與 Windows Administrator。初始密碼規則與主機名稱限制須在 Adapter 驗證，不可將範例密碼用於正式請求。

### CloudNest Adapter 映射
- provision：建立請求 + 保存 task/resource ID + 輪詢任務結果。
- getStatus：instance details/list 正規化狀態。
- start/stop/reboot/terminate：對應官方生命週期 API。
- reinstall：獨立高風險管理操作，需會員二次確認、快照警告及審計紀錄。
- resetPassword：僅在會員明確要求後執行；新密碼不得寫入 logs。
- inventory：region/package/image 查詢快取需設短 TTL，結帳時再次驗庫存與價格。

### Secrets
Cloudflare Worker Secret 名稱建議：`LIGHTNODE_API_TOKEN`。只存 Secret 值，不寫入 D1 config_json、Git、前端或 audit metadata。使用具最小權限的專用 API Token；若供應商無法限制權限，需以獨立帳戶及支出上限降低風險。

## 二、VPS：Vultr 備援候選

官方文件：https://www.vultr.com/api/
Windows Server 公開映像有額外授權費；不得以 Linux SKU 價格推估 Windows 毛利。每個地區、映像及方案必須以 API 即時查價並核對授權費後才可上架。
目前只列為候選，未建立可執行 Adapter。

## 三、雲手機：Alibaba Cloud Cloud Phone 第一優先評估

官方 API Overview：https://www.alibabacloud.com/help/en/ecp/api-eds-aic-2023-09-30-overview
產品 API 版本：`eds-aic/2023-09-30`，採 RPC 簽章風格，官方提供多語言 SDK。
官方目錄包含：
- CreateCloudPhoneNode / DescribeCloudPhoneNodes / DeleteCloudPhoneNodes
- CreateAndroidInstanceGroup / DescribeAndroidInstanceGroups / DeleteAndroidInstanceGroup
- DescribeAndroidInstances
- AuthorizeAndroidInstance
- StartAndroidInstance / StopAndroidInstance / RebootAndroidInstancesInGroup / ResetAndroidInstancesInGroup
- StartInstanceAdb / StopInstanceAdb / ListInstanceAdbAttributes
- 查詢規格與資源庫存

### 重要計費與資源模型
Alibaba Cloud 的 Cloud Phone 具有 matrix（雲手機伺服器／資源矩陣）與 Android instance group / instances 的分層。建立 matrix 可能是取得一台實體伺服器資源，再切分成多個 Android instances；不可將「一台 matrix」直接當成「一台手機」計價。需先決定由 CloudNest 承擔 matrix 成本、再切分租給會員，或採購供應商支援的獨立實例計費模型。

### 安全
- 使用 RAM 子帳號及最小權限 AccessKey，不使用主帳號 AccessKey。
- AccessKey 只存 Cloudflare Secrets。
- ADB 公網映射屬高風險功能，預設關閉；只有支援工單與短期授權時才可開啟。
- Reset / image change 可能清除裝置資料，必須顯示不可逆警告並留存會員確認。
- 先確認台灣客戶可用區域、Android 版本、串流/控制 SDK 授權、資料落地及服務條款。

## 四、雲手機：MoreLogin 第二候選

官方文件：https://guide.morelogin.com/api-reference/cloud-phone
Open API base URL：`https://api.morelogin.com`，OAuth2 遠端存取；Local API 只適用於執行 MoreLogin Client 的本機，不可由 Cloudflare Worker 直接使用。
官方文件列出建立、啟停、刪除、重置、檔案管理、直播、ADB、配額等能力。需要取得商務 API 權限、OAuth client、價格及允許轉售／租賃的書面確認後，才可作為正式供應來源。

## 五、統一 Adapter 的安全與資料模型要求

在開始真實 provision 前，必須補足：
1. idempotency：每個 job 對應唯一 provider request key；超時先 reconciliation，禁止盲目重送。
2. worker：原子 claim、lease、lease expiry recovery、指數退避、dead-letter。
3. credential vault：設備密碼／ADB 憑證以 Worker 可用的加密金鑰封存；D1 僅存密文及 key version。
4. webhook/poll：供應商狀態轉換需有來源驗證、重放保護及事件去重。
5. reconciliation：定期比對 CloudNest rental_instances 與供應商資源，偵測孤兒資源及漏單。
6. termination：先確認租期到期、寬限期、會員通知及資料刪除政策，再終止供應商資源。
7. cost guard：每供應商月預算、每日建立數量、最大並發、區域 allowlist、SKU allowlist。
8. audit：記錄操作者、job、供應商資源 ID、操作類型及結果；絕不記錄 Token、密碼或完整 API body。

## 六、端到端驗收條件

- 測試帳號只能建立 allowlist 中的測試 SKU。
- 同一 job 重送十次，供應商只建立一個實例。
- create timeout 後能 reconciliation，不重複建立。
- task pending / failed / success 三種結果都正確映射。
- 供應商回傳密碼不出現在 logs、錯誤訊息或 analytics。
- 租期到期先通知及停機，寬限期後才依政策終止。
- 付款通知重放、訂單金額不符、取消付款都不能觸發設備建立。
- 一般會員不可呼叫供應商管理 API。
