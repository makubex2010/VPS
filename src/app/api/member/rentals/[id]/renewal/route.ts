import { getD1 } from "@/lib/d1";
import { getCurrentUser } from "@/lib/auth";
export const dynamic="force-dynamic";
export const revalidate=0;
type RentalPlanRow={instance_id:string;status:string;expires_at:string|null;product_name:string;category:string;plan_id:string;term_unit:string;term_count:number;price_twd:number;currency:string};
const terms:Record<string,string>={day:"天",month:"個月",quarter:"季",year:"年"};
export async function GET(request:Request,context:{params:Promise<{id:string}>}){
 const user=await getCurrentUser(request);
 if(!user)return Response.json({error:"請先登入會員帳號。"},{status:401,headers:{"Cache-Control":"no-store"}});
 try{
  const {id}=await context.params;
  const row=await getD1().prepare("SELECT ri.id AS instance_id,ri.status,ri.expires_at,p.name AS product_name,p.category,rp.id AS plan_id,rp.term_unit,rp.term_count,rp.price_twd,'TWD' AS currency FROM rental_instances ri JOIN order_items oi ON oi.id=ri.order_item_id JOIN orders o ON o.id=oi.order_id JOIN products p ON p.id=oi.product_id JOIN rental_plans rp ON rp.id=oi.plan_id WHERE ri.id=? AND o.user_id=? AND rp.active=1").bind(id,user.id).first<RentalPlanRow>();
  if(!row)return Response.json({error:"找不到可續租的設備或原方案已下架。"},{status:404,headers:{"Cache-Control":"no-store"}});
  if(row.status==="terminated"||row.status==="error")return Response.json({error:"此設備目前狀態不支援續租。"},{status:409});
  const amount=row.price_twd;
  const expiry=row.expires_at?new Date(row.expires_at.replace(" ","T")+"Z"):null;
  const base=expiry&&expiry.getTime()>Date.now()?expiry:new Date();
  const next=new Date(base);
  if(row.term_unit==="day")next.setUTCDate(next.getUTCDate()+row.term_count);
  else if(row.term_unit==="month")next.setUTCMonth(next.getUTCMonth()+row.term_count);
  else if(row.term_unit==="quarter")next.setUTCMonth(next.getUTCMonth()+row.term_count*3);
  else if(row.term_unit==="year")next.setUTCFullYear(next.getUTCFullYear()+row.term_count);
  else return Response.json({error:"此方案租期不支援線上續租。"},{status:409});
  return Response.json({quote:{instanceId:row.instance_id,productName:row.product_name,category:row.category,planId:row.plan_id,termUnit:row.term_unit,termCount:row.term_count,termLabel:row.term_count+(terms[row.term_unit]||row.term_unit),amountTwd:amount,currentExpiry:row.expires_at,nextExpiry:next.toISOString(),status:row.status,requiresPayment:true,checkoutAvailable:false}},{headers:{"Cache-Control":"no-store"}});
 }catch(error){console.error("CloudNest renewal quote failed",error instanceof Error?error.message:String(error));return Response.json({error:"續租試算暫時無法使用。"},{status:503,headers:{"Cache-Control":"no-store"}});
 }
}
