import { getD1 } from "@/lib/d1";
import { getCloudflareContext } from "@opennextjs/cloudflare";
type CronEnv={CRON_SECRET?:string};
type ExpiringRow={instance_id:string;user_id:string;product_name:string;expires_at:string;days_left:number};
export const dynamic="force-dynamic";
export async function POST(request:Request){
 const secret=(getCloudflareContext().env as unknown as CronEnv).CRON_SECRET;
 const auth=request.headers.get("authorization");
 if(!secret||auth!==`Bearer ${secret}`)return Response.json({error:"未授權。"},{status:401});
 try{
  const db=getD1();
  const rows=await db.prepare("SELECT ri.id AS instance_id,o.user_id,p.name AS product_name,ri.expires_at,CAST(julianday(date(ri.expires_at))-julianday(date('now')) AS INTEGER) AS days_left FROM rental_instances ri JOIN order_items oi ON oi.id=ri.order_item_id JOIN orders o ON o.id=oi.order_id JOIN products p ON p.id=oi.product_id WHERE ri.status IN ('running','stopped') AND ri.expires_at IS NOT NULL AND date(ri.expires_at) BETWEEN date('now') AND date('now','+7 days')").all<ExpiringRow>();
  let created=0;
  for(const row of rows.results){
   const days=Math.max(0,row.days_left);
   if(![7,3,1,0].includes(days))continue;
   const title=days===0?"租用服務今日到期":`租用服務將於 ${days} 天後到期`;
   const body=`${row.product_name}（設備編號 ${row.instance_id}）預計於 ${row.expires_at} 到期，請登入會員中心查看續租選項。`;
   const result=await db.prepare("INSERT INTO notifications (id,user_id,title,body) SELECT lower(hex(randomblob(16))),?,?,? WHERE NOT EXISTS (SELECT 1 FROM notifications WHERE user_id=? AND title=? AND body=? AND created_at>=datetime('now','-2 days'))").bind(row.user_id,title,body,row.user_id,title,body).run();
   created+=Number(result.meta?.changes??0);
  }
  return Response.json({ok:true,checked:rows.results.length,created},{headers:{"Cache-Control":"no-store"}});
 }catch(error){console.error("CloudNest expiry notification cron failed",error instanceof Error?error.message:String(error));return Response.json({error:"到期通知排程執行失敗。"},{status:503});}
}
