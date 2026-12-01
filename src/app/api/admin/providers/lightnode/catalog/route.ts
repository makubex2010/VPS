import { getCurrentUser } from "@/lib/auth";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { LightNodeClient } from "@/lib/providers/lightnode/client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type Obj = Record<string, unknown>;
function rows(value: unknown): Obj[] {
  return Array.isArray(value) ? value.filter((x): x is Obj => !!x && typeof x === "object" && !Array.isArray(x)) : [];
}
function pick(row: Obj, keys: string[]) {
  const out: Obj = {};
  for (const key of keys) if (row[key] !== undefined && row[key] !== null) out[key] = row[key];
  return out;
}

/** Read-only catalogue sync. It never creates, stops, or changes billable VPS resources. */
export async function POST(request: Request) {
  const user = await getCurrentUser(request);
  if (user?.role !== "admin") return Response.json({ error: "需要管理員權限。" }, { status: 403, headers: { "Cache-Control": "no-store" } });
  try {
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    const regionCode = typeof body.regionCode === "string" ? body.regionCode.trim() : "";
    const zoneCode = typeof body.zoneCode === "string" ? body.zoneCode.trim() : "";
    if (regionCode && !/^[A-Za-z0-9_-]{2,64}$/.test(regionCode)) return Response.json({ error: "區域代碼格式錯誤。" }, { status: 400 });
    if (zoneCode && !/^[A-Za-z0-9_-]{2,64}$/.test(zoneCode)) return Response.json({ error: "可用區代碼格式錯誤。" }, { status: 400 });

    const env = getCloudflareContext().env as unknown as { LIGHTNODE_API_TOKEN?: string };
    if (!env.LIGHTNODE_API_TOKEN) return Response.json({ error: "尚未設定 LIGHTNODE_API_TOKEN。請先在 Cloudflare Worker 設定 Secret。" }, { status: 409, headers: { "Cache-Control": "no-store" } });
    const client = new LightNodeClient(env.LIGHTNODE_API_TOKEN);
    const regionResult = await client.listRegions<{ regions?: Obj[] }>();
    const regions = rows(regionResult.regions).map(r => ({
      ...pick(r, ["regionCode", "regionName"]),
      zones: rows(r.zones).map(z => pick(z, ["zoneCode", "zoneName"]))
    }));

    if (!regionCode) return Response.json({
      ok: true, readOnly: true, regions,
      message: "已讀取 LightNode 可用地區。選擇地區後可再同步方案、系統映像、防火牆與 SSH 金鑰。"
    }, { headers: { "Cache-Control": "no-store" } });

    const [packageResult, imageResult, firewallResult, sshResult] = await Promise.all([
      client.listPackages<{ packages?: Obj[] }>(regionCode, zoneCode || undefined),
      client.listImages<{ images?: Obj[] }>(regionCode),
      client.listFirewalls<{ firewalls?: Obj[] }>(regionCode),
      client.listSshKeys<{ sshKeys?: Obj[] }>()
    ]);
    const packages = rows(packageResult.packages).map(p => pick(p, ["packageCode", "regionCode", "zoneCode", "cpu", "memory", "systemDiskSize", "dataDiskSize", "bandwidth", "freeFlow", "publicIpChargeMode"]));
    const images = rows(imageResult.images).map(i => pick(i, ["imageResourceUUID", "imageName", "imageType", "osDistroVersion", "osVersion", "osVersionDetail", "imageAccount", "supportSsh"]));
    const firewalls = rows(firewallResult.firewalls).map(x => pick(x, ["firewallUUID", "firewallName", "firewallStatus", "regionCode", "ruleNumber"]));
    const sshKeys = rows(sshResult.sshKeys).map(x => pick(x, ["sshKeyUUID", "sshKeyName"]));
    return Response.json({
      ok: true, readOnly: true, regionCode, zoneCode: zoneCode || null,
      counts: { regions: regions.length, packages: packages.length, images: images.length, firewalls: firewalls.length, sshKeys: sshKeys.length },
      packages, images, firewalls, sshKeys,
      message: "LightNode 目錄同步成功。此操作僅讀取目錄，不會建立或變更任何 VPS。"
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("LightNode catalogue sync failed", error instanceof Error ? error.message : String(error));
    return Response.json({ error: error instanceof Error ? error.message : "LightNode 目錄同步失敗。" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
