export type ProxmoxNode = { node: string; status?: string; cpu?: number; maxcpu?: number; maxmem?: number; mem?: number };

export class ProxmoxApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "ProxmoxApiError";
  }
}

function normalizeApiUrl(value: string): URL {
  let url: URL;
  try { url = new URL(value); } catch { throw new Error("Proxmox API 網址格式錯誤。"); }
  if (url.protocol !== "https:") throw new Error("Proxmox API 必須使用 HTTPS。");
  if (url.username || url.password || url.search || url.hash || (url.pathname !== "/" && url.pathname !== "")) {
    throw new Error("Proxmox API 網址不可包含帳密、查詢參數、片段或額外路徑。");
  }
  const host = url.hostname.toLowerCase();
  if (!host.includes(".") || host === "localhost" || host.endsWith(".local") || host.endsWith(".lan") || host.endsWith(".internal")) {
    throw new Error("Proxmox API 必須使用可由 Cloudflare Worker 安全連線的公開網域（建議透過 Cloudflare Tunnel）。");
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":")) {
    throw new Error("不接受 IP 直連，請使用具 HTTPS 憑證的公開網域。");
  }
  if (url.port && url.port !== "443" && url.port !== "8006") throw new Error("Proxmox API 僅允許 HTTPS 443 或 8006 連接埠。");
  return url;
}

export class ProxmoxClient {
  private readonly baseUrl: URL;
  constructor(apiUrl: string, private readonly tokenId: string, private readonly tokenSecret: string, private readonly fetcher: typeof fetch = fetch) {
    this.baseUrl = normalizeApiUrl(apiUrl);
    if (!/^[^\s@!]+@[^\s!]+![A-Za-z0-9_-]{1,64}$/.test(tokenId)) throw new Error("Proxmox API Token ID 格式錯誤，應為 user@realm!tokenid。");
    if (!tokenSecret || tokenSecret.length < 16 || tokenSecret.length > 512) throw new Error("Proxmox API Token Secret 未設定或格式錯誤。");
  }

  async listNodes(): Promise<ProxmoxNode[]> {
    const url = new URL("/api2/json/nodes", this.baseUrl);
    let response: Response;
    try {
      response = await this.fetcher(url, {
        method: "GET",
        headers: { Authorization: `PVEAPIToken=${this.tokenId}=${this.tokenSecret}`, Accept: "application/json" },
        redirect: "error",
        signal: AbortSignal.timeout(10000)
      });
    } catch {
      throw new ProxmoxApiError("無法連線 Proxmox。請確認 HTTPS 網址、Cloudflare Tunnel、防火牆及憑證。", 0);
    }
    const raw = await response.text();
    if (!response.ok) {
      const message = response.status === 401 || response.status === 403
        ? "Proxmox API Token 驗證失敗或缺少 Sys.Audit 權限。"
        : `Proxmox API 回應錯誤（HTTP ${response.status}）。`;
      throw new ProxmoxApiError(message, response.status);
    }
    if (raw.length > 65536) throw new ProxmoxApiError("Proxmox 回應超過允許大小。", response.status);
    let parsed: { data?: unknown };
    try { parsed = JSON.parse(raw) as { data?: unknown }; } catch { throw new ProxmoxApiError("Proxmox 回傳格式不是有效 JSON。", response.status); }
    if (!Array.isArray(parsed.data)) throw new ProxmoxApiError("Proxmox 未回傳節點清單，請確認 API 權限。", response.status);
    return parsed.data.filter((item): item is ProxmoxNode => !!item && typeof item === "object" && typeof (item as ProxmoxNode).node === "string");
  }
}
