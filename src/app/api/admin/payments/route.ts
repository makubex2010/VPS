import { getD1 } from "@/lib/d1";
import { getCurrentUser } from "@/lib/auth";
export const dynamic="force-dynamic";
export const revalidate=0;
type Row={id:string;order_id:string;provider:string;provider_trade_no:string|null;merchant_trade_no:string|null;amount_twd:number;status:string;payment_url:string|null;paid_at:string|null;created_at:string;order_status:string;email:string;display_name:string};
export async function GET(request:Request){
 const user=await getCurrentUser(request);
 if(user?.role!=="admin")return Response.json({error:"需要管理員權限。"},{status:403,headers:{"Cache-Control":"no-store"}});
 try{
  const url=new URL(request.url),status=url.searchParams.get("status")||"all",provider=url.searchParams.get("provider")||"all";
  const limit=Math.min(Math.max(Number(url.searchParams.get("limit")||50),1),100);
  const where:string[]=[],values:(string|number)[]=[];
  if(["pending","paid","failed","voided"].includes(status)){where.push("p.status=?");values.push(status);}
  if(["ecpay","newebpay"].includes(provider)){where.push("p.provider=?");values.push(provider);}
  const clause=where.length?"WHERE "+where.join(" AND "):"";
  const db=getD1();
  const rows=await db.prepare(`SELECT p.id,p.order_id,p.provider,p.provider_trade_no,p.merchant_trade_no,p.amount_twd,p.status,p.payment_url,p.paid_at,p.created_at,o.status AS order_status,u.email,u.display_name FROM payments p JOIN orders o ON o.id=p.order_id JOIN users u ON u.id=o.user_id ${clause} ORDER BY p.created_at DESC LIMIT ?`).bind(...values,limit).all<Row>();
  const stats=await db.prepare("SELECT COUNT(*) AS total,COALESCE(SUM(CASE WHEN status='paid' THEN amount_twd ELSE 0 END),0) AS paid_amount,COUNT(CASE WHEN status='pending' THEN 1 END) AS pending_count,COUNT(CASE WHEN status='failed' THEN 1 END) AS failed_count FROM payments").first<{total:number;paid_amount:number;pending_count:number;failed_count:number}>();
  return Response.json({payments:rows.results,stats:stats??{total:0,paid_amount:0,pending_count:0,failed_count:0}}, {headers:{"Cache-Control":"no-store"}});
 }catch(error){console.error("Admin payment list failed",error instanceof Error?error.message:String(error));return Response.json({error:"無法讀取交易紀錄，請確認已套用金流資料庫 Migration 0004。"},{status:503,headers:{"Cache-Control":"no-store"}});
 }
}
