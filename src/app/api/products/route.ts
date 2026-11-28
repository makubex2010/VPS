import { getD1 } from "@/lib/d1";

export const runtime = "edge";
export const dynamic = "force-dynamic";

type ProductRow = {id:string;category:"vps"|"cloud_phone";name:string;description:string|null;region:string|null;specifications_json:string;};
type PlanRow = {id:string;product_id:string;term_unit:"hour"|"day"|"month"|"quarter"|"year";term_count:number;price_twd:number;};

export async function GET(request: Request) {
  const category = new URL(request.url).searchParams.get("category");
  if (category && category !== "vps" && category !== "cloud_phone") return Response.json({error:"category 僅接受 vps 或 cloud_phone"}, {status:400});
  try {
    const db = getD1();
    const productQuery = category
      ? db.prepare("SELECT id, category, name, description, region, specifications_json FROM products WHERE active = 1 AND category = ? ORDER BY id").bind(category)
      : db.prepare("SELECT id, category, name, description, region, specifications_json FROM products WHERE active = 1 ORDER BY category, id");
    const productResult = await productQuery.all<ProductRow>();
    const planResult = await db.prepare("SELECT id, product_id, term_unit, term_count, price_twd FROM rental_plans WHERE active = 1 ORDER BY product_id, CASE term_unit WHEN 'hour' THEN 1 WHEN 'day' THEN 2 WHEN 'month' THEN 3 WHEN 'quarter' THEN 4 WHEN 'year' THEN 5 ELSE 6 END").all<PlanRow>();
    const plansByProduct = new Map<string, PlanRow[]>();
    for (const plan of planResult.results) plansByProduct.set(plan.product_id,[...(plansByProduct.get(plan.product_id)??[]),plan]);
    const products = productResult.results.map(product => {
      let specifications: Record<string, unknown> = {};
      try { specifications = JSON.parse(product.specifications_json || "{}") as Record<string, unknown>; } catch { specifications = {}; }
      return { ...product, specifications, rental_plans: plansByProduct.get(product.id) ?? [] };
    });
    return Response.json({products,total:products.length}, {headers:{"Cache-Control":"public, max-age=30, s-maxage=60"}});
  } catch {
    return Response.json({error:"目前無法讀取商品資料，請確認 D1 已完成 Migration 並綁定至 Worker。"}, {status:503,headers:{"Cache-Control":"no-store"}});
  }
}
