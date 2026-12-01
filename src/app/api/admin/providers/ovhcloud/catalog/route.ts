import { getCurrentUser } from "@/lib/auth";
import { getD1 } from "@/lib/d1";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type Plan = {
  planCode?: string;
  invoiceName?: string;
  family?: string;
  product?: string;
  pricings?: Array<{ price?: number | { value?: number; currencyCode?: string; text?: string }; priceInUcents?: number; tax?: number; description?: string; interval?: number; intervalUnit?: string; type?: string }>;
  configurations?: unknown[];
  [key: string]: unknown;
};
type Datacenter = {
  code?: string;
  datacenter?: string;
  daysBeforeDelivery?: number;
  linuxStatus?: string;
  windowsStatus?: string;
  status?: string;
  priority?: number;
  remoteStorage?: boolean;
  [key: string]: unknown;
};
type Snapshot = { type: string; key: string; region: string | null; name: string; price: number | null; currency: string | null; available: number; data: unknown };

function safeName(value: unknown, fallback: string) {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, 180) : fallback;
}
function pricing(plan: Plan, catalogCurrency: string | null): { price: number | null; currency: string | null } {
  const items = Array.isArray(plan.pricings) ? plan.pricings : [];
  for (const item of items) {
    if (item && typeof item.price === "number" && Number.isFinite(item.price)) {
      return { price: item.price, currency: catalogCurrency };
    }
    if (item && item.price && typeof item.price === "object" && typeof item.price.value === "number" && Number.isFinite(item.price.value)) {
      return { price: item.price.value, currency: typeof item.price.currencyCode === "string" ? item.price.currencyCode : catalogCurrency };
    }
    if (item && typeof item.priceInUcents === "number" && Number.isFinite(item.priceInUcents)) {
      return { price: item.priceInUcents / 1_000_000, currency: catalogCurrency };
    }
  }
  return { price: null, currency: null };
}
async function getJson<T>(base: string, path: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(new URL(path, base), {
      method: "GET",
      headers: { Accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(15000)
    });
  } catch {
    throw new Error("無法連線 OVHcloud 公開目錄 API，請稍後重試。");
  }
  const raw = await response.text();
  if (!response.ok) throw new Error(`OVHcloud API 回應錯誤（HTTP ${response.status}）。`);
  if (raw.length > 4_000_000) throw new Error("OVHcloud 目錄回應超過安全大小限制。");
  try { return JSON.parse(raw) as T; } catch { throw new Error("OVHcloud API 回傳格式不是有效 JSON。"); }
}

