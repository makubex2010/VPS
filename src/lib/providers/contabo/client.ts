export type ContaboInstance = {
  instanceId?: number | string;
  displayName?: string;
  name?: string;
  status?: string;
  productName?: string;
  productType?: string;
  region?: string;
  vCpu?: number;
  ram?: number;
  disk?: number;
};

type TokenResponse = { access_token?: unknown; expires_in?: unknown };
type ApiEnvelope<T> = { data?: T; _links?: Record<string, unknown> };

export class ContaboApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "ContaboApiError";
  }
}

/** Contabo OAuth2 client. This client intentionally exposes GET-only inventory methods. */
export class ContaboClient {
  constructor(
    private readonly clientId: string,
    private readonly clientSecret: string,
    private readonly username: string,
    private readonly password: string,
    private readonly fetcher: typeof fetch = fetch,
  ) {
    if (!clientId.trim() || !clientSecret || !username.trim() || !password) {
      throw new Error("Contabo API 四項憑證尚未完整設定。");
    }
  }

  private async getAccessToken(): Promise<string> {
    const form = new URLSearchParams({
      grant_type: "password",
      client_id: this.clientId,
      client_secret: this.clientSecret,
      username: this.username,
      password: this.password,
    });
    let response: Response;
    try {
      response = await this.fetcher(
        "https://auth.contabo.com/auth/realms/contabo/protocol/openid-connect/token",
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
          body: form.toString(),
          redirect: "follow",
          signal: AbortSignal.timeout(15000),
        },
      );
    } catch (error) {
      // Keep diagnostics useful without ever exposing request headers, form data, or credentials.
      const name = error instanceof Error ? error.name : "UnknownError";
      const detail = error instanceof Error
        ? error.name === "TimeoutError" || error.name === "AbortError"
          ? "請求逾時或遭取消"
          : error.name === "TypeError"
            ? "網路、DNS、TLS 或 Worker 出站連線錯誤"
            : "請求在收到 HTTP 回應前失敗"
        : "未知的網路錯誤";
      throw new ContaboApiError(`無法連線 Contabo OAuth2 認證服務（${name}：${detail}）。請查看 Worker 日誌中的 Contabo OAuth2 diagnostic。`, 0);
    }
    if (!response.ok) {
      // Never return the provider response body: it may contain credential diagnostics.
      throw new ContaboApiError(
        response.status === 400 || response.status === 401
          ? "Contabo API 憑證驗證失敗。請確認 Client ID、Client Secret、API 使用者及 API Password。"
          : `Contabo OAuth2 認證服務回應錯誤（HTTP ${response.status}）。`,
        response.status,
      );
    }
    const raw = await response.text();
    if (raw.length > 65536) throw new ContaboApiError("Contabo OAuth2 回應超過允許大小。", response.status);
    let parsed: TokenResponse;
    try { parsed = JSON.parse(raw) as TokenResponse; } catch {
      throw new ContaboApiError("Contabo OAuth2 回傳格式不是有效 JSON。", response.status);
    }
    if (typeof parsed.access_token !== "string" || parsed.access_token.length < 20) {
      throw new ContaboApiError("Contabo OAuth2 未回傳有效 Access Token。", response.status);
    }
    return parsed.access_token;
  }

  async listInstances(): Promise<ContaboInstance[]> {
    const token = await this.getAccessToken();
    const url = new URL("https://api.contabo.com/v1/compute/instances");
    url.searchParams.set("page", "1");
    url.searchParams.set("size", "100");
    let response: Response;
    try {
      response = await this.fetcher(url, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          "x-request-id": crypto.randomUUID(),
        },
        redirect: "follow",
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw new ContaboApiError("無法連線 Contabo VPS 清單 API。", 0);
    }
    if (!response.ok) {
      throw new ContaboApiError(
        response.status === 401 || response.status === 403
          ? "Contabo Access Token 無效，或帳戶缺少讀取 VPS 清單的權限。"
          : `Contabo VPS 清單 API 回應錯誤（HTTP ${response.status}）。`,
        response.status,
      );
    }
    const raw = await response.text();
    if (raw.length > 1024 * 1024) throw new ContaboApiError("Contabo VPS 清單回應超過 1 MB 安全上限。", response.status);
    let parsed: ApiEnvelope<unknown>;
    try { parsed = JSON.parse(raw) as ApiEnvelope<unknown>; } catch {
      throw new ContaboApiError("Contabo VPS 清單回傳格式不是有效 JSON。", response.status);
    }
    if (!Array.isArray(parsed.data)) throw new ContaboApiError("Contabo 未回傳預期的 VPS 清單。", response.status);
    return parsed.data.filter((item): item is ContaboInstance => !!item && typeof item === "object");
  }
}

export function sanitizeContaboInstance(instance: ContaboInstance) {
  return {
    instanceId: typeof instance.instanceId === "number" || typeof instance.instanceId === "string" ? instance.instanceId : null,
    name: typeof instance.displayName === "string" ? instance.displayName : typeof instance.name === "string" ? instance.name : "未命名 VPS",
    status: typeof instance.status === "string" ? instance.status : "unknown",
    product: typeof instance.productName === "string" ? instance.productName : typeof instance.productType === "string" ? instance.productType : "—",
    region: typeof instance.region === "string" ? instance.region : "—",
    vCpu: typeof instance.vCpu === "number" ? instance.vCpu : null,
    ram: typeof instance.ram === "number" ? instance.ram : null,
    disk: typeof instance.disk === "number" ? instance.disk : null,
  };
}
