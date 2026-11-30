import {getD1} from "@/lib/d1";
import {getCurrentUser} from "@/lib/auth";
export const dynamic="force-dynamic";
export const revalidate=0;
type Plan={id:string;product_id:string;product_name:string;category:"vps"|"cloud_phone";term_unit:"day"|"month"|"quarter"|"year";term_count:number;price_twd:number;};
async function requireAdmin(request:Request){const user=await getCurrentUser(request);return user?.role==="admin"?user:null;}
export async function GET(request:Request){
 const user=await requireAdmin(request);if(!user)return Response.json({error:"需要管理員權限。"},{status:403});
 try{
  const rows=await getD1().prepare("SELECT rp.id,rp.product_id,p.name AS product_name,p.category,rp.term_unit,rp.term_count,rp.price_twd FROM rental_plans rp JOIN products p ON p.id=rp.product_id WHERE rp.active=1 AND ((p.category='cloud_phone' AND rp.term_unit='day' AND rp.term_count IN (30,90,365)) OR (p.category='vps' AND rp.term_unit IN ('month','quarter','year'))) ORDER BY p.category,p.id,CASE rp.term_unit WHEN 'day' THEN 1 WHEN 'month' THEN 2 WHEN 'quarter' THEN 3 ELSE 4 END,rp.term_count").all<Plan>();
  return Response.json({plans:rows.results},{headers:{"Cache-Control":"no-store"}});
 }catch(error){console.error("Admin catalogue read failed",error instanceof Error?error.message:String(error));return Response.json({error:"無法讀取商品價格。"},{status:503});}
}
export async function PATCH(request:Request){
 const user=await requireAdmin(request);if(!user)return Response.json({error:"需要管理員權限。"},{status:403});
 try{
  const body=await request.json() as {planId?:unknown;priceTwd?:unknown};
  if(typeof body.planId!=="string"||!/^[a-zA-Z0-9_-]{2,80}$/.test(body.planId)||!Number.isSafeInteger(body.priceTwd)||typeof body.priceTwd!=="number"||body.priceTwd<1||body.priceTwd>100000000)return Response.json({error:"請輸入有效租期及價格（NT$1 至 NT$100,000,000）。"},{status:400});
  const result=await getD1().prepare("UPDATE rental_plans SET price_twd=? WHERE id=? AND active=1 AND ((product_id IN (SELECT id FROM products WHERE category='cloud_phone') AND term_unit='day' AND term_count IN (30,90,365)) OR (product_id IN (SELECT id FROM products WHERE category='vps') AND term_unit IN ('month','quarter','year')))").bind(body.priceTwd,body.planId).run();
  if(!result.meta.changes)return Response.json({error:"找不到可編輯的租期方案。"},{status:404});
  await getD1().prepare("INSERT INTO audit_logs (id,actor_user_id,action,target_type,target_id,metadata_json) VALUES (lower(hex(randomblob(16))),?,'catalog.price_updated','rental_plan',?,?)").bind(user.id,body.planId,JSON.stringify({priceTwd:body.priceTwd})).run();
  return Response.json({ok:true,message:"價格已更新。"});
 }catch(error){console.error("Admin catalogue update failed",error instanceof Error?error.message:String(error));return Response.json({error:"價格更新失敗，請稍後再試。"},{status:503});}
}