export async function POST(request: Request) {
  const user = await getCurrentUser(request);
  if (user?.role !== "admin") return Response.json({ error: "需要管理員權限。" }, { status: 403, headers: { "Cache-Control": "no-store" } });

  try {
    const body = await request.json().catch(() => ({})) as { providerId?: unknown };
    const providerId = typeof body.providerId === "string" ? body.providerId : "ovhcloud-vps";
    if (!/^[A-Za-z0-9_-]{2,64}$/.test(providerId)) return Response.json({ error: "供應商識別碼格式錯誤。" }, { status: 400 });
    const db = getD1();
    const provider = await db.prepare("SELECT id,category,adapter_key,config_json FROM providers WHERE id=?").bind(providerId).first<{id:string;category:string;adapter_key:string;config_json:string}>();
    if (!provider || provider.category !== "vps" || provider.adapter_key !== "ovhcloud") return Response.json({ error: "找不到 OVHcloud VPS 供應商。請先套用 Migration 0017。" }, { status: 404 });

    let config: Record<string, unknown> = {};
    try { config = JSON.parse(provider.config_json) as Record<string, unknown>; } catch {}
    const base = typeof config.apiBase === "string" && /^https:\/\//.test(config.apiBase) ? config.apiBase : "https://api.us.ovhcloud.com";
    const subsidiary = typeof config.subsidiary === "string" && /^[A-Z]{2,4}$/.test(config.subsidiary) ? config.subsidiary : "ASIA";

    const catalog = await getJson<{ plans?: Plan[]; locale?: { currencyCode?: string } }>(base, `/v1/order/catalog/public/vps?ovhSubsidiary=${encodeURIComponent(subsidiary)}`);
    const plans = Array.isArray(catalog.plans) ? catalog.plans.filter(p => typeof p.planCode === "string" && p.planCode.length > 0) : [];
    if (!plans.length) throw new Error("OVHcloud VPS 公開目錄沒有回傳可用方案；請確認 API 區域與 ASIA 商務區設定。");

    const catalogCurrency = typeof catalog.locale?.currencyCode === "string" ? catalog.locale.currencyCode : null;
    const snapshots: Snapshot[] = [];
    for (const plan of plans) {
      const p = pricing(plan, catalogCurrency);
      snapshots.push({
        type: "plan", key: String(plan.planCode), region: null,
        name: safeName(plan.invoiceName, safeName(plan.product, String(plan.planCode))),
        price: p.price, currency: p.currency, available: 1, data: plan
      });
    }

    const planCodes = plans.map(p => String(p.planCode));
    for (let i = 0; i < planCodes.length; i += 30) {
      const batch = planCodes.slice(i, i + 30);
      const path = `/v1/vps/order/rule/datacenter/aggregated?ovhSubsidiary=${encodeURIComponent(subsidiary)}&planCodes=${encodeURIComponent(batch.join(","))}`;
      const availability = await getJson<{ models?: Array<{ planCode?: string; datacenters?: Datacenter[] }> }>(base, path);
      for (const model of availability.models ?? []) {
        const planCode = String(model.planCode ?? "");
        for (const dc of model.datacenters ?? []) {
          const code = safeName(dc.code, safeName(dc.datacenter, "unknown"));
          const label = safeName(dc.datacenter, code);
          const data = { planCode, ...dc };
          const anyOsAvailable = [dc.linuxStatus, dc.windowsStatus].some(s => String(s).toLowerCase() === "available");
          snapshots.push({
            type: "region", key: `${planCode}:${code}`, region: code,
            name: `${planCode} · ${label}`, price: null, currency: null,
            available: anyOsAvailable ? 1 : 0, data
          });
          for (const os of ["linux", "windows"] as const) {
            const status = String(os === "linux" ? dc.linuxStatus ?? dc.status ?? "unknown" : dc.windowsStatus ?? "unknown").toLowerCase();
            snapshots.push({
              type: "operating_system", key: `${planCode}:${code}:${os}`, region: code,
              name: `${label} · ${os === "linux" ? "Linux" : "Windows"}`,
              price: null, currency: null, available: status === "available" ? 1 : 0,
              data: { planCode, datacenter: code, os, status, daysBeforeDelivery: dc.daysBeforeDelivery ?? null }
            });
          }
        }
      }
    }

    const now = new Date().toISOString();
    await db.prepare("DELETE FROM provider_vps_catalog_snapshots WHERE provider_id=?").bind(providerId).run();
    for (let i = 0; i < snapshots.length; i += 80) {
      const statements = snapshots.slice(i, i + 80).map(item => db.prepare(
        "INSERT INTO provider_vps_catalog_snapshots (id,provider_id,catalog_type,catalog_key,region_code,display_name,price_raw,price_currency,data_json,available,fetched_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)"
      ).bind(crypto.randomUUID().replaceAll("-", ""), providerId, item.type, item.key, item.region, item.name, item.price, item.currency, JSON.stringify(item.data), item.available, now));
      await db.batch(statements);
    }
    const regionRows = snapshots.filter(x => x.type === "region");
    const linux = snapshots.filter(x => x.type === "operating_system" && (x.data as {os?:string}).os === "linux" && x.available).length;
    const windows = snapshots.filter(x => x.type === "operating_system" && (x.data as {os?:string}).os === "windows" && x.available).length;
    await db.prepare("INSERT INTO audit_logs (id,actor_user_id,action,target_type,target_id,metadata_json) VALUES (lower(hex(randomblob(16))),?,?,?,?,?)")
      .bind(user.id, "provider.ovhcloud.catalog_sync", "provider", providerId, JSON.stringify({ plans: plans.length, datacenters: regionRows.length, linuxAvailable: linux, windowsAvailable: windows, readOnly: true })).run();

    return Response.json({
      ok: true, readOnly: true, provider: "ovhcloud", subsidiary,
      counts: { plans: plans.length, datacenterPlanPairs: regionRows.length, linuxAvailable: linux, windowsAvailable: windows, currency: catalogCurrency },
      sample: regionRows.slice(0, 30).map(x => ({ name: x.name, available: !!x.available })),
      message: `OVHcloud VPS 目錄同步完成：${plans.length} 個方案、${regionRows.length} 筆方案／機房供貨狀態。Linux 可用組合 ${linux} 筆、Windows 可用組合 ${windows} 筆。僅讀取公開目錄，未建立或購買主機。`
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("OVHcloud VPS catalog sync failed", error instanceof Error ? error.message : String(error));
    return Response.json({ error: error instanceof Error ? error.message : "OVHcloud VPS 目錄同步失敗。" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
