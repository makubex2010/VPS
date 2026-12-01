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
    const body = await request.json().catch(() => ({})) as { providerId?: unknown };
    if (typeof body.providerId !== "string" || !/^[A-Za-z0-9_-]{2,64}$/.test(body.providerId)) return Response.json({ error: "供應商識別碼格式錯誤。" }, { status: 400 });
    const row = await getD1().prepare("SELECT id,category,adapter_key,secret_ref FROM providers WHERE id=?").bind(body.providerId).first<ProviderRow>();
    if (!row || row.category !== "vps" || row.adapter_key !== "vultr") return Response.json({ error: "找不到 Vultr VPS 供應商設定。" }, { status: 404 });
    if (!row.secret_ref || !/^[A-Z][A-Z0-9_]{2,63}$/.test(row.secret_ref)) return Response.json({ ok: false, ready: false, message: "請設定 Cloudflare Secret 名稱，例如 VULTR_API_KEY。" }, { headers: { "Cache-Control": "no-store" } });
    const env = getCloudflareContext().env as unknown as Record<string, unknown>;
    const key = env[row.secret_ref];
    if (typeof key !== "string" || key.length < 16) return Response.json({ ok: false, ready: false, message: `Cloudflare Secret ${row.secret_ref} 尚未設定或未綁定此 Worker。` }, { headers: { "Cache-Control": "no-store" } });
    await new VultrClient(key).testConnection();
    await getD1().prepare("INSERT INTO audit_logs (id,actor_user_id,action,target_type,target_id,metadata_json) VALUES (lower(hex(randomblob(16))),?,?,?,?,?)")
      .bind(user.id, "provider.vultr.connection_test", "provider", row.id, JSON.stringify({ success: true, readOnly: true })).run();
    return Response.json({ ok: true, ready: true, readOnly: true, message: "Vultr API 連線成功。此測試僅讀取帳戶資訊，不會建立或修改 VPS。" }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Vultr connection test failed", error instanceof Error ? error.message : String(error));
    return Response.json({ ok: false, ready: false, error: error instanceof Error ? error.message : "Vultr 連線測試失敗。" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
