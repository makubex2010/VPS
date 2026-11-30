import { getD1 } from "@/lib/d1";
export const dynamic = "force-dynamic";
type ProductRow = {id:string;category:"vps"|"cloud_phone";name:string;description:string|null;region:string|null;specifications_json:string;};
type PlanRow = {id:string;product_id:string;term_unit:"hour"|"day"|"month"|"quarter"|"year";term_count:number;price_twd:number;};
export async function GET(request: Request) {
  const category = new URL(request.url).searchParams.get("category");
  if (category && category !== "vps" && category !== "cloud_phone") return Response.json({error:"category 僅接受 vps 或 cloud_phone"}, {status:400});
  try {
    const db = getD1();
    const query = category ? db.prepare("SELECT id, category, name, description, region, specifications_json FROM products WHERE active = 1 AND category = ? ORDER BY id").bind(category) : db.prepare("SELECT id, category, name, description, region, specifications_json FROM products WHERE active = 1 ORDER BY category, id");
    const productResult = await query.all<ProductRow>();
    const planResult = await db.prepare("SELECT rp.id,rp.product_id,rp.term_unit,rp.term_count,rp.price_twd FROM rental_plans rp JOIN products p ON p.id=rp.product_id WHERE rp.active=1 AND ((p.category='cloud_phone' AND rp.term_unit='day' AND rp.term_count IN (30,90,365)) OR (p.category='vps' AND rp.term_unit IN ('month','quarter','year'))) ORDER BY rp.product_id,CASE rp.term_unit WHEN 'day' THEN 1 WHEN 'month' THEN 2 WHEN 'quarter' THEN 3 WHEN 'year' THEN 4 ELSE 5 END,rp.term_count").all<PlanRow>();
    const byProduct = new Map<string,PlanRow[]>();
    for (const plan of planResult.results) byProduct.set(plan.product_id,[...(byProduct.get(plan.product_id)??[]),plan]);
    const products = productResult.results.map(product => { let specifications:Record<string,unknown>={}; try { specifications=JSON.parse(product.specifications_json||"{}") as Record<string,unknown>; } catch {} return {...product,specifications,rental_plans:byProduct.get(product.id)??[]}; });
    return Response.json({products,total:products.length},{headers:{"Cache-Control":"public, max-age=30, s-maxage=60"}});
  } catch {
    return Response.json({error:"目前無法讀取商品資料，請確認 D1 已完成 Migration 並綁定至 Worker。"},{status:503,headers:{"Cache-Control":"no-store"}});
  }
}
