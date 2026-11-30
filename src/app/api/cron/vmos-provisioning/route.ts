import {getD1} from "@/lib/d1";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {VmosCloudClient} from "@/lib/providers/vmos/client";
export const dynamic="force-dynamic";
export const revalidate=0;
type Job={id:string;order_id:string;rental_instance_id:string;attempts:number;max_attempts:number;plan_id:string;product_id:string;provider_id:string;provider_sku_id:string;provider_region:string;country_code:string|null;android_version:string;provider_term_days:number;user_id:string};
type OrderResult={requestStatus?:string;equipmentList?:Array<{equipmentId?:string|number;padCode?:string;orderId?:string}>};
function getClient(){const env=getCloudflareContext().env as unknown as {VMOS_ACCESS_KEY?:string;VMOS_SECRET_KEY?:string;CRON_SECRET?:string};if(!env.VMOS_ACCESS_KEY||!env.VMOS_SECRET_KEY)throw new Error("VMOS API Secret 尚未設定。");return {client:new VmosCloudClient(env.VMOS_ACCESS_KEY,env.VMOS_SECRET_KEY),secret:env.CRON_SECRET};}
export async function POST(request:Request){
 const env=getCloudflareContext().env as unknown as {CRON_SECRET?:string};
 const secret=env.CRON_SECRET;
 if(!secret||request.headers.get("Authorization")!=="Bearer "+secret)return Response.json({error:"未授權。"},{status:401});
 const {client}=getClient();
 const db=getD1();
 const jobs=await db.prepare(`SELECT j.id,j.order_id,j.rental_instance_id,j.attempts,j.max_attempts,
  oi.plan_id,oi.product_id,o.user_id,v.id AS provider_id,m.provider_sku_id,m.provider_region,m.country_code,m.android_version,m.provider_term_days
  FROM provisioning_jobs j JOIN orders o ON o.id=j.order_id
  JOIN payments pay ON pay.order_id=o.id AND pay.status='paid'
  JOIN order_items oi ON oi.order_id=o.id
  JOIN provider_plan_mappings m ON m.plan_id=oi.plan_id AND m.product_id=oi.product_id AND m.active=1
  JOIN providers v ON v.id=m.provider_id AND v.adapter_key='vmos-cloud' AND v.active=1
  WHERE j.status='queued' AND j.available_at<=CURRENT_TIMESTAMP AND o.status='provisioning'
  ORDER BY j.created_at LIMIT 5`).all<Job>();
 const results:Array<{jobId:string;status:string;message:string}>=[];
 for(const job of jobs.results){
  const lock=await db.prepare("UPDATE provisioning_jobs SET status='processing',locked_at=CURRENT_TIMESTAMP,attempts=attempts+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='queued'").bind(job.id).run();
  if(!Number(lock.meta?.changes??0))continue;
  try{
   const goodId=Number(job.provider_sku_id);
   if(!Number.isSafeInteger(goodId)||goodId<=0)throw new Error("VMOS SKU ID 必須為正整數。");
   const customOrderNo=("CN"+job.order_id.replace(/[^A-Za-z0-9]/g,"")).slice(0,64);
   // Repeating this exact customOrderNo and identical parameters is idempotent in VMOS.
   await client.createOrder({customOrderNo,goodId,goodNum:1,androidVersionName:job.android_version,countryCode:job.country_code||"TW",autoRenew:false});
   const queried=await client.queryOrder(customOrderNo);
   const data=queried.data as OrderResult;
   const equipment=Array.isArray(data?.equipmentList)?data.equipmentList.find(x=>x?.equipmentId!==undefined&&x?.equipmentId!==null&&x?.padCode):undefined;
   if(!equipment){
    const next=job.attempts+1>=job.max_attempts?"manual_review":"queued";
    await db.prepare("UPDATE provisioning_jobs SET status=?,available_at=datetime('now','+2 minutes'),locked_at=NULL,last_error='VMOS 已受理，等待設備交付結果',updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(next,job.id).run();
    results.push({jobId:job.id,status:next,message:next==="queued"?"VMOS 已受理，等待設備交付。":"等待交付已達重試上限，請人工查詢 VMOS 訂單。"});continue;
   }
   const padCode=equipment.padCode||String(equipment.equipmentId);
   const days=job.provider_term_days;
   const expires=new Date(Date.now()+days*86400000).toISOString();
   await db.batch([
    db.prepare("UPDATE rental_instances SET provider_id=?,provider_instance_id=?,hostname=?,status='running',started_at=CURRENT_TIMESTAMP,expires_at=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(job.provider_id,padCode,padCode,expires,job.rental_instance_id),
    db.prepare("UPDATE orders SET status='active',updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='provisioning'").bind(job.order_id),
    db.prepare("UPDATE provisioning_jobs SET status='succeeded',locked_at=NULL,last_error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(job.id),
    db.prepare("INSERT INTO provider_devices (id,provider_id,equipment_id,pad_code,raw_json,synced_at,assigned_user_id,assigned_at,rental_instance_id) VALUES (?,?,?,?,?,CURRENT_TIMESTAMP,?,CURRENT_TIMESTAMP,?) ON CONFLICT(provider_id,equipment_id) DO UPDATE SET pad_code=excluded.pad_code,raw_json=excluded.raw_json,synced_at=CURRENT_TIMESTAMP,assigned_user_id=excluded.assigned_user_id,assigned_at=CURRENT_TIMESTAMP,rental_instance_id=excluded.rental_instance_id").bind(crypto.randomUUID(),job.provider_id,String(equipment.equipmentId||padCode),padCode,JSON.stringify(equipment),job.user_id,job.rental_instance_id)
   ]);
   results.push({jobId:job.id,status:"succeeded",message:"VMOS 設備已交付並綁定會員。"});
  }catch(e){
   const message=e instanceof Error?e.message:"VMOS 供應商處理失敗";
   const next=job.attempts+1>=job.max_attempts?"manual_review":"queued";
   await db.prepare("UPDATE provisioning_jobs SET status=?,available_at=datetime('now','+5 minutes'),locked_at=NULL,last_error=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(next,message.slice(0,500),job.id).run();
   results.push({jobId:job.id,status:next,message});
  }
 }
 return Response.json({ok:true,processed:results.length,results},{headers:{"Cache-Control":"no-store"}});
}
