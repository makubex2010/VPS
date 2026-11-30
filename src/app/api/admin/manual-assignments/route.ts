import {getD1} from "@/lib/d1";
import {getCurrentUser} from "@/lib/auth";
export const dynamic="force-dynamic";
export const revalidate=0;
type Candidate={id:string;order_id:string;status:string;category:"vps"|"cloud_phone";product_name:string;email:string;created_at:string};
type Provider={id:string;name:string;category:"vps"|"cloud_phone";mode:string};
async function requireAdmin(request:Request){const user=await getCurrentUser(request);return user?.role==="admin"?user:null;}
export async function GET(request:Request){
 const user=await requireAdmin(request);
 if(!user)return Response.json({error:"需要管理員權限。"},{status:403,headers:{"Cache-Control":"no-store"}});
 try{
  const db=getD1();
  const [rentals,providers]=await Promise.all([
   db.prepare("SELECT ri.id,oi.order_id,ri.status,p.category,p.name AS product_name,u.email,ri.created_at FROM rental_instances ri JOIN order_items oi ON oi.id=ri.order_item_id JOIN orders o ON o.id=oi.order_id JOIN products p ON p.id=oi.product_id JOIN users u ON u.id=o.user_id WHERE o.status IN ('paid','provisioning') AND ri.status IN ('queued','error') AND ri.provider_instance_id IS NULL ORDER BY ri.created_at ASC LIMIT 100").all<Candidate>(),
   db.prepare("SELECT id,name,category,mode FROM providers WHERE active=1 ORDER BY name").all<Provider>()
  ]);
  return Response.json({rentals:rentals.results,providers:providers.results},{headers:{"Cache-Control":"no-store"}});
 }catch(error){console.error("Manual assignment candidates failed",error instanceof Error?error.message:String(error));return Response.json({error:"無法讀取待分配設備。請確認資料庫遷移已完成。"},{status:503,headers:{"Cache-Control":"no-store"}});}
}
export async function POST(request:Request){
 const user=await requireAdmin(request);
 if(!user)return Response.json({error:"需要管理員權限。"},{status:403,headers:{"Cache-Control":"no-store"}});
 try{
  const body=await request.json() as Record<string,unknown>;
  const rentalId=body.rentalId,providerId=body.providerId,providerInstanceId=body.providerInstanceId,hostname=body.hostname,expiresAt=body.expiresAt;
  if(typeof rentalId!=="string"||rentalId.length>64||typeof providerId!=="string"||providerId.length>64||typeof providerInstanceId!=="string"||!providerInstanceId.trim()||providerInstanceId.length>160||(hostname!==undefined&&hostname!==null&&(typeof hostname!=="string"||hostname.length>255))||(expiresAt!==undefined&&expiresAt!==null&&(typeof expiresAt!=="string"||!Number.isFinite(Date.parse(expiresAt))||Date.parse(expiresAt)<=Date.now())))return Response.json({error:"分配資料格式錯誤，請檢查設備、供應商、設備識別碼與到期時間。"},{status:400});
  const db=getD1();
  const rental=await db.prepare("SELECT ri.id,ri.status,oi.order_id,p.category,o.status AS order_status,o.user_id,p.name AS product_name FROM rental_instances ri JOIN order_items oi ON oi.id=ri.order_item_id JOIN orders o ON o.id=oi.order_id JOIN products p ON p.id=oi.product_id WHERE ri.id=?").bind(rentalId).first<{id:string;status:string;order_id:string;category:"vps"|"cloud_phone";order_status:string;user_id:string;product_name:string}>();
  if(!rental||!["queued","error"].includes(rental.status)||!["paid","provisioning"].includes(rental.order_status))return Response.json({error:"此租用項目不存在，或目前狀態不允許人工分配。"},{status:409});
  const provider=await db.prepare("SELECT id,name,category FROM providers WHERE id=? AND active=1").bind(providerId).first<{id:string;name:string;category:string}>();
  if(!provider||provider.category!==rental.category)return Response.json({error:"供應商未啟用，或供應商類型與租用商品不符。"},{status:400});
  const duplicate=await db.prepare("SELECT id FROM rental_instances WHERE provider_id=? AND provider_instance_id=? AND id<>?").bind(providerId,providerInstanceId.trim(),rentalId).first<{id:string}>();
  if(duplicate)return Response.json({error:"此供應商設備已分配給其他租用訂單，不可重複使用。"},{status:409});
  const update=await db.prepare("UPDATE rental_instances SET provider_id=?,provider_instance_id=?,hostname=?,status='running',started_at=COALESCE(started_at,CURRENT_TIMESTAMP),expires_at=COALESCE(?,expires_at),updated_at=CURRENT_TIMESTAMP WHERE id=? AND status IN ('queued','error') AND provider_instance_id IS NULL").bind(providerId,providerInstanceId.trim(),typeof hostname==="string"&&hostname.trim()?hostname.trim():null,typeof expiresAt==="string"?new Date(expiresAt).toISOString():null,rentalId).run();
  const changes=Number((update.meta as Record<string,unknown>|undefined)?.changes??0);
  if(changes!==1)return Response.json({error:"設備狀態已被其他操作更新，請重新整理後再試。"},{status:409});
  await db.batch([
   db.prepare("UPDATE orders SET status='active',updated_at=CURRENT_TIMESTAMP WHERE id=? AND status IN ('paid','provisioning')").bind(rental.order_id),
   db.prepare("UPDATE provisioning_jobs SET status='succeeded',locked_at=NULL,last_error=NULL,updated_at=CURRENT_TIMESTAMP WHERE rental_instance_id=? AND status IN ('queued','processing','failed','manual_review')").bind(rentalId),
   db.prepare("INSERT INTO notifications (id,user_id,title,body) VALUES (?,?,?,?)").bind(crypto.randomUUID(),rental.user_id,"設備已完成分配",rental.product_name+" 已由管理員完成設備分配，現在可以前往會員中心查看。"),
   db.prepare("INSERT INTO audit_logs (id,actor_user_id,action,target_type,target_id,metadata_json) VALUES (?,?, 'rental.manually_assigned','rental_instance',?,?)").bind(crypto.randomUUID(),user.id,rentalId,JSON.stringify({orderId:rental.order_id,providerId,providerInstanceId:providerInstanceId.trim(),category:rental.category}))
  ]);
  return Response.json({ok:true,message:"設備已分配，租用狀態已更新為運行中。請確認供應商端的設備識別碼及到期時間正確。"});
 }catch(error){console.error("Manual rental assignment failed",error instanceof Error?error.message:String(error));return Response.json({error:"人工分配失敗。請確認設備尚未被分配，並檢查資料庫遷移。"},{status:503,headers:{"Cache-Control":"no-store"}});}
}
