# CloudNest Vultr VPS API 整合（第一階段）

## 目的
以 Vultr 作為第一個第三方 VPS 技術整合候選，供應 Linux 與 Windows VPS，優先驗證亞洲地區可用性、方案價格與 OS 清單。VMOS Cloud 雲手機完全獨立，不修改其 API、SKU、庫存或開通流程。

## 本階段程式能力
- Vultr API Key 驗證：唯讀呼叫 `GET /v2/account`。
- 目錄同步：`GET /v2/regions`、`GET /v2/plans`、`GET /v2/os`。
- 指定地區供應方案：`GET /v2/regions/{region-id}/availability`。
- 所有請求只讀取資料，不建立、停止、重啟、重裝或刪除實例。
- API Key 僅從 Cloudflare Worker Secret 讀取，不保存到 D1 或前端。

## 後台供應商設定
- 代碼：`vultr-vps`
- 名稱：`Vultr VPS`
- 類型：`VPS 虛擬主機`
- 供應方式：`第三方 API`
- Adapter 代碼：`vultr`
- Secret 名稱：`VULTR_API_KEY`

在 Cloudflare Worker → Settings → Variables and Secrets 新增 Secret：
- Name：`VULTR_API_KEY`
- Value：Vultr 帳戶產生的 API Key

建議 API Key 權限採最小必要原則。第一階段只需帳戶讀取、地區、方案、OS 及地區供應量查詢；若 Vultr API Key 權限目前無法細分，請保護好 Key 並避免放入瀏覽器、D1 或 GitHub。

## 測試步驟
1. 在管理後台新增上述供應商設定，保持停用。
2. 設定 Cloudflare Secret 後重新部署 Worker。
3. 按「檢查設定」驗證 API Key。
4. 按「同步目錄」取得地區、方案與 OS。
5. 以 Singapore（若 API 回傳 `sgp`）及 Tokyo 等實際回傳的亞洲地區查詢可用方案；不可硬編碼地區或 OS ID。
6. 確認 OS 清單內 Windows Server 版本、授權計價及可售地區後，才可規劃 Windows SKU。

## 商業與轉售限制
Vultr Partner Program 有獨立申請與核准流程；加入計畫本身不等於自動取得轉售或再授權權利。正式對外販售前，需取得 Vultr 對 CloudNest 轉售/代管模式的書面確認及適用合作協議。技術測試與目錄查詢不代表已取得商業轉售許可。

## 尚未開放
- 建立實例、終止實例、開關機、重啟及重裝。
- 訂單付款後自動採購。
- 對會員顯示 Windows 方案售價。
以上需完成合作授權確認、成本核算、冪等開通佇列、資源對帳、密碼安全交付及端到端測試後再開放。
