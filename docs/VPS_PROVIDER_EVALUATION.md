# VPS 供應商第一階段評估（台灣市場／亞洲節點）

## 建議候選：LightNode（先做 API 沙盒驗證）
官方公開產品資料列出 Windows 與 Linux 映像，並列出台北、東京、新加坡、香港、首爾、曼谷等亞洲節點。公開方案頁顯示 Linux 入門方案約 USD 7.71/月（1 vCPU、2 GB RAM、50 GB NVMe、1 TB 流量），Windows VPS 入門方案約 USD 13.70/月（2 vCPU、4 GB RAM、50 GB NVMe、1 TB 流量）。價格與節點庫存會變動，不能直接當成 CloudNest 成本報價。

官方頁面：
- https://www.lightnode.com/
- https://go.lightnode.com/locations
- https://go.lightnode.com/zh/windows-vps
- https://go.lightnode.com/asia-vps
- https://www.lightnode.com/en-US/content/69 （官方曾公告 API 文件公開；整合前須取得可讀取的最新 API 文件及商務帳號權限）

## 其他候選
- Vultr：具備成熟的 Instance API 與亞洲節點；但需逐一確認可用 Windows 授權映像、各地區 SKU 與 Windows 成本後再納入。
- DigitalOcean：API 文件成熟、可程式化建立 Droplet，但官方明確表示不提供 Windows 映像且不支援 Windows 自訂映像，因此不符合 CloudNest 同時銷售 Windows/Linux VPS 的首選條件。

## 本階段決策
1. LightNode 作為第一個第三方 VPS API 候選，先進行文件審查與沙盒驗證；目前沒有建立實際 Adapter，也不會呼叫供應商。
2. Vultr 作為第二候選，保留 Linux/亞洲節點備援；Windows 能力未驗證前不可向客戶顯示為可購買。
3. 自建 VPS 以獨立 Adapter 處理，先選定 hypervisor（例如 Proxmox VE）與可安全觸達的控制平面後再實作。
4. 雲手機供應商另行評估，不可將 VPS API 當作 Android 雲手機 API。

## 必須取得的資料
- 官方 API 文件與版本、測試環境／測試帳號
- API Token 權限範圍、建立／刪除／重裝／狀態查詢 API
- OS image ID、region ID、plan/SKU ID 即時查詢方式
- Windows 授權費是否已含在價格內
- 建立失敗、逾時、重複請求的冪等規則
- IP、管理員密碼或初始憑證的回傳方式及安全要求
- 超額用量、流量、快照、備份、IPv4 與稅費

## 成本定價原則
供應商公開價只作初步估算。每個 SKU 上架前，須以供應商實際報價、匯率、稅費、IPv4、流量、備份、付款手續費與預留風險計算成本，再設定售價及毛利。不得用 Linux 價格推算 Windows 成本。
