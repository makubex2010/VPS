import { getD1 } from "@/lib/d1";
import { getCurrentUser } from "@/lib/auth";
export const dynamic="force-dynamic";
export const revalidate=0;
type OrderRow={id:string;status:string;subtotal_twd:number;total_twd:number;currency:string;created_at:string;updated_at:string};
type ItemRow={id:string;product_name:string;category:string;quantity:number;unit_price_twd:number;term_unit:string;term_count:number;specifications_json:string};
type PaymentRow={id:string;provider:string;provider_trade_no:string|null;amount_twd:number;status:string;paid_at:string|null;created_at:string};
export async function GET(request:Request,context:{params:Promise<{id:string}>}){
 const user=await getCurrentUser(request);
 if(!user)return Response.json({error:"請先登入會員帳號。"},{status:401,headers:{"Cache-Control":"no-store"}});
 try{
  const {id}=await context.params;
  if(!id||id.length>64)return Response.json({error:"訂單編號無效。"},{status:400});
  const db=getD1();
  const order=await db.prepare("SELECT id,status,subtotal_twd,total_twd,currency,created_at,updated_at FROM orders WHERE id=? AND user_id=?").bind(id,user.id).first<OrderRow>();
  if(!order)return Response.json({error:"找不到訂單，或你沒有查看權限。"},{status:404,headers:{"Cache-Control":"no-store"}});
  const [items,payments]=await Promise.all([
   db.prepare("SELECT oi.id,p.name AS product_name,p.category,oi.quantity,oi.unit_price_twd,rp.term_unit,rp.term_count,p.specifications_json FROM order_items oi JOIN products p ON p.id=oi.product_id JOIN rental_plans rp ON rp.id=oi.plan_id WHERE oi.order_id=? ORDER BY oi.id").bind(id).all<ItemRow>(),
   db.prepare("SELECT id,provider,provider_trade_no,amount_twd,status,paid_at,created_at FROM payments WHERE order_id=? ORDER BY created_at DESC").bind(id).all<PaymentRow>()
  ]);
  return Response.json({order,items:items.results,payments:payments.results},{headers:{"Cache-Control":"no-store"}});
 }catch(error){console.error("CloudNest order detail failed",error instanceof Error?error.message:String(error));return Response.json({error:"訂單明細暫時無法載入，請稍後再試。"},{status:503,headers:{"Cache-Control":"no-store"}});
 }
}
