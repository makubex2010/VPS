# CloudNest 混合式 VPS 第一階段（低預算）

## 決策
- 供應方式：自建 + 第三方 API。
- 作業系統：Windows 與 Linux。
- 預算：低；採先驗證、後採購，不預先建立付費 VM。
- VMOS Cloud 雲手機沿用既有供應商、SKU 對應、庫存及開通流程，不與 VPS Adapter 共用商品或採購邏輯。
- LightNode 申請遭拒後保留既有程式與目錄查詢功能，但供應商維持停用；不得把申請拒絕視為可轉售授權。

## 本次程式變更
- 新增 Proxmox API 唯讀連線測試。
- 連線測試只呼叫 `GET /api2/json/nodes`，不建立、停止、重啟、重裝或刪除 VM。
- Proxmox API 必須使用 HTTPS 公開網域；建議透過 Cloudflare Tunnel 暴露受限制的管理端點。不要將 Proxmox 管理介面直接裸露在公網。
- API Token 建議建立專用使用者與最小權限 Token，僅授予所需節點的 `Sys.Audit`。Secret 只存 Cloudflare Worker Secret；D1 設定只保存 Secret 名稱、API URL、Token ID 與可選節點名稱。
- 新增供應商預設停用。唯讀連線成功不代表已完成 VM 開通 Adapter，也不會允許訂單自動採購。

## 管理後台設定
新增 VPS 供應商：
- 供應商代碼：`proxmox-selfhosted`
- 名稱：`CloudNest 自建 Proxmox`
- 類型：`VPS 虛擬主機`
- 供應方式：`自建設備`
- Adapter 代碼：`proxmox`
- Secret 名稱：`PROXMOX_API_TOKEN_SECRET`
- 額外設定 JSON：
```json
{
  "apiUrl": "https://pve-api.example.com:8006",
  "tokenId": "cloudnest@pve!cloudnest-readonly",
  "nodeName": ""
}
```

在 Cloudflare Worker → Settings → Variables and Secrets 新增 Secret：
- 名稱：`PROXMOX_API_TOKEN_SECRET`
- 值：Proxmox API Token Secret（不是 Token ID）

然後在供應商卡片按「檢查設定」。成功結果只代表可讀取節點清單。

## Windows / Linux 上架規則
- Linux 與 Windows 必須分開建立映像及 SKU。
- Windows SKU 必須先確認合法授權、授權成本及可用映像；不得把 Windows 當成免費模板或套用 Linux 成本。
- 尚未完成授權、資源容量、IP 配額、備份與網路限制核算前，Windows SKU 不可上架。
- 初期先以 Linux 測試 VM、人工審核方式驗證；自動化採購預設關閉。

## 後續開發門檻
1. 完成 Proxmox API 唯讀節點、儲存區、網路及模板目錄。
2. 建立 VM 建立前的資源配額與模板 allowlist。
3. 實作帶冪等鍵的非同步開通佇列及資源對帳。
4. 實作啟動、停止、重啟、重裝、終止等操作與二次確認。
5. 加密保存初始密碼；僅會員本人短暫讀取，不寫入日誌。
6. Windows 授權及第三方供應商轉售權限取得書面確認。
7. 完成端到端測試後，才允許管理員啟用真實開通。
