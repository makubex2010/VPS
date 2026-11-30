# CloudNest 供應商 API 申請與測試設定（繁體中文）

本階段已建立 LightNode API client、LightNode 唯讀連線測試端點，以及 Alibaba Cloud Phone 的 SDK transport client。未提供 API 金鑰前，不會呼叫供應商；任何會計費的 create 操作不會自動執行。

## A. LightNode API Token 申請

官方申請教學：https://go.lightnode.com/lightnode-api
官方 Console：https://console.lightnode.com
官方 API 文件：https://apidoc.lightnode.com/en

步驟：
1. 登入 LightNode Console。
2. 左側導覽進入 Account。
3. 開啟 Token List / API Key。
4. 按 Apply API Key，填寫用途名稱，例如 `CloudNest-Test`。
5. 申請用途可填：`Integrate CloudNest rental platform for read-only region/package/image discovery and controlled VPS provisioning tests. No production automation until test validation.`
6. 等待核准並確認 Token 狀態為 Enabled。
7. Cloudflare Dashboard → Workers & Pages → CloudNest Worker → Settings → Variables and Secrets → Add Secret。
8. Name：`LIGHTNODE_API_TOKEN`；Value：貼上核准的 Token。不要貼在 GitHub、程式碼或 ChatGPT 對話。
9. 部署 Worker 後，以管理員呼叫 `POST /api/admin/providers/lightnode/test`。此測試只讀取 Region List，不會建立、刪除、啟動或停止主機。
10. 連線成功後，才可使用讀取 API 取得 region、package、image，再核對台灣／香港／新加坡／東京的實際 SKU 與價格。

LightNode 認證方式為 HTTP header `x-open-token`。官方文件指出 Create Instance 是非同步 API，需保存 asyncTaskUUID 與 ecsResourceUUID，再輪詢 `/asynctask/getResult` 直到 processResult=SUCCESS。初始密碼需符合官方 8–30 字元規則。請勿以文件中的範例 Token 或密碼呼叫真實 API。

## B. Alibaba Cloud Cloud Phone 申請

官方 API Overview：https://www.alibabacloud.com/help/en/ecp/api-eds-aic-2023-09-30-overview
官方 API Explorer：https://api.alibabacloud.com/product/eds-aic
產品 API：`eds-aic`，版本 `2023-09-30`

步驟：
1. 登入 Alibaba Cloud Console。
2. 建立專用 RAM User，不要使用主帳號 AccessKey。
3. 建立只允許 Cloud Phone EDS-AIC 必要操作的自訂 RAM Policy；初期只開放查詢規格、映像、區域、庫存及價格。建立、刪除、重置等付費／破壞性權限先不要授權。
4. 建立 AccessKey，安全保存 AccessKey ID 與 AccessKey Secret。
5. 確認帳戶已開通 Cloud Phone 服務及目標區域（官方文件列出的可用區域需依帳戶權限及庫存再次確認）。
6. 確認台灣市場的資料位置、串流連線品質、Android 版本、授權、轉售條款及實際價格。
7. Cloudflare Secrets 暫存名稱：`ALIBABA_CLOUD_ACCESS_KEY_ID`、`ALIBABA_CLOUD_ACCESS_KEY_SECRET`。目前程式尚未載入官方 SDK，這兩個 Secret 加入後不代表已連線成功。

重要：Alibaba Cloud EDS-AIC 使用 RPC 簽章 OpenAPI。官方建議使用官方 SDK，並建議以 RAM 最小權限保護 AccessKey；自訂簽章可能需要技術支援協助。本專案不自行重寫簽章演算法。官方建立群組 API 會產生費用；程式預設 AutoPay=false、AutoRenew=false，且目前不會觸發 CreateAndroidInstanceGroup。

## C. 本階段程式

- `src/lib/providers/lightnode/client.ts`：LightNode region/package/image、建立、task 查詢、detail、start/stop/reboot/release client。
- `src/app/api/admin/providers/lightnode/test/route.ts`：管理員限定的唯讀 Token 測試，只查 region list。
- `src/lib/providers/alibaba-cloud-phone/client.ts`：Alibaba Cloud Phone SDK transport client；需注入官方 SDK transport，尚未建立實際 SDK client。
- `docs/PROVIDER_API_APPLICATION_GUIDE.md`：本申請教學。

## D. 啟用安全限制

- 不可由前端直接呼叫供應商 API。
- LightNode 建立 VPS 前，必須驗證供應商 SKU、區域、映像、Firewall、成本上限與訂單唯一 job。
- LightNode create 是非同步流程；若呼叫逾時，必須先以資源清單／任務查詢對帳，不可盲目重送。
- Alibaba 雲手機群組建立可能產生費用，未完成成本核算及管理員核准前禁止呼叫。
- 供應商密鑰只放 Cloudflare Secrets，絕不可放 D1 config_json 或 Git。
- 本階段尚未把 Adapter 註冊到正式自動開通佇列；不會因測試付款建立付費設備。
