import { getCurrentUser } from "@/lib/auth";
import { getD1 } from "@/lib/d1";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { ProxmoxClient } from "@/lib/providers/proxmox/client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type ProviderRow = { id: string; category: string; adapter_key: string; secret_ref: string | null; config_json: string };

export async function POST(request: Request) {
  const user = await getCurrentUser(request);
  if (user?.role !== "admin") return Response.json({ error: "需要管理員權限。" }, { status: 403 });
  try {
    const body = await request.json().catch(() => ({})) as { providerId?: unknown };
    if (typeof body.providerId !== "string" || !/^[A-Za-z0-9_-]{2,64}$/.test(body.providerId)) {
      return Response.json({ error: "供應商識別碼格式錯誤。" }, { status: 400 });
    }
    const row = await getD1().prepare("SELECT id,category,adapter_key,secret_ref,config_json FROM providers WHERE id=?").bind(body.providerId).first<ProviderRow>();
    if (!row || row.category !== "vps" || row.adapter_key !== "proxmox") return Response.json({ error: "找不到 Proxmox VPS 供應商設定。" }, { status: 404 });
    if (!row.secret_ref || !/^[A-Z][A-Z0-9_]{2,63}$/.test(row.secret_ref)) {
      return Response.json({ ok: false, ready: false, message: "請設定 Cloudflare Secret 名稱，例如 PROXMOX_API_TOKEN_SECRET。" }, { headers: { "Cache-Control": "no-store" } });
    }
    let config: Record<string, unknown>;
    try { config = JSON.parse(row.config_json) as Record<string, unknown>; } catch { config = {}; }
    const apiUrl = typeof config.apiUrl === "string" ? config.apiUrl.trim() : "";
    const tokenId = typeof config.tokenId === "string" ? config.tokenId.trim() : "";
    const nodeName = typeof config.nodeName === "string" ? config.nodeName.trim() : "";
    if (!apiUrl || !tokenId) return Response.json({ ok: false, ready: false, message: "請在額外設定 JSON 填入 apiUrl 與 tokenId；nodeName 可選填。" }, { headers: { "Cache-Control": "no-store" } });

    const env = getCloudflareContext().env as unknown as Record<string, unknown>;
    const secret = env[row.secret_ref];
    if (typeof secret !== "string" || secret.length < 16) {
      return Response.json({ ok: false, ready: false, message: `Cloudflare Secret ${row.secret_ref} 尚未設定或未綁定此 Worker。` }, { headers: { "Cache-Control": "no-store" } });
    }
    const client = new ProxmoxClient(apiUrl, tokenId, secret);
    const nodes = await client.listNodes();
    const selected = nodeName ? nodes.filter(node => node.node === nodeName) : nodes;
    if (nodeName && selected.length === 0) return Response.json({ ok: false, ready: false, message: "API Token 可連線，但找不到設定的 Proxmox 節點名稱。" }, { headers: { "Cache-Control": "no-store" } });
    await getD1().prepare("INSERT INTO audit_logs (id,actor_user_id,action,target_type,target_id,metadata_json) VALUES (lower(hex(randomblob(16))),?,?,?,?,?)")
      .bind(user.id, "provider.proxmox.connection_test", "provider", row.id, JSON.stringify({ success: true, nodeCount: selected.length })).run();
    return Response.json({ ok: true, ready: true, readOnly: true, nodeCount: selected.length, nodes: selected.map(node => ({ node: node.node, status: node.status ?? "unknown" })), message: `Proxmox API 連線成功，讀取到 ${selected.length} 個節點。此測試僅讀取節點清單，不會建立或修改 VM。` }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Proxmox connection test failed", error instanceof Error ? error.message : String(error));
    return Response.json({ ok: false, ready: false, error: error instanceof Error ? error.message : "Proxmox 連線測試失敗。" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
