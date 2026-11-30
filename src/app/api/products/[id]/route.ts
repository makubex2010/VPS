import { getD1 } from "@/lib/d1";
export const dynamic = "force-dynamic";
type ProductRow = {id:string;category:"vps"|"cloud_phone";name:string;description:string|null;region:string|null;specifications_json:string;};
type PlanRow = {id:string;term_unit:"hour"|"day"|"month"|"quarter"|"year";term_count:number;price_twd:number;};
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}) {
  const {id}=await params;
  try {
    const db=getD1();
    const product=await db.prepare("SELECT id, category, name, description, region, specifications_json FROM products WHERE id = ? AND active = 1").bind(id).first<ProductRow>();
    if(!product) return Response.json({error:"找不到此商品"},{status:404});
    const plans=await db.prepare("SELECT id,term_unit,term_count,price_twd FROM rental_plans WHERE product_id=? AND active=1 AND ((?='cloud_phone' AND term_unit='day' AND term_count IN (30,90,365)) OR (?='vps' AND term_unit IN ('month','quarter','year'))) ORDER BY CASE term_unit WHEN 'day' THEN 1 WHEN 'month' THEN 2 WHEN 'quarter' THEN 3 WHEN 'year' THEN 4 ELSE 5 END,term_count").bind(id,product.category,product.category).all<PlanRow>();
    let specifications:Record<string,unknown>={}; try { specifications=JSON.parse(product.specifications_json||"{}") as Record<string,unknown>; } catch {}
    return Response.json({...product,specifications,rental_plans:plans.results},{headers:{"Cache-Control":"public, max-age=30, s-maxage=60"}});
  } catch {
    return Response.json({error:"目前無法讀取商品資料，請稍後再試。"},{status:503,headers:{"Cache-Control":"no-store"}});
  }
}
