import { getD1 } from "@/lib/d1";

export const runtime = "edge";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getD1();
    const result = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('users','products','rental_plans','providers','orders','order_items','payments','rental_instances','notifications','audit_logs') ORDER BY name").all<{name:string}>();
    const tables = result.results.map(row => row.name);
    const expected = ["users","products","rental_plans","providers","orders","order_items","payments","rental_instances","notifications","audit_logs"];
    const missing = expected.filter(name => !tables.includes(name));
    const counts = await db.prepare("SELECT (SELECT COUNT(*) FROM products WHERE active = 1) AS products, (SELECT COUNT(*) FROM rental_plans WHERE active = 1) AS rental_plans").first<{products:number;rental_plans:number}>();
    return Response.json({ok:missing.length===0,database:"connected",tables:{present:tables,missing},catalog:{products:counts?.products??0,rental_plans:counts?.rental_plans??0},checked_at:new Date().toISOString()}, {status:missing.length===0?200:503,headers:{"Cache-Control":"no-store"}});
  } catch {
    return Response.json({ok:false,database:"unavailable",message:"資料庫連線或查詢失敗，請檢查 Worker 的 DB 綁定及遠端 Migration。"}, {status:503,headers:{"Cache-Control":"no-store"}});
  }
}
