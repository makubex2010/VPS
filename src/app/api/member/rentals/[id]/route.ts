import { getD1 } from "@/lib/d1";
import { getCurrentUser } from "@/lib/auth";
export const dynamic="force-dynamic";
export const revalidate=0;
type InstanceRow={id:string;status:string;hostname:string|null;started_at:string|null;expires_at:string|null;created_at:string;provider_instance_id:string|null;product_name:string;category:"vps"|"cloud_phone";specifications_json:string;region:string|null;provider_name:string|null};
export async function GET(request:Request,context:{params:Promise<{id:string}>}){
 const user=await getCurrentUser(request);
 if(!user)return Response.json({error:"請先登入會員帳號。"},{status:401,headers:{"Cache-Control":"no-store"}});
 try{
  const {id}=await context.params;
  if(!id||id.length>64)return Response.json({error:"設備編號無效。"},{status:400});
  const instance=await getD1().prepare("SELECT ri.id,ri.status,ri.hostname,ri.started_at,ri.expires_at,ri.created_at,ri.provider_instance_id,p.name AS product_name,p.category,p.specifications_json,p.region,pr.name AS provider_name FROM rental_instances ri JOIN order_items oi ON oi.id=ri.order_item_id JOIN orders o ON o.id=oi.order_id JOIN products p ON p.id=oi.product_id LEFT JOIN providers pr ON pr.id=ri.provider_id WHERE ri.id=? AND o.user_id=?").bind(id,user.id).first<InstanceRow>();
  if(!instance)return Response.json({error:"找不到設備，或你沒有查看權限。"},{status:404,headers:{"Cache-Control":"no-store"}});
  return Response.json({instance},{headers:{"Cache-Control":"no-store"}});
 }catch(error){console.error("CloudNest rental detail failed",error instanceof Error?error.message:String(error));return Response.json({error:"設備資料暫時無法載入。"},{status:503,headers:{"Cache-Control":"no-store"}});
 }
}
