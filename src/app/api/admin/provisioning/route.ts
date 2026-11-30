import { getD1 } from "@/lib/d1";
import { getCurrentUser } from "@/lib/auth";
export const dynamic="force-dynamic";
export const revalidate=0;
type Job={id:string;order_id:string;rental_instance_id:string;status:string;attempts:number;max_attempts:number;available_at:string;last_error:string|null;created_at:string;updated_at:string;email:string;product_name:string;category:string;instance_status:string};
export async function GET(request:Request){
 const user=await getCurrentUser(request);
 if(user?.role!=="admin")return Response.json({error:"需要管理員權限。"},{status:403,headers:{"Cache-Control":"no-store"}});
 try{
  const url=new URL(request.url),status=url.searchParams.get("status")||"all";
  const allowed=["queued","processing","succeeded","failed","manual_review"];
  const filter=allowed.includes(status)?"WHERE j.status=?":"";
  const rows=await getD1().prepare(`SELECT j.id,j.order_id,j.rental_instance_id,j.status,j.attempts,j.max_attempts,j.available_at,j.last_error,j.created_at,j.updated_at,u.email,p.name AS product_name,p.category,ri.status AS instance_status FROM provisioning_jobs j JOIN orders o ON o.id=j.order_id JOIN users u ON u.id=o.user_id JOIN rental_instances ri ON ri.id=j.rental_instance_id JOIN order_items oi ON oi.id=ri.order_item_id JOIN products p ON p.id=oi.product_id ${filter} ORDER BY j.created_at DESC LIMIT 100`).bind(...(filter?[status]:[])).all<Job>();
  const stats=await getD1().prepare("SELECT COUNT(*) AS total,COUNT(CASE WHEN status='queued' THEN 1 END) AS queued,COUNT(CASE WHEN status='failed' THEN 1 END) AS failed,COUNT(CASE WHEN status='manual_review' THEN 1 END) AS manual_review FROM provisioning_jobs").first<{total:number;queued:number;failed:number;manual_review:number}>();
  return Response.json({jobs:rows.results,stats},{headers:{"Cache-Control":"no-store"}});
 }catch(e){console.error("Provisioning queue query failed",e instanceof Error?e.message:String(e));return Response.json({error:"無法讀取開通佇列。請確認已套用 Migration 0005。"},{status:503});}
}
