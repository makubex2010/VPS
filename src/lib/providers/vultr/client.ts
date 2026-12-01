const API_BASE = "https://api.vultr.com/v2";
export class VultrApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); this.name = "VultrApiError"; }
}
export type VultrRegion = { id: string; city?: string; country?: string; continent?: string; options?: string[] };
export type VultrPlan = { id: string; vcpu_count?: number; ram?: number; disk?: number; bandwidth?: number; monthly_cost?: number; type?: string };
export type VultrOs = { id: number; name: string; arch?: string; family?: string };

export class VultrClient {
  constructor(private readonly apiKey: string, private readonly fetcher: typeof fetch = fetch) {
    if (!apiKey || apiKey.length < 16 || apiKey.length > 512 || /\s/.test(apiKey)) throw new Error("Vultr API Key 未設定或格式錯誤。");
  }
  private async get<T>(path: string): Promise<T> {
    let response: Response;
    try {
      response = await this.fetcher(new URL(path, API_BASE), {
        method: "GET",
        headers: { Authorization: `Bearer ${this.apiKey}`, Accept: "application/json" },
        redirect: "error",
        signal: AbortSignal.timeout(10000)
      });
    } catch { throw new VultrApiError("無法連線 Vultr API，請檢查 Cloudflare Worker 網路與供應商狀態。", 0); }
    const raw = await response.text();
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) throw new VultrApiError("Vultr API Key 驗證失敗或權限不足。", response.status);
      if (response.status === 429) throw new VultrApiError("Vultr API 請求頻率過高，請稍後再試。", 429);
      throw new VultrApiError(`Vultr API 回應錯誤（HTTP ${response.status}）。`, response.status);
    }
    if (raw.length > 1_000_000) throw new VultrApiError("Vultr API 回應超過允許大小。", response.status);
    try { return JSON.parse(raw) as T; } catch { throw new VultrApiError("Vultr API 回傳格式不是有效 JSON。", response.status); }
  }
  async testConnection(): Promise<void> {
    const result = await this.get<{ account?: { email?: string; name?: string } }>("/account");
    if (!result || typeof result !== "object" || !result.account) throw new VultrApiError("Vultr API 未回傳帳戶資料，請確認 API Key。", 502);
  }
  async listRegions(): Promise<VultrRegion[]> {
    const result = await this.get<{ regions?: VultrRegion[] }>("/regions");
    return Array.isArray(result.regions) ? result.regions : [];
  }
  async listPlans(): Promise<VultrPlan[]> {
    const result = await this.get<{ plans?: VultrPlan[] }>("/plans");
    return Array.isArray(result.plans) ? result.plans : [];
  }
  async listOperatingSystems(): Promise<VultrOs[]> {
    const result = await this.get<{ os?: VultrOs[] }>("/os");
    return Array.isArray(result.os) ? result.os : [];
  }
  async listRegionAvailability(regionId: string): Promise<VultrPlan[]> {
    if (!/^[a-z0-9-]{2,16}$/.test(regionId)) throw new Error("Vultr 地區代碼格式錯誤。");
    const result = await this.get<{ plans?: VultrPlan[] }>(`/regions/${encodeURIComponent(regionId)}/availability`);
    return Array.isArray(result.plans) ? result.plans : [];
  }
}
