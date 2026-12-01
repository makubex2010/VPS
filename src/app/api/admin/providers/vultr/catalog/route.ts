import { getCurrentUser } from "@/lib/auth";
import { getD1 } from "@/lib/d1";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { VultrClient } from "@/lib/providers/vultr/client";
export const dynamic = "force-dynamic";
export const revalidate = 0;
type ProviderRow = { id: string; category: string; adapter_key: string; secret_ref: string | null };
export async function POST(request: Request) {
  const user = await getCurrentUser(request);
  if (user?.role !== "admin") return Response.json({ error: "需要管理員權限。" }, { status: 403 });
  try {
    const body = await request.json().catch(() => ({})) as { providerId?: unknown; regionId?: unknown };
    if (typeof body.providerId !== "string" || !/^[A-Za-z0-9_-]{2,64}$/.test(body.providerId)) return Response.json({ error: "供應商識別碼格式錯誤。" }, { status: 400 });
    const row = await getD1().prepare("SELECT id,category,adapter_key,secret_ref FROM providers WHERE id=?").bind(body.providerId).first<ProviderRow>();
    if (!row || row.category !== "vps" || row.adapter_key !== "vultr" || !row.secret_ref) return Response.json({ error: "找不到已設定 API Secret 的 Vultr VPS 供應商。" }, { status: 404 });
    const env = getCloudflareContext().env as unknown as Record<string, unknown>;
    const key = env[row.secret_ref];
    if (typeof key !== "string" || key.length < 16) return Response.json({ error: "Cloudflare Secret 尚未設定或未綁定此 Worker。" }, { status: 409 });
    const client = new VultrClient(key);
    const [regions, plans, operatingSystems] = await Promise.all([client.listRegions(), client.listPlans(), client.listOperatingSystems()]);
    const availability = typeof body.regionId === "string" && body.regionId ? await client.listRegionAvailability(body.regionId) : null;
    return Response.json({
      ok: true,
      readOnly: true,
      regions: regions.map(x => ({ id: x.id, city: x.city ?? "", country: x.country ?? "", continent: x.continent ?? "" })),
      plans: (availability ?? plans).map(x => ({ id: x.id, vcpu: x.vcpu_count ?? null, ramMb: x.ram ?? null, diskGb: x.disk ?? null, bandwidthTb: x.bandwidth ?? null, monthlyUsd: x.monthly_cost ?? null, type: x.type ?? "" })),
      operatingSystems: operatingSystems.map(x => ({ id: x.id, name: x.name, arch: x.arch ?? "", family: x.family ?? "" })),
      message: "已讀取 Vultr 地區、方案及作業系統目錄；未建立或修改任何 VPS。"
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Vultr catalog sync failed", error instanceof Error ? error.message : String(error));
    return Response.json({ error: error instanceof Error ? error.message : "Vultr 目錄讀取失敗。" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
