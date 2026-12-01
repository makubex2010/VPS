import { getCurrentUser } from "@/lib/auth";
import { getD1 } from "@/lib/d1";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { ContaboClient, sanitizeContaboInstance } from "@/lib/providers/contabo/client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type ContaboEnv = {
  CONTABO_CLIENT_ID?: string;
  CONTABO_CLIENT_SECRET?: string;
  CONTABO_API_USERNAME?: string;
  CONTABO_API_PASSWORD?: string;
};

/** Read-only smoke test: OAuth2 + GET /v1/compute/instances. No billable actions. */
export async function POST(request: Request) {
  const user = await getCurrentUser(request);
  if (user?.role !== "admin") {
    return Response.json({ error: "需要管理員權限。" }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  try {
    const env = getCloudflareContext().env as unknown as ContaboEnv;
    const missing = [
      ["CONTABO_CLIENT_ID", env.CONTABO_CLIENT_ID],
      ["CONTABO_CLIENT_SECRET", env.CONTABO_CLIENT_SECRET],
      ["CONTABO_API_USERNAME", env.CONTABO_API_USERNAME],
      ["CONTABO_API_PASSWORD", env.CONTABO_API_PASSWORD],
    ].filter(([, value]) => typeof value !== "string" || !value.trim()).map(([name]) => name);
    if (missing.length) {
      return Response.json({
        ok: false, connected: false,
        message: `Cloudflare Production 尚缺少 Secret：${missing.join("、")}。`,
      }, { headers: { "Cache-Control": "no-store" } });
    }

    const client = new ContaboClient(
      env.CONTABO_CLIENT_ID!, env.CONTABO_CLIENT_SECRET!,
      env.CONTABO_API_USERNAME!, env.CONTABO_API_PASSWORD!,
    );
    const instances = await client.listInstances();
    const safeInstances = instances.slice(0, 100).map(sanitizeContaboInstance);

    await getD1().prepare(
      "INSERT INTO audit_logs (id,actor_user_id,action,target_type,target_id,metadata_json) VALUES (lower(hex(randomblob(16))),?,?,?,?,?)",
    ).bind(
      user.id, "provider.contabo.readonly_test", "provider", "contabo-vps",
      JSON.stringify({ success: true, instanceCount: instances.length, readOnly: true }),
    ).run();

    return Response.json({
      ok: true,
      connected: true,
      readOnly: true,
      instanceCount: instances.length,
      instances: safeInstances,
      message: `Contabo API 認證成功，讀取到 ${instances.length} 台 VPS。此測試僅執行 OAuth2 認證及 GET 清單，不會購買、建立、修改或刪除主機。`,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Contabo read-only API test failed", error instanceof Error ? error.message : String(error));
    const status = error && typeof error === "object" && "status" in error && typeof error.status === "number" && error.status >= 400
      ? 502 : 502;
    return Response.json({
      ok: false,
      connected: false,
      message: error instanceof Error ? error.message : "Contabo API 連線測試失敗。",
    }, { status, headers: { "Cache-Control": "no-store" } });
  }
}
