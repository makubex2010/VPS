import { getCurrentUser } from "@/lib/auth";
import { getD1 } from "@/lib/d1";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { VmosCloudClient } from "@/lib/providers/vmos/client";
export const dynamic = "force-dynamic";
export const revalidate = 0;
type VmosDevice = {padCode?:string;equipmentId?:string|number;padName?:string;goodId?:string|number;goodName?:string;androidVersion?:string;status?:number;cvmStatus?:number;signExpirationTime?:string};
async function requireAdmin(request:Request){const user=await getCurrentUser(request);return user?.role==="admin"?user:null;}
function client(){const env=getCloudflareContext().env as unknown as {VMOS_ACCESS_KEY?:string;VMOS_SECRET_KEY?:string};if(!env.VMOS_ACCESS_KEY||!env.VMOS_SECRET_KEY)throw new Error("尚未設定 VMOS_ACCESS_KEY / VMOS_SECRET_KEY。");return new VmosCloudClient(env.VMOS_ACCESS_KEY,env.VMOS_SECRET_KEY);}
const providerId="vmos-cloud-phone";
export async function GET(request:Request){
 if(!await requireAdmin(request))return Response.json({error:"需要管理員權限。"},{status:403});
 try{const db=getD1();const [devices,users,plans]=await Promise.all([
  db.prepare("SELECT d.*,u.email AS assigned_email,u.display_name AS assigned_name FROM provider_devices d LEFT JOIN users u ON u.id=d.assigned_user_id WHERE d.provider_id=? ORDER BY d.synced_at DESC LIMIT 500").bind(providerId).all(),
  db.prepare("SELECT id,email,display_name FROM users WHERE role='member' AND status='active' ORDER BY created_at DESC LIMIT 500").all(),
  db.prepare("SELECT p.id,p.name,r.id AS plan_id,r.term_unit,r.term_count,r.price_twd FROM products p JOIN rental_plans r ON r.product_id=p.id WHERE p.category='cloud_phone' AND p.active=1 AND r.active=1 ORDER BY p.name,r.term_count").all()
 ]);return Response.json({devices:devices.results,users:users.results,plans:plans.results},{headers:{"Cache-Control":"no-store"}});}
 catch(e){console.error("VMOS inventory read failed",e instanceof Error?e.message:String(e));return Response.json({error:"無法讀取 VMOS 設備庫存。請確認已套用 Migration 0010。"},{status:503});}
}
export async function POST(request:Request){
 const admin=await requireAdmin(request);if(!admin)return Response.json({error:"需要管理員權限。"},{status:403});
 try{const body=await request.json() as Record<string,unknown>;const db=getD1();
  if(body.action==="sync"){
   const response=await client().listDevices();const list=Array.isArray(response.data)?response.data as VmosDevice[]:[];
   const rows=list.filter(x=>x&&typeof x.padCode==="string"&&x.equipmentId!==undefined&&x.equipmentId!==null);
   await db.prepare("INSERT INTO providers (id,category,name,adapter_key,mode,secret_ref,config_json,active) VALUES (?,'cloud_phone','VMOS Cloud','vmos-cloud','third_party','VMOS_ACCESS_KEY','{}',0) ON CONFLICT(id) DO UPDATE SET name=excluded.name,adapter_key=excluded.adapter_key,mode='third_party'").bind(providerId).run();
   for(const d of rows){await db.prepare("INSERT INTO provider_devices (id,provider_id,equipment_id,pad_code,pad_name,good_id,good_name,android_version,provider_status,cvm_status,sign_expiration_time,raw_json,synced_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(provider_id,equipment_id) DO UPDATE SET pad_code=excluded.pad_code,pad_name=excluded.pad_name,good_id=excluded.good_id,good_name=excluded.good_name,android_version=excluded.android_version,provider_status=excluded.provider_status,cvm_status=excluded.cvm_status,sign_expiration_time=excluded.sign_expiration_time,raw_json=excluded.raw_json,synced_at=CURRENT_TIMESTAMP").bind(crypto.randomUUID(),providerId,String(d.equipmentId),d.padCode!,d.padName??null,d.goodId==null?null:String(d.goodId),d.goodName??null,d.androidVersion??null,typeof d.status==="number"?d.status:null,typeof d.cvmStatus==="number"?d.cvmStatus:null,d.signExpirationTime??null,JSON.stringify(d)).run();}
   await db.prepare("INSERT INTO audit_logs (id,actor_user_id,action,target_type,target_id,metadata_json) VALUES (?,?, 'vmos.devices.sync','provider',?,?)").bind(crypto.randomUUID(),admin.id,providerId,JSON.stringify({received:list.length,valid:rows.length})).run();
   return Response.json({ok:true,synced:rows.length,received:list.length,message:"VMOS 設備庫存同步完成；未購買、續費或修改任何設備。"},{headers:{"Cache-Control":"no-store"}});
  }
  if(body.action==="assign"){
   const {padCode,userId,productId,planId}=body;
   if(typeof padCode!=="string"||typeof userId!=="string"||typeof productId!=="string"||typeof planId!=="string")return Response.json({error:"請完整選擇設備、會員、商品及租期。"},{status:400});
   const device=await db.prepare("SELECT * FROM provider_devices WHERE provider_id=? AND pad_code=?").bind(providerId,padCode).first<Record<string,unknown>>();
   if(!device)return Response.json({error:"找不到此 VMOS 設備，請先同步庫存。"},{status:404});
   if(device.assigned_user_id)return Response.json({error:"此設備已分配，請先解除原分配。"},{status:409});
   const [user,product,plan]=await Promise.all([
    db.prepare("SELECT id FROM users WHERE id=? AND role='member' AND status='active'").bind(userId).first<{id:string}>(),
    db.prepare("SELECT id,name FROM products WHERE id=? AND category='cloud_phone' AND active=1").bind(productId).first<{id:string;name:string}>(),
    db.prepare("SELECT id,term_unit,term_count FROM rental_plans WHERE id=? AND product_id=? AND active=1").bind(planId,productId).first<{id:string;term_unit:string;term_count:number}>()
   ]);
   if(!user||!product||!plan||plan.term_unit!=="day"||![30,90,365].includes(plan.term_count))return Response.json({error:"會員、商品或租期無效；手動分配只支援有效的 30／90／365 天雲手機方案。"},{status:400});
   const orderId=crypto.randomUUID(),itemId=crypto.randomUUID(),rentalId=crypto.randomUUID(),assignmentId=crypto.randomUUID();
   const now=new Date(),expires=new Date(now.getTime()+plan.term_count*86400000);
   const snapshot=JSON.stringify({productName:product.name,category:"cloud_phone",termUnit:"day",termCount:plan.term_count,durationDays:plan.term_count,manualAssignment:true,provider:"VMOS Cloud"});
   try{
    const results=await db.batch([
     db.prepare("UPDATE provider_devices SET assigned_user_id=?,assigned_at=CURRENT_TIMESTAMP,rental_instance_id=? WHERE id=? AND assigned_user_id IS NULL").bind(userId,rentalId,String(device.id)),
     db.prepare("INSERT INTO orders (id,user_id,status,subtotal_twd,total_twd,currency) SELECT ?,?,'active',0,0,'TWD' WHERE EXISTS (SELECT 1 FROM provider_devices WHERE id=? AND assigned_user_id=? AND rental_instance_id=?)").bind(orderId,userId,String(device.id),userId,rentalId),
     db.prepare("INSERT INTO order_items (id,order_id,product_id,plan_id,quantity,unit_price_twd,term_snapshot_json) SELECT ?,?,?,?,?,0,? WHERE EXISTS (SELECT 1 FROM orders WHERE id=?)").bind(itemId,orderId,productId,planId,1,snapshot,orderId),
     db.prepare("INSERT INTO rental_instances (id,order_item_id,provider_id,provider_instance_id,status,hostname,started_at,expires_at) SELECT ?,?,?,?,'running',?,?,? WHERE EXISTS (SELECT 1 FROM order_items WHERE id=?)").bind(rentalId,itemId,providerId,String(device.pad_code),String(device.pad_code),now.toISOString(),expires.toISOString(),itemId),
     db.prepare("INSERT INTO provider_device_assignment_logs (id,provider_device_id,user_id,rental_instance_id,assigned_by,action,note) SELECT ?,?,?,?,?, 'assigned',? WHERE EXISTS (SELECT 1 FROM provider_devices WHERE id=? AND assigned_user_id=? AND rental_instance_id=?)").bind(assignmentId,String(device.id),userId,rentalId,admin.id,"管理員手動分配",String(device.id),userId,rentalId)
    ]);
    if(!Number(results[0]?.meta?.changes??0))return Response.json({error:"此設備剛剛已被其他管理員分配，請重新整理庫存。"},{status:409});
   }catch(e){console.error("VMOS manual assignment transaction failed",e instanceof Error?e.message:String(e));return Response.json({error:"分配未完成，請重新整理庫存後再試。"},{status:409});}
   await db.prepare("INSERT INTO audit_logs (id,actor_user_id,action,target_type,target_id,metadata_json) VALUES (?,?, 'vmos.device.assigned','rental_instance',?,?)").bind(crypto.randomUUID(),admin.id,rentalId,JSON.stringify({userId,padCode,planDays:plan.term_count,orderId})).run();
   return Response.json({ok:true,rentalId,orderId,expiresAt:expires.toISOString(),message:"已將 VMOS 設備綁定會員，租用期限已建立。此操作不會在 VMOS 端轉移設備所有權。"},{headers:{"Cache-Control":"no-store"}});
  }
  return Response.json({error:"不支援的操作。"},{status:400});
 }catch(e){console.error("VMOS device action failed",e instanceof Error?e.message:String(e));return Response.json({error:e instanceof Error?e.message:"VMOS 設備操作失敗。"},{status:502,headers:{"Cache-Control":"no-store"}});}
}
