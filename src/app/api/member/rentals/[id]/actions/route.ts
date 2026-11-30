import { getD1 } from "@/lib/d1";
import { getCurrentUser } from "@/lib/auth";
import { getProvider } from "@/lib/providers/registry";
import { ensureVmosProviderRegistered } from "@/lib/providers/vmos/adapter";
import type { ProviderCategory } from "@/lib/providers/types";
export const dynamic="force-dynamic";
export const revalidate=0;
type ControlRow={id:string;status:string;provider_instance_id:string|null;provider_id:string|null;adapter_key:string|null;category:ProviderCategory;provider_active:number|null;};
const allowed=["start","stop","reboot"] as const;
type Action=typeof allowed[number];
export async function POST(request:Request,context:{params:Promise<{id:string}>}){
 const user=await getCurrentUser(request);
 if(!user)return Response.json({error:"請先登入會員帳號。"},{status:401,headers:{"Cache-Control":"no-store"}});
 try{
  const {id}=await context.params;
  if(!id||id.length>64)return Response.json({error:"設備編號無效。"},{status:400});
  const body=await request.json() as {action?:unknown};
  if(typeof body.action!=="string"||!allowed.includes(body.action as Action))return Response.json({error:"不支援的設備操作。"},{status:400});
  const action=body.action as Action,db=getD1();
  const row=await db.prepare("SELECT ri.id,ri.status,ri.provider_instance_id,ri.provider_id,p.adapter_key,p.category,p.active AS provider_active FROM rental_instances ri JOIN order_items oi ON oi.id=ri.order_item_id JOIN orders o ON o.id=oi.order_id JOIN products pr ON pr.id=oi.product_id LEFT JOIN providers p ON p.id=ri.provider_id WHERE ri.id=? AND o.user_id=?").bind(id,user.id).first<ControlRow>();
  if(!row)return Response.json({error:"找不到設備，或你沒有操作權限。"},{status:404,headers:{"Cache-Control":"no-store"}});
  if(!row.provider_id||!row.adapter_key||row.provider_active!==1||!row.provider_instance_id)return Response.json({error:"此設備尚未連接可用的供應商，暫時無法遠端操作。請稍後再試或聯絡客服。"},{status:409});
  if(row.status==="terminated"||row.status==="error"||row.status==="queued"||row.status==="provisioning")return Response.json({error:"設備目前狀態不允許執行此操作。"},{status:409});
  if(action==="start"&&row.status==="running")return Response.json({error:"設備目前已經是開機狀態。"},{status:409});
  if(action==="stop"&&row.status==="stopped")return Response.json({error:"設備目前已經是關機狀態。"},{status:409});
  let adapter;
  try{adapter=getProvider(row.adapter_key,row.category);}catch{return Response.json({error:"供應商介接尚未啟用，沒有對設備送出任何操作。"},{status:503});}
  if(action==="start")await adapter.start(row.provider_instance_id);
  if(action==="stop")await adapter.stop(row.provider_instance_id);
  if(action==="reboot")await adapter.reboot(row.provider_instance_id);
  const nextStatus=action==="start"?"running":action==="stop"?"stopped":row.status;
  if(nextStatus!==row.status)await db.prepare("UPDATE rental_instances SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(nextStatus,id).run();
  await db.prepare("INSERT INTO audit_logs (id,actor_user_id,action,target_type,target_id,metadata_json) VALUES (lower(hex(randomblob(16))),?,?,?, ?,?)").bind(user.id,"rental."+action,"rental_instance",id,JSON.stringify({previousStatus:row.status,nextStatus})).run();
  return Response.json({ok:true,status:nextStatus,message:action==="start"?"已送出開機操作。":action==="stop"?"已送出關機操作。":"已送出重新啟動操作。"},{headers:{"Cache-Control":"no-store"}});
 }catch(error){console.error("CloudNest rental control failed",error instanceof Error?error.message:String(error));return Response.json({error:"設備操作未能完成，請稍後再試。"},{status:502,headers:{"Cache-Control":"no-store"}});
 }
}
