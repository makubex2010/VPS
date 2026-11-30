import { getD1 } from "@/lib/d1";
import { getCurrentUser } from "@/lib/auth";
export const dynamic="force-dynamic";
export const revalidate=0;
export async function POST(request:Request,context:{params:Promise<{id:string}>}){
 const user=await getCurrentUser(request);
 if(user?.role!=="admin")return Response.json({error:"需要管理員權限。"},{status:403,headers:{"Cache-Control":"no-store"}});
 const {id}=await context.params;
 if(!/^[a-f0-9-]{36}$/i.test(id))return Response.json({error:"開通工作編號格式錯誤。"},{status:400});
 try{
  const db=getD1();
  const job=await db.prepare("SELECT id,order_id,status,attempts,max_attempts FROM provisioning_jobs WHERE id=?").bind(id).first<{id:string;order_id:string;status:string;attempts:number;max_attempts:number}>();
  if(!job)return Response.json({error:"找不到開通工作。"},{status:404});
  if(!["failed","manual_review"].includes(job.status))return Response.json({error:"只有失敗或人工處理中的工作可以重新排程。"},{status:409});
  if(job.attempts>=job.max_attempts)return Response.json({error:"已達最大重試次數，請先檢查供應商設定並由管理員確認後再處理。"},{status:409});
  await db.batch([
   db.prepare("UPDATE provisioning_jobs SET status='queued',available_at=CURRENT_TIMESTAMP,locked_at=NULL,last_error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status IN ('failed','manual_review') AND attempts<max_attempts").bind(id),
   db.prepare("UPDATE rental_instances SET status='queued',updated_at=CURRENT_TIMESTAMP WHERE id=(SELECT rental_instance_id FROM provisioning_jobs WHERE id=?) AND status IN ('error','queued')").bind(id),
   db.prepare("INSERT INTO audit_logs (id,actor_user_id,action,target_type,target_id,metadata_json) VALUES (lower(hex(randomblob(16))),?,'provisioning.retry','provisioning_job',?,?)").bind(user.id,id,JSON.stringify({previousStatus:job.status,attempts:job.attempts}))
  ]);
  return Response.json({ok:true,message:"已重新排入佇列。請確認供應商 Adapter 已完成設定；此操作不會直接建立設備。"}, {headers:{"Cache-Control":"no-store"}});
 }catch(e){console.error("Provisioning retry failed",e instanceof Error?e.message:String(e));return Response.json({error:"重新排程失敗。"},{status:503});}
}
